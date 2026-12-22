import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

async function syncPropertyStats(propertyId: number) {
  await query(
    `UPDATE properties
     SET total_units = (SELECT COUNT(*) FROM units WHERE property_id = $1),
         available_units = (SELECT COUNT(*) FROM units WHERE property_id = $1 AND status = 'AVAILABLE'),
         occupancy_rate = COALESCE(
           (SELECT ROUND(
             (COUNT(*) FILTER (WHERE status = 'OCCUPIED')::numeric / NULLIF(COUNT(*), 0)) * 100,
             2
           ) FROM units WHERE property_id = $1),
           0
         )
     WHERE id = $1`,
    [propertyId]
  );
}

export async function GET() {
  try {
    const rows = await query(`
      SELECT
        t.*,
        p.address AS property_address
      FROM tenants t
      LEFT JOIN properties p ON p.id = t.property_id
      ORDER BY t.id DESC
    `);
    return NextResponse.json({ success: true, tenants: rows });
  } catch (error: unknown) {
    console.error('Error fetching tenants:', error);
    const msg = error instanceof Error ? error.message : 'Database error';
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await query(`ALTER TABLE tenants ALTER COLUMN qbo_customer_id DROP NOT NULL`);
    const body = await req.json();
    const {
      name,
      company = '',
      email = '',
      phone = '',
      property_id = null,
      property_name = '',
      unit_id = null,
      suite_number = '',
      monthly_rent = 0,
      cam_monthly = 0,
      security_deposit = 0,
      lease_start = null,
      lease_end = null,
      next_rent_increase_date = null,
      rent_increase_pct = 3.0,
      coi_expiration_date = null,
      coi_insurer = '',
      move_in_date = null,
      lease_status = 'ACTIVE',
      qbo_customer_id = '',
      status = 'ACTIVE',
    } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json(
        { success: false, message: 'Tenant name is required' },
        { status: 400 }
      );
    }

    const parsedPropertyId = property_id ? Number(property_id) : null;
    const parsedUnitId = unit_id ? Number(unit_id) : null;

    let resolvedPropertyName = String(property_name || '').trim();
    if (parsedPropertyId && !resolvedPropertyName) {
      const propRows = await query(`SELECT name FROM properties WHERE id = $1`, [parsedPropertyId]);
      if (propRows.length > 0) {
        resolvedPropertyName = propRows[0].name;
      }
    }

    const inserted = await query(
      `INSERT INTO tenants (
        name, company, email, phone, property_id, property_name, suite_number,
        monthly_rent, cam_monthly, security_deposit, lease_start, lease_end,
        next_rent_increase_date, rent_increase_pct, coi_expiration_date, coi_insurer,
        move_in_date, lease_status, qbo_customer_id, status
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12,
        $13, $14, $15, $16,
        $17, $18, $19, $20
      )
      RETURNING *`,
      [
        String(name).trim(),
        String(company || '').trim() || null,
        String(email || '').trim() || null,
        String(phone || '').trim() || null,
        parsedPropertyId,
        resolvedPropertyName || null,
        String(suite_number || '').trim() || null,
        Number(monthly_rent) || 0,
        Number(cam_monthly) || 0,
        Number(security_deposit) || 0,
        lease_start || null,
        lease_end || null,
        next_rent_increase_date || null,
        Number(rent_increase_pct) || 0,
        coi_expiration_date || null,
        String(coi_insurer || '').trim() || null,
        move_in_date || lease_start || null,
        lease_status || 'ACTIVE',
        String(qbo_customer_id || '').trim() || null,
        status || 'ACTIVE',
      ]
    );

    // If linked to a specific suite/unit, mark it OCCUPIED and sync property occupancy stats
    if (parsedUnitId) {
      await query(
        `UPDATE units SET status = 'OCCUPIED' WHERE id = $1`,
        [parsedUnitId]
      );
      if (parsedPropertyId) {
        await syncPropertyStats(parsedPropertyId);
      }
    } else if (parsedPropertyId && suite_number) {
      const matched = await query(
        `UPDATE units
         SET status = 'OCCUPIED'
         WHERE property_id = $1 AND LOWER(unit_number) = LOWER($2)
         RETURNING id`,
        [parsedPropertyId, String(suite_number).trim()]
      );
      if (matched.length > 0) {
        await syncPropertyStats(parsedPropertyId);
      }
    }

    return NextResponse.json({ success: true, tenant: inserted[0] });
  } catch (error: unknown) {
    console.error('Create tenant error:', error);
    const msg = error instanceof Error ? error.message : 'Database error';
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const {
      id,
      name,
      company = '',
      email = '',
      phone = '',
      property_id = null,
      property_name = '',
      suite_number = '',
      monthly_rent = 0,
      cam_monthly = 0,
      security_deposit = 0,
      lease_start = null,
      lease_end = null,
      next_rent_increase_date = null,
      rent_increase_pct = 3.0,
      coi_expiration_date = null,
      coi_insurer = '',
      move_in_date = null,
      lease_status = 'ACTIVE',
      qbo_customer_id = '',
      status = 'ACTIVE',
    } = body;

    if (!id) {
      return NextResponse.json({ success: false, message: 'Tenant ID is required' }, { status: 400 });
    }
    if (!name || !String(name).trim()) {
      return NextResponse.json({ success: false, message: 'Tenant name is required' }, { status: 400 });
    }

    const parsedPropertyId = property_id ? Number(property_id) : null;
    let resolvedPropertyName = String(property_name || '').trim();
    if (parsedPropertyId && !resolvedPropertyName) {
      const propRows = await query(`SELECT name FROM properties WHERE id = $1`, [parsedPropertyId]);
      if (propRows.length > 0) {
        resolvedPropertyName = propRows[0].name;
      }
    }

    const updated = await query(
      `UPDATE tenants
       SET name = $1,
           company = $2,
           email = $3,
           phone = $4,
           property_id = $5,
           property_name = $6,
           suite_number = $7,
           monthly_rent = $8,
           cam_monthly = $9,
           security_deposit = $10,
           lease_start = $11,
           lease_end = $12,
           next_rent_increase_date = $13,
           rent_increase_pct = $14,
           coi_expiration_date = $15,
           coi_insurer = $16,
           move_in_date = $17,
           lease_status = $18,
           qbo_customer_id = $19,
           status = $20
       WHERE id = $21
       RETURNING *`,
      [
        String(name).trim(),
        String(company || '').trim() || null,
        String(email || '').trim() || null,
        String(phone || '').trim() || null,
        parsedPropertyId,
        resolvedPropertyName || null,
        String(suite_number || '').trim() || null,
        Number(monthly_rent) || 0,
        Number(cam_monthly) || 0,
        Number(security_deposit) || 0,
        lease_start || null,
        lease_end || null,
        next_rent_increase_date || null,
        Number(rent_increase_pct) || 0,
        coi_expiration_date || null,
        String(coi_insurer || '').trim() || null,
        move_in_date || lease_start || null,
        lease_status || 'ACTIVE',
        String(qbo_customer_id || '').trim() || null,
        status || 'ACTIVE',
        Number(id),
      ]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, tenant: updated[0] });
  } catch (error: unknown) {
    console.error('Update tenant error:', error);
    const msg = error instanceof Error ? error.message : 'Database error';
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, message: 'Tenant ID is required' }, { status: 400 });
    }
    const deleted = await query(`DELETE FROM tenants WHERE id = $1 RETURNING *`, [Number(id)]);
    if (deleted.length === 0) {
      return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, deleted: deleted[0] });
  } catch (error: unknown) {
    console.error('Delete tenant error:', error);
    const msg = error instanceof Error ? error.message : 'Database error';
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
