import { getDbPool } from './db';
import { hashPassword } from './auth';
import { OFFICIAL_QBO_ACCOUNT_MAPPINGS, SAMPLE_INDIANAPOLIS_EXPENSES } from './qboData';
import fs from 'fs';
import path from 'path';

export async function initAndSeedDatabase() {
  const pool = getDbPool();
  const schemaPath = path.join(process.cwd(), 'src', 'lib', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  // Execute schema
  await pool.query(schemaSql);

  // Ensure allowed_sections column exists for RBAC
  try {
    await pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS allowed_sections TEXT DEFAULT 'overview,properties,tenants,billing,maintenance';
      ALTER TABLE properties ADD COLUMN IF NOT EXISTS legal_name VARCHAR(255);
      ALTER TABLE properties ADD COLUMN IF NOT EXISTS property_insurance_expiration DATE;
      ALTER TABLE properties ADD COLUMN IF NOT EXISTS property_insurer VARCHAR(150);
      ALTER TABLE properties ADD COLUMN IF NOT EXISTS property_policy_number VARCHAR(100);
      ALTER TABLE properties ADD COLUMN IF NOT EXISTS qbo_customer_id VARCHAR(100);
      ALTER TABLE properties ADD COLUMN IF NOT EXISTS qbo_class_id VARCHAR(100);
      ALTER TABLE units ADD COLUMN IF NOT EXISTS qbo_subcustomer_id VARCHAR(100);
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS qbo_sync_token VARCHAR(50);
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS qbo_customer_id VARCHAR(100);
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS qbo_payment_id VARCHAR(100);
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS base_rent NUMERIC(10, 2) DEFAULT 0;
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cam_amount NUMERIC(10, 2) DEFAULT 0;
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS other_income NUMERIC(10, 2) DEFAULT 0;
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS notes TEXT;
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
      ALTER TABLE maintenance_tickets ADD COLUMN IF NOT EXISTS due_date DATE;
      ALTER TABLE maintenance_tickets ADD COLUMN IF NOT EXISTS estimated_cost NUMERIC(10, 2) DEFAULT 0;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS property_id INT REFERENCES properties(id) ON DELETE SET NULL;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS cam_monthly NUMERIC(10, 2) DEFAULT 0;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(10, 2) DEFAULT 0;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS next_rent_increase_date DATE;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS rent_increase_pct NUMERIC(5, 2) DEFAULT 3.0;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS coi_expiration_date DATE;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS coi_insurer VARCHAR(150);
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS move_in_date DATE;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS move_out_date DATE;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS lease_status VARCHAR(50) DEFAULT 'ACTIVE';
      CREATE TABLE IF NOT EXISTS property_dvr_configs (
        id SERIAL PRIMARY KEY,
        property_id INT UNIQUE REFERENCES properties(id) ON DELETE CASCADE,
        host VARCHAR(255) NOT NULL,
        port VARCHAR(10) DEFAULT '80',
        username VARCHAR(100) NOT NULL,
        password_encrypted TEXT NOT NULL,
        device_model VARCHAR(100),
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } catch (colErr) {
    console.warn('Column check warning:', colErr);
  }

  // Check if initial users exist
  const existingUsers = await pool.query('SELECT COUNT(*) FROM users');
  const userCount = parseInt(existingUsers.rows[0].count);

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@hycoproperty.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  const superAdminEmail = (process.env.SUPERADMIN_EMAIL || 'rhectoroc@gmail.com').trim().toLowerCase();
  const superAdminPassword = process.env.SUPERADMIN_PASSWORD;

  if (userCount === 0) {
    // Insert initial users only if secure passwords are provided via environment variables
    if (superAdminPassword) {
      await pool.query(
        `INSERT INTO users (name, email, password_hash, role, avatar_url, allowed_sections)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) DO NOTHING`,
        [
          'Héctor O. - Super Administrador',
          superAdminEmail,
          hashPassword(superAdminPassword),
          'SUPER_ADMIN',
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
          'overview,properties,tenants,billing,maintenance,settings',
        ]
      );
    }

    if (adminPassword) {
      await pool.query(
        `INSERT INTO users (name, email, password_hash, role, avatar_url, allowed_sections)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) DO NOTHING`,
        [
          'Adriel H. - Director de Operaciones',
          adminEmail,
          hashPassword(adminPassword),
          'ADMIN',
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
          'overview,properties,tenants,billing,maintenance,settings',
        ]
      );
    }

    // Insert sample properties for Indianapolis Portfolio
    await pool.query(`
      INSERT INTO properties (name, type, address, total_units, available_units, occupancy_rate, image_url)
      VALUES 
      ('7898 Zionsville Rd Commercial Center', 'Commercial', '7898 Zionsville Rd, Indianapolis, IN 46268', 36, 3, 91.67, 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80'),
      ('Park 100 Industrial Center', 'Industrial', '5420 W 84th St (Park 100), Indianapolis, IN 46268', 24, 2, 91.67, 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80'),
      ('Morris Street Flex & Service Hub', 'Industrial', '2400 W Morris St, Indianapolis, IN 46221', 16, 2, 87.50, 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80'),
      ('Meridian North Executive Suites', 'Commercial', '9245 N Meridian St, Indianapolis, IN 46260', 28, 1, 96.43, 'https://images.unsplash.com/photo-1577495508048-b635879837f1?auto=format&fit=crop&w=800&q=80')
    `);

    // Insert sample units
    await pool.query(`
      INSERT INTO units (property_id, unit_number, unit_type, area_sqft, rent_price, status, floor)
      VALUES
      (1, 'Suite 200', 'Corporate Office', 2400, 3600.00, 'OCCUPIED', 2),
      (1, 'Suite 104', 'Flex Space / Retail', 1250, 2100.00, 'AVAILABLE', 1),
      (2, 'Warehouse Bay 4-A', 'Industrial Warehouse / Dock', 6800, 8500.00, 'OCCUPIED', 1),
      (4, 'Suite 310', 'Medical / Professional Studio', 1100, 2850.00, 'OCCUPIED', 3),
      (3, 'Flex Bay 12-B', 'Drive-In Flex / Warehouse', 3200, 4400.00, 'AVAILABLE', 1)
    `);

    // Insert sample invoices
    await pool.query(`
      INSERT INTO invoices (invoice_number, qbo_invoice_id, tenant_name, suite_reference, amount, due_date, status, paid_at)
      VALUES
      ('INV-2027-0891', 'REC-10492', 'Circle City Tech Labs', 'Suite 200 (Zionsville Rd)', 3600.00, CURRENT_DATE - INTERVAL '3 days', 'PAID', CURRENT_TIMESTAMP - INTERVAL '2 days'),
      ('INV-2027-0892', 'REC-10493', 'Midwest Logistics Partners', 'Warehouse Bay 4-A (Park 100)', 8500.00, CURRENT_DATE + INTERVAL '5 days', 'PENDING', NULL),
      ('INV-2027-0893', 'REC-10494', 'Hoosier Supply Chain Corp', 'Flex Bay 12-B (Morris St)', 4400.00, CURRENT_DATE - INTERVAL '1 day', 'PAID', CURRENT_TIMESTAMP - INTERVAL '1 day'),
      ('INV-2027-0894', 'REC-10495', 'Meridian Wellness Center', 'Suite 310 (Meridian North)', 2850.00, CURRENT_DATE - INTERVAL '10 days', 'OVERDUE', NULL)
    `);

    // Insert sample tickets
    await pool.query(`
      INSERT INTO maintenance_tickets (ticket_code, property_name, suite_number, tenant_name, category, priority, status, assigned_technician, description)
      VALUES
      ('TCK-1042', '7898 Zionsville Rd Commercial Center', 'Suite 200', 'Circle City Tech Labs', 'Electrical', 'LOW', 'IN_REVIEW', 'Carlos Ramírez (VoltCare Indy)', 'Conference room LED dimmer panel programming and circuit check.'),
      ('TCK-1043', 'Park 100 Industrial Center', 'Warehouse Bay 4-A', 'Midwest Logistics Partners', 'HVAC / Climate', 'HIGH', 'ASSIGNED', 'David Sun (Indy Air Solutions)', 'Overhead warehouse heating unit filter replacement and airflow calibration.'),
      ('TCK-1044', 'Morris Street Flex & Service Hub', 'Common Loading Bay', 'Building Administration', 'Plumbing', 'MEDIUM', 'RECEIVED', NULL, 'Exterior grease trap inspection and routine backflow certification.'),
      ('TCK-1045', 'Meridian North Executive Suites', 'Suite 310', 'Meridian Wellness Center', 'Access Control', 'LOW', 'RESOLVED', 'Mario Gómez (SafeKey Systems)', 'Keycard sensor battery swap and tenant directory update.')
    `);

    console.log('HYCO Database seeded successfully with Indianapolis portfolio!');
  } else {
    // Check if existing records have legacy addresses and update them
    try {
      const checkLegacy = await pool.query(
        "SELECT id FROM properties WHERE address LIKE '%FL%' OR name LIKE '%Tower Plaza%' LIMIT 1"
      );
      if (checkLegacy.rows.length > 0) {
        await pool.query(`
          UPDATE properties SET 
            name = '7898 Zionsville Rd Commercial Center',
            type = 'Commercial',
            address = '7898 Zionsville Rd, Indianapolis, IN 46268',
            total_units = 36,
            available_units = 3,
            occupancy_rate = 91.67
          WHERE id = 1;

          UPDATE properties SET 
            name = 'Park 100 Industrial Center',
            type = 'Industrial',
            address = '5420 W 84th St (Park 100), Indianapolis, IN 46268',
            total_units = 24,
            available_units = 2,
            occupancy_rate = 91.67
          WHERE id = 2;

          UPDATE properties SET 
            name = 'Morris Street Flex & Service Hub',
            type = 'Industrial',
            address = '2400 W Morris St, Indianapolis, IN 46221',
            total_units = 16,
            available_units = 2,
            occupancy_rate = 87.50
          WHERE id = 3;

          UPDATE properties SET 
            name = 'Meridian North Executive Suites',
            type = 'Commercial',
            address = '9245 N Meridian St, Indianapolis, IN 46260',
            total_units = 28,
            available_units = 1,
            occupancy_rate = 96.43
          WHERE id = 4;

          UPDATE units SET unit_number = 'Suite 200', unit_type = 'Corporate Office', area_sqft = 2400, rent_price = 3600.00 WHERE id = 1;
          UPDATE units SET unit_number = 'Suite 104', unit_type = 'Flex Space / Retail', area_sqft = 1250, rent_price = 2100.00 WHERE id = 2;
          UPDATE units SET unit_number = 'Warehouse Bay 4-A', unit_type = 'Industrial Warehouse / Dock', area_sqft = 6800, rent_price = 8500.00 WHERE id = 3;
          UPDATE units SET unit_number = 'Suite 310', unit_type = 'Medical / Professional Studio', area_sqft = 1100, rent_price = 2850.00 WHERE id = 4;
          UPDATE units SET unit_number = 'Flex Bay 12-B', unit_type = 'Drive-In Flex / Warehouse', area_sqft = 3200, rent_price = 4400.00 WHERE id = 5;

          UPDATE invoices SET tenant_name = 'Circle City Tech Labs', suite_reference = 'Suite 200 (Zionsville Rd)', amount = 3600.00 WHERE id = 1;
          UPDATE invoices SET tenant_name = 'Midwest Logistics Partners', suite_reference = 'Warehouse Bay 4-A (Park 100)', amount = 8500.00 WHERE id = 2;
          UPDATE invoices SET tenant_name = 'Hoosier Supply Chain Corp', suite_reference = 'Flex Bay 12-B (Morris St)', amount = 4400.00 WHERE id = 3;
          UPDATE invoices SET tenant_name = 'Meridian Wellness Center', suite_reference = 'Suite 310 (Meridian North)', amount = 2850.00 WHERE id = 4;

          UPDATE maintenance_tickets SET property_name = '7898 Zionsville Rd Commercial Center', suite_number = 'Suite 200', tenant_name = 'Circle City Tech Labs', category = 'Electrical', description = 'Conference room LED dimmer panel programming and circuit check.' WHERE id = 1;
          UPDATE maintenance_tickets SET property_name = 'Park 100 Industrial Center', suite_number = 'Warehouse Bay 4-A', tenant_name = 'Midwest Logistics Partners', category = 'HVAC / Climate', description = 'Overhead warehouse heating unit filter replacement and airflow calibration.' WHERE id = 2;
          UPDATE maintenance_tickets SET property_name = 'Morris Street Flex & Service Hub', suite_number = 'Common Loading Bay', tenant_name = 'Building Administration', category = 'Plumbing', description = 'Exterior grease trap inspection and routine backflow certification.' WHERE id = 3;
          UPDATE maintenance_tickets SET property_name = 'Meridian North Executive Suites', suite_number = 'Suite 310', tenant_name = 'Meridian Wellness Center', category = 'Access Control', description = 'Keycard sensor battery swap and tenant directory update.' WHERE id = 4;
        `);
        console.log('HYCO Database successfully updated to Indianapolis portfolio!');
      }
    } catch (migError) {
      console.warn('Migration warning:', migError);
    }
  }

  // Ensure admin accounts are synced if environment variables are configured
  if (adminPassword) {
    try {
      const hashedAdminPass = hashPassword(adminPassword);
      await pool.query(
        `INSERT INTO users (name, email, password_hash, role, avatar_url, allowed_sections)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) 
         DO UPDATE SET 
           password_hash = EXCLUDED.password_hash,
           name = EXCLUDED.name,
           role = EXCLUDED.role,
           allowed_sections = COALESCE(users.allowed_sections, EXCLUDED.allowed_sections);`,
        [
          'Adriel H. - Director de Operaciones',
          adminEmail,
          hashedAdminPass,
          'ADMIN',
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
          'overview,properties,tenants,billing,maintenance,settings',
        ]
      );
    } catch (uErr) {
      console.warn('User admin sync warning:', uErr);
    }
  }

  if (superAdminPassword) {
    try {
      const hashedSuperPass = hashPassword(superAdminPassword);
      await pool.query(
        `INSERT INTO users (name, email, password_hash, role, avatar_url, allowed_sections)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) 
         DO UPDATE SET 
           password_hash = EXCLUDED.password_hash,
           name = EXCLUDED.name,
           role = EXCLUDED.role,
           allowed_sections = COALESCE(users.allowed_sections, EXCLUDED.allowed_sections);`,
        [
          'Héctor O. - Super Administrador',
          superAdminEmail,
          hashedSuperPass,
          'SUPER_ADMIN',
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
          'overview,properties,tenants,billing,maintenance,settings',
        ]
      );
    } catch (sErr) {
      console.warn('User superadmin sync warning:', sErr);
    }
  }

  // ==============================================================================
  //   QBO & CAM Recovery Logic Seeding (Developer Requirements)
  // ==============================================================================
  try {
    // 1. Seed/Update 43 Official QBO Account Mappings
    for (const mapping of OFFICIAL_QBO_ACCOUNT_MAPPINGS) {
      await pool.query(
        `INSERT INTO qbo_account_mappings (qbo_account_name, platform_category, default_recovery, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (qbo_account_name) DO UPDATE SET
           platform_category = EXCLUDED.platform_category,
           default_recovery = EXCLUDED.default_recovery,
           description = EXCLUDED.description;`,
        [mapping.qbo_account_name, mapping.platform_category, mapping.default_recovery, mapping.description]
      );
    }

    // 2. Seed Sample Property Expenses if empty
    const existingExpenses = await pool.query('SELECT COUNT(*) FROM property_expenses');
    if (parseInt(existingExpenses.rows[0].count) === 0) {
      for (const exp of SAMPLE_INDIANAPOLIS_EXPENSES) {
        const mappingRes = await pool.query(
          'SELECT id FROM qbo_account_mappings WHERE qbo_account_name = $1 LIMIT 1',
          [exp.qbo_account_name]
        );
        const mappingId = mappingRes.rows[0]?.id || null;

        await pool.query(
          `INSERT INTO property_expenses (property_id, account_mapping_id, vendor_name, amount, expense_date, fiscal_year, payment_method, description)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [exp.property_id, mappingId, exp.vendor_name, exp.amount, exp.expense_date, exp.fiscal_year, exp.payment_method, exp.description]
        );
      }
    }

    // 3. Seed Sample Lease Overrides (matching PDF specifications)
    const existingOverrides = await pool.query('SELECT COUNT(*) FROM lease_cam_overrides');
    if (parseInt(existingOverrides.rows[0].count) === 0) {
      const roofingRes = await pool.query("SELECT id FROM qbo_account_mappings WHERE qbo_account_name = 'Repair & Maintenance:Roofing' LIMIT 1");
      const legalRes = await pool.query("SELECT id FROM qbo_account_mappings WHERE qbo_account_name = 'Legal & Professional Fees' LIMIT 1");
      const roofingId = roofingRes.rows[0]?.id;
      const legalId = legalRes.rows[0]?.id;

      // Unit 1 (Suite 200 - Tenant A): Roofing (Excluded), Legal & Professional (Excluded)
      if (roofingId) {
        await pool.query(
          `INSERT INTO lease_cam_overrides (unit_id, account_mapping_id, override_status, notes)
           VALUES (1, $1, 'Excluded', 'Lease Clause 14.2: Landlord covers structural roof repairs')
           ON CONFLICT (unit_id, account_mapping_id) DO NOTHING`,
          [roofingId]
        );
      }
      if (legalId) {
        await pool.query(
          `INSERT INTO lease_cam_overrides (unit_id, account_mapping_id, override_status, notes)
           VALUES (1, $1, 'Excluded', 'Lease Clause 14.5: Tenant exempt from owner legal expenses')
           ON CONFLICT (unit_id, account_mapping_id) DO NOTHING`,
          [legalId]
        );
      }

      // Unit 3 (Warehouse Bay 4-A - Tenant B): Roofing (Included), Legal & Professional (Included)
      if (roofingId) {
        await pool.query(
          `INSERT INTO lease_cam_overrides (unit_id, account_mapping_id, override_status, notes)
           VALUES (3, $1, 'Included', 'Industrial NNN Lease: Tenant pays pro-rata roofing maintenance')
           ON CONFLICT (unit_id, account_mapping_id) DO NOTHING`,
          [roofingId]
        );
      }
      if (legalId) {
        await pool.query(
          `INSERT INTO lease_cam_overrides (unit_id, account_mapping_id, override_status, notes)
           VALUES (3, $1, 'Included', 'Industrial NNN Lease: Full operational passthrough')
           ON CONFLICT (unit_id, account_mapping_id) DO NOTHING`,
          [legalId]
        );
      }
    }
    console.log('QBO Account Mappings and CAM Recovery Rules initialized successfully!');

    // Ensure settings_integrations table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS settings_integrations (
        id SERIAL PRIMARY KEY,
        provider VARCHAR(50) UNIQUE NOT NULL DEFAULT 'quickbooks',
        is_connected BOOLEAN DEFAULT FALSE,
        realm_id VARCHAR(100),
        access_token TEXT,
        refresh_token TEXT,
        token_expires_at TIMESTAMP WITH TIME ZONE,
        service_config JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // Ensure default quickbooks row exists
    await pool.query(`
      INSERT INTO settings_integrations (provider, is_connected, service_config)
      VALUES ('quickbooks', FALSE, '{}'::jsonb)
      ON CONFLICT (provider) DO NOTHING;
    `);
  } catch (qboErr) {
    console.warn('QBO and CAM Seeding warning:', qboErr);
  }
}
