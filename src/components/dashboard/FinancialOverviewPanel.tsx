'use client';

import React, { useState } from 'react';
import {
  TrendingUp,
  ShieldCheck,
  ArrowUpRight,
  Landmark,
  BarChart3,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export interface OverviewFinancialsData {
  baseRent: number;
  camCharges: number;
  otherIncome: number;
  totalIncome: number;
  operatingExpenses: number;
  noi: number;
  collectionRate: number;
  securityDepositsHeld: number;
  accountsReceivable: {
    current: number;
    days31_60: number;
    days61_90: number;
    days90Plus: number;
    total: number;
  };
  monthlyPnl: Array<{
    month: string;
    income: number;
    expenses: number;
    noi: number;
    isActual?: boolean;
  }>;
}

interface FinancialOverviewPanelProps {
  financials: OverviewFinancialsData;
  onNavigateTab: (tab: string) => void;
}

const fmtCurrency = (val: number) =>
  `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

export const FinancialOverviewPanel: React.FC<FinancialOverviewPanelProps> = ({
  financials,
  onNavigateTab,
}) => {
  const { language } = useLanguage();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxBarValue = Math.max(
    1,
    ...financials.monthlyPnl.map((m) => Math.max(m.income, m.expenses))
  );

  const activeMonth =
    hoveredIdx !== null ? financials.monthlyPnl[hoveredIdx] : null;

  const arTotal = Math.max(1, financials.accountsReceivable.total);

  return (
    <div className="glass-card rounded-2xl border border-white/[0.08] p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#F3D270]">
            <BarChart3 size={16} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              {language === 'en' ? 'Financial Overview' : 'Resumen Financiero'}
            </h2>
            <p className="text-[11px] text-white/45">
              {language === 'en'
                ? 'Income breakdown, Operating Expenses, NOI, A/R & Annual P&L Trend'
                : 'Ingresos, Gastos Operativos, NOI, Cuentas por Cobrar y P&L Mensual'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('reports')}
          className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-semibold text-[#F3D270] transition-colors flex items-center gap-1 cursor-pointer"
        >
          <span>{language === 'en' ? 'Full Financial Reports' : 'Reportes Completos'}</span>
          <ArrowUpRight size={12} />
        </button>
      </div>

      {/* Main 12-Col Split: Left KPIs + A/R | Right Monthly P&L Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT 5 COLS: Financial Ledger & Security Deposits */}
        <div className="xl:col-span-5 space-y-3.5">
          {/* Core Income & OpEx Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[#070D18]/75 border border-white/[0.06]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/45 block">
                {language === 'en' ? 'Base Rent' : 'Renta Base'}
              </span>
              <span className="text-base font-bold font-mono text-white mt-1 block">
                {fmtCurrency(financials.baseRent)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#070D18]/75 border border-white/[0.06]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/45 block">
                NNN / CAM
              </span>
              <span className="text-base font-bold font-mono text-[#F3D270] mt-1 block">
                {fmtCurrency(financials.camCharges)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#070D18]/75 border border-white/[0.06]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/45 block">
                {language === 'en' ? 'Other Income' : 'Otros Ingresos'}
              </span>
              <span className="text-base font-bold font-mono text-white/90 mt-1 block">
                {fmtCurrency(financials.otherIncome)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#070D18]/75 border border-white/[0.06]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400/80 block">
                {language === 'en' ? 'Operating Expenses' : 'Gastos Operativos'}
              </span>
              <span className="text-base font-bold font-mono text-rose-300 mt-1 block">
                {fmtCurrency(financials.operatingExpenses)}
              </span>
            </div>
          </div>

          {/* NOI + Collection Rate Highlight Card */}
          <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37]/15 via-[#0B1526] to-[#070D18] border border-[#D4AF37]/35 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#F3D270] flex items-center gap-1">
                <TrendingUp size={11} />
                Net Operating Income (NOI)
              </span>
              <span className="text-xl font-extrabold font-mono text-white mt-0.5 block">
                {fmtCurrency(financials.noi)}
              </span>
            </div>
            <div className="text-right pl-3 border-l border-white/[0.08]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/45 block">
                {language === 'en' ? 'Collection Rate' : 'Tasa de Cobro'}
              </span>
              <span
                className={`text-lg font-extrabold font-mono mt-0.5 block ${
                  financials.collectionRate >= 90
                    ? 'text-emerald-400'
                    : financials.collectionRate >= 70
                    ? 'text-amber-300'
                    : 'text-rose-400'
                }`}
              >
                {financials.collectionRate.toFixed(1)}%
              </span>
            </div>
          </div>

          {/* Security Deposits Held — Strictly Separate from Income */}
          <div className="p-3 rounded-xl bg-sky-500/[0.06] border border-sky-500/20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400 shrink-0">
                <Landmark size={13} />
              </div>
              <div>
                <span className="text-xs font-bold text-white block">
                  {language === 'en' ? 'Security Deposits Held' : 'Depósitos en Garantía'}
                </span>
                <span className="text-[10px] text-sky-300/80 block">
                  {language === 'en'
                    ? 'Escrow Liability · Excluded from Rental Income'
                    : 'Custodia Independiente · No Contabilizado como Ingreso'}
                </span>
              </div>
            </div>
            <span className="text-sm font-extrabold font-mono text-sky-300 shrink-0">
              {fmtCurrency(financials.securityDepositsHeld)}
            </span>
          </div>

          {/* Accounts Receivable (A/R) Compact Aging Strip */}
          <div
            onClick={() => onNavigateTab('billing')}
            className="p-3 rounded-xl bg-[#070D18]/75 border border-white/[0.06] hover:border-[#D4AF37]/30 transition-colors cursor-pointer space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/55 flex items-center gap-1.5">
                <ShieldCheck size={11} className="text-[#F3D270]" />
                {language === 'en' ? 'Accounts Receivable (A/R)' : 'Cuentas por Cobrar (A/R)'}
              </span>
              <span className="text-xs font-bold font-mono text-amber-300">
                {fmtCurrency(financials.accountsReceivable.total)}
              </span>
            </div>

            {/* Segmented Aging Bar */}
            <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden flex">
              <div
                style={{ width: `${(financials.accountsReceivable.current / arTotal) * 100}%` }}
                className="bg-emerald-400/80 h-full"
              />
              <div
                style={{ width: `${(financials.accountsReceivable.days31_60 / arTotal) * 100}%` }}
                className="bg-amber-400/80 h-full"
              />
              <div
                style={{
                  width: `${
                    ((financials.accountsReceivable.days61_90 +
                      financials.accountsReceivable.days90Plus) /
                      arTotal) *
                    100
                  }%`,
                }}
                className="bg-rose-500/80 h-full"
              />
            </div>

            <div className="grid grid-cols-4 gap-1 text-[10px] font-mono">
              <div>
                <span className="text-white/40 block">0–30d</span>
                <span className="text-emerald-400 font-semibold">
                  {fmtCurrency(financials.accountsReceivable.current)}
                </span>
              </div>
              <div>
                <span className="text-white/40 block">31–60d</span>
                <span className="text-amber-300 font-semibold">
                  {fmtCurrency(financials.accountsReceivable.days31_60)}
                </span>
              </div>
              <div>
                <span className="text-white/40 block">61–90d</span>
                <span className="text-rose-300 font-semibold">
                  {fmtCurrency(financials.accountsReceivable.days61_90)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-white/40 block">90+d</span>
                <span className="text-rose-400 font-semibold">
                  {fmtCurrency(financials.accountsReceivable.days90Plus)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT 7 COLS: Monthly P&L Dual-Bar Chart (Income vs Expenses) */}
        <div className="xl:col-span-7 p-4 rounded-xl bg-[#070D18]/75 border border-white/[0.06] flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                {language === 'en'
                  ? 'Monthly P&L — Income vs. Operating Expenses'
                  : 'P&L Mensual — Ingresos vs. Gastos Operativos'}
              </h3>
              <p className="text-[11px] text-white/45 mt-0.5">
                {activeMonth
                  ? `${activeMonth.month}: ${language === 'en' ? 'Income' : 'Ingreso'} ${fmtCurrency(
                      activeMonth.income
                    )} · OpEx ${fmtCurrency(activeMonth.expenses)} · NOI ${fmtCurrency(
                      activeMonth.noi
                    )}`
                  : language === 'en'
                  ? 'Hover any month to inspect Income, Expenses & Net Operating Income'
                  : 'Pase el cursor por cada mes para ver Ingresos, Gastos y NOI'}
              </p>
            </div>

            <div className="flex items-center gap-3 text-[10px] font-semibold">
              <span className="flex items-center gap-1.5 text-white/70">
                <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-t from-[#B89222] to-[#F3D270]" />
                {language === 'en' ? 'Income' : 'Ingresos'}
              </span>
              <span className="flex items-center gap-1.5 text-white/55">
                <span className="w-2.5 h-2.5 rounded-sm bg-white/25 border border-white/20" />
                {language === 'en' ? 'Expenses' : 'Gastos'}
              </span>
            </div>
          </div>

          {/* 12-Month Dual Pillar Bar Chart */}
          <div className="relative pt-4 pb-1">
            {/* Horizontal subtle guide lines */}
            <div className="absolute inset-x-0 top-4 bottom-7 flex flex-col justify-between pointer-events-none">
              <div className="border-t border-white/[0.05] w-full" />
              <div className="border-t border-white/[0.04] w-full" />
              <div className="border-t border-white/[0.04] w-full" />
              <div className="border-t border-white/[0.06] w-full" />
            </div>

            <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-52 relative z-10">
              {financials.monthlyPnl.map((m, idx) => {
                const incPct = Math.max(4, Math.round((m.income / maxBarValue) * 100));
                const expPct = Math.max(4, Math.round((m.expenses / maxBarValue) * 100));
                const isHovered = hoveredIdx === idx;

                return (
                  <div
                    key={m.month}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`flex flex-col items-center justify-end h-full rounded-lg px-0.5 py-1 transition-colors cursor-pointer ${
                      isHovered ? 'bg-white/[0.04]' : ''
                    }`}
                  >
                    <div className="flex items-end justify-center gap-0.5 sm:gap-1 w-full h-44">
                      {/* Income Pillar (HYCO Gold) */}
                      <div
                        style={{ height: `${incPct}%` }}
                        className={`w-2 sm:w-3 rounded-t-sm transition-all duration-300 ${
                          isHovered
                            ? 'bg-gradient-to-t from-[#D4AF37] to-[#F3D270] shadow-[0_0_12px_rgba(243,210,112,0.45)]'
                            : 'bg-gradient-to-t from-[#B89222]/85 to-[#F3D270]/90'
                        }`}
                      />
                      {/* Expenses Pillar (Slate) */}
                      <div
                        style={{ height: `${expPct}%` }}
                        className={`w-2 sm:w-3 rounded-t-sm transition-all duration-300 ${
                          isHovered
                            ? 'bg-white/45'
                            : 'bg-white/20 border-t border-white/30'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-mono mt-1.5 ${
                        isHovered ? 'text-[#F3D270] font-bold' : 'text-white/45'
                      }`}
                    >
                      {m.month}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Summary Strip */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/[0.06] text-center">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                {language === 'en' ? 'Annualized Income' : 'Ingresos Anuales'}
              </span>
              <span className="text-xs font-bold font-mono text-[#F3D270]">
                {fmtCurrency(financials.monthlyPnl.reduce((a, b) => a + b.income, 0))}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                {language === 'en' ? 'Annualized OpEx' : 'OpEx Anual'}
              </span>
              <span className="text-xs font-bold font-mono text-white/80">
                {fmtCurrency(financials.monthlyPnl.reduce((a, b) => a + b.expenses, 0))}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-white/40 block">
                {language === 'en' ? 'Projected Annual NOI' : 'NOI Anual Proyectado'}
              </span>
              <span className="text-xs font-bold font-mono text-emerald-400">
                {fmtCurrency(financials.monthlyPnl.reduce((a, b) => a + b.noi, 0))}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
