import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';
import {
  ensureLeaseTables,
  renderLeaseTemplate,
  verifyLeaseAdminAccess,
  DEFAULT_COMMERCIAL_TEMPLATE,
  DEFAULT_RESIDENTIAL_TEMPLATE,
} from '@/lib/leaseUtils';

export async function GET(req: NextRequest) {
  const auth = verifyLeaseAdminAccess(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 });
  }

  try {
    await ensureLeaseTables();
    const pool = getDbPool();
    const res = await pool.query(
      `SELECT id, signing_token, template_id, property_id, unit_id, lease_type,
              tenant_name, company_name, tenant_email, tenant_phone,
              property_name, property_address, suite_number,
              monthly_rent, cam_monthly, security_deposit,
              lease_start, lease_end, rent_increase_pct, next_rent_increase_date,
              status, signer_name, signed_at, tenant_id, created_at
       FROM lease_agreements
       ORDER BY created_at DESC`
    );
    return NextResponse.json({ success: true, agreements: res.rows });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to load lease agreements';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = verifyLeaseAdminAccess(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 });
  }

  try {
    await ensureLeaseTables();
    const body = await req.json();

    const leaseType = body.lease_type === 'Residential' ? 'Residential' : 'Commercial';
    const templateId = body.template_id ? Number(body.template_id) : null;
    const propertyId = body.property_id ? Number(body.property_id) : null;
    const unitId = body.unit_id ? Number(body.unit_id) : null;
    const tenantName = String(body.tenant_name || '').trim();
    const companyName = String(body.company_name || '').trim();
    const tenantEmail = String(body.tenant_email || '').trim();
    const tenantPhone = String(body.tenant_phone || '').trim();
    const propertyName = String(body.property_name || '').trim();
    const propertyAddress = String(body.property_address || '').trim();
    const suiteNumber = String(body.suite_number || '').trim();
    const monthlyRent = Number(body.monthly_rent) || 0;
    const camMonthly = leaseType === 'Commercial' ? Number(body.cam_monthly) || 0 : 0;
    const securityDeposit = Number(body.security_deposit) || 0;
    const leaseStart = String(body.lease_start || '').trim();
    const leaseEnd = String(body.lease_end || '').trim();
    const rentIncreasePct = Number(body.rent_increase_pct ?? 3.0);
    const nextRentIncreaseDate = body.next_rent_increase_date
      ? String(body.next_rent_increase_date).trim()
      : null;

    if (!tenantName || !tenantEmail || !leaseStart || !leaseEnd) {
      return NextResponse.json(
        { success: false, error: 'Tenant name, email, lease start, and lease end are required.' },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    let templateContent =
      leaseType === 'Residential' ? DEFAULT_RESIDENTIAL_TEMPLATE : DEFAULT_COMMERCIAL_TEMPLATE;

    if (templateId) {
      const tplRes = await pool.query(
        'SELECT content_template FROM lease_templates WHERE id = $1',
        [templateId]
      );
      if (tplRes.rows[0]?.content_template) {
        templateContent = tplRes.rows[0].content_template;
      }
    }

    const renderedContent = renderLeaseTemplate(templateContent, {
      tenant_name: tenantName,
      company_name: companyName || tenantName,
      property_name: propertyName,
      property_address: propertyAddress,
      suite_number: suiteNumber,
      lease_type: leaseType,
      monthly_rent: monthlyRent,
      cam_monthly: camMonthly,
      security_deposit: securityDeposit,
      lease_start: leaseStart,
      lease_end: leaseEnd,
      rent_increase_pct: rentIncreasePct,
      next_rent_increase_date: nextRentIncreaseDate || '—',
    });

    const signingToken = crypto.randomBytes(24).toString('hex');

    const inserted = await pool.query(
      `INSERT INTO lease_agreements (
        signing_token, template_id, property_id, unit_id, lease_type,
        tenant_name, company_name, tenant_email, tenant_phone,
        property_name, property_address, suite_number,
        monthly_rent, cam_monthly, security_deposit,
        lease_start, lease_end, rent_increase_pct, next_rent_increase_date,
        rendered_content, status
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12,
        $13, $14, $15,
        $16, $17, $18, $19,
        $20, 'SENT'
      )
      RETURNING *`,
      [
        signingToken,
        templateId,
        propertyId,
        unitId,
        leaseType,
        tenantName,
        companyName || null,
        tenantEmail,
        tenantPhone || null,
        propertyName || null,
        propertyAddress || null,
        suiteNumber || null,
        monthlyRent,
        camMonthly,
        securityDeposit,
        leaseStart,
        leaseEnd,
        rentIncreasePct,
        nextRentIncreaseDate,
        renderedContent,
      ]
    );

    return NextResponse.json(
      {
        success: true,
        agreement: inserted.rows[0],
        signingPath: `/sign/${signingToken}`,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create lease agreement';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
