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

interface SuiteAssignmentInput {
  property_id?: number | null;
  property_name?: string;
  unit_id?: number | null;
  suite_number?: string;
}

async function ensureTenantSchema() {
  await query(`ALTER TABLE tenants ALTER COLUMN qbo_customer_id DROP NOT NULL`);
  await query(`ALTER TABLE tenants ADD COLUMN IF NOT EXISTS suite_assignments JSONB DEFAULT '[]'::jsonb`);
}

async function normalizeAssignments(
  rawAssignments: unknown,
  fallback: SuiteAssignmentInput
): Promise<Array<{ property_id: number | null; property_name: string; unit_id: number | null; suite_number: string }>> {
  const list: SuiteAssignmentInput[] = Array.isArray(rawAssignments) && rawAssignments.length > 0
    ? rawAssignments
    : [fallback];

  const propIdsToResolve = Array.from(
    new Set(list.map((a) => (a.property_id ? Number(a.property_id) : null)).filter((id): id is number => Boolean(id)))
  );
  const propNameMap = new Map<number, string>();
  if (propIdsToResolve.length > 0) {
    const props = await query(`SELECT id, name FROM properties WHERE id = ANY($1::int[])`, [propIdsToResolve]);
    for (const p of props) {
      propNameMap.set(Number(p.id), String(p.name));
    }
  }

  return list
    .map((item) => {
      const pid = item.property_id ? Number(item.property_id) : null;
      const uid = item.unit_id ? Number(item.unit_id) : null;
      const pName = String(item.property_name || (pid ? propNameMap.get(pid) || '' : '')).trim();
      const sNum = String(item.suite_number || '').trim();
      return {
        property_id: pid,
        property_name: pName,
        unit_id: uid,
        suite_number: sNum,
      };
    })
    .filter((item) => item.property_id !== null || item.property_name !== '' || item.suite_number !== '');
}

async function markAssignedUnitsOccupied(
  assignments: Array<{ property_id: number | null; unit_id: number | null; suite_number: string }>
) {
  const affectedPropIds = new Set<number>();
  for (const a of assignments) {
    if (a.unit_id) {
      await query(`UPDATE units SET status = 'OCCUPIED' WHERE id = $1`, [a.unit_id]);
      if (a.property_id) affectedPropIds.add(a.property_id);
    } else if (a.property_id && a.suite_number) {
      const matched = await query(
        `UPDATE units
         SET status = 'OCCUPIED'
         WHERE property_id = $1 AND LOWER(unit_number) = LOWER($2)
         RETURNING id`,
        [a.property_id, a.suite_number]
      );
      if (matched.length > 0) affectedPropIds.add(a.property_id);
    }
  }
  for (const pid of affectedPropIds) {
    await syncPropertyStats(pid);
  }
}

export async function GET() {
  try {
    await ensureTenantSchema();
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
    await ensureTenantSchema();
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
      suite_assignments = [],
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

    const assignments = await normalizeAssignments(suite_assignments, {
      property_id,
      property_name,
      unit_id,
      suite_number,
    });

    const primaryPropertyId = assignments[0]?.property_id ?? (property_id ? Number(property_id) : null);
    const uniquePropNames = Array.from(
      new Set(assignments.map((a) => a.property_name).filter(Boolean))
    );
    const resolvedPropertyName =
      uniquePropNames.join(' · ') || String(property_name || '').trim() || null;
    const resolvedSuiteNumbers =
      assignments.map((a) => a.suite_number).filter(Boolean).join(', ') ||
      String(suite_number || '').trim() ||
      null;

    const inserted = await query(
      `INSERT INTO tenants (
        name, company, email, phone, property_id, property_name, suite_number, suite_assignments,
        monthly_rent, cam_monthly, security_deposit, lease_start, lease_end,
        next_rent_increase_date, rent_increase_pct, coi_expiration_date, coi_insurer,
        move_in_date, lease_status, qbo_customer_id, status
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8::jsonb,
        $9, $10, $11, $12, $13,
        $14, $15, $16, $17,
        $18, $19, $20, $21
      )
      RETURNING *`,
      [
        String(name).trim(),
        String(company || '').trim() || null,
        String(email || '').trim() || null,
        String(phone || '').trim() || null,
        primaryPropertyId,
        resolvedPropertyName,
        resolvedSuiteNumbers,
        JSON.stringify(assignments),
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

    await markAssignedUnitsOccupied(assignments);

    return NextResponse.json({ success: true, tenant: inserted[0] });
  } catch (error: unknown) {
    console.error('Create tenant error:', error);
    const msg = error instanceof Error ? error.message : 'Database error';
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    await ensureTenantSchema();
    const body = await req.json();
    const {
      id,
      name,
      company = '',
      email = '',
      phone = '',
      property_id = null,
      property_name = '',
      unit_id = null,
      suite_number = '',
      suite_assignments = [],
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

    const assignments = await normalizeAssignments(suite_assignments, {
      property_id,
      property_name,
      unit_id,
      suite_number,
    });

    const primaryPropertyId = assignments[0]?.property_id ?? (property_id ? Number(property_id) : null);
    const uniquePropNames = Array.from(
      new Set(assignments.map((a) => a.property_name).filter(Boolean))
    );
    const resolvedPropertyName =
      uniquePropNames.join(' · ') || String(property_name || '').trim() || null;
    const resolvedSuiteNumbers =
      assignments.map((a) => a.suite_number).filter(Boolean).join(', ') ||
      String(suite_number || '').trim() ||
      null;

    const updated = await query(
      `UPDATE tenants
       SET name = $1,
           company = $2,
           email = $3,
           phone = $4,
           property_id = $5,
           property_name = $6,
           suite_number = $7,
           suite_assignments = $8::jsonb,
           monthly_rent = $9,
           cam_monthly = $10,
           security_deposit = $11,
           lease_start = $12,
           lease_end = $13,
           next_rent_increase_date = $14,
           rent_increase_pct = $15,
           coi_expiration_date = $16,
           coi_insurer = $17,
           move_in_date = $18,
           lease_status = $19,
           qbo_customer_id = $20,
           status = $21
       WHERE id = $22
       RETURNING *`,
      [
        String(name).trim(),
        String(company || '').trim() || null,
        String(email || '').trim() || null,
        String(phone || '').trim() || null,
        primaryPropertyId,
        resolvedPropertyName,
        resolvedSuiteNumbers,
        JSON.stringify(assignments),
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

    await markAssignedUnitsOccupied(assignments);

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
