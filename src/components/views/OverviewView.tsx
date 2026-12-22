'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  DoorClosed,
  Percent,
  CalendarClock,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Filter,
  RotateCcw,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import {
  FinancialOverviewPanel,
  OverviewFinancialsData,
} from '@/components/dashboard/FinancialOverviewPanel';
import {
  CriticalAlertsPanel,
  OverviewAlertItem,
} from '@/components/dashboard/CriticalAlertsPanel';
import {
  MaintenanceRequestSummaryCard,
  LeasingAvailabilityCard,
  MaintenanceSummaryData,
  LeasingSummaryData,
} from '@/components/dashboard/MaintenanceAndLeasingPanels';

interface OverviewApiPayload {
  success: boolean;
  filters: {
    legal_entities: string[];
    properties: Array<{ id: number; name: string; legal_name: string; type: string }>;
    active: {
      legal_entity: string;
      property_id: string;
      property_type: string;
      range: string;
      from: string;
      to: string;
    };
  };
  kpis: {
    totalProperties: number;
    commercialProperties: number;
    residentialProperties: number;
    totalUnits: number;
    occupiedUnits: number;
    availableUnits: number;
    occupancyRateUnits: number;
    occupancyRateSqft: number;
    occupiedSqft: number;
    totalSqft: number;
    monthlyRentBilled: number;
    monthlyRentCollected: number;
    outstandingTotal: number;
    outstandingPending: number;
    outstandingOverdue: number;
    upcomingLeaseExpirations: {
      total90: number;
      days30: number;
      days60: number;
      days90: number;
    };
  };
  financials: OverviewFinancialsData;
  maintenance: MaintenanceSummaryData;
  alerts: OverviewAlertItem[];
  leasing: LeasingSummaryData;
}

interface OverviewViewProps {
  stats: Record<string, unknown>;
  properties?: unknown[];
  invoices?: unknown[];
  tickets: unknown[];
  onOpenNewSuite?: () => void;
  onShareProperty?: (property: { id: number; name: string; address: string }) => void;
  onNavigateTab: (tab: string) => void;
}

