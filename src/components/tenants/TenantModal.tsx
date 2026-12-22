'use client';

import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Building2,
  DollarSign,
  Calendar,
  ShieldCheck,
  Save,
  Loader2,
  Mail,
  Phone,
  Briefcase,
  Hash,
  Plus,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';

interface PropertyOption {
  id: number;
  name: string;
}

interface UnitOption {
  id: number;
  property_id: number;
  unit_number: string;
  status: string;
  area_sqft?: number | string;
  rent_price?: number | string;
}

interface SuiteAssignmentRow {
  rowKey: string;
  property_id: string;
  unit_id: string;
  suite_number: string;
}

interface RawSuiteAssignment {
  property_id?: number | null;
  property_name?: string;
  unit_id?: number | null;
  suite_number?: string;
}

interface TenantRecord {
  id?: number;
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  property_id?: number | null;
  property_name?: string;
  suite_number?: string;
  suite_assignments?: RawSuiteAssignment[] | null;
  monthly_rent?: number | string;
  cam_fee?: number | string;
  cam_monthly?: number | string;
  security_deposit?: number | string;
  lease_start?: string | null;
  lease_end?: string | null;
  rent_increase_pct?: number | string;
  next_rent_increase_date?: string | null;
  coi_insurer?: string;
  coi_expiration_date?: string | null;
  lease_status?: string;
  status?: string;
  qbo_customer_id?: string;
}

interface TenantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  properties: PropertyOption[];
  units: UnitOption[];
  tenantToEdit?: TenantRecord | null;
}

const toDateInput = (val: string | null | undefined) => {
  if (!val) return '';
  return String(val).slice(0, 10);
};

