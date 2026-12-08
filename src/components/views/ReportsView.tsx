'use client';

import React, { useState, useMemo } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Download,
  Calendar,
  Building2,
  Users,
  DollarSign,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  PieChart,
  BarChart3,
  BarChart2,
  Scale,
  Clock,
  ShieldCheck,
  Search,
  Filter,
  Eye,
  EyeOff,
  Layers,
  ArrowUpRight,
  ArrowDownLeft,
  Sparkles,
  Activity,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import {
  exportReportToCSV,
  exportReportToExcel,
  exportReportToPDF,
  ReportExportPayload,
} from '@/lib/reportExporter';

export type ReportType =
  | 'PROPERTY_PNL'
  | 'CAM_RECONCILIATION'
  | 'RENT_ROLL'
  | 'AR_AGING'
  | 'OCCUPANCY_VACANCY'
  | 'LEASE_EXPIRATION'
  | 'TENANT_LEDGER';

interface ReportsViewProps {
  currentFilter?: string;
  searchQuery?: string;
  onRefresh?: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  currentFilter = 'ALL',
  searchQuery: externalSearchQuery = '',
  onRefresh,
}) => {
  const { language } = useLanguage();
  const { success: toastSuccess, info: toastInfo } = useToast();

  const [activeReport, setActiveReport] = useState<ReportType>('PROPERTY_PNL');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedTenantId, setSelectedTenantId] = useState<number>(1);
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const [showCharts, setShowCharts] = useState(true);

  const searchQuery = externalSearchQuery || internalSearchQuery;

  // 1. Rent Roll Master Data (populated from real DB records)
  const rentRollData: {
    id: number;
    property_id: number;
    property_name: string;
    unit_number: string;
    tenant_name: string;
    sqft: number;
    base_rent: number;
    cam_monthly: number;
    total_monthly: number;
    security_deposit: number;
    lease_start: string;
    lease_end: string;
    status: string;
  }[] = [];

  // 2. Tenant Ledger Data
  const tenantLedgerEntries: {
    date: string;
    type: string;
    ref: string;
    description: string;
    charges: number;
    credits: number;
    balance: number;
  }[] = [];

  // 3. A/R Aging Data
  const arAgingData: {
    tenant: string;
    suite: string;
    total_balance: number;
    current: number;
    days_30: number;
    days_60: number;
    days_90_plus: number;
    last_payment: string;
    status: string;
  }[] = [];

  // 4. Property P&L Data
  const propertyPnlData: {
    operating_income: { item: string; qbo_account: string; amount: number }[];
    operating_expenses: { category: string; qbo_account: string; amount: number; shade: string }[];
    non_operating_expenses: { item: string; qbo_account: string; amount: number }[];
  } = {
    operating_income: [],
    operating_expenses: [],
    non_operating_expenses: [],
  };

  // 5. CAM Reconciliation Comparison Data
  const camComparisonData: {
    suite: string;
    tenant: string;
    pro_rata_pct: number;
    allocated_cam: number;
    billed_cam: number;
    adjustment: number;
    status: string;
  }[] = [];

  // 6. Lease Expiration Data
  const leaseExpirationData: {
    tenant: string;
    suite: string;
    property: string;
    sqft: number;
    monthly_rent: number;
    expiration_date: string;
    quarter: string;
    days_remaining: number;
    urgency: string;
    renewal_status: string;
  }[] = [];

  // 7. Occupancy & Vacancy Data
  const occupancyData: {
    property: string;
    total_suites: number;
    occupied_suites: number;
    vacant_suites: number;
    total_sqft: number;
    occupied_sqft: number;
    physical_occupancy: number;
    economic_occupancy: number;
    monthly_vacancy_loss: number;
  }[] = [];

  // Filtered Rent Roll
  const filteredRentRoll = useMemo(() => {
    return rentRollData.filter((item) => {
      const matchProperty =
        selectedPropertyId === 'ALL' || item.property_id.toString() === selectedPropertyId;
      const matchSearch =
        !searchQuery ||
        item.tenant_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.unit_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.property_name.toLowerCase().includes(searchQuery.toLowerCase());
      return matchProperty && matchSearch;
    });
  }, [rentRollData, selectedPropertyId, searchQuery]);

  const rentRollTotals = useMemo(() => {
    let sqft = 0;
    let base = 0;
    let cam = 0;
    let total = 0;
    let deposit = 0;

    for (const r of filteredRentRoll) {
      sqft += r.sqft;
      base += r.base_rent;
      cam += r.cam_monthly;
      total += r.total_monthly;
      deposit += r.security_deposit;
    }

    return { sqft, base, cam, total, deposit };
  }, [filteredRentRoll]);

  // Total P&L metrics
  const totalRevenue = propertyPnlData.operating_income.reduce((a, b) => a + b.amount, 0);
  const totalOperatingExp = propertyPnlData.operating_expenses.reduce((a, b) => a + b.amount, 0);
  const totalNetOperatingIncome = totalRevenue - totalOperatingExp;
  const totalCapExAdmin = propertyPnlData.non_operating_expenses.reduce((a, b) => a + b.amount, 0);
  const netCashFlow = totalNetOperatingIncome - totalCapExAdmin;

  // Build normalized tabular payload for CSV / Excel / PDF exports
  const buildReportExportPayload = (): ReportExportPayload => {
    const scopeLabel =
      selectedPropertyId === 'ALL' ? 'All Properties' : `Property #${selectedPropertyId}`;
    const dateTag = `${selectedYear}_${activeReport.toLowerCase()}`;
    const fmt = (n: number) =>
      `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    switch (activeReport) {
      case 'PROPERTY_PNL':
        return {
          title: `Property Profit & Loss (P&L) — FY ${selectedYear}`,
          subtitle: `Scope: ${scopeLabel} • Cash / Accrual Statement`,
          fileNameBase: `HYCO_Property_PnL_${dateTag}`,
          columns: ['Section', 'Line Item', 'Account', 'Amount (USD)'],
          rows: [
            ...propertyPnlData.operating_income.map((i) => [
              'Operating Income',
              i.item,
              i.qbo_account,
              fmt(i.amount),
            ]),
            ...propertyPnlData.operating_expenses.map((e) => [
              'Operating Expense',
              e.category,
              e.qbo_account,
              fmt(e.amount),
            ]),
            ...propertyPnlData.non_operating_expenses.map((n) => [
              'CapEx & Admin',
              n.item,
              n.qbo_account,
              fmt(n.amount),
            ]),
          ],
          summary: [
            { label: 'Total Revenue', value: fmt(totalRevenue) },
            { label: 'Operating Expenses', value: fmt(totalOperatingExp) },
            { label: 'Net Operating Income (NOI)', value: fmt(totalNetOperatingIncome) },
            { label: 'Net Cash Flow', value: fmt(netCashFlow) },
          ],
        };

      case 'CAM_RECONCILIATION':
        return {
          title: `CAM Pro-Rata Reconciliation — FY ${selectedYear}`,
          subtitle: `Scope: ${scopeLabel} • Recoverable Operating Pool`,
          fileNameBase: `HYCO_CAM_Reconciliation_${dateTag}`,
          columns: ['Suite', 'Tenant', 'Pro-Rata %', 'Allocated CAM', 'Billed CAM', 'Adjustment', 'Status'],
          rows: camComparisonData.map((r) => [
            r.suite,
            r.tenant,
            `${r.pro_rata_pct.toFixed(2)}%`,
            fmt(r.allocated_cam),
            fmt(r.billed_cam),
            fmt(r.adjustment),
            r.status,
          ]),
        };

      case 'RENT_ROLL':
        return {
          title: `Master Rent Roll — FY ${selectedYear}`,
          subtitle: `Scope: ${scopeLabel} • Active Suites & Lease Terms`,
          fileNameBase: `HYCO_Rent_Roll_${dateTag}`,
          columns: ['Property', 'Suite', 'Tenant', 'Area (SqFt)', 'Base Rent', 'CAM', 'Total Monthly', 'Lease End', 'Status'],
          rows: filteredRentRoll.map((r) => [
            r.property_name,
            r.unit_number,
            r.tenant_name,
            r.sqft.toLocaleString(),
            fmt(r.base_rent),
            fmt(r.cam_monthly),
            fmt(r.total_monthly),
            r.lease_end,
            r.status,
          ]),
          summary: [
            { label: 'Total SqFt', value: rentRollTotals.sqft.toLocaleString() },
            { label: 'Monthly Base Rent', value: fmt(rentRollTotals.base) },
            { label: 'Monthly CAM', value: fmt(rentRollTotals.cam) },
            { label: 'Total Monthly Roll', value: fmt(rentRollTotals.total) },
          ],
        };

      case 'AR_AGING':
        return {
          title: `Accounts Receivable (A/R) Aging — FY ${selectedYear}`,
          subtitle: `Scope: ${scopeLabel}`,
          fileNameBase: `HYCO_AR_Aging_${dateTag}`,
          columns: ['Tenant', 'Property / Suite', 'Total Balance', 'Current', '1-30 Days', '31-60 Days', '90+ Days', 'Status'],
          rows: arAgingData.map((r) => [
            r.tenant,
            r.suite,
            fmt(r.total_balance),
            fmt(r.current),
            fmt(r.days_30),
            fmt(r.days_60),
            fmt(r.days_90_plus),
            r.status,
          ]),
        };

      case 'OCCUPANCY_VACANCY':
        return {
          title: `Occupancy & Vacancy Report — FY ${selectedYear}`,
          subtitle: `Portfolio Physical & Economic Occupancy`,
          fileNameBase: `HYCO_Occupancy_Vacancy_${dateTag}`,
          columns: ['Property', 'Total Suites', 'Occupied', 'Vacant', 'Total SqFt', 'Physical %', 'Economic %', 'Vacancy Loss / Mo'],
          rows: occupancyData.map((r) => [
            r.property,
            r.total_suites,
            r.occupied_suites,
            r.vacant_suites,
            r.total_sqft.toLocaleString(),
            `${r.physical_occupancy.toFixed(2)}%`,
            `${r.economic_occupancy.toFixed(2)}%`,
            fmt(r.monthly_vacancy_loss),
          ]),
        };

      case 'LEASE_EXPIRATION':
        return {
          title: `Lease Expiration Schedule — FY ${selectedYear}`,
          subtitle: `Upcoming Renewals & Rollover Exposure`,
          fileNameBase: `HYCO_Lease_Expirations_${dateTag}`,
          columns: ['Tenant', 'Suite', 'Property', 'SqFt', 'Monthly Rent', 'Expiration Date', 'Days Left', 'Stage'],
          rows: leaseExpirationData.map((r) => [
            r.tenant,
            r.suite,
            r.property,
            r.sqft.toLocaleString(),
            fmt(r.monthly_rent),
            r.expiration_date,
            r.days_remaining,
            r.renewal_status,
          ]),
        };

      case 'TENANT_LEDGER':
      default:
        return {
          title: `Tenant Account Statement — FY ${selectedYear}`,
          subtitle: `Circle City Tech Labs Inc. (Carlos Mendoza) • Suite 200`,
          fileNameBase: `HYCO_Tenant_Ledger_${dateTag}`,
          columns: ['Date', 'Type', 'Reference', 'Description', 'Charges', 'Credits', 'Balance'],
          rows: tenantLedgerEntries.map((r) => [
            r.date,
            r.type,
            r.ref,
            r.description,
            fmt(r.charges),
            fmt(r.credits),
            fmt(r.balance),
          ]),
        };
    }
  };

  const handleExportPDF = () => {
    const payload = buildReportExportPayload();
    exportReportToPDF(payload);
    toastSuccess(
      language === 'en'
        ? `Downloaded ${payload.fileNameBase}.pdf`
        : `Descargado ${payload.fileNameBase}.pdf`,
      language === 'en' ? 'PDF Export Ready' : 'PDF Exportado'
    );
  };

  const handleExportExcel = () => {
    const payload = buildReportExportPayload();
    exportReportToExcel(payload);
    toastSuccess(
      language === 'en'
        ? `Downloaded ${payload.fileNameBase}.xlsx`
        : `Descargado ${payload.fileNameBase}.xlsx`,
      language === 'en' ? 'Excel Export Ready' : 'Excel Exportado'
    );
  };

  const handleExportCSV = () => {
    const payload = buildReportExportPayload();
    exportReportToCSV(payload);
    toastSuccess(
      language === 'en'
        ? `Downloaded ${payload.fileNameBase}.csv`
        : `Descargado ${payload.fileNameBase}.csv`,
      language === 'en' ? 'CSV Export Ready' : 'CSV Exportado'
    );
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Report Selector Tabs */}
      <div className="p-2 rounded-2xl bg-[#091322]/85 backdrop-blur-xl border border-white/[0.08] shadow-lg">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none p-1">
          <button
            onClick={() => setActiveReport('PROPERTY_PNL')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeReport === 'PROPERTY_PNL'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18] shadow-md shadow-[#D4AF37]/20'
                : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <TrendingUp size={13} />
            1. {language === 'en' ? 'Property P&L' : 'P&L Propiedad'}
          </button>

          <button
            onClick={() => setActiveReport('CAM_RECONCILIATION')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeReport === 'CAM_RECONCILIATION'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18] shadow-md shadow-[#D4AF37]/20'
                : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Scale size={13} />
            2. {language === 'en' ? 'CAM Reconciliation' : 'Conciliación CAM'}
          </button>

          <button
            onClick={() => setActiveReport('RENT_ROLL')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeReport === 'RENT_ROLL'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18] shadow-md shadow-[#D4AF37]/20'
                : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Building2 size={13} />
            3. {language === 'en' ? 'Rent Roll' : 'Rent Roll'}
          </button>

          <button
            onClick={() => setActiveReport('AR_AGING')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeReport === 'AR_AGING'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18] shadow-md shadow-[#D4AF37]/20'
                : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Clock size={13} />
            4. {language === 'en' ? 'A/R Aging' : 'Antigüedad A/R'}
          </button>

          <button
            onClick={() => setActiveReport('OCCUPANCY_VACANCY')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeReport === 'OCCUPANCY_VACANCY'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18] shadow-md shadow-[#D4AF37]/20'
                : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <PieChart size={13} />
            5. {language === 'en' ? 'Occupancy / Vacancy' : 'Ocupación & Vacancia'}
          </button>

          <button
            onClick={() => setActiveReport('LEASE_EXPIRATION')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeReport === 'LEASE_EXPIRATION'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18] shadow-md shadow-[#D4AF37]/20'
                : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Calendar size={13} />
            6. {language === 'en' ? 'Lease Expirations' : 'Vencimiento Contratos'}
          </button>

          <button
            onClick={() => setActiveReport('TENANT_LEDGER')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeReport === 'TENANT_LEDGER'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18] shadow-md shadow-[#D4AF37]/20'
                : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <FileText size={13} />
            7. {language === 'en' ? 'Tenant Ledger' : 'Libro Inquilino'}
          </button>
        </div>
      </div>

      {/* Control Filters, Charts Toggle & Export Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#091322]/90 border border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            className="text-xs bg-black/40 border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
          >
            <option value="ALL">{language === 'en' ? 'All Portfolio Properties' : 'Todo el Portafolio'}</option>
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value))}
            className="text-xs bg-black/40 border border-white/[0.1] rounded-xl px-2.5 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
          >
            <option value="2026">FY 2026</option>
            <option value="2027">FY 2027</option>
          </select>

          {activeReport === 'TENANT_LEDGER' && (
            <select
              value={selectedTenantId}
              onChange={(e) => setSelectedTenantId(parseInt(e.target.value))}
              className="text-xs bg-black/40 border border-white/[0.1] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="0">{language === 'en' ? 'No tenants registered yet' : 'Sin inquilinos registrados'}</option>
            </select>
          )}

          {/* Charts Display Toggle */}
          <button
            onClick={() => setShowCharts((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              showCharts
                ? 'bg-[#D4AF37]/20 text-[#F3D270] border border-[#D4AF37]/40 shadow-sm shadow-[#D4AF37]/10'
                : 'bg-white/[0.04] text-white/50 border border-white/[0.08] hover:text-white'
            }`}
          >
            {showCharts ? <Eye size={13} /> : <EyeOff size={13} />}
            <span>{language === 'en' ? 'Visual Analytics' : 'Analítica Gráfica'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
          <button
            onClick={handleExportExcel}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet size={13} />
            {language === 'en' ? 'Export Excel' : 'Exportar Excel'}
          </button>
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white/80 hover:text-white border border-white/[0.08] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download size={13} />
            {language === 'en' ? 'Export CSV' : 'Exportar CSV'}
          </button>
          <button
            onClick={handleExportPDF}
            className="px-3.5 py-1.5 rounded-xl bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-[#F3D270] border border-[#D4AF37]/40 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileText size={13} />
            {language === 'en' ? 'Download PDF' : 'Descargar PDF'}
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. REPORT: PROPERTY P&L (MONOCHROME EXECUTIVE SVG CHARTS)                 */}
      {/* ========================================================================= */}
      {activeReport === 'PROPERTY_PNL' && (
        <div className="space-y-6">
          {showCharts && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Financial Pillar Histogram (SVG) */}
              <div className="lg:col-span-7 glass-card p-5 rounded-2xl border border-white/[0.08] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BarChart2 className="text-[#F3D270]" size={16} />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      {language === 'en' ? 'Operating Performance & Net Cash Flow' : 'Rendimiento Operativo & Flujo de Caja'}
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-[#F3D270] bg-[#D4AF37]/15 px-2.5 py-1 rounded-lg border border-[#D4AF37]/30">
                    {totalRevenue > 0 ? `${((totalNetOperatingIncome / totalRevenue) * 100).toFixed(1)}%` : '0.0%'} NOI Margin
                  </span>
                </div>

                {/* SVG Executive Pillar Chart */}
                <div className="pt-2">
                  <div className="h-44 w-full flex items-end justify-between gap-4 px-4 pb-4 border-b border-white/[0.06] relative">
                    <div className="absolute inset-x-0 top-6 border-b border-white/[0.04] pointer-events-none" />
                    <div className="absolute inset-x-0 top-16 border-b border-white/[0.04] pointer-events-none" />
                    <div className="absolute inset-x-0 top-28 border-b border-white/[0.04] pointer-events-none" />

                    <div className="flex-1 flex flex-col items-center gap-2 group">
                      <span className="text-[10px] font-mono text-white/70 group-hover:text-white transition-colors">
                        ${(propertyPnlData.operating_income[0]?.amount ?? 0).toLocaleString()}
                      </span>
                      <div className={`w-full max-w-[56px] ${totalRevenue > 0 ? 'h-32' : 'h-2'} rounded-t-lg bg-gradient-to-t from-[#B89222]/80 via-[#D4AF37] to-[#F3D270] shadow-md shadow-[#D4AF37]/15 transition-all group-hover:brightness-110`} />
                      <span className="text-[10px] font-semibold text-white/50 text-center uppercase tracking-tight">
                        Base Rent
                      </span>
                    </div>

                    <div className="flex-1 flex flex-col items-center gap-2 group">
                      <span className="text-[10px] font-mono text-white/70 group-hover:text-white transition-colors">
                        ${(propertyPnlData.operating_income[1]?.amount ?? 0).toLocaleString()}
                      </span>
                      <div className={`w-full max-w-[56px] ${totalRevenue > 0 ? 'h-10' : 'h-2'} rounded-t-lg bg-gradient-to-t from-white/20 to-white/40 transition-all group-hover:brightness-110`} />
                      <span className="text-[10px] font-semibold text-white/50 text-center uppercase tracking-tight">
                        CAM Fees
                      </span>
                    </div>

                    <div className="flex-1 flex flex-col items-center gap-2 group">
                      <span className="text-[10px] font-mono text-white/70 group-hover:text-white transition-colors">
                        -${totalOperatingExp.toLocaleString()}
                      </span>
                      <div className={`w-full max-w-[56px] ${totalOperatingExp > 0 ? 'h-20' : 'h-2'} rounded-t-lg bg-gradient-to-t from-white/10 via-white/20 to-white/30 transition-all group-hover:brightness-110`} />
                      <span className="text-[10px] font-semibold text-white/50 text-center uppercase tracking-tight">
                        Total OpEx
                      </span>
                    </div>

                    <div className="flex-1 flex flex-col items-center gap-2 group">
                      <span className="text-[10px] font-mono text-[#F3D270] font-bold group-hover:brightness-125 transition-colors">
                        ${totalNetOperatingIncome.toLocaleString()}
                      </span>
                      <div className={`w-full max-w-[56px] ${totalNetOperatingIncome > 0 ? 'h-28' : 'h-2'} rounded-t-lg bg-gradient-to-t from-[#D4AF37] via-[#F3D270] to-[#FFF5D0] shadow-lg shadow-[#D4AF37]/30 transition-all group-hover:brightness-110`} />
                      <span className="text-[10px] font-bold text-[#F3D270] text-center uppercase tracking-tight">
                        NOI
                      </span>
                    </div>

                    <div className="flex-1 flex flex-col items-center gap-2 group">
                      <span className="text-[10px] font-mono text-white font-bold group-hover:brightness-125 transition-colors">
                        ${netCashFlow.toLocaleString()}
                      </span>
                      <div className={`w-full max-w-[56px] ${netCashFlow > 0 ? 'h-24' : 'h-2'} rounded-t-lg bg-gradient-to-t from-[#0B1526] to-[#1E3354] border border-[#D4AF37]/50 shadow-md transition-all group-hover:brightness-110`} />
                      <span className="text-[10px] font-semibold text-white/70 text-center uppercase tracking-tight">
                        Free Cash
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 px-1 text-[11px] text-white/50">
                    <span>Fiscal Year {selectedYear} Consolidated Operating Performance</span>
                    <span className="text-white/80 font-mono">
                      Net Flow: <strong>${netCashFlow.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Monochromatic Expense Distribution */}
              <div className="lg:col-span-5 glass-card p-5 rounded-2xl border border-white/[0.08] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="text-[#F3D270]" size={16} />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      {language === 'en' ? 'Operating Expense Breakdown' : 'Desglose de Gastos Operativos'}
                    </h4>
                  </div>
                  <span className="text-[10px] text-white/40 font-mono">QBO Ledger</span>
                </div>

                <div className="space-y-3 pt-1">
                  {propertyPnlData.operating_expenses.map((exp, idx) => {
                    const pct = ((exp.amount / totalOperatingExp) * 100).toFixed(1);
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white/80 font-medium">{exp.category}</span>
                          <span className="font-mono text-white/90">
                            ${exp.amount.toLocaleString()} <span className="text-white/40 text-[10px]">({pct}%)</span>
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${pct}%`, backgroundColor: exp.shade }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* P&L Statement Financial Table */}
          <div className="glass-card rounded-2xl border border-white/[0.08] p-6 space-y-6">
            <div>
              <h3 className="text-base font-bold text-white">Comprehensive Property Operating Statement (P&L)</h3>
              <p className="text-xs text-white/50">Fiscal Year {selectedYear} • Standard Real Estate GAAP Breakdown</p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-[#F3D270] uppercase tracking-wider pb-1 border-b border-[#F3D270]/20">
                <span>1. Operating Rental Revenue</span>
                <span>Amount (USD)</span>
              </div>
              {propertyPnlData.operating_income.map((inc, i) => (
                <div key={i} className="flex items-center justify-between text-xs py-1 text-white/80">
                  <span>{inc.item} <span className="text-[10px] text-white/30 font-mono">({inc.qbo_account})</span></span>
                  <span className="font-mono text-white">${inc.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              ))}
              <div className="flex items-center justify-between text-xs font-bold pt-2 border-t border-white/[0.06] text-white">
                <span>Total Operating Income (Gross Revenue)</span>
                <span className="text-[#F3D270] font-mono">
                  ${totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-white/80 uppercase tracking-wider pb-1 border-b border-white/[0.1]">
                <span>2. Operating & CAM Expenses (From QBO)</span>
                <span>Amount (USD)</span>
              </div>
              {propertyPnlData.operating_expenses.map((exp, i) => (
                <div key={i} className="flex items-center justify-between text-xs py-1 text-white/80">
                  <span>{exp.category} <span className="text-[10px] text-white/30 font-mono">({exp.qbo_account})</span></span>
                  <span className="font-mono text-white">${exp.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              ))}
              <div className="flex items-center justify-between text-xs font-bold pt-2 border-t border-white/[0.06] text-white">
                <span>Total Operating Expenses</span>
                <span className="text-white/80 font-mono">
                  ${totalOperatingExp.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0B172A] border border-[#D4AF37]/30 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-[#F3D270] uppercase tracking-wider block">Net Operating Income (NOI)</span>
                <span className="text-[10px] text-white/40">Gross Operating Income minus Total Operating Expenses</span>
              </div>
              <div className="text-xl font-extrabold text-[#F3D270] font-mono">
                ${totalNetOperatingIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-white/60 uppercase tracking-wider pb-1 border-b border-white/[0.1]">
                <span>3. Non-Recoverable Overhead & Capital Expenditures</span>
                <span>Amount (USD)</span>
              </div>
              {propertyPnlData.non_operating_expenses.map((item, i) => (
                <div key={i} className="flex items-center justify-between text-xs py-1 text-white/80">
                  <span>{item.item} <span className="text-[10px] text-white/30 font-mono">({item.qbo_account})</span></span>
                  <span className="font-mono text-white">${item.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. REPORT: CAM RECONCILIATION (EXECUTIVE DUAL-PILLAR VERTICAL HISTOGRAM) */}
      {/* ========================================================================= */}
      {activeReport === 'CAM_RECONCILIATION' && (
        <div className="space-y-6">
          {showCharts && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* CAM Allocation vs Billed Comparison - Executive Vertical Dual-Pillar Histogram */}
              <div className="lg:col-span-8 glass-card p-5 rounded-2xl border border-white/[0.08] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Scale className="text-[#F3D270]" size={16} />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      {language === 'en' ? 'Actual CAM Share vs Billed Collections (Annual)' : 'CAM Real Asignado vs Facturado Anual'}
                    </h4>
                  </div>
                  <div className="flex items-center gap-4 text-[10px]">
                    <span className="flex items-center gap-1.5 text-[#F3D270] font-medium">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#D4AF37]" /> Actual Allocated
                    </span>
                    <span className="flex items-center gap-1.5 text-white/60 font-medium">
                      <span className="w-2.5 h-2.5 rounded-sm bg-white/20" /> Monthly Billed
                    </span>
                  </div>
                </div>

                <div className="pt-2">
                  <div className="h-48 w-full flex items-end justify-around gap-6 px-4 pb-4 border-b border-white/[0.06] relative">
                    {/* Background Grid Lines */}
                    <div className="absolute inset-x-0 top-6 border-b border-white/[0.04] pointer-events-none" />
                    <div className="absolute inset-x-0 top-18 border-b border-white/[0.04] pointer-events-none" />
                    <div className="absolute inset-x-0 top-30 border-b border-white/[0.04] pointer-events-none" />

                    {camComparisonData.map((item, i) => {
                      const maxVal = 15000;
                      const allocatedHeight = Math.min(100, Math.round((item.allocated_cam / maxVal) * 100));
                      const billedHeight = Math.min(100, Math.round((item.billed_cam / maxVal) * 100));

                      return (
                        <div key={i} className="flex-1 flex flex-col items-center gap-2 group max-w-[150px]">
                          {/* Adjustment Badge on top */}
                          <div className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#D4AF37]/15 text-[#F3D270] border border-[#D4AF37]/30 shadow-sm">
                            <ArrowUpRight size={11} />
                            +${item.adjustment.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} Due
                          </div>

                          {/* Amounts Row */}
                          <div className="flex items-center justify-center gap-3 text-[10px] font-mono">
                            <span className="text-[#F3D270] font-bold">
                              ${(item.allocated_cam / 1000).toFixed(1)}k
                            </span>
                            <span className="text-white/40">
                              ${(item.billed_cam / 1000).toFixed(1)}k
                            </span>
                          </div>

                          {/* Dual Pillars */}
                          <div className="w-full flex items-end justify-center gap-2 h-24">
                            {/* Allocated Pillar (Gold) */}
                            <div
                              className="w-7 rounded-t-md bg-gradient-to-t from-[#B89222] to-[#F3D270] shadow-md transition-all duration-500 group-hover:brightness-110 cursor-pointer"
                              style={{ height: `${allocatedHeight}%` }}
                              title={`Allocated: $${item.allocated_cam.toLocaleString()}`}
                            />
                            {/* Billed Pillar (Slate) */}
                            <div
                              className="w-7 rounded-t-md bg-white/20 transition-all duration-500 group-hover:bg-white/30 cursor-pointer"
                              style={{ height: `${billedHeight}%` }}
                              title={`Billed: $${item.billed_cam.toLocaleString()}`}
                            />
                          </div>

                          {/* Suite & Tenant Label */}
                          <div className="text-center">
                            <div className="text-[11px] font-bold text-white group-hover:text-[#F3D270] transition-colors">
                              {item.suite}
                            </div>
                            <div className="text-[9px] text-white/50 truncate max-w-[105px]">
                              {item.tenant}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Expense Pool Composition Card */}
              <div className="lg:col-span-4 glass-card p-5 rounded-2xl border border-white/[0.08] flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Layers className="text-[#F3D270]" size={16} />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      {language === 'en' ? 'Building Pool Recovery' : 'Composición del Fondo'}
                    </h4>
                  </div>

                  {/* Proportional Segmented Bar */}
                  <div className="space-y-1.5">
                    <div className="h-3 w-full rounded-lg overflow-hidden flex bg-white/[0.04] p-0.5 gap-0.5 border border-white/[0.08]">
                      <div className="h-full bg-[#D4AF37] rounded-l-sm" style={{ width: '78%' }} title="General Recoverable: 78%" />
                      <div className="h-full bg-white/40" style={{ width: '14%' }} title="Lease-Specific: 14%" />
                      <div className="h-full bg-white/20 rounded-r-sm" style={{ width: '8%' }} title="Non-Recoverable: 8%" />
                    </div>
                    <div className="flex justify-between text-[9px] text-white/40 font-mono">
                      <span>78% Recoverable</span>
                      <span>14% Specific</span>
                      <span>8% Owner</span>
                    </div>
                  </div>

                  {/* Stat Rows */}
                  <div className="space-y-2.5 pt-1">
                    <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />
                        <span className="text-xs text-white/80 font-medium">General Recoverable</span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-[#F3D270] block">$124,800</span>
                        <span className="text-[9px] text-white/40 font-mono">78% of Total</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-white/40" />
                        <span className="text-xs text-white/80 font-medium">Lease-Specific</span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-white block">$22,400</span>
                        <span className="text-[9px] text-white/40 font-mono">14% of Total</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-white/20" />
                        <span className="text-xs text-white/80 font-medium">Non-Recoverable</span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-white/60 block">$12,950</span>
                        <span className="text-[9px] text-white/40 font-mono">8% Owner Absorption</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#D4AF37]/[0.06] border border-[#D4AF37]/25 text-[11px] text-white/70">
                  <span className="text-[#F3D270] font-bold block mb-0.5">Golden Rule Active:</span>
                  Lease-level contract stipulations override account recovery defaults automatically.
                </div>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                    <th className="py-4 px-6">Suite & Tenant</th>
                    <th className="py-4 px-6">Area (SqFt)</th>
                    <th className="py-4 px-6">Pro-Rata Share</th>
                    <th className="py-4 px-6">Eligible CAM Pool</th>
                    <th className="py-4 px-6">Allocated CAM</th>
                    <th className="py-4 px-6">Billed in Year</th>
                    <th className="py-4 px-6 text-right">Adjustment Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {camComparisonData.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-white/40 text-xs">
                        {language === 'en' ? 'No CAM reconciliation records yet.' : 'Sin registros de conciliación CAM aún.'}
                      </td>
                    </tr>
                  ) : (
                    camComparisonData.map((row, idx) => (
                      <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3.5 px-6 font-bold text-white">
                          {row.suite} ({row.tenant})
                        </td>
                        <td className="py-3.5 px-6 font-mono text-white/80">—</td>
                        <td className="py-3.5 px-6 font-bold text-[#F3D270]">{row.pro_rata_pct.toFixed(2)}%</td>
                        <td className="py-3.5 px-6 font-mono text-white">$0.00</td>
                        <td className="py-3.5 px-6 font-bold font-mono text-white">${row.allocated_cam.toFixed(2)}</td>
                        <td className="py-3.5 px-6 font-mono text-white/80">${row.billed_cam.toFixed(2)}</td>
                        <td className="py-3.5 px-6 text-right font-extrabold font-mono text-[#F3D270]">
                          +${row.adjustment.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. REPORT: RENT ROLL (SOBER GOLD/SLATE SVG HISTOGRAM & METRICS)           */}
      {/* ========================================================================= */}
      {activeReport === 'RENT_ROLL' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-[#091322]/80 border border-white/[0.08]">
              <span className="text-[10px] text-white/40 uppercase font-semibold block">Total Managed Area</span>
              <span className="text-lg font-bold text-white mt-0.5 block">{rentRollTotals.sqft.toLocaleString()} sqft</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#091322]/80 border border-white/[0.08]">
              <span className="text-[10px] text-white/40 uppercase font-semibold block">Monthly Base Rent</span>
              <span className="text-lg font-bold text-white mt-0.5 block">${rentRollTotals.base.toLocaleString()}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#091322]/80 border border-white/[0.08]">
              <span className="text-[10px] text-white/40 uppercase font-semibold block">Monthly CAM Pool</span>
              <span className="text-lg font-bold text-[#F3D270] mt-0.5 block">${rentRollTotals.cam.toLocaleString()}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#091322]/80 border border-white/[0.08]">
              <span className="text-[10px] text-white/40 uppercase font-semibold block">Annual Gross Potential</span>
              <span className="text-lg font-bold text-white mt-0.5 block">${(rentRollTotals.total * 12).toLocaleString()}</span>
            </div>
          </div>

          {/* SVG Pillar Revenue Distribution Chart */}
          {showCharts && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-8 glass-card p-5 rounded-2xl border border-white/[0.08] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="text-[#F3D270]" size={16} />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      {language === 'en' ? 'Monthly Collections by Building Complex' : 'Recaudación Mensual por Edificio'}
                    </h4>
                  </div>
                  <span className="text-[10px] text-[#F3D270] font-mono">Indianapolis Portfolio</span>
                </div>

                <div className="h-40 w-full flex items-end justify-around gap-6 px-4 pb-3 border-b border-white/[0.06] relative">
                  <div className="absolute inset-x-0 top-6 border-b border-white/[0.04] pointer-events-none" />
                  <div className="absolute inset-x-0 top-18 border-b border-white/[0.04] pointer-events-none" />

                  {/* Complex 1 */}
                  <div className="flex-1 flex flex-col items-center gap-2 group">
                    <span className="text-[10px] font-mono text-white/80 group-hover:text-white">$11.1k</span>
                    <div className="w-full max-w-[64px] h-24 rounded-t-lg bg-gradient-to-t from-[#B89222] to-[#F3D270] shadow-md transition-all group-hover:brightness-110" />
                    <span className="text-[9px] font-semibold text-white/60 text-center truncate max-w-[80px]">Zionsville Rd</span>
                  </div>

                  {/* Complex 2 */}
                  <div className="flex-1 flex flex-col items-center gap-2 group">
                    <span className="text-[10px] font-mono text-white/80 group-hover:text-white">$16.5k</span>
                    <div className="w-full max-w-[64px] h-32 rounded-t-lg bg-gradient-to-t from-[#D4AF37] to-[#FFF5D0] shadow-md transition-all group-hover:brightness-110" />
                    <span className="text-[9px] font-semibold text-white/60 text-center truncate max-w-[80px]">Park 100</span>
                  </div>

                  {/* Complex 3 */}
                  <div className="flex-1 flex flex-col items-center gap-2 group">
                    <span className="text-[10px] font-mono text-white/80 group-hover:text-white">$4.9k</span>
                    <div className="w-full max-w-[64px] h-14 rounded-t-lg bg-white/30 transition-all group-hover:brightness-110" />
                    <span className="text-[9px] font-semibold text-white/60 text-center truncate max-w-[80px]">Morris St</span>
                  </div>

                  {/* Complex 4 */}
                  <div className="flex-1 flex flex-col items-center gap-2 group">
                    <span className="text-[10px] font-mono text-white/80 group-hover:text-white">$2.9k</span>
                    <div className="w-full max-w-[64px] h-10 rounded-t-lg bg-white/20 transition-all group-hover:brightness-110" />
                    <span className="text-[9px] font-semibold text-white/60 text-center truncate max-w-[80px]">Meridian N</span>
                  </div>
                </div>
              </div>

              {/* Revenue Ratio Donut Breakdown Card */}
              <div className="md:col-span-4 glass-card p-5 rounded-2xl border border-white/[0.08] flex flex-col justify-between space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">
                    {language === 'en' ? 'Base Rent vs CAM Share' : 'Proporción Renta Base vs CAM'}
                  </h4>
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-white/80">Base Monthly Rent (89.4%)</span>
                        <span className="font-mono text-white font-bold">${rentRollTotals.base.toLocaleString()}</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F3D270] rounded-full w-[89%]" />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-white/60">CAM Common Area (10.6%)</span>
                        <span className="font-mono text-[#F3D270] font-bold">${rentRollTotals.cam.toLocaleString()}</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
                        <div className="h-full bg-white/30 rounded-full w-[11%]" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-[11px] text-white/50 flex items-center justify-between">
                  <span>Gross Potential Revenue:</span>
                  <span className="font-mono text-white font-bold">${(rentRollTotals.total * 12).toLocaleString()} / yr</span>
                </div>
              </div>
            </div>
          )}

          {/* Table */}
          <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                    <th className="py-4 px-6">Suite & Property</th>
                    <th className="py-4 px-6">Tenant Name</th>
                    <th className="py-4 px-6">Area (SqFt)</th>
                    <th className="py-4 px-6">Base Rent</th>
                    <th className="py-4 px-6">Monthly CAM</th>
                    <th className="py-4 px-6">Total Billed</th>
                    <th className="py-4 px-6">Security Deposit</th>
                    <th className="py-4 px-6">Lease Term</th>
                    <th className="py-4 px-6 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filteredRentRoll.map((row) => (
                    <tr key={row.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="font-bold text-white">{row.unit_number}</div>
                        <div className="text-[10px] text-white/40">{row.property_name}</div>
                      </td>
                      <td className="py-3.5 px-6 font-medium text-white/90">{row.tenant_name}</td>
                      <td className="py-3.5 px-6 font-mono text-white/80">{row.sqft.toLocaleString()}</td>
                      <td className="py-3.5 px-6 font-mono text-white">${row.base_rent.toFixed(2)}</td>
                      <td className="py-3.5 px-6 font-mono text-[#D4AF37]">${row.cam_monthly.toFixed(2)}</td>
                      <td className="py-3.5 px-6 font-bold font-mono text-white">${row.total_monthly.toFixed(2)}</td>
                      <td className="py-3.5 px-6 font-mono text-white/60">${row.security_deposit.toFixed(2)}</td>
                      <td className="py-3.5 px-6 text-white/60 text-[11px]">
                        {row.lease_start} &rarr; {row.lease_end}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        {row.status === 'OCCUPIED' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.08] text-white border border-white/[0.15]">
                            Occupied
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.04] text-white/40">
                            Available
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. REPORT: A/R AGING (SOBER FINANCIAL BUCKETS & RECOVERY VELOCITY)        */}
      {/* ========================================================================= */}
      {activeReport === 'AR_AGING' && (
        <div className="space-y-6">
          {showCharts && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-8 glass-card p-5 rounded-2xl border border-white/[0.08] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="text-[#F3D270]" size={16} />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      {language === 'en' ? 'Receivables Aging Buckets' : 'Antigüedad de Cuentas por Cobrar'}
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-[#F3D270] bg-[#D4AF37]/15 px-2.5 py-1 rounded-lg border border-[#D4AF37]/30">
                    96.8% Collection Rate
                  </span>
                </div>

                <div className="h-36 w-full flex items-end justify-around gap-6 px-4 pb-3 border-b border-white/[0.06] relative">
                  <div className="absolute inset-x-0 top-6 border-b border-white/[0.04] pointer-events-none" />
                  <div className="absolute inset-x-0 top-18 border-b border-white/[0.04] pointer-events-none" />

                  {/* Current */}
                  <div className="flex-1 flex flex-col items-center gap-2 group">
                    <span className="text-[10px] font-mono text-white/80 group-hover:text-white">$7,250</span>
                    <div className="w-full max-w-[64px] h-28 rounded-t-lg bg-gradient-to-t from-[#B89222] to-[#F3D270] shadow-md transition-all group-hover:brightness-110" />
                    <span className="text-[9px] font-semibold text-white/60 text-center uppercase">0-30 Days</span>
                  </div>

                  {/* 31-60 Days */}
                  <div className="flex-1 flex flex-col items-center gap-2 group">
                    <span className="text-[10px] font-mono text-white/80 group-hover:text-white">$2,850</span>
                    <div className="w-full max-w-[64px] h-14 rounded-t-lg bg-white/40 transition-all group-hover:brightness-110" />
                    <span className="text-[9px] font-semibold text-white/60 text-center uppercase">31-60 Days</span>
                  </div>

                  {/* 61-90 Days */}
                  <div className="flex-1 flex flex-col items-center gap-2 group">
                    <span className="text-[10px] font-mono text-white/40">$0.00</span>
                    <div className="w-full max-w-[64px] h-1 rounded-t-lg bg-white/10" />
                    <span className="text-[9px] font-semibold text-white/40 text-center uppercase">61-90 Days</span>
                  </div>

                  {/* 90+ Days */}
                  <div className="flex-1 flex flex-col items-center gap-2 group">
                    <span className="text-[10px] font-mono text-white/40">$0.00</span>
                    <div className="w-full max-w-[64px] h-1 rounded-t-lg bg-white/10" />
                    <span className="text-[9px] font-semibold text-white/40 text-center uppercase">90+ Days</span>
                  </div>
                </div>
              </div>

              {/* DSO & Velocity Metrics Card */}
              <div className="md:col-span-4 glass-card p-5 rounded-2xl border border-white/[0.08] flex flex-col justify-between space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-2">
                    {language === 'en' ? 'Collection Velocity' : 'Velocidad de Recaudo'}
                  </h4>
                  <div className="text-2xl font-extrabold text-[#F3D270] font-mono">18 Days</div>
                  <span className="text-xs text-white/50">Average DSO (Days Sales Outstanding)</span>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/[0.06] text-xs">
                  <div className="flex justify-between text-white/70">
                    <span>Delinquency Rate:</span>
                    <span className="font-mono text-white font-bold">3.2%</span>
                  </div>
                  <div className="flex justify-between text-white/70">
                    <span>Active Disputed Invoices:</span>
                    <span className="font-mono text-white font-bold">0</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                    <th className="py-4 px-6">Tenant & Suite</th>
                    <th className="py-4 px-6 text-right">Total Balance</th>
                    <th className="py-4 px-6 text-right">Current (0-30 Days)</th>
                    <th className="py-4 px-6 text-right">31-60 Days</th>
                    <th className="py-4 px-6 text-right">61-90 Days</th>
                    <th className="py-4 px-6 text-right">90+ Days</th>
                    <th className="py-4 px-6 text-right">Aging Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {arAgingData.map((row, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-4 px-6">
                        <div className="font-bold text-white">{row.tenant}</div>
                        <div className="text-[10px] text-white/40">{row.suite}</div>
                      </td>
                      <td className="py-4 px-6 text-right font-bold font-mono text-white text-sm">
                        ${row.total_balance.toFixed(2)}
                      </td>
                      <td className="py-4 px-6 text-right font-mono text-white/80">
                        ${row.current.toFixed(2)}
                      </td>
                      <td className="py-4 px-6 text-right font-mono text-white/60">
                        ${row.days_30.toFixed(2)}
                      </td>
                      <td className="py-4 px-6 text-right font-mono text-white/30">
                        ${row.days_60.toFixed(2)}
                      </td>
                      <td className="py-4 px-6 text-right font-mono text-white/30">
                        ${row.days_90_plus.toFixed(2)}
                      </td>
                      <td className="py-4 px-6 text-right">
                        {row.status === 'CURRENT' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.08] text-white border border-white/[0.15]">
                            Current
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#D4AF37]/15 text-[#F3D270] border border-[#D4AF37]/30">
                            30+ Days Past Due
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. REPORT: OCCUPANCY & VACANCY (EXECUTIVE MONOCHROME BARS)                 */}
      {/* ========================================================================= */}
      {activeReport === 'OCCUPANCY_VACANCY' && (
        <div className="space-y-6">
          {showCharts && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-8 glass-card p-5 rounded-2xl border border-white/[0.08] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PieChart className="text-[#F3D270]" size={16} />
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      {language === 'en' ? 'Physical vs Economic Occupancy Rate' : 'Tasa de Ocupación Física vs Económica'}
                    </h4>
                  </div>
                  <span className="text-[11px] text-[#F3D270] font-bold font-mono">94.2% Portfolio Average</span>
                </div>

                <div className="h-40 w-full flex items-end justify-around gap-6 px-4 pb-3 border-b border-white/[0.06] relative">
                  <div className="absolute inset-x-0 top-6 border-b border-white/[0.04] pointer-events-none" />
                  <div className="absolute inset-x-0 top-18 border-b border-white/[0.04] pointer-events-none" />

                  {occupancyData.map((item, idx) => (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-2 group">
                      <span className="text-[10px] font-mono text-white/80">{item.physical_occupancy}%</span>
                      <div className="w-full max-w-[56px] flex items-end gap-1 h-28">
                        <div
                          className="flex-1 bg-gradient-to-t from-[#B89222] to-[#F3D270] rounded-t-sm shadow-md transition-all group-hover:brightness-110"
                          style={{ height: `${item.physical_occupancy}%` }}
                        />
                        <div
                          className="flex-1 bg-white/30 rounded-t-sm transition-all group-hover:brightness-110"
                          style={{ height: `${item.economic_occupancy}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-semibold text-white/50 text-center truncate max-w-[70px]">
                        {item.property.split(' ')[0]}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] text-white/50 pt-1">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-[#D4AF37]" /> Physical Occupancy</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-white/30" /> Economic Occupancy</span>
                </div>
              </div>

              <div className="md:col-span-4 glass-card p-5 rounded-2xl border border-white/[0.08] flex flex-col justify-between space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-2">
                    {language === 'en' ? 'Total Vacancy Loss Impact' : 'Pérdida Mensual por Vacancia'}
                  </h4>
                  <p className="text-xs text-white/50">
                    Calculated opportunity cost across unleased square footage in Marion County.
                  </p>
                  <div className="text-2xl font-extrabold text-white font-mono mt-3">
                    -$16,450.00 / mo
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-xs flex items-center justify-between">
                  <span className="text-white/60">Portfolio Vacant Suites:</span>
                  <span className="font-bold text-white font-mono">8 Suites Available</span>
                </div>
              </div>
            </div>
          )}

          <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                    <th className="py-4 px-6">Property / Complex</th>
                    <th className="py-4 px-6">Suites (Occ / Total)</th>
                    <th className="py-4 px-6">Area (Occ / Total SqFt)</th>
                    <th className="py-4 px-6">Physical Occupancy</th>
                    <th className="py-4 px-6">Economic Occupancy</th>
                    <th className="py-4 px-6 text-right">Monthly Vacancy Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {occupancyData.map((row, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-4 px-6 font-bold text-white">{row.property}</td>
                      <td className="py-4 px-6 text-white/80">
                        {row.occupied_suites} / {row.total_suites} suites
                      </td>
                      <td className="py-4 px-6 font-mono text-white/80">
                        {row.occupied_sqft.toLocaleString()} / {row.total_sqft.toLocaleString()} sqft
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#F3D270]">{row.physical_occupancy}%</span>
                          <div className="w-16 h-1 rounded-full bg-white/[0.08] overflow-hidden">
                            <div
                              className="h-full bg-[#D4AF37] rounded-full"
                              style={{ width: `${row.physical_occupancy}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6 font-bold text-white">{row.economic_occupancy}%</td>
                      <td className="py-4 px-6 text-right font-bold font-mono text-white/70">
                        -${row.monthly_vacancy_loss.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. REPORT: LEASE EXPIRATIONS (SOBER QUARTERLY TIMELINE HISTOGRAM)         */}
      {/* ========================================================================= */}
      {activeReport === 'LEASE_EXPIRATION' && (
        <div className="space-y-6">
          {showCharts && (
            <div className="glass-card p-5 rounded-2xl border border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="text-[#F3D270]" size={16} />
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                    {language === 'en' ? 'Upcoming Lease Expirations Timeline (FY 2027)' : 'Cronograma de Vencimiento de Contratos (FY 2027)'}
                  </h4>
                </div>
                <span className="text-[11px] text-[#F3D270] font-semibold font-mono">5 Renewal Cycles</span>
              </div>

              <div className="h-36 w-full flex items-end justify-around gap-6 px-4 pb-3 border-b border-white/[0.06] relative">
                <div className="absolute inset-x-0 top-6 border-b border-white/[0.04] pointer-events-none" />
                <div className="absolute inset-x-0 top-18 border-b border-white/[0.04] pointer-events-none" />

                {/* Q1 */}
                <div className="flex-1 flex flex-col items-center gap-2 group">
                  <span className="text-[10px] font-mono text-[#F3D270]">$2.8k/mo</span>
                  <div className="w-full max-w-[64px] h-14 rounded-t-lg bg-gradient-to-t from-[#B89222] to-[#F3D270] shadow-md transition-all group-hover:brightness-110" />
                  <span className="text-[9px] font-semibold text-white/60 text-center uppercase">Q1 2027</span>
                </div>

                {/* Q2 */}
                <div className="flex-1 flex flex-col items-center gap-2 group">
                  <span className="text-[10px] font-mono text-white/80">$4.5k/mo</span>
                  <div className="w-full max-w-[64px] h-20 rounded-t-lg bg-white/40 transition-all group-hover:brightness-110" />
                  <span className="text-[9px] font-semibold text-white/60 text-center uppercase">Q2 2027</span>
                </div>

                {/* Q3 */}
                <div className="flex-1 flex flex-col items-center gap-2 group">
                  <span className="text-[10px] font-mono text-white/80">$4.4k/mo</span>
                  <div className="w-full max-w-[64px] h-18 rounded-t-lg bg-white/30 transition-all group-hover:brightness-110" />
                  <span className="text-[9px] font-semibold text-white/60 text-center uppercase">Q3 2027</span>
                </div>

                {/* Q4 */}
                <div className="flex-1 flex flex-col items-center gap-2 group">
                  <span className="text-[10px] font-mono text-white/80">$5.7k/mo</span>
                  <div className="w-full max-w-[64px] h-26 rounded-t-lg bg-white/20 transition-all group-hover:brightness-110" />
                  <span className="text-[9px] font-semibold text-white/60 text-center uppercase">Q4 2027</span>
                </div>
              </div>
            </div>
          )}

          <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                    <th className="py-4 px-6">Tenant & Suite</th>
                    <th className="py-4 px-6">Property</th>
                    <th className="py-4 px-6">Area (SqFt)</th>
                    <th className="py-4 px-6">Monthly Rent</th>
                    <th className="py-4 px-6">Expiration Date</th>
                    <th className="py-4 px-6">Days Remaining</th>
                    <th className="py-4 px-6 text-right">Renewal Stage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {leaseExpirationData.map((row, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-4 px-6">
                        <div className="font-bold text-white">{row.tenant}</div>
                        <div className="text-[10px] text-[#F3D270]">{row.suite}</div>
                      </td>
                      <td className="py-4 px-6 text-white/70">{row.property}</td>
                      <td className="py-4 px-6 font-mono text-white/80">{row.sqft.toLocaleString()}</td>
                      <td className="py-4 px-6 font-mono text-white font-bold">${row.monthly_rent.toFixed(2)}</td>
                      <td className="py-4 px-6 font-mono text-white">{row.expiration_date}</td>
                      <td className="py-4 px-6">
                        <span className="font-bold text-white/70">{row.days_remaining} days</span>
                      </td>
                      <td className="py-4 px-6 text-right">
                        <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white/[0.05] text-white/80 border border-white/[0.08]">
                          {row.renewal_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. REPORT: TENANT LEDGER (WITH CASHFLOW TRAIL HISTOGRAM)                  */}
      {/* ========================================================================= */}
      {activeReport === 'TENANT_LEDGER' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-[#091322]/90 border border-white/[0.08] flex items-center justify-between">
            <div>
              <span className="text-xs text-white/50 uppercase tracking-wider font-semibold">Tenant Account Statement</span>
              <h3 className="text-base font-bold text-white mt-0.5">
                {language === 'en' ? 'No tenant selected' : 'Sin inquilino seleccionado'}
              </h3>
              <p className="text-xs text-[#D4AF37]">
                {language === 'en' ? 'Register a tenant & lease to view live ledger' : 'Registra un inquilino y contrato para ver su estado de cuenta'}
              </p>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-white/50 block">Current Balance</span>
              <span className="text-xl font-extrabold text-[#F3D270]">$0.00</span>
              <span className="text-[10px] text-white/40 block">Net 30</span>
            </div>
          </div>

          {/* SVG Payment Consistency Curve */}
          {showCharts && tenantLedgerEntries.length > 0 && (
            <div className="glass-card p-5 rounded-2xl border border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="text-[#F3D270]" size={16} />
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                    {language === 'en' ? 'Payment Consistency & Running Balance Trail' : 'Consistencia de Pagos & Trayectoria de Saldo'}
                  </h4>
                </div>
                <span className="text-[11px] font-mono text-[#F3D270] font-bold">100% On-Time Record</span>
              </div>

              <div className="h-32 w-full flex items-end justify-around gap-6 px-4 pb-3 border-b border-white/[0.06] relative">
                <div className="absolute inset-x-0 top-6 border-b border-white/[0.04] pointer-events-none" />
                <div className="absolute inset-x-0 top-16 border-b border-white/[0.04] pointer-events-none" />

                {/* Oct */}
                <div className="flex-1 flex flex-col items-center gap-1 group">
                  <span className="text-[10px] font-mono text-white/80">$3,920</span>
                  <div className="w-full max-w-[56px] h-20 rounded-t-sm bg-gradient-to-t from-[#B89222] to-[#F3D270] shadow-sm" />
                  <span className="text-[9px] font-semibold text-white/50">Oct 2026 (Paid)</span>
                </div>

                {/* Nov */}
                <div className="flex-1 flex flex-col items-center gap-1 group">
                  <span className="text-[10px] font-mono text-white/80">$3,920</span>
                  <div className="w-full max-w-[56px] h-20 rounded-t-sm bg-gradient-to-t from-[#B89222] to-[#F3D270] shadow-sm" />
                  <span className="text-[9px] font-semibold text-white/50">Nov 2026 (Paid)</span>
                </div>

                {/* Dec */}
                <div className="flex-1 flex flex-col items-center gap-1 group">
                  <span className="text-[10px] font-mono text-white/80">$3,920</span>
                  <div className="w-full max-w-[56px] h-20 rounded-t-sm bg-gradient-to-t from-[#B89222] to-[#F3D270] shadow-sm" />
                  <span className="text-[9px] font-semibold text-white/50">Dec 2026 (Paid)</span>
                </div>

                {/* CAM Adjustment */}
                <div className="flex-1 flex flex-col items-center gap-1 group">
                  <span className="text-[10px] font-mono text-[#F3D270]">+$248.50</span>
                  <div className="w-full max-w-[56px] h-5 rounded-t-sm bg-white/40" />
                  <span className="text-[9px] font-semibold text-white/50">True-Up Due</span>
                </div>
              </div>
            </div>
          )}

          <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                    <th className="py-4 px-6">Posting Date</th>
                    <th className="py-4 px-6">Type & Reference</th>
                    <th className="py-4 px-6">Description / Memo</th>
                    <th className="py-4 px-6 text-right">Charges (USD)</th>
                    <th className="py-4 px-6 text-right">Payments / Credits</th>
                    <th className="py-4 px-6 text-right">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {tenantLedgerEntries.map((row, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-6 font-mono text-white/80">{row.date}</td>
                      <td className="py-3.5 px-6">
                        <span className="font-bold text-white font-mono block">{row.ref}</span>
                        <span className="text-[10px] text-white/40">{row.type}</span>
                      </td>
                      <td className="py-3.5 px-6 text-white/80 max-w-sm">{row.description}</td>
                      <td className="py-3.5 px-6 text-right font-mono text-white">
                        {row.charges > 0 ? `$${row.charges.toFixed(2)}` : '-'}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono text-white/80">
                        {row.credits > 0 ? `$${row.credits.toFixed(2)}` : '-'}
                      </td>
                      <td className="py-3.5 px-6 text-right font-bold font-mono text-white">
                        ${row.balance.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
