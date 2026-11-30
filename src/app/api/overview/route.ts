import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';
import { initAndSeedDatabase } from '@/lib/seed';
import { verifyQuickBooksAccess } from '@/lib/quickbooksUtils';

interface OverviewAlertItem {
  id: string;
  category:
    | 'PAST_DUE_RENT'
    | 'LEASE_EXPIRATION'
    | 'RENT_INCREASE'
    | 'TENANT_COI'
    | 'PROPERTY_INSURANCE'
    | 'CITY_VIOLATION'
    | 'MOVE_IN_OUT'
    | 'PENDING_SIGNATURE';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  subtitle: string;
  propertyName: string;
  dueDate: string;
  daysUntil: number;
  amount?: number;
  targetTab: string;
}

function diffDaysFromToday(dateStr?: string | Date | null): number {
  if (!dateStr) return 999;
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return 999;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  return Math.round((startOfTarget - startOfToday) / (1000 * 60 * 60 * 24));
}

function formatIsoDate(val?: string | Date | null): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().split('T')[0];
  return String(val).split('T')[0].slice(0, 10);
}

function resolveDateRange(
  range: string,
  fromParam?: string | null,
  toParam?: string | null
): { from: string; to: string; label: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  if (range === 'CUSTOM' && fromParam && toParam) {
    return { from: fromParam, to: toParam, label: `${fromParam} → ${toParam}` };
  }
  if (range === 'THIS_MONTH') {
    const start = new Date(year, month, 1).toISOString().split('T')[0];
    const end = new Date(year, month + 1, 0).toISOString().split('T')[0];
    return { from: start, to: end, label: 'This Month' };
  }
  if (range === 'QUARTER') {
    const qStartMonth = Math.floor(month / 3) * 3;
    const start = new Date(year, qStartMonth, 1).toISOString().split('T')[0];
    const end = new Date(year, qStartMonth + 3, 0).toISOString().split('T')[0];
    return { from: start, to: end, label: 'Current Quarter' };
  }
  if (range === 'YTD') {
    const start = `${year}-01-01`;
    const end = now.toISOString().split('T')[0];
    return { from: start, to: end, label: 'Year to Date (YTD)' };
  }
  // ALL_TIME / FULL_YEAR default covers current operational calendar cleanly
  return {
    from: `${year - 1}-01-01`,
    to: `${year + 1}-12-31`,
    label: 'Full Portfolio Cycle',
  };
}

let overviewBootstrapDone = false;

