'use client';

import React from 'react';
import {
  Wrench,
  ArrowUpRight,
  KeyRound,
  AlertCircle,
  Clock,
  CheckCircle2,
  Flame,
  DollarSign,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export interface MaintenanceSummaryData {
  openRequests: number;
  urgentRequests: number;
  inProgress: number;
  overdueRequests: number;
  completedRequests: number;
  monthlyMaintenanceExpenses: number;
}

export interface LeasingSummaryData {
  availableUnits: number;
  availableSqft: number;
  potentialMonthlyRentalIncome: number;
  activeProspects: number;
  leaseProposalsSent: number;
  pendingLeaseAgreements: number;
  upcomingOccupancies: number;
}

export const MaintenanceRequestSummaryCard: React.FC<{
  data: MaintenanceSummaryData;
  onNavigateMaintenance: () => void;
}> = ({ data, onNavigateMaintenance }) => {
  const { language } = useLanguage();

  return (
    <div className="glass-card rounded-2xl border border-white/[0.08] p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
            <Wrench size={15} />
          </div>
          <h2 className="text-sm font-bold text-white tracking-tight">
            Maintenance Request
          </h2>
        </div>

        <button
          type="button"
          onClick={onNavigateMaintenance}
          className="text-[11px] font-semibold text-[#F3D270] hover:underline flex items-center gap-0.5 cursor-pointer"
        >
          <span>{language === 'en' ? 'Details' : 'Ver detalle'}</span>
          <ArrowUpRight size={12} />
        </button>
      </div>

      {/* Compact 6-Metric Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 gap-2.5">
        <div className="p-2.5 rounded-xl bg-[#070D18]/75 border border-white/[0.06]">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/45 flex items-center gap-1">
            <Clock size={10} className="text-sky-400" />
            {language === 'en' ? 'Open Requests' : 'Abiertos'}
          </span>
          <span className="text-lg font-extrabold font-mono text-white mt-0.5 block">
            {data.openRequests}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#070D18]/75 border border-rose-500/20">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-400 flex items-center gap-1">
            <Flame size={10} />
            {language === 'en' ? 'Urgent' : 'Urgentes'}
          </span>
          <span className="text-lg font-extrabold font-mono text-rose-400 mt-0.5 block">
            {data.urgentRequests}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#070D18]/75 border border-white/[0.06]">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/80 block">
            {language === 'en' ? 'In Progress' : 'En Proceso'}
          </span>
          <span className="text-lg font-extrabold font-mono text-amber-300 mt-0.5 block">
            {data.inProgress}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#070D18]/75 border border-white/[0.06]">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-300/80 flex items-center gap-1">
            <AlertCircle size={10} />
            {language === 'en' ? 'Overdue' : 'Vencidos'}
          </span>
          <span className="text-lg font-extrabold font-mono text-rose-300 mt-0.5 block">
            {data.overdueRequests}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#070D18]/75 border border-white/[0.06]">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400/80 flex items-center gap-1">
            <CheckCircle2 size={10} />
            {language === 'en' ? 'Completed' : 'Completados'}
          </span>
          <span className="text-lg font-extrabold font-mono text-emerald-400 mt-0.5 block">
            {data.completedRequests}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#070D18]/75 border border-[#D4AF37]/25">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F3D270] flex items-center gap-1">
            <DollarSign size={10} />
            {language === 'en' ? 'Monthly Cost' : 'Gasto Mensual'}
          </span>
          <span className="text-base font-extrabold font-mono text-[#F3D270] mt-1 block">
            ${Math.round(data.monthlyMaintenanceExpenses).toLocaleString('en-US')}
          </span>
        </div>
      </div>
    </div>
  );
};

export const LeasingAvailabilityCard: React.FC<{
  data: LeasingSummaryData;
  onNavigateProperties: () => void;
}> = ({ data, onNavigateProperties }) => {
  const { language } = useLanguage();

  return (
    <div className="glass-card rounded-2xl border border-white/[0.08] p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <KeyRound size={15} />
          </div>
          <h2 className="text-sm font-bold text-white tracking-tight">
            {language === 'en' ? 'Leasing & Availability' : 'Comercialización y Disponibilidad'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onNavigateProperties}
          className="text-[11px] font-semibold text-[#F3D270] hover:underline flex items-center gap-0.5 cursor-pointer"
        >
          <span>{language === 'en' ? 'Portfolio' : 'Portafolio'}</span>
          <ArrowUpRight size={12} />
        </button>
      </div>

      {/* Top Inventory Highlight */}
      <div className="grid grid-cols-3 gap-2">
        <div className="p-2.5 rounded-xl bg-[#070D18]/80 border border-white/[0.06]">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/45 block">
            {language === 'en' ? 'Avail. Units' : 'Unidades'}
          </span>
          <span className="text-base font-extrabold font-mono text-white mt-0.5 block">
            {data.availableUnits}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#070D18]/80 border border-white/[0.06]">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/45 block">
            {language === 'en' ? 'Avail. SF' : 'SF Disp.'}
          </span>
          <span className="text-base font-extrabold font-mono text-sky-300 mt-0.5 block">
            {Math.round(data.availableSqft).toLocaleString('en-US')}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[#070D18]/80 border border-[#D4AF37]/25">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F3D270] block">
            {language === 'en' ? 'Pot. Rent/mo' : 'Renta Pot.'}
          </span>
          <span className="text-sm font-extrabold font-mono text-[#F3D270] mt-1 block">
            ${Math.round(data.potentialMonthlyRentalIncome).toLocaleString('en-US')}
          </span>
        </div>
      </div>

      {/* Commercial Pipeline Breakdown */}
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-white/[0.02]">
          <span className="text-white/70">
            {language === 'en' ? 'Active Prospects' : 'Prospectos Activos'}
          </span>
          <span className="font-mono font-bold text-white">{data.activeProspects}</span>
        </div>
        <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-white/[0.02]">
          <span className="text-white/70">
            {language === 'en' ? 'Lease Proposals Sent' : 'Propuestas Enviadas'}
          </span>
          <span className="font-mono font-bold text-sky-400">{data.leaseProposalsSent}</span>
        </div>
        <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-white/[0.02]">
          <span className="text-white/70">
            {language === 'en' ? 'Pending Lease Agreements' : 'Contratos Pendientes'}
          </span>
          <span className="font-mono font-bold text-amber-300">{data.pendingLeaseAgreements}</span>
        </div>
        <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-white/[0.02]">
          <span className="text-white/70">
            {language === 'en' ? 'Upcoming Occupancies' : 'Próximas Ocupaciones'}
          </span>
          <span className="font-mono font-bold text-emerald-400">{data.upcomingOccupancies}</span>
        </div>
      </div>
    </div>
  );
};
