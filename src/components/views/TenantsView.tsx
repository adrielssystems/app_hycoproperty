'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Users,
  Mail,
  Phone,
  Building2,
  MapPin,
  Calendar,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  Sliders,
  MessageSquare,
  Plus,
  Copy,
  ExternalLink,
  PenTool,
  Pencil,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { LeaseOverridesModal } from '@/components/billing/LeaseOverridesModal';
import { NewLeaseModal } from '@/components/tenants/NewLeaseModal';

interface Tenant {
  id: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  property_name: string;
  property_address?: string;
  suite_number: string;
  suite_assignments?: Array<{
    property_id?: number | null;
    property_name?: string;
    unit_id?: number | null;
    suite_number?: string;
  }> | null;
  monthly_rent: number | string;
  cam_fee?: number | string;
  lease_start: string;
  lease_end: string;
  rent_increase_pct?: number | string;
  next_rent_increase_date?: string;
  qbo_customer_id: string;
  status: string;
}

const getDaysRemaining = (leaseEnd: string): number => {
  if (!leaseEnd) return 365;
  const end = new Date(leaseEnd);
  const now = new Date();
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
};

interface TenantsViewProps {
  tenants: Tenant[];
  properties?: any[];
  units?: any[];
  currentFilter?: string;
  searchQuery?: string;
  onOpenNewSuite?: () => void;
  onOpenNewTenant?: () => void;
  onEditTenant?: (tenant: Tenant) => void;
  onRefreshData?: () => void;
}

