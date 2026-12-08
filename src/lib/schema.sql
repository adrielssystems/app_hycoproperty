-- Initial Database Schema for HYCO Property Management

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(50) DEFAULT 'ADMIN', -- 'SUPER_ADMIN' (Developer), 'ADMIN' (Humberto Yanes), 'PROPERTY_MANAGER', 'FINANCE', 'INTERNAL_MAINTENANCE', 'SUBCONTRACTOR'
  allowed_sections TEXT DEFAULT 'overview,properties,tenants,billing,maintenance',
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS properties (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  legal_name VARCHAR(255),
  type VARCHAR(50) NOT NULL, -- 'Commercial', 'Industrial', 'Residential'
  address VARCHAR(255) NOT NULL,
  total_units INT DEFAULT 0,
  available_units INT DEFAULT 0,
  occupancy_rate NUMERIC(5, 2) DEFAULT 0.0,
  property_insurance_expiration DATE,
  property_insurer VARCHAR(150),
  property_policy_number VARCHAR(100),
  qbo_customer_id VARCHAR(100),
  qbo_class_id VARCHAR(100),
  image_url TEXT,
  video_url TEXT,
  media_gallery JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS units (
  id SERIAL PRIMARY KEY,
  property_id INT REFERENCES properties(id) ON DELETE CASCADE,
  unit_number VARCHAR(50) NOT NULL,
  unit_type VARCHAR(50) NOT NULL,
  area_sqft NUMERIC(8, 2) NOT NULL,
  rent_price NUMERIC(10, 2) NOT NULL,
  status VARCHAR(50) DEFAULT 'AVAILABLE', -- 'AVAILABLE', 'OCCUPIED', 'UNDER_OFFER', 'MAINTENANCE'
  floor INT DEFAULT 1,
  qbo_subcustomer_id VARCHAR(100),
  image_url TEXT,
  video_url TEXT,
  media_gallery JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  invoice_number VARCHAR(50) UNIQUE NOT NULL,
  qbo_invoice_id VARCHAR(100),
  qbo_sync_token VARCHAR(50),
  qbo_customer_id VARCHAR(100),
  qbo_payment_id VARCHAR(100),
  tenant_name VARCHAR(150) NOT NULL,
  suite_reference VARCHAR(50) NOT NULL,
  base_rent NUMERIC(10, 2) DEFAULT 0,
  cam_amount NUMERIC(10, 2) DEFAULT 0,
  other_income NUMERIC(10, 2) DEFAULT 0,
  amount NUMERIC(10, 2) NOT NULL,
  due_date DATE NOT NULL,
  status VARCHAR(50) DEFAULT 'PENDING', -- 'PAID', 'PENDING', 'OVERDUE', 'VOIDED'
  notes TEXT,
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS maintenance_tickets (
  id SERIAL PRIMARY KEY,
  ticket_code VARCHAR(50) UNIQUE NOT NULL,
  property_name VARCHAR(150) NOT NULL,
  suite_number VARCHAR(50) NOT NULL,
  tenant_name VARCHAR(150) NOT NULL,
  category VARCHAR(50) NOT NULL, -- 'Plomería', 'Electricidad', 'HVAC / Clima', 'Áreas Comunes'
  priority VARCHAR(50) DEFAULT 'MEDIUM', -- 'LOW', 'MEDIUM', 'HIGH', 'URGENT'
  status VARCHAR(50) DEFAULT 'RECEIVED', -- 'RECEIVED', 'IN_REVIEW', 'ASSIGNED', 'RESOLVED'
  assigned_technician VARCHAR(150),
  description TEXT NOT NULL,
  due_date DATE,
  estimated_cost NUMERIC(10, 2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Tenants & Leases (Commercial & Residential Lease Records, COI, Rent Increases & Security Deposits)
CREATE TABLE IF NOT EXISTS tenants (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  company VARCHAR(150),
  email VARCHAR(150),
  phone VARCHAR(50),
  property_id INT REFERENCES properties(id) ON DELETE SET NULL,
  property_name VARCHAR(150),
  suite_number VARCHAR(50),
  monthly_rent NUMERIC(10, 2) DEFAULT 0,
  cam_monthly NUMERIC(10, 2) DEFAULT 0,
  security_deposit NUMERIC(10, 2) DEFAULT 0,
  lease_start DATE,
  lease_end DATE,
  next_rent_increase_date DATE,
  rent_increase_pct NUMERIC(5, 2) DEFAULT 3.0,
  coi_expiration_date DATE,
  coi_insurer VARCHAR(150),
  move_in_date DATE,
  move_out_date DATE,
  lease_status VARCHAR(50) DEFAULT 'ACTIVE', -- 'ACTIVE', 'PENDING_SIGNATURE', 'EXPIRING', 'EXPIRED'
  qbo_customer_id VARCHAR(100),
  status VARCHAR(50) DEFAULT 'ACTIVE',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- City Violations & Compliance Deadlines
CREATE TABLE IF NOT EXISTS compliance_items (
  id SERIAL PRIMARY KEY,
  property_id INT REFERENCES properties(id) ON DELETE CASCADE,
  item_type VARCHAR(50) DEFAULT 'CITY_VIOLATION', -- 'CITY_VIOLATION', 'COMPLIANCE_DEADLINE', 'INSPECTION'
  title VARCHAR(200) NOT NULL,
  authority VARCHAR(150),
  due_date DATE NOT NULL,
  fine_amount NUMERIC(10, 2) DEFAULT 0,
  status VARCHAR(50) DEFAULT 'OPEN', -- 'OPEN', 'IN_PROGRESS', 'RESOLVED'
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Leasing & Availability Commercial Pipeline
CREATE TABLE IF NOT EXISTS leasing_pipeline (
  id SERIAL PRIMARY KEY,
  property_id INT REFERENCES properties(id) ON DELETE CASCADE,
  unit_id INT REFERENCES units(id) ON DELETE SET NULL,
  prospect_name VARCHAR(150) NOT NULL,
  company_name VARCHAR(150),
  email VARCHAR(150),
  phone VARCHAR(50),
  stage VARCHAR(50) DEFAULT 'PROSPECT', -- 'PROSPECT', 'PROPOSAL_SENT', 'PENDING_SIGNATURE', 'UPCOMING_OCCUPANCY'
  proposed_rent NUMERIC(10, 2) DEFAULT 0,
  target_move_in DATE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- QuickBooks Online (QBO) Chart of Accounts & CAM Recovery Rules Mapping
CREATE TABLE IF NOT EXISTS qbo_account_mappings (
  id SERIAL PRIMARY KEY,
  qbo_account_id VARCHAR(100),
  qbo_account_name VARCHAR(150) UNIQUE NOT NULL,
  platform_category VARCHAR(100) NOT NULL,
  default_recovery VARCHAR(50) NOT NULL, -- 'Recoverable', 'Lease-Specific', 'Non-Recoverable'
  account_type VARCHAR(50) DEFAULT 'Expense',
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Property Level Expenses (Synchronized from QBO Bills, Cards, and General Ledger)
CREATE TABLE IF NOT EXISTS property_expenses (
  id SERIAL PRIMARY KEY,
  property_id INT REFERENCES properties(id) ON DELETE CASCADE,
  account_mapping_id INT REFERENCES qbo_account_mappings(id) ON DELETE SET NULL,
  qbo_expense_id VARCHAR(100),
  vendor_name VARCHAR(150) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  expense_date DATE NOT NULL,
  fiscal_year INT NOT NULL,
  payment_method VARCHAR(50) DEFAULT 'ACH',
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Lease-Level CAM Overrides (Lease provisions override account-level defaults)
CREATE TABLE IF NOT EXISTS lease_cam_overrides (
  id SERIAL PRIMARY KEY,
  unit_id INT REFERENCES units(id) ON DELETE CASCADE,
  account_mapping_id INT REFERENCES qbo_account_mappings(id) ON DELETE CASCADE,
  override_status VARCHAR(50) NOT NULL, -- 'Included', 'Excluded'
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(unit_id, account_mapping_id)
);

-- Settings & Integrations Table (QuickBooks Online OAuth 2.0 & Service Mappings)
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

-- Per-Property Hikvision DVR / NVR Credentials (AES-256-GCM Encrypted, SUPER_ADMIN only)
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

-- Lease Templates (Commercial & Residential)
CREATE TABLE IF NOT EXISTS lease_templates (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  lease_type VARCHAR(50) NOT NULL DEFAULT 'Commercial', -- 'Commercial' | 'Residential'
  content_template TEXT NOT NULL,
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Native E-Signature Lease Agreements & Auto-Population Link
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
  status VARCHAR(50) NOT NULL DEFAULT 'SENT', -- 'DRAFT' | 'SENT' | 'SIGNED' | 'VOIDED'
  signature_data TEXT,
  signer_name VARCHAR(150),
  signer_ip VARCHAR(100),
  signer_user_agent TEXT,
  signed_at TIMESTAMP WITH TIME ZONE,
  tenant_id INT REFERENCES tenants(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);



