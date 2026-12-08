import { getDbPool } from './db';
import { OFFICIAL_QBO_ACCOUNT_MAPPINGS } from './qboData';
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

  // Users are managed strictly in the PostgreSQL database (never overwritten by seed)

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

    console.log('QBO Account Mappings initialized successfully!');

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
