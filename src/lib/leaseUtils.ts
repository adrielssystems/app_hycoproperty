import { NextRequest } from 'next/server';
import { getDbPool } from '@/lib/db';
import { isSessionValid, SessionUser } from '@/lib/auth';
export { renderLeaseTemplate, type LeaseTemplateVariables } from '@/lib/leaseTemplateRenderer';

export const DEFAULT_COMMERCIAL_TEMPLATE = `COMMERCIAL LEASE AGREEMENT (NNN / CAM)

This Commercial Lease Agreement ("Agreement") is entered into by and between HYCO Property Management ("Landlord") and {{company_name}} / {{tenant_name}} ("Tenant").

1. PREMISES
Landlord leases to Tenant the commercial premises located at:
Property: {{property_name}}
Address: {{property_address}}
Suite / Unit: {{suite_number}}

2. TERM
The Lease Term shall commence on {{lease_start}} and expire on {{lease_end}}.

3. BASE RENT, CAM & SECURITY DEPOSIT
- Monthly Base Rent: \${{monthly_rent}} USD
- Monthly Estimated CAM Recovery: \${{cam_monthly}} USD
- Total Monthly Obligation: \${{total_monthly}} USD (due on the 1st of each month)
- Security Deposit: \${{security_deposit}} USD

4. ANNUAL RENT ESCALATION
Base Rent shall increase annually by {{rent_increase_pct}}%, with the next scheduled escalation effective {{next_rent_increase_date}}.

5. MAINTENANCE & COMPLIANCE
Tenant shall maintain the interior of the Suite in good order and maintain active Commercial General Liability insurance (COI) naming Landlord as Additional Insured.

6. ELECTRONIC SIGNATURE
By signing below electronically, Tenant agrees that this electronic signature carries full legal force and effect under the U.S. ESIGN Act and Indiana UETA.`;

export const DEFAULT_RESIDENTIAL_TEMPLATE = `RESIDENTIAL LEASE AGREEMENT

This Residential Lease Agreement ("Agreement") is made between HYCO Property Management ("Landlord") and {{tenant_name}} ("Resident").

1. PREMISES
Landlord leases to Resident the residential unit located at:
Property: {{property_name}}
Address: {{property_address}}
Unit / Suite: {{suite_number}}

2. LEASE TERM
The term of this Lease begins on {{lease_start}} and ends on {{lease_end}}.

3. MONTHLY RENT & SECURITY DEPOSIT
- Monthly Rent: \${{monthly_rent}} USD (due on the 1st of each month)
- Security Deposit: \${{security_deposit}} USD

4. ANNUAL RENEWAL & ESCALATION
Upon renewal, monthly rent is subject to an annual adjustment of {{rent_increase_pct}}% effective {{next_rent_increase_date}}.

5. RULES & OCCUPANCY
The Premises shall be used solely for private residential purposes by the named Resident.

6. ELECTRONIC SIGNATURE
By signing below electronically, Resident acknowledges and agrees to all terms under the U.S. ESIGN Act and Indiana UETA.`;

export async function ensureLeaseTables(): Promise<void> {
  const pool = getDbPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS lease_templates (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      lease_type VARCHAR(50) NOT NULL DEFAULT 'Commercial',
      content_template TEXT NOT NULL,
      is_default BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS lease_agreements (
      id SERIAL PRIMARY KEY,
      signing_token VARCHAR(128) UNIQUE NOT NULL,
      template_id INT REFERENCES lease_templates(id) ON DELETE SET NULL,
      property_id INT REFERENCES properties(id) ON DELETE SET NULL,
      unit_id INT REFERENCES units(id) ON DELETE SET NULL,
      lease_type VARCHAR(50) NOT NULL DEFAULT 'Commercial',
      tenant_name VARCHAR(150) NOT NULL,
      company_name VARCHAR(150),
      tenant_email VARCHAR(150) NOT NULL,
      tenant_phone VARCHAR(50),
      property_name VARCHAR(150),
      property_address VARCHAR(255),
      suite_number VARCHAR(50),
      monthly_rent NUMERIC(10, 2) NOT NULL DEFAULT 0,
      cam_monthly NUMERIC(10, 2) NOT NULL DEFAULT 0,
      security_deposit NUMERIC(10, 2) NOT NULL DEFAULT 0,
      lease_start DATE NOT NULL,
      lease_end DATE NOT NULL,
      rent_increase_pct NUMERIC(5, 2) NOT NULL DEFAULT 3.0,
      next_rent_increase_date DATE,
      rendered_content TEXT NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'SENT',
      signature_data TEXT,
      signer_name VARCHAR(150),
      signer_ip VARCHAR(100),
      signer_user_agent TEXT,
      signed_at TIMESTAMP WITH TIME ZONE,
      tenant_id INT REFERENCES tenants(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const countRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM lease_templates');
  if ((countRes.rows[0]?.cnt ?? 0) === 0) {
    await pool.query(
      `INSERT INTO lease_templates (name, lease_type, content_template, is_default)
       VALUES ($1, 'Commercial', $2, TRUE), ($3, 'Residential', $4, TRUE)`,
      [
        'HYCO Standard Commercial NNN Lease',
        DEFAULT_COMMERCIAL_TEMPLATE,
        'HYCO Standard Residential Lease',
        DEFAULT_RESIDENTIAL_TEMPLATE,
      ]
    );
  }
}

export function verifyLeaseAdminAccess(req: NextRequest): {
  authorized: boolean;
  user?: SessionUser;
  error?: string;
  status?: number;
} {
  const cookieRaw = req.cookies.get('hyco_session')?.value;
  if (!cookieRaw) {
    return { authorized: false, error: 'Authentication required', status: 401 };
  }

  try {
    const parsed = JSON.parse(cookieRaw) as SessionUser;
    if (!isSessionValid(parsed)) {
      return { authorized: false, error: 'Session expired or invalid', status: 401 };
    }
    const allowedRoles = ['SUPER_ADMIN', 'ADMIN', 'PROPERTY_MANAGER', 'FINANCE'];
    if (!allowedRoles.includes(parsed.role)) {
      return { authorized: false, error: 'Insufficient permissions', status: 403 };
    }
    return { authorized: true, user: parsed };
  } catch {
    return { authorized: false, error: 'Invalid session cookie', status: 401 };
  }
}
