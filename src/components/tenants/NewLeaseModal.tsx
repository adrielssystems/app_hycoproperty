'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { FileText, Send, Save, Eye, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { renderLeaseTemplate } from '@/lib/leaseTemplateRenderer';

interface LeaseTemplate {
  id: number;
  name: string;
  lease_type: 'Commercial' | 'Residential';
  content_template: string;
  is_default: boolean;
}

interface PropertyOption {
  id: number | string;
  name: string;
  address?: string;
}

interface UnitOption {
  id: number | string;
  property_id: number | string;
  unit_number: string;
  status?: string;
  rent_price?: number | string;
}

interface NewLeaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  properties: PropertyOption[];
  units: UnitOption[];
  onSuccess?: (signingUrl?: string) => void;
}

export const NewLeaseModal: React.FC<NewLeaseModalProps> = ({
  isOpen,
  onClose,
  properties,
  units,
  onSuccess,
}) => {
  const { language } = useLanguage();
  const { success: toastSuccess, error: toastError } = useToast();

  const [mode, setMode] = useState<'create' | 'templates'>('create');
  const [templates, setTemplates] = useState<LeaseTemplate[]>([]);
  const [leaseType, setLeaseType] = useState<'Commercial' | 'Residential'>('Commercial');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');

  const [tenantName, setTenantName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [suiteNumber, setSuiteNumber] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('3200');
  const [camMonthly, setCamMonthly] = useState('320');
  const [securityDeposit, setSecurityDeposit] = useState('6400');
  const [leaseStart, setLeaseStart] = useState(() => new Date().toISOString().split('T')[0]);
  const [leaseEnd, setLeaseEnd] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 3);
    return d.toISOString().split('T')[0];
  });
  const [rentIncreasePct, setRentIncreasePct] = useState('3.0');
  const [nextIncreaseDate, setNextIncreaseDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().split('T')[0];
  });

  const [showPreview, setShowPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Template editor state
  const [editingTplName, setEditingTplName] = useState('');
  const [editingTplContent, setEditingTplContent] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/lease-templates')
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.templates)) {
          setTemplates(data.templates);
          const first = data.templates.find((t: LeaseTemplate) => t.lease_type === leaseType);
          if (first) {
            setSelectedTemplateId(String(first.id));
            setEditingTplName(first.name);
            setEditingTplContent(first.content_template);
          }
        }
      })
      .catch(() => {});
  }, [isOpen, leaseType]);

  const filteredTemplates = useMemo(
    () => templates.filter((t) => t.lease_type === leaseType),
    [templates, leaseType]
  );

  const effectivePropertyId = selectedPropertyId || (properties[0] ? String(properties[0].id) : '');

  const selectedProperty = useMemo(
    () => properties.find((p) => String(p.id) === effectivePropertyId),
    [properties, effectivePropertyId]
  );

  const propertyUnits = useMemo(
    () => units.filter((u) => String(u.property_id) === effectivePropertyId),
    [units, effectivePropertyId]
  );

  const handleUnitChange = (unitId: string) => {
    setSelectedUnitId(unitId);
    const unit = units.find((u) => String(u.id) === unitId);
    if (unit) {
      setSuiteNumber(unit.unit_number || '');
      if (unit.rent_price) {
        setMonthlyRent(String(unit.rent_price));
        setSecurityDeposit(String(Number(unit.rent_price) * 2));
      }
    }
  };

  const activeTemplate = useMemo(
    () => templates.find((t) => String(t.id) === selectedTemplateId),
    [templates, selectedTemplateId]
  );

  const liveRenderedPreview = useMemo(() => {
    const raw = activeTemplate?.content_template || '';
    return renderLeaseTemplate(raw, {
      tenant_name: tenantName || '[Tenant Name]',
      company_name: companyName || tenantName || '[Company Name]',
      property_name: selectedProperty?.name || '[Property]',
      property_address: selectedProperty?.address || '[Property Address]',
      suite_number: suiteNumber || '[Suite]',
      lease_type: leaseType,
      monthly_rent: Number(monthlyRent) || 0,
      cam_monthly: leaseType === 'Commercial' ? Number(camMonthly) || 0 : 0,
      security_deposit: Number(securityDeposit) || 0,
      lease_start: leaseStart,
      lease_end: leaseEnd,
      rent_increase_pct: Number(rentIncreasePct) || 0,
      next_rent_increase_date: nextIncreaseDate,
    });
  }, [
    activeTemplate,
    tenantName,
    companyName,
    selectedProperty,
    suiteNumber,
    leaseType,
    monthlyRent,
    camMonthly,
    securityDeposit,
    leaseStart,
    leaseEnd,
    rentIncreasePct,
    nextIncreaseDate,
  ]);

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/lease-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedTemplateId ? Number(selectedTemplateId) : undefined,
          name: editingTplName,
          lease_type: leaseType,
          content_template: editingTplContent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save template');
      setTemplates((prev) =>
        prev.some((t) => t.id === data.template.id)
          ? prev.map((t) => (t.id === data.template.id ? data.template : t))
          : [...prev, data.template]
      );
      toastSuccess(
        language === 'en' ? 'Lease template saved.' : 'Plantilla de contrato guardada.',
        'Lease Templates'
      );
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Error saving template');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateLease = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/lease-agreements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lease_type: leaseType,
          template_id: selectedTemplateId ? Number(selectedTemplateId) : null,
          property_id: effectivePropertyId ? Number(effectivePropertyId) : null,
          unit_id: selectedUnitId ? Number(selectedUnitId) : null,
          tenant_name: tenantName,
          company_name: companyName,
          tenant_email: tenantEmail,
          tenant_phone: tenantPhone,
          property_name: selectedProperty?.name || '',
          property_address: selectedProperty?.address || '',
          suite_number: suiteNumber,
          monthly_rent: Number(monthlyRent) || 0,
          cam_monthly: leaseType === 'Commercial' ? Number(camMonthly) || 0 : 0,
          security_deposit: Number(securityDeposit) || 0,
          lease_start: leaseStart,
          lease_end: leaseEnd,
          rent_increase_pct: Number(rentIncreasePct) || 3,
          next_rent_increase_date: nextIncreaseDate,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create lease');

      const fullSignUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${data.signingPath}`
          : data.signingPath;

      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(fullSignUrl).catch(() => {});
      }

      toastSuccess(
        language === 'en'
          ? `Lease created! Native E-Signature link copied to clipboard.`
          : `Contrato creado. Enlace de firma electrónica copiado al portapapeles.`,
        'New Lease Ready'
      );
      onSuccess?.(fullSignUrl);
      onClose();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Failed to create lease');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={language === 'en' ? 'New Lease & Templates (Native E-Sign)' : 'Nuevo Contrato y Plantillas'}
      subtitle={
        language === 'en'
          ? 'Fill Commercial or Residential lease templates and auto-generate CRM records upon tenant e-signature.'
          : 'Completa plantillas Comerciales o Residenciales y auto-genera el contrato al firmarse.'
      }
      maxWidth="xl"
    >
      {/* Mode Switcher */}
      <div className="flex items-center gap-2 mb-5">
        <button
          type="button"
          onClick={() => setMode('create')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            mode === 'create'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18]'
              : 'bg-white/[0.04] text-white/60 hover:text-white border border-white/[0.08]'
          }`}
        >
          <Send size={13} />
          {language === 'en' ? 'Fill & Send Lease' : 'Llenar y Enviar Contrato'}
        </button>
        <button
          type="button"
          onClick={() => setMode('templates')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            mode === 'templates'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18]'
              : 'bg-white/[0.04] text-white/60 hover:text-white border border-white/[0.08]'
          }`}
        >
          <FileText size={13} />
          {language === 'en' ? 'Lease Templates' : 'Plantillas de Contrato'}
        </button>
      </div>

      {mode === 'templates' ? (
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-white/70 mb-1.5">
                {language === 'en' ? 'Lease Type' : 'Tipo de Contrato'}
              </label>
              <select
                value={leaseType}
                onChange={(e) => setLeaseType(e.target.value as 'Commercial' | 'Residential')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1526] border border-white/10 text-xs text-white focus:border-[#D4AF37] outline-none"
              >
                <option value="Commercial">Commercial</option>
                <option value="Residential">Residential</option>
              </select>
            </div>
            <Input
              label={language === 'en' ? 'Template Name' : 'Nombre de Plantilla'}
              value={editingTplName}
              onChange={(e) => setEditingTplName(e.target.value)}
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-white/70">
                {language === 'en' ? 'Template Content & Variables' : 'Contenido y Variables'}
              </label>
              <span className="text-[10px] font-mono text-[#F3D270]">
                {'{{tenant_name}}, {{property_address}}, {{suite_number}}, {{monthly_rent}}, {{cam_monthly}}, {{rent_increase_pct}}'}
              </span>
            </div>
            <textarea
              rows={11}
              value={editingTplContent}
              onChange={(e) => setEditingTplContent(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D18] border border-white/10 text-xs text-white font-mono leading-relaxed focus:border-[#D4AF37] outline-none"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.08]">
            <Button type="submit" variant="primary" isLoading={submitting} className="px-5 py-2 text-xs font-bold">
              <Save size={14} className="mr-1.5" />
              {language === 'en' ? 'Save Template' : 'Guardar Plantilla'}
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleCreateLease} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-white/70 mb-1.5">
                {language === 'en' ? 'Lease Category' : 'Categoría'}
              </label>
              <select
                value={leaseType}
                onChange={(e) => setLeaseType(e.target.value as 'Commercial' | 'Residential')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1526] border border-white/10 text-xs text-white focus:border-[#D4AF37] outline-none"
              >
                <option value="Commercial">Commercial</option>
                <option value="Residential">Residential</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-white/70 mb-1.5">
                {language === 'en' ? 'Lease Template' : 'Plantilla'}
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1526] border border-white/10 text-xs text-white focus:border-[#D4AF37] outline-none"
              >
                {filteredTemplates.map((tpl) => (
                  <option key={tpl.id} value={String(tpl.id)}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-white/70 mb-1.5">
                {language === 'en' ? 'Property' : 'Propiedad'}
              </label>
              <select
                value={effectivePropertyId}
                onChange={(e) => {
                  setSelectedPropertyId(e.target.value);
                  setSelectedUnitId('');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1526] border border-white/10 text-xs text-white focus:border-[#D4AF37] outline-none"
              >
                {properties.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name} ({p.address})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-white/70 mb-1.5">
                {language === 'en' ? 'Suite / Unit' : 'Suite / Unidad'}
              </label>
              <select
                value={selectedUnitId}
                onChange={(e) => handleUnitChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1526] border border-white/10 text-xs text-white focus:border-[#D4AF37] outline-none"
              >
                <option value="">{language === 'en' ? '-- Select Suite --' : '-- Seleccionar --'}</option>
                {propertyUnits.map((u) => (
                  <option key={u.id} value={String(u.id)}>
                    {u.unit_number} ({u.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={language === 'en' ? 'Tenant Full Name' : 'Nombre del Inquilino'}
              value={tenantName}
              onChange={(e) => setTenantName(e.target.value)}
              placeholder="e.g. Carlos Mendoza"
              required
            />
            <Input
              label={language === 'en' ? 'Company Name' : 'Compañía'}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Circle City Tech Labs LLC"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={language === 'en' ? 'Tenant Email' : 'Email'}
              type="email"
              value={tenantEmail}
              onChange={(e) => setTenantEmail(e.target.value)}
              placeholder="tenant@company.com"
              required
            />
            <Input
              label={language === 'en' ? 'Phone' : 'Teléfono'}
              value={tenantPhone}
              onChange={(e) => setTenantPhone(e.target.value)}
              placeholder="+1 (317) 555-0192"
            />
            <Input
              label={language === 'en' ? 'Suite / Unit #' : 'Suite #'}
              value={suiteNumber}
              onChange={(e) => setSuiteNumber(e.target.value)}
              placeholder="Suite 200"
              required
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label={language === 'en' ? 'Base Rent ($)' : 'Renta Base ($)'}
              type="number"
              step="0.01"
              value={monthlyRent}
              onChange={(e) => setMonthlyRent(e.target.value)}
              required
            />
            {leaseType === 'Commercial' && (
              <Input
                label={language === 'en' ? 'CAM ($/mo)' : 'CAM ($/mes)'}
                type="number"
                step="0.01"
                value={camMonthly}
                onChange={(e) => setCamMonthly(e.target.value)}
              />
            )}
            <Input
              label={language === 'en' ? 'Deposit ($)' : 'Depósito ($)'}
              type="number"
              step="0.01"
              value={securityDeposit}
              onChange={(e) => setSecurityDeposit(e.target.value)}
            />
            <Input
              label={language === 'en' ? 'Annual Increase (%)' : 'Incremento Anual (%)'}
              type="number"
              step="0.1"
              value={rentIncreasePct}
              onChange={(e) => setRentIncreasePct(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={language === 'en' ? 'Lease Start' : 'Inicio'}
              type="date"
              value={leaseStart}
              onChange={(e) => setLeaseStart(e.target.value)}
              required
            />
            <Input
              label={language === 'en' ? 'Lease End' : 'Vencimiento'}
              type="date"
              value={leaseEnd}
              onChange={(e) => setLeaseEnd(e.target.value)}
              required
            />
            <Input
              label={language === 'en' ? 'Next Escalation Date' : 'Próximo Incremento'}
              type="date"
              value={nextIncreaseDate}
              onChange={(e) => setNextIncreaseDate(e.target.value)}
            />
          </div>

          {showPreview && (
            <pre className="p-4 rounded-xl bg-[#070D18] border border-white/[0.1] text-[11px] text-white/80 font-mono whitespace-pre-wrap max-h-56 overflow-y-auto">
              {liveRenderedPreview}
            </pre>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white/70 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Eye size={13} />
              {showPreview
                ? language === 'en' ? 'Hide Preview' : 'Ocultar Vista Previa'
                : language === 'en' ? 'Preview Lease' : 'Vista Previa'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white/60 hover:text-white cursor-pointer"
              >
                {language === 'en' ? 'Cancel' : 'Cancelar'}
              </button>
              <Button type="submit" variant="primary" isLoading={submitting} className="px-5 py-2 text-xs font-bold">
                <Sparkles size={14} className="mr-1.5" />
                {language === 'en' ? 'Generate E-Sign Link' : 'Generar Enlace de Firma'}
              </Button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
};
