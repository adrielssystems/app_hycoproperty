import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';
import { ensureLeaseTables, verifyLeaseAdminAccess } from '@/lib/leaseUtils';

export async function GET(req: NextRequest) {
  const auth = verifyLeaseAdminAccess(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 });
  }

  try {
    await ensureLeaseTables();
    const pool = getDbPool();
    const res = await pool.query(
      `SELECT id, name, lease_type, content_template, is_default, created_at, updated_at
       FROM lease_templates
       ORDER BY lease_type ASC, id ASC`
    );
    return NextResponse.json({ success: true, templates: res.rows });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to load templates';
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
    const name = String(body.name || '').trim();
    const leaseType = body.lease_type === 'Residential' ? 'Residential' : 'Commercial';
    const contentTemplate = String(body.content_template || '').trim();
    const templateId = body.id ? Number(body.id) : null;

    if (!name || !contentTemplate) {
      return NextResponse.json(
        { success: false, error: 'Template name and content are required.' },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    if (templateId) {
      const updated = await pool.query(
        `UPDATE lease_templates
         SET name = $1, lease_type = $2, content_template = $3, updated_at = CURRENT_TIMESTAMP
         WHERE id = $4
         RETURNING *`,
        [name, leaseType, contentTemplate, templateId]
      );
      return NextResponse.json({ success: true, template: updated.rows[0] });
    }

    const inserted = await pool.query(
      `INSERT INTO lease_templates (name, lease_type, content_template, is_default)
       VALUES ($1, $2, $3, FALSE)
       RETURNING *`,
      [name, leaseType, contentTemplate]
    );
    return NextResponse.json({ success: true, template: inserted.rows[0] }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to save template';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