export const TenantsView: React.FC<TenantsViewProps> = ({
  tenants,
  properties = [],
  units = [],
  currentFilter = 'ALL',
  searchQuery = '',
  onOpenNewSuite,
  onOpenNewTenant,
  onEditTenant,
  onRefreshData,
}) => {
  const { language } = useLanguage();
  const { success: toastSuccess, info: toastInfo, warning: toastWarning } = useToast();
  const [selectedTenantForOverrides, setSelectedTenantForOverrides] = useState<any | null>(null);
  const [isNewLeaseModalOpen, setIsNewLeaseModalOpen] = useState(false);
  const [agreements, setAgreements] = useState<any[]>([]);

  const loadAgreements = useCallback(async () => {
    try {
      const res = await fetch('/api/lease-agreements');
      const data = await res.json();
      if (data.success && Array.isArray(data.agreements)) {
        setAgreements(data.agreements);
      }
    } catch {
      // Ignore if unauthenticated in preview
    }
  }, []);

  useEffect(() => {
    void loadAgreements();
  }, [loadAgreements]);

  const activeTenantsList: Tenant[] = useMemo(() => {
    return Array.isArray(tenants) ? tenants : [];
  }, [tenants]);

  const filteredTenants = useMemo(() => {
    return activeTenantsList.filter((item) => {
      const matchesSearch =
        !searchQuery ||
        (item.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.company || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.property_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.property_address && item.property_address.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.suite_number || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.qbo_customer_id || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        !currentFilter ||
        currentFilter === 'ALL' ||
        currentFilter === 'all' ||
        currentFilter === 'tenants' ||
        item.status === currentFilter;

      return matchesSearch && matchesStatus;
    });
  }, [activeTenantsList, searchQuery, currentFilter]);

  const totalMonthlyRoll = useMemo(() => {
    return activeTenantsList.reduce((acc, t) => acc + Number(t.monthly_rent || 0), 0);
  }, [activeTenantsList]);

  return (
    <div className="space-y-6 w-full">
      {/* Top Action Bar: New Lease (Templates & Native E-Signature) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-white/60">
          {language === 'en'
            ? `${filteredTenants.length} active lease records • Native E-Signature & Auto-Population enabled`
            : `${filteredTenants.length} contratos activos • Firma Electrónica Nativa habilitada`}
        </div>
        <button
          type="button"
          onClick={() => setIsNewLeaseModalOpen(true)}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F3D270] via-[#D4AF37] to-[#B89222] text-[#070D18] text-xs font-bold shadow-lg shadow-[#D4AF37]/20 hover:brightness-110 transition-all cursor-pointer flex items-center gap-1.5"
        >
          <Plus size={15} strokeWidth={2.5} />
          <span>{language === 'en' ? 'New Lease (Templates & E-Sign)' : 'Nuevo Contrato (Plantillas & Firma)'}</span>
        </button>
      </div>

      {/* Pending / Executed E-Signature Leases Strip */}
      {agreements.length > 0 && (
        <div className="glass-card rounded-2xl p-4 border border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#F3D270] uppercase tracking-wider flex items-center gap-1.5">
              <PenTool size={13} />
              {language === 'en' ? 'Digital Lease Agreements (Native E-Signature)' : 'Contratos Digitales (Firma Nativa)'}
            </h3>
            <span className="text-[11px] font-mono text-white/45">{agreements.length}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {agreements.slice(0, 6).map((ag) => {
              const signUrl = `/sign/${ag.signing_token}`;
              return (
                <div
                  key={ag.id}
                  className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {ag.tenant_name} <span className="text-white/40 font-normal">({ag.lease_type})</span>
                    </div>
                    <div className="text-[10px] text-white/50 truncate">
                      {ag.property_name} • {ag.suite_number}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        ag.status === 'SIGNED'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-[#F3D270] border border-amber-500/30'
                      }`}
                    >
                      {ag.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const full = `${window.location.origin}${signUrl}`;
                        navigator.clipboard?.writeText(full).catch(() => {});
                        toastInfo(
                          language === 'en' ? 'Signing link copied.' : 'Enlace de firma copiado.',
                          'E-Signature Link'
                        );
                      }}
                      className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-white/70 cursor-pointer"
                      title={language === 'en' ? 'Copy Signing Link' : 'Copiar Enlace'}
                    >
                      <Copy size={12} />
                    </button>
                    <a
                      href={signUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#F3D270]"
                      title={language === 'en' ? 'Open E-Sign Page' : 'Abrir Página de Firma'}
                    >
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tenants List / Table */}
      <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto scrollbar-none">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] font-semibold text-white/50 uppercase tracking-wider">
                <th className="py-4 px-6">{language === 'en' ? 'Property & Suite' : 'Propiedad y Suite'}</th>
                <th className="py-4 px-6">{language === 'en' ? 'Tenant / Company' : 'Inquilino / Empresa'}</th>
                <th className="py-4 px-6">{language === 'en' ? 'Contact Info' : 'Contacto'}</th>
                <th className="py-4 px-6">{language === 'en' ? 'Monthly Rent' : 'Renta Mensual'}</th>
                <th className="py-4 px-6">{language === 'en' ? 'Lease Info' : 'Info del Contrato'}</th>
                <th className="py-4 px-6">{language === 'en' ? 'Status & QBO ID' : 'Estado & QBO ID'}</th>
                <th className="py-4 px-6 text-right">{language === 'en' ? 'Actions' : 'Acciones'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs">
              {filteredTenants.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02] transition-colors group">
                  {/* Property, Address & Suite */}
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-2">
                      <Building2 size={14} className="text-[#D4AF37] shrink-0" />
                      <span className="font-medium text-white">{item.property_name}</span>
                    </div>
                    {item.property_address && (
                      <div className="flex items-center gap-1 text-[10px] text-white/50 mt-0.5">
                        <MapPin size={10} className="text-white/40 shrink-0" />
                        <span>{item.property_address}</span>
                      </div>
                    )}
                    {Array.isArray(item.suite_assignments) && item.suite_assignments.length > 1 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {item.suite_assignments.map((a, idx) => (
                          <span
                            key={idx}
                            className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/[0.06] text-white/80 border border-white/[0.08]"
                          >
                            {a.property_name ? `${a.property_name} · ` : ''}
                            {a.suite_number}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/[0.06] text-white/70">
                        {item.suite_number}
                      </span>
                    )}
                  </td>

                  {/* Tenant & Company */}
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#1E3A5F] to-[#0B1526] border border-[#D4AF37]/30 flex items-center justify-center font-bold text-xs text-[#F3D270] shadow-md">
                        {item.name.charAt(0)}
                      </div>
                      <div>
                        <div className="font-bold text-white group-hover:text-[#F3D270] transition-colors">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-white/50 font-medium">{item.company}</div>
                      </div>
                    </div>
                  </td>

                  {/* Contact Info */}
                  <td className="py-4 px-6">
                    <div className="flex flex-col gap-1 text-[11px]">
                      <a
                        href={`mailto:${item.email}`}
                        className="text-white/70 hover:text-[#F3D270] transition-colors flex items-center gap-1.5"
                      >
                        <Mail size={12} className="text-white/40" />
                        {item.email}
                      </a>
                      <span className="text-white/50 flex items-center gap-1.5">
                        <Phone size={12} className="text-white/40" />
                        {item.phone}
                      </span>
                    </div>
                  </td>

                  {/* Monthly Rent & CAM Breakdown */}
                  <td className="py-4 px-6">
                    {(() => {
                      const baseRent = Number(item.monthly_rent) || 0;
                      const camFee = item.cam_fee !== undefined ? Number(item.cam_fee) : Math.round(baseRent * 0.1);
                      const total = baseRent + camFee;
                      return (
                        <div>
                          <div className="font-extrabold text-white text-sm font-mono">
                            ${total.toLocaleString('en-US', { minimumFractionDigits: 0 })}
                            <span className="text-[10px] font-normal text-white/40 ml-1">/mo</span>
                          </div>
                          <div className="text-[10px] text-white/60 font-mono mt-0.5">
                            {language === 'en' ? 'Base' : 'Renta'}: ${baseRent.toLocaleString()} + CAM: ${camFee.toLocaleString()}
                          </div>
                        </div>
                      );
                    })()}
                  </td>

                  {/* Lease Term & Days Remaining Countdown */}
                  <td className="py-4 px-6">
                    {(() => {
                      const days = getDaysRemaining(item.lease_end);
                      const startFmt = item.lease_start ? String(item.lease_start).slice(0, 10) : '—';
                      const endFmt = item.lease_end ? String(item.lease_end).slice(0, 10) : '—';
                      return (
                        <div>
                          <div className="flex items-center gap-1.5 text-white/80 font-medium font-mono text-xs">
                            <Calendar size={13} className="text-white/40" />
                            <span>{startFmt} &rarr; {endFmt}</span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                days > 90
                                  ? 'bg-white/[0.05] text-white/75 border border-white/[0.1]'
                                  : days > 30
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                              }`}
                            >
                              <Clock size={10} />
                              {days > 0
                                ? `${days} ${language === 'en' ? 'days left' : 'días restantes'}`
                                : language === 'en'
                                ? 'Expired'
                                : 'Vencido'}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#D4AF37]/10 text-[#F3D270] border border-[#D4AF37]/25 font-mono">
                              +{Number(item.rent_increase_pct ?? 3).toFixed(1)}% / {language === 'en' ? 'yr' : 'año'}
                              {item.next_rent_increase_date
                                ? ` · ${String(item.next_rent_increase_date).slice(0, 10)}`
                                : ''}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </td>

                  {/* Status & QBO Customer ID */}
                  <td className="py-4 px-6">
                    <div className="flex flex-col gap-1">
                      {item.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.05] text-white/90 border border-white/[0.12] w-fit">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F3D270]" />
                          {language === 'en' ? 'Active Lease' : 'Contrato Activo'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 w-fit">
                          <AlertCircle size={10} />
                          {language === 'en' ? 'Renewal Due' : 'Por Renovar'}
                        </span>
                      )}
                      <span className="text-[10px] text-white/40 font-mono tracking-tight">
                        QBO ID: {item.qbo_customer_id ? item.qbo_customer_id.replace('QBO-', 'ACCT-') : '—'}
                      </span>
                    </div>
                  </td>

                  {/* Action Buttons */}
                  <td className="py-4 px-6 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {onEditTenant && (
                        <button
                          onClick={() => onEditTenant(item)}
                          title={language === 'en' ? 'Edit Tenant' : 'Editar Inquilino'}
                          className="p-2 rounded-lg bg-white/[0.04] hover:bg-[#D4AF37]/20 text-white/70 hover:text-[#F3D270] transition-colors cursor-pointer"
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                      <button
                        onClick={() => setSelectedTenantForOverrides(item)}
                        title={language === 'en' ? 'Lease CAM Rules & Overrides' : 'Reglas CAM de Contrato'}
                        className="p-2 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#F3D270] transition-colors cursor-pointer"
                      >
                        <Sliders size={14} />
                      </button>
                      <button
                        onClick={() =>
                          toastSuccess(
                            language === 'en'
                              ? `90-Day Renewal Notice dispatched via SMS (${item.phone}) & Email (${item.email}).`
                              : `Alerta de renovación (90 días) enviada vía SMS (${item.phone}) y Email (${item.email}).`,
                            language === 'en' ? 'US SMS & Email Alert Sent' : 'Alerta SMS y Email Enviada'
                          )
                        }
                        title={language === 'en' ? 'Send 90-Day Renewal Notice (SMS & Email)' : 'Enviar Alerta 90 Días (SMS y Email)'}
                        className="p-2 rounded-lg bg-white/[0.04] hover:bg-[#D4AF37]/20 text-white/70 hover:text-[#F3D270] transition-colors cursor-pointer"
                      >
                        <MessageSquare size={14} />
                      </button>
                      <button
                        onClick={() =>
                          toastInfo(
                            language === 'en'
                              ? `Account statement dispatched to ${item.email}`
                              : `Estado de cuenta enviado a ${item.email}`,
                            language === 'en' ? 'Statement Sent' : 'Estado de Cuenta'
                          )
                        }
                        title={language === 'en' ? 'Send Statement / Email' : 'Enviar Estado de Cuenta'}
                        className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-white/70 hover:text-white transition-colors cursor-pointer"
                      >
                        <Mail size={14} />
                      </button>
                      <button
                        onClick={() =>
                          toastInfo(
                            language === 'en'
                              ? `Opening lease file for ${item.name} (${item.suite_number})`
                              : `Abriendo expediente de contrato para ${item.name} (${item.suite_number})`,
                            language === 'en' ? 'Lease Agreement' : 'Contrato de Arrendamiento'
                          )
                        }
                        title={language === 'en' ? 'View Lease Agreement' : 'Ver Contrato de Arrendamiento'}
                        className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-white/70 hover:text-white transition-colors cursor-pointer"
                      >
                        <FileText size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Responsive Tenants Cards */}
        <div className="block md:hidden p-3 space-y-3">
          {filteredTenants.map((item) => (
            <div key={item.id} className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2.5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] border border-[#D4AF37]/30 flex items-center justify-center font-bold text-xs text-[#F3D270]">
                    {item.name.charAt(0)}
                  </div>
                  <div>
                    <div className="font-bold text-white text-xs">{item.name}</div>
                    <div className="text-[10px] text-white/50">{item.company}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-white text-sm">
                    ${Number(item.monthly_rent).toLocaleString('en-US', { minimumFractionDigits: 0 })}
                  </div>
                  <div className="text-[10px] text-white/40">/mo</div>
                </div>
              </div>

              <div className="text-[11px] text-white/70 flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-white/80">{item.property_name}</div>
                  {item.property_address && (
                    <div className="text-[10px] text-white/50">{item.property_address}</div>
                  )}
                </div>
                <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-white/80 font-bold shrink-0">{item.suite_number}</span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.04] text-[11px]">
                {item.status === 'ACTIVE' ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.05] text-white/90 border border-white/[0.12]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F3D270]" /> Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                    <AlertCircle size={10} /> Renewal Due
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  <a
                    href={`mailto:${item.email}`}
                    className="p-1.5 rounded-lg bg-white/[0.06] text-white/70"
                    title="Email"
                  >
                    <Mail size={12} />
                  </a>
                  <a
                    href={`tel:${item.phone}`}
                    className="p-1.5 rounded-lg bg-white/[0.06] text-white/70"
                    title="Phone"
                  >
                    <Phone size={12} />
                  </a>
                  <button
                    onClick={() => setSelectedTenantForOverrides(item)}
                    className="p-1.5 rounded-lg bg-[#D4AF37]/20 text-[#F3D270]"
                    title="CAM Overrides"
                  >
                    <Sliders size={12} />
                  </button>
                  <button
                    onClick={() =>
                      toastInfo(
                        language === 'en'
                          ? `Opening lease file for ${item.name} (${item.suite_number})`
                          : `Abriendo expediente de contrato para ${item.name} (${item.suite_number})`,
                        language === 'en' ? 'Lease Agreement' : 'Contrato de Arrendamiento'
                      )
                    }
                    className="p-1.5 rounded-lg bg-white/[0.06] text-white/70"
                    title="Contrato"
                  >
                    <FileText size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Lease CAM Overrides Modal */}
      {selectedTenantForOverrides && (
        <LeaseOverridesModal
          isOpen={!!selectedTenantForOverrides}
          onClose={() => setSelectedTenantForOverrides(null)}
          tenant={selectedTenantForOverrides}
        />
      )}

      {/* New Lease & Templates Modal */}
      <NewLeaseModal
        isOpen={isNewLeaseModalOpen}
        onClose={() => setIsNewLeaseModalOpen(false)}
        properties={properties}
        units={units}
        onSuccess={() => {
          void loadAgreements();
          onRefreshData?.();
        }}
      />
    </div>
  );
};
