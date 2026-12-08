import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';
import { ensureLeaseTables } from '@/lib/leaseUtils';
import { rateLimit } from '@/lib/rateLimit';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ip = getClientIp(req);
  const rl = rateLimit(`lease-sign-get:${ip}`, { limit: 60, windowMs: 60_000 });
  if (!rl.success) {
    return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });
  }

  try {
    await ensureLeaseTables();
    const { token } = await context.params;
    if (!token || token.length < 16) {
      return NextResponse.json({ success: false, error: 'Invalid signing token' }, { status: 400 });
    }

    const pool = getDbPool();
    const res = await pool.query(
      `SELECT id, lease_type, tenant_name, company_name, tenant_email,
              property_name, property_address, suite_number,
              monthly_rent, cam_monthly, security_deposit,
              lease_start, lease_end, rent_increase_pct, next_rent_increase_date,
              rendered_content, status, signer_name, signed_at, signature_data
       FROM lease_agreements
       WHERE signing_token = $1`,
      [token]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Lease agreement not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, agreement: res.rows[0] });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to load lease agreement';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ip = getClientIp(req);
  const rl = rateLimit(`lease-sign-post:${ip}`, { limit: 15, windowMs: 60_000 });
  if (!rl.success) {
    return NextResponse.json({ success: false, error: 'Too many signing attempts' }, { status: 429 });
  }

  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ success: false, error: 'Invalid signing token' }, { status: 400 });
  }

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    await ensureLeaseTables();
    const body = await req.json();
    const signerName = String(body.signer_name || '').trim();
    const signatureData = String(body.signature_data || '').trim();
    const agreedToTerms = Boolean(body.agreed_to_terms);

    if (!signerName || !signatureData || !agreedToTerms) {
      return NextResponse.json(
        { success: false, error: 'Signer name, signature, and electronic consent are required.' },
        { status: 400 }
      );
    }

    if (!signatureData.startsWith('data:image/png;base64,') && signatureData.length > 500000) {
      return NextResponse.json({ success: false, error: 'Invalid signature payload' }, { status: 400 });
    }

    await client.query('BEGIN');

    const lockRes = await client.query(
      `SELECT * FROM lease_agreements WHERE signing_token = $1 FOR UPDATE`,
      [token]
    );

    if (lockRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ success: false, error: 'Lease agreement not found' }, { status: 404 });
    }

    const agreement = lockRes.rows[0];
    if (agreement.status === 'SIGNED') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: 'This lease agreement has already been signed.' },
        { status: 409 }
      );
    }
    if (agreement.status === 'VOIDED') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: 'This lease agreement has been voided.' },
        { status: 410 }
      );
    }

    // 1. Auto-generate / activate Tenant record in CRM
    const tenantInsert = await client.query(
      `INSERT INTO tenants (
        name, company, email, phone,
        property_id, property_name, suite_number,
        monthly_rent, cam_monthly, security_deposit,
        lease_start, lease_end,
        next_rent_increase_date, rent_increase_pct,
        lease_status, status, qbo_customer_id
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7,
        $8, $9, $10,
        $11, $12,
        $13, $14,
        'ACTIVE', 'ACTIVE', $15
      )
      RETURNING id`,
      [
        agreement.tenant_name,
        agreement.company_name || agreement.tenant_name,
        agreement.tenant_email,
        agreement.tenant_phone || null,
        agreement.property_id,
        agreement.property_name,
        agreement.suite_number,
        agreement.monthly_rent,
        agreement.cam_monthly,
        agreement.security_deposit,
        agreement.lease_start,
        agreement.lease_end,
        agreement.next_rent_increase_date,
        agreement.rent_increase_pct,
        `PENDING-QBO-${agreement.id}`,
      ]
    );
    const createdTenantId = tenantInsert.rows[0]?.id ?? null;

    // 2. Mark Unit as OCCUPIED & recalculate Property occupancy if unit_id is linked
    if (agreement.unit_id) {
      await client.query(`UPDATE units SET status = 'OCCUPIED' WHERE id = $1`, [agreement.unit_id]);
    }
    if (agreement.property_id) {
      await client.query(
        `UPDATE properties p
         SET available_units = (
           SELECT COUNT(*)::int FROM units u WHERE u.property_id = p.id AND u.status = 'AVAILABLE'
         ),
         occupancy_rate = CASE
           WHEN (SELECT COUNT(*) FROM units u WHERE u.property_id = p.id) > 0 THEN
             ROUND(
               ((SELECT COUNT(*)::numeric FROM units u WHERE u.property_id = p.id AND u.status = 'OCCUPIED')
                / (SELECT COUNT(*)::numeric FROM units u WHERE u.property_id = p.id)) * 100,
               2
             )
           ELSE p.occupancy_rate
         END
         WHERE p.id = $1`,
        [agreement.property_id]
      );
    }

    // 3. Persist Native E-Signature & Audit Trail
    const userAgent = req.headers.get('user-agent') || 'unknown';
    const updatedAgreement = await client.query(
      `UPDATE lease_agreements
       SET status = 'SIGNED',
           signature_data = $1,
           signer_name = $2,
           signer_ip = $3,
           signer_user_agent = $4,
           signed_at = CURRENT_TIMESTAMP,
           tenant_id = $5,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $6
       RETURNING id, lease_type, tenant_name, company_name, property_name, property_address,
                 suite_number, monthly_rent, cam_monthly, security_deposit,
                 lease_start, lease_end, rent_increase_pct, next_rent_increase_date,
                 rendered_content, status, signer_name, signed_at, signature_data, tenant_id`,
      [signatureData, signerName, ip, userAgent, createdTenantId, agreement.id]
    );

    await client.query('COMMIT');

    return NextResponse.json({
      success: true,
      agreement: updatedAgreement.rows[0],
      tenant_id: createdTenantId,
    });
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    const msg = err instanceof Error ? err.message : 'Failed to complete e-signature';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  } finally {
    client.release();
  }
}