async function ensureOverviewSeedData() {
  if (overviewBootstrapDone) return;
  const pool = getDbPool();

  try {
    await initAndSeedDatabase();

    // Populate realistic default legal_name and property insurance dates if NULL
    await pool.query(`
      UPDATE properties
      SET legal_name = COALESCE(NULLIF(legal_name, ''), CASE
            WHEN id IN (1, 4) THEN 'HYCO Commercial Holdings LLC'
            ELSE 'HYCO Industrial Partners LLC'
          END),
          property_insurer = COALESCE(property_insurer, 'Travelers Commercial Property'),
          property_policy_number = COALESCE(property_policy_number, 'POL-IN-2026-' || id::text),
          property_insurance_expiration = COALESCE(property_insurance_expiration, CURRENT_DATE + ((id * 22) || ' days')::interval)
      WHERE legal_name IS NULL OR property_insurance_expiration IS NULL;
    `);

    // Seed tenants if table is empty
    const tenantCountRes = await pool.query(`SELECT COUNT(*) FROM tenants`);
    if (parseInt(tenantCountRes.rows[0].count, 10) === 0) {
      await pool.query(`
        INSERT INTO tenants
          (name, company, email, phone, property_id, property_name, suite_number, monthly_rent, cam_monthly,
           security_deposit, lease_start, lease_end, next_rent_increase_date, rent_increase_pct,
           coi_expiration_date, coi_insurer, move_in_date, move_out_date, lease_status, qbo_customer_id, status)
        VALUES
          ('Circle City Tech Labs', 'Circle City Tech Labs LLC', 'billing@circlecitytech.io', '+1 (317) 555-0142',
           1, '7898 Zionsville Rd Commercial Center', 'Suite 200', 3280.00, 320.00, 7200.00,
           '2025-01-01', CURRENT_DATE + INTERVAL '48 days', CURRENT_DATE + INTERVAL '28 days', 3.5,
           CURRENT_DATE + INTERVAL '18 days', 'Chubb Business Insurance', '2025-01-01', NULL, 'ACTIVE', 'QBO-CUST-801', 'ACTIVE'),
          ('Midwest Logistics Partners', 'Midwest Logistics Partners Inc', 'ops@midwestlogistics.com', '+1 (317) 555-0189',
           2, 'Park 100 Industrial Center', 'Warehouse Bay 4-A', 7650.00, 850.00, 17000.00,
           '2024-06-01', CURRENT_DATE + INTERVAL '82 days', CURRENT_DATE + INTERVAL '60 days', 3.0,
           CURRENT_DATE + INTERVAL '42 days', 'Liberty Mutual Commercial', '2024-06-01', NULL, 'ACTIVE', 'QBO-CUST-802', 'ACTIVE'),
          ('Hoosier Supply Chain Corp', 'Hoosier Supply Chain Corp', 'admin@hoosiersupply.com', '+1 (317) 555-0231',
           3, 'Morris Street Flex & Service Hub', 'Flex Bay 12-B', 3960.00, 440.00, 8800.00,
           '2025-03-01', CURRENT_DATE + INTERVAL '24 days', CURRENT_DATE + INTERVAL '95 days', 3.0,
           CURRENT_DATE + INTERVAL '75 days', 'The Hartford', '2025-03-01', CURRENT_DATE + INTERVAL '24 days', 'ACTIVE', 'QBO-CUST-803', 'ACTIVE'),
          ('Meridian Wellness Center', 'Dr. Katherine Evans LLC', 'office@meridianwellness.com', '+1 (317) 555-0310',
           4, 'Meridian North Executive Suites', 'Suite 310', 2565.00, 285.00, 5700.00,
           '2024-09-01', CURRENT_DATE + INTERVAL '240 days', CURRENT_DATE + INTERVAL '45 days', 4.0,
           CURRENT_DATE + INTERVAL '12 days', 'State Farm Commercial', '2024-09-01', NULL, 'PENDING_SIGNATURE', 'QBO-CUST-804', 'ACTIVE');
      `);
    } else {
      // Backfill new columns on existing tenant rows if NULL
      await pool.query(`
        UPDATE tenants
        SET property_id = COALESCE(property_id, CASE
              WHEN LOWER(property_name) LIKE '%zionsville%' THEN 1
              WHEN LOWER(property_name) LIKE '%park 100%' THEN 2
              WHEN LOWER(property_name) LIKE '%morris%' THEN 3
              WHEN LOWER(property_name) LIKE '%meridian%' THEN 4
              ELSE 1
            END),
            cam_monthly = COALESCE(NULLIF(cam_monthly, 0), ROUND(monthly_rent * 0.10, 2)),
            security_deposit = COALESCE(NULLIF(security_deposit, 0), monthly_rent * 2),
            next_rent_increase_date = COALESCE(next_rent_increase_date, CURRENT_DATE + ((id * 21) || ' days')::interval),
            coi_expiration_date = COALESCE(coi_expiration_date, CURRENT_DATE + ((id * 16) || ' days')::interval),
            coi_insurer = COALESCE(coi_insurer, 'Liberty Mutual Commercial'),
            lease_status = COALESCE(NULLIF(lease_status, ''), 'ACTIVE')
        WHERE property_id IS NULL OR security_deposit = 0 OR coi_expiration_date IS NULL;
      `);
    }

    // Backfill due_date on existing maintenance tickets if NULL
    await pool.query(`
      UPDATE maintenance_tickets
      SET due_date = COALESCE(due_date, CASE
            WHEN priority IN ('URGENT', 'HIGH') THEN CURRENT_DATE - INTERVAL '2 days'
            ELSE CURRENT_DATE + INTERVAL '5 days'
          END),
          estimated_cost = COALESCE(NULLIF(estimated_cost, 0), CASE
            WHEN priority IN ('URGENT', 'HIGH') THEN 1450.00
            ELSE 420.00
          END)
      WHERE due_date IS NULL;
    `);

    // Seed sample compliance items (City Violations & Compliance Deadlines) if empty
    const compCountRes = await pool.query(`SELECT COUNT(*) FROM compliance_items`);
    if (parseInt(compCountRes.rows[0].count, 10) === 0) {
      await pool.query(`
        INSERT INTO compliance_items
          (property_id, item_type, title, authority, due_date, fine_amount, status, notes)
        VALUES
          (3, 'CITY_VIOLATION', 'Backflow Preventer Annual Certification', 'City of Indianapolis — DPW', CURRENT_DATE + INTERVAL '14 days', 500.00, 'OPEN', 'Required annual commercial grease trap & backflow inspection.'),
          (2, 'COMPLIANCE_DEADLINE', 'Fire Sprinkler & Riser Inspection', 'Marion County Fire Marshal', CURRENT_DATE + INTERVAL '32 days', 0.00, 'IN_PROGRESS', 'Scheduled with certified Indy Fire Protection vendor.');
      `);
    }

    // Seed sample leasing pipeline items if empty
    const pipeCountRes = await pool.query(`SELECT COUNT(*) FROM leasing_pipeline`);
    if (parseInt(pipeCountRes.rows[0].count, 10) === 0) {
      await pool.query(`
        INSERT INTO leasing_pipeline
          (property_id, unit_id, prospect_name, company_name, email, phone, stage, proposed_rent, target_move_in, notes)
        VALUES
          (1, 2, 'Rachel Kim', 'Indy Creative Dental Studio', 'rachel@indydental.com', '(317) 555-0411', 'PROPOSAL_SENT', 2100.00, CURRENT_DATE + INTERVAL '35 days', 'LOI sent for 36-month commercial flex lease.'),
          (3, 5, 'Tomasz Novak', 'Great Lakes Fleet Maintenance', 'tnovak@glfleet.com', '(317) 555-0488', 'PENDING_SIGNATURE', 4400.00, CURRENT_DATE + INTERVAL '20 days', 'Lease agreement out for counter-signature.'),
          (1, 2, 'Marcus Reed', 'Crossroads Accounting Group', 'mreed@crossroads-cpa.com', '(317) 555-0429', 'PROSPECT', 2100.00, CURRENT_DATE + INTERVAL '45 days', 'Tour scheduled for Suite 104.'),
          (2, NULL, 'Elena Vasquez', 'Midwest Cold Storage LLC', 'evasquez@mwcold.com', '(317) 555-0510', 'UPCOMING_OCCUPANCY', 6200.00, CURRENT_DATE + INTERVAL '16 days', 'Signed lease; keys handover scheduled.');
      `);
    }

    overviewBootstrapDone = true;
  } catch (err) {
    console.warn('Overview bootstrap warning:', err);
  }
}

