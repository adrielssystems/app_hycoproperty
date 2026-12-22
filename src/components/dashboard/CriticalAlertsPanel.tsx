'use client';

import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  TrendingUp,
  ShieldAlert,
  Building2,
  Scale,
  DoorOpen,
  FileSignature,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

export interface OverviewAlertItem {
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

interface CriticalAlertsPanelProps {
  alerts: OverviewAlertItem[];
  onNavigateTab: (tab: string) => void;
}

export const CriticalAlertsPanel: React.FC<CriticalAlertsPanelProps> = ({
  alerts,
  onNavigateTab,
}) => {
  const { language } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const categoryDefs = useMemo(
    () => [
      { id: 'ALL', labelEn: 'All Alerts', labelEs: 'Todas', icon: AlertTriangle },
      { id: 'PAST_DUE_RENT', labelEn: 'Past Due Rent', labelEs: 'Rentas Vencidas', icon: AlertTriangle },
      { id: 'LEASE_EXPIRATION', labelEn: 'Leases 30/60/90d', labelEs: 'Venc. Contratos', icon: CalendarClock },
      { id: 'RENT_INCREASE', labelEn: 'Rent Increases', labelEs: 'Incrementos', icon: TrendingUp },
      { id: 'TENANT_COI', labelEn: 'Tenant COI', labelEs: 'Seguros COI', icon: ShieldAlert },
      { id: 'PROPERTY_INSURANCE', labelEn: 'Property Ins.', labelEs: 'Seguros Edificio', icon: Building2 },
      { id: 'CITY_VIOLATION', labelEn: 'City Violations', labelEs: 'Violaciones', icon: Scale },
      { id: 'MOVE_IN_OUT', labelEn: 'Move-In / Out', labelEs: 'Entregas / Salidas', icon: DoorOpen },
      { id: 'PENDING_SIGNATURE', labelEn: 'Signatures', labelEs: 'Firmas Pendientes', icon: FileSignature },
    ],
    []
  );

  const countByCategory = useMemo(() => {
    const counts: Record<string, number> = { ALL: alerts.length };
    for (const a of alerts) {
      counts[a.category] = (counts[a.category] || 0) + 1;
    }
    return counts;
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    if (selectedCategory === 'ALL') return alerts;
    return alerts.filter((a) => a.category === selectedCategory);
  }, [alerts, selectedCategory]);

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;

  return (
    <div className="glass-card rounded-2xl border border-white/[0.08] p-5 sm:p-6 flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#F3D270]">
            <AlertTriangle size={16} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              {language === 'en'
                ? 'Upcoming Events & Critical Alerts'
                : 'Próximos Eventos y Alertas Críticas'}
            </h2>
            <p className="text-[11px] text-white/45">
              {language === 'en'
                ? 'Proactive tracking for leases, COI, rent increases, compliance & move-ins'
                : 'Seguimiento anticipado de contratos, COI, aumentos, cumplimiento y entregas'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {criticalCount > 0 && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30">
              {criticalCount} {language === 'en' ? 'Critical' : 'Críticas'}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold font-mono bg-white/[0.05] text-white/60 border border-white/[0.08]">
            {alerts.length} total
          </span>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
        {categoryDefs.map((cat) => {
          const count = countByCategory[cat.id] || 0;
          const isActive = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap border ${
                isActive
                  ? 'bg-[#D4AF37]/20 text-[#F3D270] border-[#D4AF37]/45'
                  : 'bg-white/[0.03] text-white/55 hover:text-white border-white/[0.06]'
              }`}
            >
              <cat.icon size={11} />
              <span>{language === 'en' ? cat.labelEn : cat.labelEs}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  isActive ? 'bg-[#D4AF37]/30 text-[#F3D270]' : 'bg-white/[0.06] text-white/45'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Alerts List */}
      <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 scrollbar-thin flex-1">
        {filteredAlerts.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <CheckCircle2 size={24} className="text-emerald-400 mx-auto" />
            <p className="text-xs font-semibold text-white/70">
              {language === 'en'
                ? 'No critical alerts in this category.'
                : 'No hay alertas pendientes en esta categoría.'}
            </p>
          </div>
        ) : (
          filteredAlerts.map((alert) => {
            const badgeStyle =
              alert.severity === 'critical'
                ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                : alert.severity === 'warning'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-sky-500/15 text-sky-400 border-sky-500/30';

            const dotStyle =
              alert.severity === 'critical'
                ? 'bg-rose-500'
                : alert.severity === 'warning'
                ? 'bg-amber-400'
                : 'bg-sky-400';

            const dayLabel =
              alert.daysUntil < 0
                ? language === 'en'
                  ? `${Math.abs(alert.daysUntil)}d overdue`
                  : `${Math.abs(alert.daysUntil)}d vencido`
                : alert.daysUntil === 0
                ? language === 'en'
                  ? 'Due today'
                  : 'Hoy'
                : `${alert.daysUntil}d`;

            return (
              <div
                key={alert.id}
                onClick={() => onNavigateTab(alert.targetTab)}
                className="p-3 rounded-xl bg-[#070D18]/75 hover:bg-[#0B1526] border border-white/[0.06] hover:border-[#D4AF37]/30 transition-all flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotStyle}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white group-hover:text-[#F3D270] transition-colors truncate">
                      {alert.title}
                    </div>
                    <div className="text-[11px] text-white/50 truncate mt-0.5">
                      {alert.subtitle}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {alert.amount !== undefined && alert.amount > 0 && (
                    <span className="hidden sm:inline text-xs font-mono font-bold text-white/80">
                      ${alert.amount.toLocaleString('en-US', { minimumFractionDigits: 0 })}
                    </span>
                  )}
                  <div className="text-right">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold font-mono border ${badgeStyle}`}
                    >
                      {dayLabel}
                    </span>
                    {alert.dueDate && (
                      <span className="block text-[10px] font-mono text-white/35 mt-0.5">
                        {alert.dueDate}
                      </span>
                    )}
                  </div>
                  <ChevronRight
                    size={14}
                    className="text-white/30 group-hover:text-[#F3D270] transition-colors"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