const TenantModalForm: React.FC<Omit<TenantModalProps, 'isOpen' | 'onClose'> & { onClose: () => void }> = ({
  onClose,
  onSuccess,
  properties,
  units,
  tenantToEdit = null,
}) => {
  const { language } = useLanguage();
  const { success: toastSuccess, error: toastError } = useToast();

  const isEditing = Boolean(tenantToEdit?.id);

  const initialAssignments = useMemo<SuiteAssignmentRow[]>(() => {
    if (
      tenantToEdit &&
      Array.isArray(tenantToEdit.suite_assignments) &&
      tenantToEdit.suite_assignments.length > 0
    ) {
      return tenantToEdit.suite_assignments.map((a, idx) => {
        const matchedProp = properties.find(
          (p) => p.id === a.property_id || (a.property_name && p.name === a.property_name)
        );
        return {
          rowKey: `init-${idx}`,
          property_id: matchedProp ? String(matchedProp.id) : a.property_id ? String(a.property_id) : '',
          unit_id: a.unit_id ? String(a.unit_id) : '',
          suite_number: a.suite_number || '',
        };
      });
    }

    if (tenantToEdit) {
      const matchedProp = properties.find(
        (p) => p.id === tenantToEdit.property_id || p.name === tenantToEdit.property_name
      );
      return [
        {
          rowKey: 'init-0',
          property_id: matchedProp ? String(matchedProp.id) : '',
          unit_id: '',
          suite_number: tenantToEdit.suite_number || '',
        },
      ];
    }

    return [
      {
        rowKey: 'new-0',
        property_id: properties.length > 0 ? String(properties[0].id) : '',
        unit_id: '',
        suite_number: '',
      },
    ];
  }, [tenantToEdit, properties]);

  const [name, setName] = useState(tenantToEdit?.name || '');
  const [company, setCompany] = useState(tenantToEdit?.company || '');
  const [email, setEmail] = useState(tenantToEdit?.email || '');
  const [phone, setPhone] = useState(tenantToEdit?.phone || '');
  const [assignments, setAssignments] = useState<SuiteAssignmentRow[]>(initialAssignments);
  const [monthlyRent, setMonthlyRent] = useState(
    tenantToEdit?.monthly_rent != null ? String(tenantToEdit.monthly_rent) : ''
  );
  const [camMonthly, setCamMonthly] = useState(
    tenantToEdit?.cam_fee != null
      ? String(tenantToEdit.cam_fee)
      : tenantToEdit?.cam_monthly != null
      ? String(tenantToEdit.cam_monthly)
      : '0'
  );
  const [securityDeposit, setSecurityDeposit] = useState(
    tenantToEdit?.security_deposit != null ? String(tenantToEdit.security_deposit) : '0'
  );
  const [leaseStart, setLeaseStart] = useState(toDateInput(tenantToEdit?.lease_start));
  const [leaseEnd, setLeaseEnd] = useState(toDateInput(tenantToEdit?.lease_end));
  const [rentIncreasePct, setRentIncreasePct] = useState(
    tenantToEdit?.rent_increase_pct != null ? String(tenantToEdit.rent_increase_pct) : '3.0'
  );
  const [nextRentIncreaseDate, setNextRentIncreaseDate] = useState(
    toDateInput(tenantToEdit?.next_rent_increase_date)
  );
  const [coiInsurer, setCoiInsurer] = useState(tenantToEdit?.coi_insurer || '');
  const [coiExpirationDate, setCoiExpirationDate] = useState(
    toDateInput(tenantToEdit?.coi_expiration_date)
  );
  const [leaseStatus, setLeaseStatus] = useState(
    tenantToEdit?.lease_status || tenantToEdit?.status || 'ACTIVE'
  );
  const [qboCustomerId, setQboCustomerId] = useState(tenantToEdit?.qbo_customer_id || '');
  const [isSaving, setIsSaving] = useState(false);

  const handleAddSuiteRow = () => {
    const lastPropId =
      assignments[assignments.length - 1]?.property_id ||
      (properties.length > 0 ? String(properties[0].id) : '');
    setAssignments((prev) => [
      ...prev,
      {
        rowKey: `row-${Date.now()}-${prev.length}`,
        property_id: lastPropId,
        unit_id: '',
        suite_number: '',
      },
    ]);
  };

  const handleRemoveSuiteRow = (rowKey: string) => {
    setAssignments((prev) => (prev.length > 1 ? prev.filter((r) => r.rowKey !== rowKey) : prev));
  };

  const handleRowPropertyChange = (rowKey: string, propIdVal: string) => {
    setAssignments((prev) =>
      prev.map((r) =>
        r.rowKey === rowKey ? { ...r, property_id: propIdVal, unit_id: '' } : r
      )
    );
  };

  const handleRowUnitChange = (rowKey: string, unitIdVal: string) => {
    const u = units.find((item) => String(item.id) === unitIdVal);
    setAssignments((prev) =>
      prev.map((r) =>
        r.rowKey === rowKey
          ? {
              ...r,
              unit_id: unitIdVal,
              suite_number: u ? u.unit_number : r.suite_number,
            }
          : r
      )
    );
    if (u && u.rent_price && !monthlyRent) {
      setMonthlyRent(String(u.rent_price));
    }
  };

  const handleRowSuiteTextChange = (rowKey: string, val: string) => {
    setAssignments((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? { ...r, suite_number: val } : r))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toastError(
        language === 'en' ? 'Tenant name is required.' : 'El nombre del inquilino es obligatorio.',
        language === 'en' ? 'Missing Data' : 'Datos Faltantes'
      );
      return;
    }

    setIsSaving(true);
    try {
      const normalizedAssignments = assignments
        .map((r) => {
          const prop = properties.find((p) => String(p.id) === String(r.property_id));
          return {
            property_id: r.property_id ? Number(r.property_id) : null,
            property_name: prop?.name || tenantToEdit?.property_name || '',
            unit_id: r.unit_id ? Number(r.unit_id) : null,
            suite_number: r.suite_number.trim(),
          };
        })
        .filter((a) => a.property_id !== null || a.property_name !== '' || a.suite_number !== '');

      const primary = normalizedAssignments[0];
      const payload = {
        ...(isEditing && tenantToEdit?.id ? { id: tenantToEdit.id } : {}),
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        phone: phone.trim(),
        property_id: primary?.property_id ?? null,
        property_name: primary?.property_name || '',
        unit_id: primary?.unit_id ?? null,
        suite_number: primary?.suite_number || '',
        suite_assignments: normalizedAssignments,
        monthly_rent: Number(monthlyRent) || 0,
        cam_monthly: Number(camMonthly) || 0,
        security_deposit: Number(securityDeposit) || 0,
        lease_start: leaseStart || null,
        lease_end: leaseEnd || null,
        rent_increase_pct: Number(rentIncreasePct) || 0,
        next_rent_increase_date: nextRentIncreaseDate || null,
        coi_insurer: coiInsurer.trim(),
        coi_expiration_date: coiExpirationDate || null,
        lease_status: leaseStatus,
        status: leaseStatus === 'EXPIRED' ? 'EXPIRED' : 'ACTIVE',
        qbo_customer_id: qboCustomerId.trim(),
      };

      const res = await fetch('/api/tenants', {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save tenant');
      }

      toastSuccess(
        isEditing
          ? language === 'en'
            ? `Tenant "${name.trim()}" updated.`
            : `Inquilino "${name.trim()}" actualizado.`
          : language === 'en'
          ? `Tenant "${name.trim()}" created successfully.`
          : `Inquilino "${name.trim()}" registrado con éxito.`,
        isEditing
          ? language === 'en'
            ? 'Tenant Updated'
            : 'Inquilino Actualizado'
          : language === 'en'
          ? 'Tenant Created'
          : 'Inquilino Creado'
      );

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error saving tenant';
      toastError(msg, 'Error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Section 1: Tenant & Contact Info */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#F3D270] flex items-center gap-1.5">
          <UserPlus size={13} />
          {language === 'en' ? 'Tenant & Contact Details' : 'Datos del Inquilino y Contacto'}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'Tenant Name *' : 'Nombre del Inquilino *'}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. John Doe"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white placeholder-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1 flex items-center gap-1">
              <Briefcase size={10} />
              {language === 'en' ? 'Company / DBA' : 'Empresa / Razón Social'}
            </label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Acme Logistics LLC"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white placeholder-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1 flex items-center gap-1">
              <Mail size={10} />
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="billing@company.com"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white placeholder-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1 flex items-center gap-1">
              <Phone size={10} />
              {language === 'en' ? 'Phone' : 'Teléfono'}
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(317) 555-0100"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white placeholder-white/30"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Multi-Property & Multi-Suite Assignment */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#F3D270] flex items-center gap-1.5">
            <Building2 size={13} />
            {language === 'en'
              ? `Properties & Suites Assigned (${assignments.length})`
              : `Propiedades y Suites Asignadas (${assignments.length})`}
          </h4>
          <button
            type="button"
            onClick={handleAddSuiteRow}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/30 text-[11px] font-bold text-[#F3D270] transition-colors cursor-pointer"
          >
            <Plus size={12} />
            <span>{language === 'en' ? 'Add Suite' : 'Agregar Suite'}</span>
          </button>
        </div>

        <div className="space-y-2.5 max-h-44 overflow-y-auto pr-1 scrollbar-thin">
          {assignments.map((row) => {
            const rowUnits = row.property_id
              ? units.filter((u) => String(u.property_id) === String(row.property_id))
              : [];

            return (
              <div
                key={row.rowKey}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05]"
              >
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/55 mb-1">
                    {language === 'en' ? 'Property / Entity' : 'Propiedad / Entidad'}
                  </label>
                  <select
                    value={row.property_id}
                    onChange={(e) => handleRowPropertyChange(row.rowKey, e.target.value)}
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white bg-[#0B1526]"
                  >
                    <option value="" className="bg-[#0B1526]">
                      {language === 'en' ? '-- Select Property --' : '-- Seleccionar Propiedad --'}
                    </option>
                    {properties.map((p) => (
                      <option key={p.id} value={String(p.id)} className="bg-[#0B1526]">
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/55 mb-1">
                    {language === 'en' ? 'Registered Suite (Optional)' : 'Suite Registrada (Opcional)'}
                  </label>
                  <select
                    value={row.unit_id}
                    onChange={(e) => handleRowUnitChange(row.rowKey, e.target.value)}
                    disabled={rowUnits.length === 0}
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white bg-[#0B1526] disabled:opacity-50"
                  >
                    <option value="" className="bg-[#0B1526]">
                      {rowUnits.length === 0
                        ? language === 'en'
                          ? 'No suites registered'
                          : 'Sin suites registradas'
                        : language === 'en'
                        ? '-- Select Suite --'
                        : '-- Seleccionar Suite --'}
                    </option>
                    {rowUnits.map((u) => (
                      <option key={u.id} value={String(u.id)} className="bg-[#0B1526]">
                        {u.unit_number} ({u.status}) — {u.area_sqft} SqFt
                      </option>
                    ))}
                  </select>
                </div>

                <div className={assignments.length > 1 ? 'sm:col-span-3' : 'sm:col-span-4'}>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/55 mb-1">
                    {language === 'en' ? 'Suite / Unit #' : 'Suite / Unidad'}
                  </label>
                  <input
                    type="text"
                    value={row.suite_number}
                    onChange={(e) => handleRowSuiteTextChange(row.rowKey, e.target.value)}
                    placeholder="e.g. Suite A"
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white placeholder-white/30"
                  />
                </div>

                {assignments.length > 1 && (
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveSuiteRow(row.rowKey)}
                      title={language === 'en' ? 'Remove Suite' : 'Quitar Suite'}
                      className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 3: Lease Financials & Dates */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#F3D270] flex items-center gap-1.5">
          <DollarSign size={13} />
          {language === 'en' ? 'Rent, Deposit & Lease Schedule' : 'Renta, Depósito y Fechas del Contrato'}
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'Monthly Base Rent ($)' : 'Renta Base Mensual ($)'}
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={monthlyRent}
              onChange={(e) => setMonthlyRent(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white font-mono placeholder-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'Monthly CAM / NNN ($)' : 'CAM / NNN Mensual ($)'}
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={camMonthly}
              onChange={(e) => setCamMonthly(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white font-mono placeholder-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'Security Deposit ($)' : 'Depósito de Garantía ($)'}
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={securityDeposit}
              onChange={(e) => setSecurityDeposit(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white font-mono placeholder-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'Annual Increase (%)' : 'Incremento Anual (%)'}
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={rentIncreasePct}
              onChange={(e) => setRentIncreasePct(e.target.value)}
              placeholder="3.0"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white font-mono placeholder-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1 flex items-center gap-1">
              <Calendar size={10} />
              {language === 'en' ? 'Lease Start' : 'Inicio Contrato'}
            </label>
            <input
              type="date"
              value={leaseStart}
              onChange={(e) => setLeaseStart(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1 flex items-center gap-1">
              <Calendar size={10} />
              {language === 'en' ? 'Lease End' : 'Fin Contrato'}
            </label>
            <input
              type="date"
              value={leaseEnd}
              onChange={(e) => setLeaseEnd(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'Next Rent Escalation' : 'Próximo Incremento'}
            </label>
            <input
              type="date"
              value={nextRentIncreaseDate}
              onChange={(e) => setNextRentIncreaseDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'Lease Status' : 'Estado del Contrato'}
            </label>
            <select
              value={leaseStatus}
              onChange={(e) => setLeaseStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white bg-[#0B1526]"
            >
              <option value="ACTIVE" className="bg-[#0B1526]">ACTIVE</option>
              <option value="PENDING_SIGNATURE" className="bg-[#0B1526]">PENDING_SIGNATURE</option>
              <option value="EXPIRING" className="bg-[#0B1526]">EXPIRING</option>
              <option value="EXPIRED" className="bg-[#0B1526]">EXPIRED</option>
            </select>
          </div>
        </div>
      </div>

      {/* Section 4: Insurance & Accounting */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#F3D270] flex items-center gap-1.5">
          <ShieldCheck size={13} />
          {language === 'en' ? 'Insurance (COI) & QuickBooks ID' : 'Seguro (COI) y ID QuickBooks'}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'COI Insurer' : 'Aseguradora (COI)'}
            </label>
            <input
              type="text"
              value={coiInsurer}
              onChange={(e) => setCoiInsurer(e.target.value)}
              placeholder="e.g. Travelers Commercial"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white placeholder-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">
              {language === 'en' ? 'COI Expiration Date' : 'Vencimiento COI'}
            </label>
            <input
              type="date"
              value={coiExpirationDate}
              onChange={(e) => setCoiExpirationDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1 flex items-center gap-1">
              <Hash size={10} />
              QBO Customer ID
            </label>
            <input
              type="text"
              value={qboCustomerId}
              onChange={(e) => setQboCustomerId(e.target.value)}
              placeholder="Optional (e.g. QBO-CUST-101)"
              className="w-full px-3 py-2 rounded-xl glass-input text-xs text-white font-mono placeholder-white/30"
            />
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-semibold text-white/75 transition-all cursor-pointer"
        >
          {language === 'en' ? 'Cancel' : 'Cancelar'}
        </button>
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-xl font-bold text-xs text-[#070D18] bg-gradient-to-r from-[#F3D270] via-[#D4AF37] to-[#B89222] hover:opacity-95 transition-all shadow-lg shadow-[#D4AF37]/20 disabled:opacity-50 cursor-pointer"
        >
          {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span>
            {isSaving
              ? language === 'en'
                ? 'Saving...'
                : 'Guardando...'
              : isEditing
              ? language === 'en'
                ? 'Save Changes'
                : 'Guardar Cambios'
              : language === 'en'
              ? 'Create Tenant'
              : 'Crear Inquilino'}
          </span>
        </button>
      </div>
    </form>
  );
};

export const TenantModal: React.FC<TenantModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  properties = [],
  units = [],
  tenantToEdit = null,
}) => {
  const { language } = useLanguage();
  const isEditing = Boolean(tenantToEdit?.id);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="3xl"
      title={
        isEditing
          ? language === 'en'
            ? 'Edit Tenant & Lease Record'
            : 'Editar Inquilino y Contrato'
          : language === 'en'
          ? 'Register New Tenant'
          : 'Registrar Nuevo Inquilino'
      }
      subtitle={
        language === 'en'
          ? 'Onboard tenant profile, assign one or multiple suites across properties, rent schedule & COI.'
          : 'Registra el perfil del inquilino, asigna una o múltiples suites en distintas propiedades, renta y COI.'
      }
    >
      {isOpen && (
        <TenantModalForm
          key={tenantToEdit?.id ?? 'new'}
          onClose={onClose}
          onSuccess={onSuccess}
          properties={properties}
          units={units}
          tenantToEdit={tenantToEdit}
        />
      )}
    </Modal>
  );
};