const fmtUsd = (val: number) =>
  `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigateTab }) => {
  const { language } = useLanguage();

  // Portfolio Filters State
  const [legalEntity, setLegalEntity] = useState<string>('ALL');
  const [propertyId, setPropertyId] = useState<string>('ALL');
  const [propertyType, setPropertyType] = useState<string>('ALL');
  const [dateRange, setDateRange] = useState<string>('ALL_TIME');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');

  const [data, setData] = useState<OverviewApiPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      legal_entity: legalEntity,
      property_id: propertyId,
      property_type: propertyType,
      range: dateRange,
    });
    if (dateRange === 'CUSTOM' && customFrom && customTo) {
      params.set('from', customFrom);
      params.set('to', customTo);
    }

    fetch(`/api/overview?${params.toString()}`)
      .then((res) => res.json())
      .then((payload: OverviewApiPayload) => {
        if (active && payload.success) {
          setData(payload);
        }
      })
      .catch((err) => {
        console.error('Overview fetch error:', err);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [legalEntity, propertyId, propertyType, dateRange, customFrom, customTo]);

  const hasActiveFilters =
    legalEntity !== 'ALL' ||
    propertyId !== 'ALL' ||
    propertyType !== 'ALL' ||
    dateRange !== 'ALL_TIME';

  const handleResetFilters = () => {
    setLegalEntity('ALL');
    setPropertyId('ALL');
    setPropertyType('ALL');
    setDateRange('ALL_TIME');
    setCustomFrom('');
    setCustomTo('');
  };

  if (isLoading && !data) {
    return (
      <div className="space-y-5 w-full animate-pulse">
        <div className="h-14 rounded-2xl bg-white/[0.04] border border-white/[0.06]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white/[0.04] border border-white/[0.06]" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-white/[0.04] border border-white/[0.06]" />
      </div>
    );
  }

  if (!data) return null;

  const { kpis, financials, maintenance, alerts, leasing, filters } = data;

  const filteredPropertyOptions =
    legalEntity === 'ALL'
      ? filters.properties
      : filters.properties.filter((p) => p.legal_name === legalEntity);

  return (
    <div className="space-y-6 w-full">
      {/* ========================================================================= */}
      {/* BAND 1: PORTFOLIO SCOPE FILTER BAR                                        */}
      {/* ========================================================================= */}
      <div className="glass-card rounded-2xl border border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#F3D270] uppercase tracking-wider">
          <Filter size={13} />
          <span>{language === 'en' ? 'Portfolio' : 'Portafolio'}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
          {/* Ownership Company (Legal Entity) */}
          <select
            value={legalEntity}
            onChange={(e) => {
              setLegalEntity(e.target.value);
              setPropertyId('ALL');
            }}
            aria-label="Ownership Company"
            className="px-3 py-1.5 rounded-xl bg-[#070D18]/90 border border-white/[0.1] text-xs text-white focus:border-[#D4AF37] outline-none cursor-pointer"
          >
            <option value="ALL">
              {language === 'en' ? 'All Ownership Companies' : 'Todas las Compañías (LLC)'}
            </option>
            {filters.legal_entities.map((entity) => (
              <option key={entity} value={entity}>
                {entity}
              </option>
            ))}
          </select>

          {/* Property Selector */}
          <select
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            aria-label="Property"
            className="px-3 py-1.5 rounded-xl bg-[#070D18]/90 border border-white/[0.1] text-xs text-white focus:border-[#D4AF37] outline-none cursor-pointer max-w-[230px]"
          >
            <option value="ALL">
              {language === 'en' ? 'All Properties' : 'Todas las Propiedades'}
            </option>
            {filteredPropertyOptions.map((prop) => (
              <option key={prop.id} value={String(prop.id)}>
                {prop.name}
              </option>
            ))}
          </select>

          {/* Property Type (Commercial / Residential) */}
          <select
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
            aria-label="Property Type"
            className="px-3 py-1.5 rounded-xl bg-[#070D18]/90 border border-white/[0.1] text-xs text-white focus:border-[#D4AF37] outline-none cursor-pointer"
          >
            <option value="ALL">
              {language === 'en' ? 'Commercial & Residential' : 'Comercial y Residencial'}
            </option>
            <option value="Commercial">
              {language === 'en' ? 'Commercial' : 'Comercial'}
            </option>
            <option value="Residential">
              {language === 'en' ? 'Residential' : 'Residencial'}
            </option>
          </select>

          {/* Date Range */}
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            aria-label="Date Range"
            className="px-3 py-1.5 rounded-xl bg-[#070D18]/90 border border-white/[0.1] text-xs text-white focus:border-[#D4AF37] outline-none cursor-pointer"
          >
            <option value="ALL_TIME">
              {language === 'en' ? 'All Periods (Consolidated)' : 'Todo el Período'}
            </option>
            <option value="THIS_MONTH">
              {language === 'en' ? 'This Month' : 'Este Mes'}
            </option>
            <option value="QUARTER">
              {language === 'en' ? 'Current Quarter' : 'Trimestre Actual'}
            </option>
            <option value="YTD">
              {language === 'en' ? 'Year to Date (YTD)' : 'Año en Curso (YTD)'}
            </option>
            <option value="CUSTOM">
              {language === 'en' ? 'Custom Range...' : 'Rango Personalizado...'}
            </option>
          </select>

          {dateRange === 'CUSTOM' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-[#070D18]/90 border border-white/[0.1] text-xs text-white focus:border-[#D4AF37] outline-none"
              />
              <span className="text-white/40 text-xs">–</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-[#070D18]/90 border border-white/[0.1] text-xs text-white focus:border-[#D4AF37] outline-none"
              />
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-2.5 py-1.5 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#F3D270] border border-[#D4AF37]/30 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw size={12} />
              <span>{language === 'en' ? 'Reset' : 'Limpiar'}</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* BAND 2: MAIN INDICATORS (7 EXECUTIVE KPIs — 4 TOP + 3 FINANCIAL)          */}
      {/* ========================================================================= */}
      <div className="space-y-3.5">
        {/* Row 1: Portfolio, Units, Occupancy (Units & SF), Upcoming Lease Expirations */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* KPI 1: Total Properties (Commercial & Residential) */}
          <div
            onClick={() => onNavigateTab('properties')}
            className="glass-card rounded-2xl border border-white/[0.08] hover:border-[#D4AF37]/35 p-4 transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                {language === 'en' ? 'Total Properties' : 'Total Propiedades'}
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#F3D270]">
                <Building2 size={15} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-white mt-2 font-mono">
              {kpis.totalProperties}
            </div>
            <div className="flex items-center gap-2 mt-2 text-[11px]">
              <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-white/80 font-medium">
                {kpis.commercialProperties} {language === 'en' ? 'Commercial' : 'Comercial'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/[0.04] text-white/60 font-medium">
                {kpis.residentialProperties} {language === 'en' ? 'Residential' : 'Residencial'}
              </span>
            </div>
          </div>

          {/* KPI 2: Total Units (Occupied & Available) */}
          <div
            onClick={() => onNavigateTab('properties')}
            className="glass-card rounded-2xl border border-white/[0.08] hover:border-[#D4AF37]/35 p-4 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                {language === 'en' ? 'Total Units' : 'Total Unidades'}
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#F3D270]">
                <DoorClosed size={15} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-white mt-2 font-mono">
              {kpis.totalUnits}
            </div>
            <div className="flex items-center gap-2 mt-2 text-[11px]">
              <span className="text-white/75 font-medium">
                {kpis.occupiedUnits} {language === 'en' ? 'Occupied' : 'Ocupadas'}
              </span>
              <span className="text-white/30">·</span>
              <span className="text-white/55 font-medium">
                {kpis.availableUnits} {language === 'en' ? 'Available' : 'Disponibles'}
              </span>
            </div>
          </div>

          {/* KPI 3: Occupancy Rate (By Units & By Surface Area SF) */}
          <div
            onClick={() => onNavigateTab('reports')}
            className="glass-card rounded-2xl border border-white/[0.08] hover:border-[#D4AF37]/35 p-4 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                {language === 'en' ? 'Occupancy Rate' : 'Tasa de Ocupación'}
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#F3D270]">
                <Percent size={15} />
              </div>
            </div>
            <div className="flex items-baseline gap-3 mt-2">
              <div>
                <span className="text-2xl font-extrabold text-white font-mono">
                  {kpis.occupancyRateUnits}%
                </span>
                <span className="text-[10px] text-white/45 ml-1 uppercase">Units</span>
              </div>
              <div className="pl-3 border-l border-white/[0.1]">
                <span className="text-lg font-extrabold text-[#F3D270] font-mono">
                  {kpis.occupancyRateSqft}%
                </span>
                <span className="text-[10px] text-white/45 ml-1 uppercase">SF</span>
              </div>
            </div>
            <div className="text-[11px] text-white/45 font-mono mt-1.5">
              {Math.round(kpis.occupiedSqft).toLocaleString('en-US')} /{' '}
              {Math.round(kpis.totalSqft).toLocaleString('en-US')} SF
            </div>
          </div>

          {/* KPI 4: Upcoming Lease Expirations */}
          <div
            onClick={() => onNavigateTab('tenants')}
            className="glass-card rounded-2xl border border-white/[0.08] hover:border-[#D4AF37]/35 p-4 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                {language === 'en' ? 'Upcoming Lease Expirations' : 'Vencimientos de Contrato'}
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#F3D270]">
                <CalendarClock size={15} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-white mt-2 font-mono">
              {kpis.upcomingLeaseExpirations.total90}
            </div>
            <div className="flex items-center gap-2 mt-2 text-[10px] font-mono font-semibold">
              <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-white/70">
                30d: {kpis.upcomingLeaseExpirations.days30}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-white/70">
                60d: {kpis.upcomingLeaseExpirations.days60}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-white/70">
                90d: {kpis.upcomingLeaseExpirations.days90}
              </span>
            </div>
          </div>
        </div>

        {/* Row 2: Monthly Rent Billed, Monthly Rent Collected, Outstanding Balance (Pending vs Overdue) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* KPI 5: Monthly Rent Billed */}
          <div
            onClick={() => onNavigateTab('billing')}
            className="glass-card rounded-2xl border border-white/[0.08] hover:border-[#D4AF37]/35 p-4 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                {language === 'en' ? 'Monthly Rent Billed' : 'Renta Mensual Facturada'}
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.05] border border-white/[0.1] flex items-center justify-center text-[#F3D270]">
                <Receipt size={15} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-white mt-2 font-mono">
              {fmtUsd(kpis.monthlyRentBilled)}
            </div>
            <div className="text-[11px] text-white/45 mt-1.5">
              {language === 'en'
                ? 'Base Rent + NNN/CAM invoiced in period'
                : 'Renta Base + NNN/CAM facturados en período'}
            </div>
          </div>

          {/* KPI 6: Monthly Rent Collected */}
          <div
            onClick={() => onNavigateTab('billing')}
            className="glass-card rounded-2xl border border-white/[0.08] hover:border-[#D4AF37]/35 p-4 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                {language === 'en' ? 'Monthly Rent Collected' : 'Renta Mensual Cobrada'}
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#F3D270]">
                <CheckCircle2 size={15} />
              </div>
            </div>
            <div className="flex items-baseline justify-between mt-2">
              <span className="text-2xl font-extrabold text-white font-mono">
                {fmtUsd(kpis.monthlyRentCollected)}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-white/[0.05] text-[#F3D270] border border-white/[0.1]">
                {financials.collectionRate.toFixed(1)}%
              </span>
            </div>
            <div className="text-[11px] text-white/45 mt-1.5">
              {language === 'en'
                ? 'Reconciled rent & CAM collections'
                : 'Cobros conciliados de renta y CAM'}
            </div>
          </div>

          {/* KPI 7: Outstanding Balance (Pending vs Overdue) */}
          <div
            onClick={() => onNavigateTab('billing')}
            className="glass-card rounded-2xl border border-white/[0.08] hover:border-[#D4AF37]/35 p-4 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                {language === 'en' ? 'Outstanding Balance' : 'Saldo Pendiente'}
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#F3D270]">
                <AlertCircle size={15} />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-white mt-2 font-mono">
              {fmtUsd(kpis.outstandingTotal)}
            </div>
            <div className="flex items-center gap-3 mt-1.5 text-[11px] font-mono">
              <span className="text-white/70 font-medium">
                {language === 'en' ? 'Pending:' : 'Pendiente:'} {fmtUsd(kpis.outstandingPending)}
              </span>
              <span className="text-white/25">|</span>
              <span className={kpis.outstandingOverdue > 0 ? 'text-rose-400 font-semibold' : 'text-white/55 font-medium'}>
                {language === 'en' ? 'Overdue:' : 'Vencido:'} {fmtUsd(kpis.outstandingOverdue)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* BAND 3: FINANCIAL OVERVIEW + MONTHLY P&L CHART & A/R                      */}
      {/* ========================================================================= */}
      <FinancialOverviewPanel financials={financials} onNavigateTab={onNavigateTab} />

      {/* ========================================================================= */}
      {/* BAND 4: CRITICAL ALERTS + COMPACT MAINTENANCE + LEASING & AVAILABILITY    */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 w-full items-start">
        <div className="xl:col-span-2">
          <CriticalAlertsPanel alerts={alerts} onNavigateTab={onNavigateTab} />
        </div>

        <div className="space-y-5">
          <MaintenanceRequestSummaryCard
            data={maintenance}
            onNavigateMaintenance={() => onNavigateTab('maintenance')}
          />

          <LeasingAvailabilityCard
            data={leasing}
            onNavigateProperties={() => onNavigateTab('properties')}
          />
        </div>
      </div>
    </div>
  );
};