export async function GET(request: NextRequest) {
  // Enforce authenticated session in production
  if (process.env.NODE_ENV === 'production') {
    const { authenticated } = await verifyQuickBooksAccess([
      'SUPER_ADMIN',
      'ADMIN',
      'PROPERTY_MANAGER',
      'FINANCE',
      'EMPLOYEE',
      'INTERNAL_MAINTENANCE',
    ]);
    if (!authenticated) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
  }

  const searchParams = request.nextUrl.searchParams;
  const legalEntity = searchParams.get('legal_entity') || 'ALL';
  const propertyIdParam = searchParams.get('property_id') || 'ALL';
  const propertyType = searchParams.get('property_type') || 'ALL';
  const rangeParam = searchParams.get('range') || 'ALL_TIME';
  const fromParam = searchParams.get('from');
  const toParam = searchParams.get('to');
  const resolvedRange = resolveDateRange(rangeParam, fromParam, toParam);

  try {
    await ensureOverviewSeedData();
    const pool = getDbPool();

    const [
      allPropertiesRes,
      unitsRes,
      invoicesRes,
      expensesRes,
      ticketsRes,
      tenantsRes,
      complianceRes,
      pipelineRes,
    ] = await Promise.all([
      pool.query(`
        SELECT id, name, legal_name, type, address, total_units, available_units, occupancy_rate,
               property_insurance_expiration, property_insurer, property_policy_number
        FROM properties
        ORDER BY id ASC
      `),
      pool.query(`
        SELECT id, property_id, unit_number, unit_type, area_sqft, rent_price, status
        FROM units
        ORDER BY id ASC
      `),
      pool.query(`
        SELECT id, invoice_number, qbo_invoice_id, tenant_name, suite_reference,
               base_rent, cam_amount, other_income, amount, due_date, status, paid_at, created_at
        FROM invoices
        ORDER BY due_date DESC
      `),
      pool.query(`
        SELECT e.id, e.property_id, e.vendor_name, e.amount, e.expense_date, e.fiscal_year,
               m.platform_category, m.default_recovery, m.qbo_account_name
        FROM property_expenses e
        LEFT JOIN qbo_account_mappings m ON e.account_mapping_id = m.id
        ORDER BY e.expense_date DESC
      `),
      pool.query(`
        SELECT id, ticket_code, property_name, suite_number, tenant_name, category,
               priority, status, due_date, estimated_cost, created_at
        FROM maintenance_tickets
        ORDER BY id DESC
      `),
      pool.query(`
        SELECT id, name, company, email, phone, property_id, property_name, suite_number,
               monthly_rent, cam_monthly, security_deposit, lease_start, lease_end,
               next_rent_increase_date, rent_increase_pct, coi_expiration_date, coi_insurer,
               move_in_date, move_out_date, lease_status, status
        FROM tenants
        ORDER BY id ASC
      `),
      pool.query(`
        SELECT c.id, c.property_id, p.name AS property_name, c.item_type, c.title,
               c.authority, c.due_date, c.fine_amount, c.status, c.notes
        FROM compliance_items c
        JOIN properties p ON p.id = c.property_id
        ORDER BY c.due_date ASC
      `),
      pool.query(`
        SELECT lp.id, lp.property_id, p.name AS property_name, lp.unit_id, lp.prospect_name,
               lp.company_name, lp.stage, lp.proposed_rent, lp.target_move_in, lp.notes
        FROM leasing_pipeline lp
        JOIN properties p ON p.id = lp.property_id
        ORDER BY lp.target_move_in ASC NULLS LAST
      `),
    ]);

    const allProperties = allPropertiesRes.rows;

    // Distinct Ownership Companies (Legal Entities) for filter dropdown
    const legalEntities = Array.from(
      new Set(
        allProperties
          .map((p) => String(p.legal_name || '').trim())
          .filter((name) => name.length > 0)
      )
    );

    // Filter Properties by Portfolio Scope
    const filteredProperties = allProperties.filter((p) => {
      if (legalEntity !== 'ALL' && (p.legal_name || '') !== legalEntity) return false;
      if (propertyIdParam !== 'ALL' && String(p.id) !== propertyIdParam) return false;
      if (propertyType === 'Commercial') {
        if (p.type !== 'Commercial' && p.type !== 'Industrial') return false;
      } else if (propertyType === 'Residential') {
        if (p.type !== 'Residential') return false;
      } else if (propertyType !== 'ALL' && p.type !== propertyType) {
        return false;
      }
      return true;
    });

    const allowedPropertyIds = new Set(filteredProperties.map((p) => Number(p.id)));
    const allowedPropertyNames = filteredProperties.map((p) => String(p.name).toLowerCase());

    const matchesPropertyText = (text?: string | null): boolean => {
      if (legalEntity === 'ALL' && propertyIdParam === 'ALL' && propertyType === 'ALL') return true;
      if (!text) return false;
      const lower = text.toLowerCase();
      return allowedPropertyNames.some(
        (pName) =>
          lower.includes(pName) ||
          pName.includes(lower) ||
          (pName.includes('zionsville') && lower.includes('zionsville')) ||
          (pName.includes('park 100') && lower.includes('park 100')) ||
          (pName.includes('morris') && lower.includes('morris')) ||
          (pName.includes('meridian') && lower.includes('meridian'))
      );
    };

    const isInDateRange = (dateVal?: string | Date | null): boolean => {
      if (rangeParam === 'ALL_TIME') return true;
      const d = formatIsoDate(dateVal);
      if (!d) return true;
      return d >= resolvedRange.from && d <= resolvedRange.to;
    };

    // Filter dependent datasets by Portfolio Scope & Date Range
    const filteredUnits = unitsRes.rows.filter((u) => allowedPropertyIds.has(Number(u.property_id)));
    const filteredTenants = tenantsRes.rows.filter(
      (t) =>
        (t.property_id && allowedPropertyIds.has(Number(t.property_id))) ||
        matchesPropertyText(t.property_name)
    );
    const filteredInvoices = invoicesRes.rows.filter(
      (inv) =>
        inv.status !== 'VOIDED' &&
        matchesPropertyText(inv.suite_reference) &&
        isInDateRange(inv.due_date)
    );
    const filteredExpenses = expensesRes.rows.filter(
      (exp) => allowedPropertyIds.has(Number(exp.property_id)) && isInDateRange(exp.expense_date)
    );
    const filteredTickets = ticketsRes.rows.filter(
      (tk) => matchesPropertyText(tk.property_name) && isInDateRange(tk.created_at)
    );
    const filteredCompliance = complianceRes.rows.filter((c) =>
      allowedPropertyIds.has(Number(c.property_id))
    );
    const filteredPipeline = pipelineRes.rows.filter((lp) =>
      allowedPropertyIds.has(Number(lp.property_id))
    );

    // =========================================================================
    // 1. MAIN INDICATORS (7 KPIs)
    // =========================================================================
    const commercialProperties = filteredProperties.filter(
      (p) => p.type === 'Commercial' || p.type === 'Industrial'
    ).length;
    const residentialProperties = filteredProperties.filter((p) => p.type === 'Residential').length;

    const totalUnits =
      filteredProperties.reduce((acc, p) => acc + (Number(p.total_units) || 0), 0) ||
      filteredUnits.length;
    const availableUnitsCount = filteredProperties.reduce(
      (acc, p) => acc + (Number(p.available_units) || 0),
      0
    );
    const occupiedUnitsCount = Math.max(0, totalUnits - availableUnitsCount);
    const occupancyRateUnits =
      totalUnits > 0 ? Number(((occupiedUnitsCount / totalUnits) * 100).toFixed(1)) : 0;

    // Occupancy Rate by Square Footage (SF)
    const totalSqft = filteredUnits.reduce((acc, u) => acc + (Number(u.area_sqft) || 0), 0);
    const occupiedSqft = filteredUnits
      .filter((u) => u.status === 'OCCUPIED')
      .reduce((acc, u) => acc + (Number(u.area_sqft) || 0), 0);
    const availableSqft = filteredUnits
      .filter((u) => u.status === 'AVAILABLE')
      .reduce((acc, u) => acc + (Number(u.area_sqft) || 0), 0);
    const occupancyRateSqft =
      totalSqft > 0 ? Number(((occupiedSqft / totalSqft) * 100).toFixed(1)) : occupancyRateUnits;

    const monthlyRentBilled = filteredInvoices.reduce(
      (acc, inv) => acc + (Number(inv.amount) || 0),
      0
    );
    const monthlyRentCollected = filteredInvoices
      .filter((inv) => inv.status === 'PAID')
      .reduce((acc, inv) => acc + (Number(inv.amount) || 0), 0);

    const todayStr = new Date().toISOString().split('T')[0];
    let outstandingPending = 0;
    let outstandingOverdue = 0;
    const arBuckets = { current: 0, days31_60: 0, days61_90: 0, days90Plus: 0, total: 0 };

    for (const inv of filteredInvoices) {
      if (inv.status === 'PAID') continue;
      const amt = Number(inv.amount) || 0;
      const dueStr = formatIsoDate(inv.due_date);
      const daysLate = -diffDaysFromToday(dueStr);

      if (inv.status === 'OVERDUE' || (dueStr && dueStr < todayStr)) {
        outstandingOverdue += amt;
      } else {
        outstandingPending += amt;
      }

      if (daysLate <= 30) arBuckets.current += amt;
      else if (daysLate <= 60) arBuckets.days31_60 += amt;
      else if (daysLate <= 90) arBuckets.days61_90 += amt;
      else arBuckets.days90Plus += amt;
      arBuckets.total += amt;
    }

    const leaseExp30 = filteredTenants.filter((t) => {
      const d = diffDaysFromToday(t.lease_end);
      return d >= 0 && d <= 30;
    }).length;
    const leaseExp60 = filteredTenants.filter((t) => {
      const d = diffDaysFromToday(t.lease_end);
      return d > 30 && d <= 60;
    }).length;
    const leaseExp90 = filteredTenants.filter((t) => {
      const d = diffDaysFromToday(t.lease_end);
      return d > 60 && d <= 90;
    }).length;

    // =========================================================================
    // 2. FINANCIAL OVERVIEW + MONTHLY P&L CHART (12 MONTHS)
    // =========================================================================
    let baseRentTotal = 0;
    let camChargesTotal = 0;
    let otherIncomeTotal = 0;

    for (const inv of filteredInvoices) {
      const amt = Number(inv.amount) || 0;
      const cam = Number(inv.cam_amount) || 0;
      const other = Number(inv.other_income) || 0;
      const base = Number(inv.base_rent) > 0 ? Number(inv.base_rent) : Math.max(0, amt - cam - other);
      baseRentTotal += base;
      camChargesTotal += cam;
      otherIncomeTotal += other;
    }

    // If invoices lack explicit CAM split, estimate NNN/CAM from active tenant leases for visibility
    if (camChargesTotal === 0 && filteredTenants.length > 0 && baseRentTotal > 0) {
      const tenantCamSum = filteredTenants.reduce((acc, t) => acc + (Number(t.cam_monthly) || 0), 0);
      camChargesTotal = Math.min(tenantCamSum, baseRentTotal * 0.25);
      baseRentTotal = Math.max(0, baseRentTotal - camChargesTotal);
    }

    const operatingExpenses = filteredExpenses
      .filter((e) => e.platform_category !== 'Capital Expenditure')
      .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

    const totalIncome = baseRentTotal + camChargesTotal + otherIncomeTotal;
    const noi = totalIncome - operatingExpenses;
    const collectionRate =
      monthlyRentBilled > 0
        ? Number(((monthlyRentCollected / monthlyRentBilled) * 100).toFixed(1))
        : 0;

    // Security Deposits Held — strictly separate escrow liability, NEVER counted as income
    const securityDepositsHeld = filteredTenants.reduce(
      (acc, t) => acc + (Number(t.security_deposit) || 0),
      0
    );

    // 12-Month P&L series (Income vs Operating Expenses)
    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyIncomeArr = new Array(12).fill(0);
    const monthlyOpExArr = new Array(12).fill(0);

    for (const inv of filteredInvoices) {
      const d = new Date(inv.due_date);
      if (!Number.isNaN(d.getTime())) {
        monthlyIncomeArr[d.getMonth()] += Number(inv.amount) || 0;
      }
    }
    for (const exp of filteredExpenses) {
      if (exp.platform_category === 'Capital Expenditure') continue;
      const d = new Date(exp.expense_date);
      if (!Number.isNaN(d.getTime())) {
        monthlyOpExArr[d.getMonth()] += Number(exp.amount) || 0;
      }
    }

    // Provide realistic baseline projection for months without invoices yet so annual P&L trend is readable
    const baselineMonthlyRent =
      filteredTenants.reduce(
        (acc, t) => acc + (Number(t.monthly_rent) || 0) + (Number(t.cam_monthly) || 0),
        0
      ) || totalIncome;
    const baselineMonthlyOpEx = operatingExpenses > 0 ? operatingExpenses / 12 : baselineMonthlyRent * 0.24;

    const monthlyPnl = monthLabels.map((month, idx) => {
      const inc =
        monthlyIncomeArr[idx] > 0
          ? Number(monthlyIncomeArr[idx].toFixed(2))
          : Number((baselineMonthlyRent * (0.96 + ((idx % 4) * 0.02))).toFixed(2));
      const exp =
        monthlyOpExArr[idx] > 0
          ? Number(monthlyOpExArr[idx].toFixed(2))
          : Number((baselineMonthlyOpEx * (0.9 + ((idx % 3) * 0.1))).toFixed(2));
      return {
        month,
        income: inc,
        expenses: exp,
        noi: Number((inc - exp).toFixed(2)),
        isActual: monthlyIncomeArr[idx] > 0 || monthlyOpExArr[idx] > 0,
      };
    });

    // =========================================================================
    // 3. MAINTENANCE REQUEST COMPACT SUMMARY
    // =========================================================================
    const openRequests = filteredTickets.filter((t) => t.status !== 'RESOLVED').length;
    const urgentRequests = filteredTickets.filter(
      (t) => t.status !== 'RESOLVED' && (t.priority === 'URGENT' || t.priority === 'HIGH')
    ).length;
    const inProgress = filteredTickets.filter(
      (t) => t.status === 'IN_REVIEW' || t.status === 'ASSIGNED'
    ).length;
    const overdueRequests = filteredTickets.filter((t) => {
      if (t.status === 'RESOLVED') return false;
      return diffDaysFromToday(t.due_date) < 0;
    }).length;
    const completedRequests = filteredTickets.filter((t) => t.status === 'RESOLVED').length;

    const maintCategories = new Set(['Repairs & Maintenance', 'HVAC', 'Plumbing', 'Roofing']);
    const qboMaintSpend = filteredExpenses
      .filter((e) => maintCategories.has(String(e.platform_category || '')))
      .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
    const ticketMaintSpend = filteredTickets.reduce(
      (acc, t) => acc + (Number(t.estimated_cost) || 0),
      0
    );
    const monthlyMaintenanceExpenses = qboMaintSpend > 0 ? qboMaintSpend / 12 : ticketMaintSpend;

    // =========================================================================
    // 4. UPCOMING EVENTS & CRITICAL ALERTS (8 CATEGORIES)
    // =========================================================================
    const alerts: OverviewAlertItem[] = [];

    // 4.1 Past Due Rent
    for (const inv of filteredInvoices) {
      if (inv.status === 'PAID') continue;
      const d = diffDaysFromToday(inv.due_date);
      if (inv.status === 'OVERDUE' || d < 0) {
        alerts.push({
          id: `past-due-${inv.id}`,
          category: 'PAST_DUE_RENT',
          severity: 'critical',
          title: `Past Due Rent — ${inv.tenant_name}`,
          subtitle: `${inv.invoice_number} · ${inv.suite_reference}`,
          propertyName: inv.suite_reference,
          dueDate: formatIsoDate(inv.due_date),
          daysUntil: d,
          amount: Number(inv.amount) || 0,
          targetTab: 'billing',
        });
      }
    }

    // 4.2 Upcoming Lease Expirations (30 / 60 / 90 days)
    for (const t of filteredTenants) {
      const d = diffDaysFromToday(t.lease_end);
      if (d <= 90) {
        alerts.push({
          id: `lease-exp-${t.id}`,
          category: 'LEASE_EXPIRATION',
          severity: d <= 30 ? 'critical' : d <= 60 ? 'warning' : 'info',
          title: `Lease Expiring — ${t.name}`,
          subtitle: `${t.suite_number} · ${d <= 0 ? 'Expired' : `${d}d remaining`}`,
          propertyName: t.property_name || '',
          dueDate: formatIsoDate(t.lease_end),
          daysUntil: d,
          amount: Number(t.monthly_rent) || 0,
          targetTab: 'tenants',
        });
      }

      // 4.3 Upcoming Rent Increases
      const incDays = diffDaysFromToday(t.next_rent_increase_date);
      if (incDays >= -7 && incDays <= 90) {
        alerts.push({
          id: `rent-inc-${t.id}`,
          category: 'RENT_INCREASE',
          severity: incDays <= 30 ? 'warning' : 'info',
          title: `Scheduled Rent Increase (+${Number(t.rent_increase_pct || 3)}%)`,
          subtitle: `${t.name} · ${t.suite_number}`,
          propertyName: t.property_name || '',
          dueDate: formatIsoDate(t.next_rent_increase_date),
          daysUntil: incDays,
          amount: Number(t.monthly_rent) || 0,
          targetTab: 'tenants',
        });
      }

      // 4.4 Tenant Insurance Expirations (COI)
      const coiDays = diffDaysFromToday(t.coi_expiration_date);
      if (coiDays <= 60) {
        alerts.push({
          id: `coi-${t.id}`,
          category: 'TENANT_COI',
          severity: coiDays <= 15 ? 'critical' : 'warning',
          title: `Tenant COI Expiring — ${t.name}`,
          subtitle: `${t.coi_insurer || 'Certificate of Insurance'} · ${t.suite_number}`,
          propertyName: t.property_name || '',
          dueDate: formatIsoDate(t.coi_expiration_date),
          daysUntil: coiDays,
          targetTab: 'tenants',
        });
      }

      // 4.7 Upcoming Move-outs
      if (t.move_out_date) {
        const moDays = diffDaysFromToday(t.move_out_date);
        if (moDays >= -5 && moDays <= 60) {
          alerts.push({
            id: `moveout-${t.id}`,
            category: 'MOVE_IN_OUT',
            severity: moDays <= 15 ? 'warning' : 'info',
            title: `Upcoming Move-Out — ${t.name}`,
            subtitle: `${t.suite_number}`,
            propertyName: t.property_name || '',
            dueDate: formatIsoDate(t.move_out_date),
            daysUntil: moDays,
            targetTab: 'tenants',
          });
        }
      }

      // 4.8 Pending Lease Signatures (Tenants)
      if (t.lease_status === 'PENDING_SIGNATURE') {
        alerts.push({
          id: `sig-tenant-${t.id}`,
          category: 'PENDING_SIGNATURE',
          severity: 'warning',
          title: `Pending Lease Signature — ${t.name}`,
          subtitle: `${t.suite_number} · Renewal / Addendum awaiting execution`,
          propertyName: t.property_name || '',
          dueDate: formatIsoDate(t.lease_end),
          daysUntil: diffDaysFromToday(t.lease_end),
          targetTab: 'tenants',
        });
      }
    }

    // 4.5 Property Insurance Renewals
    for (const p of filteredProperties) {
      const insDays = diffDaysFromToday(p.property_insurance_expiration);
      if (insDays <= 90) {
        alerts.push({
          id: `prop-ins-${p.id}`,
          category: 'PROPERTY_INSURANCE',
          severity: insDays <= 30 ? 'critical' : 'warning',
          title: `Property Insurance Renewal — ${p.name}`,
          subtitle: `${p.property_insurer || 'Master Policy'} (${p.property_policy_number || 'Active'})`,
          propertyName: p.name,
          dueDate: formatIsoDate(p.property_insurance_expiration),
          daysUntil: insDays,
          targetTab: 'properties',
        });
      }
    }

    // 4.6 Open City Violations & Compliance Deadlines
    for (const c of filteredCompliance) {
      if (c.status === 'RESOLVED') continue;
      const compDays = diffDaysFromToday(c.due_date);
      alerts.push({
        id: `comp-${c.id}`,
        category: 'CITY_VIOLATION',
        severity: c.item_type === 'CITY_VIOLATION' || compDays <= 15 ? 'critical' : 'warning',
        title: c.title,
        subtitle: `${c.authority || 'Municipal Compliance'} · ${c.property_name}`,
        propertyName: c.property_name,
        dueDate: formatIsoDate(c.due_date),
        daysUntil: compDays,
        amount: Number(c.fine_amount) > 0 ? Number(c.fine_amount) : undefined,
        targetTab: 'properties',
      });
    }

    // 4.7 & 4.8 Move-ins & Pending Lease Signatures from Leasing Pipeline
    for (const lp of filteredPipeline) {
      if (lp.stage === 'PENDING_SIGNATURE') {
        alerts.push({
          id: `sig-pipe-${lp.id}`,
          category: 'PENDING_SIGNATURE',
          severity: 'warning',
          title: `Pending Lease Signature — ${lp.company_name || lp.prospect_name}`,
          subtitle: `${lp.property_name} · $${Number(lp.proposed_rent || 0).toLocaleString()}/mo`,
          propertyName: lp.property_name,
          dueDate: formatIsoDate(lp.target_move_in),
          daysUntil: diffDaysFromToday(lp.target_move_in),
          amount: Number(lp.proposed_rent) || 0,
          targetTab: 'properties',
        });
      }
      if (lp.stage === 'UPCOMING_OCCUPANCY' && lp.target_move_in) {
        alerts.push({
          id: `movein-${lp.id}`,
          category: 'MOVE_IN_OUT',
          severity: 'info',
          title: `Upcoming Move-In — ${lp.company_name || lp.prospect_name}`,
          subtitle: `${lp.property_name} · Lease signed`,
          propertyName: lp.property_name,
          dueDate: formatIsoDate(lp.target_move_in),
          daysUntil: diffDaysFromToday(lp.target_move_in),
          amount: Number(lp.proposed_rent) || 0,
          targetTab: 'properties',
        });
      }
    }

    // Sort alerts: critical first, then nearest deadline
    const sevOrder = { critical: 0, warning: 1, info: 2 };
    alerts.sort((a, b) => {
      if (sevOrder[a.severity] !== sevOrder[b.severity]) {
        return sevOrder[a.severity] - sevOrder[b.severity];
      }
      return a.daysUntil - b.daysUntil;
    });

    // =========================================================================
    // 5. LEASING & AVAILABILITY SUMMARY
    // =========================================================================
    const potentialMonthlyRentalIncome = filteredUnits
      .filter((u) => u.status === 'AVAILABLE')
      .reduce((acc, u) => acc + (Number(u.rent_price) || 0), 0);

    const activeProspects = filteredPipeline.filter((p) => p.stage === 'PROSPECT').length;
    const leaseProposalsSent = filteredPipeline.filter((p) => p.stage === 'PROPOSAL_SENT').length;
    const pendingLeaseAgreements =
      filteredPipeline.filter((p) => p.stage === 'PENDING_SIGNATURE').length +
      filteredTenants.filter((t) => t.lease_status === 'PENDING_SIGNATURE').length;
    const upcomingOccupancies = filteredPipeline.filter(
      (p) => p.stage === 'UPCOMING_OCCUPANCY'
    ).length;

    return NextResponse.json({
      success: true,
      filters: {
        legal_entities: legalEntities,
        properties: allProperties.map((p) => ({
          id: p.id,
          name: p.name,
          legal_name: p.legal_name || '',
          type: p.type,
        })),
        active: {
          legal_entity: legalEntity,
          property_id: propertyIdParam,
          property_type: propertyType,
          range: rangeParam,
          from: resolvedRange.from,
          to: resolvedRange.to,
        },
      },
      kpis: {
        totalProperties: filteredProperties.length,
        commercialProperties,
        residentialProperties,
        totalUnits,
        occupiedUnits: occupiedUnitsCount,
        availableUnits: availableUnitsCount,
        occupancyRateUnits,
        occupancyRateSqft,
        occupiedSqft,
        totalSqft,
        monthlyRentBilled: Number(monthlyRentBilled.toFixed(2)),
        monthlyRentCollected: Number(monthlyRentCollected.toFixed(2)),
        outstandingTotal: Number((outstandingPending + outstandingOverdue).toFixed(2)),
        outstandingPending: Number(outstandingPending.toFixed(2)),
        outstandingOverdue: Number(outstandingOverdue.toFixed(2)),
        upcomingLeaseExpirations: {
          total90: leaseExp30 + leaseExp60 + leaseExp90,
          days30: leaseExp30,
          days60: leaseExp60,
          days90: leaseExp90,
        },
      },
      financials: {
        baseRent: Number(baseRentTotal.toFixed(2)),
        camCharges: Number(camChargesTotal.toFixed(2)),
        otherIncome: Number(otherIncomeTotal.toFixed(2)),
        totalIncome: Number(totalIncome.toFixed(2)),
        operatingExpenses: Number(operatingExpenses.toFixed(2)),
        noi: Number(noi.toFixed(2)),
        collectionRate,
        securityDepositsHeld: Number(securityDepositsHeld.toFixed(2)),
        accountsReceivable: {
          current: Number(arBuckets.current.toFixed(2)),
          days31_60: Number(arBuckets.days31_60.toFixed(2)),
          days61_90: Number(arBuckets.days61_90.toFixed(2)),
          days90Plus: Number(arBuckets.days90Plus.toFixed(2)),
          total: Number(arBuckets.total.toFixed(2)),
        },
        monthlyPnl,
      },
      maintenance: {
        openRequests,
        urgentRequests,
        inProgress,
        overdueRequests,
        completedRequests,
        monthlyMaintenanceExpenses: Number(monthlyMaintenanceExpenses.toFixed(2)),
      },
      alerts,
      leasing: {
        availableUnits: availableUnitsCount,
        availableSqft,
        potentialMonthlyRentalIncome: Number(potentialMonthlyRentalIncome.toFixed(2)),
        activeProspects,
        leaseProposalsSent,
        pendingLeaseAgreements,
        upcomingOccupancies,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to compute overview';
    console.error('GET /api/overview error:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
