'use client';

import React, { useState, useMemo } from 'react';
import {
  Globe,
  CheckCircle2,
  Share2,
  Pencil,
  Trash2,
  Plus,
  Building2,
  MapPin,
  ChevronRight,
  ChevronDown,
  LayoutGrid,
  List,
} from 'lucide-react';
import { PropertyCard } from '@/components/PropertyCard';
import { EditSuiteModal, UnitData } from '@/components/properties/EditSuiteModal';
import { Modal } from '@/components/ui/Modal';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';

interface PropertyRecord {
  id: number;
  name: string;
  legal_name?: string | null;
  type: string;
  address: string;
  total_units: number;
  available_units: number;
  occupancy_rate: number;
  image_url?: string | null;
  video_url?: string | null;
}

interface UnitRecord extends UnitData {
  id: number;
  property_id: number;
  property_name?: string;
}

interface TenantAssignmentRef {
  property_id?: number | null;
  property_name?: string;
  unit_id?: number | null;
  suite_number?: string;
}

interface TenantSummary {
  id: number;
  name: string;
  company?: string;
  property_id?: number | null;
  property_name?: string;
  suite_number?: string;
  suite_assignments?: TenantAssignmentRef[] | null;
}

const tenantMatchesUnit = (t: TenantSummary, unit: UnitRecord): boolean => {
  const unitNum = (unit.unit_number || '').trim().toLowerCase();
  if (Array.isArray(t.suite_assignments) && t.suite_assignments.length > 0) {
    return t.suite_assignments.some((a) => {
      const sameProp =
        a.property_id === unit.property_id ||
        (a.property_name &&
          unit.property_name &&
          a.property_name.toLowerCase() === unit.property_name.toLowerCase());
      const sameUnit =
        a.unit_id === unit.id ||
        (a.suite_number || '').trim().toLowerCase() === unitNum;
      return Boolean(sameProp && sameUnit);
    });
  }
  const sameProp =
    t.property_id === unit.property_id ||
    (t.property_name &&
      unit.property_name &&
      t.property_name.toLowerCase() === unit.property_name.toLowerCase());
  return Boolean(sameProp && (t.suite_number || '').trim().toLowerCase() === unitNum);
};

interface PropertiesViewProps {
  properties: PropertyRecord[];
  units: UnitRecord[];
  tenants?: TenantSummary[];
  currentFilter?: string;
  companyFilter?: string;
  searchQuery?: string;
  onOpenNewSuite: () => void;
  onOpenNewProperty?: () => void;
  onEditProperty?: (property: PropertyRecord) => void;
  onShareProperty: (property: { id: number; name: string; address: string }) => void;
  onRefreshData?: () => void;
}

export const PropertiesView: React.FC<PropertiesViewProps> = ({
  properties,
  units,
  tenants = [],
  currentFilter = 'ALL',
  companyFilter = 'ALL',
  searchQuery = '',
  onOpenNewSuite,
  onEditProperty,
  onShareProperty,
  onRefreshData,
}) => {
  const { language } = useLanguage();
  const { success: toastSuccess, error: toastError } = useToast();

  // Default to Executive Master-Detail Table; toggleable to Cards
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [expandedPropIds, setExpandedPropIds] = useState<number[]>([]);

  // Suite edit modal state
  const [unitToEdit, setUnitToEdit] = useState<UnitData | null>(null);
  const [isEditSuiteModalOpen, setIsEditSuiteModalOpen] = useState(false);

  // Custom HYCO delete confirmation modal state
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'property' | 'unit';
    id: number;
    label: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const toggleExpand = (propId: number) => {
    setExpandedPropIds((prev) =>
      prev.includes(propId) ? prev.filter((id) => id !== propId) : [...prev, propId]
    );
  };

  // Filter properties
  const filteredProps = useMemo(() => {
    return properties.filter((p) => {
      const matchType =
        !currentFilter ||
        currentFilter === 'ALL' ||
        currentFilter === 'all' ||
        currentFilter === 'properties' ||
        (currentFilter.toLowerCase() === 'commercial'
          ? ['commercial', 'industrial'].includes(String(p.type || '').toLowerCase())
          : String(p.type || '').toLowerCase() === currentFilter.toLowerCase());

      const matchCompany =
        !companyFilter ||
        companyFilter === 'ALL' ||
        String(p.legal_name || '').toLowerCase() === companyFilter.toLowerCase() ||
        String(p.name || '').toLowerCase() === companyFilter.toLowerCase();

      const matchSearch =
        !searchQuery ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.legal_name && p.legal_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        p.address.toLowerCase().includes(searchQuery.toLowerCase());

      return matchType && matchCompany && matchSearch;
    });
  }, [properties, currentFilter, companyFilter, searchQuery]);

  // Filter units
  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      if (!searchQuery) return true;
      return (
        u.unit_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (u.property_name && u.property_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (u.unit_type && u.unit_type.toLowerCase().includes(searchQuery.toLowerCase()))
      );
    });
  }, [units, searchQuery]);

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    setIsDeleting(true);
    try {
      const endpoint =
        confirmDelete.kind === 'property'
          ? `/api/properties?id=${confirmDelete.id}`
          : `/api/units?id=${confirmDelete.id}`;
      const res = await fetch(endpoint, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Delete failed');
      }
      toastSuccess(
        language === 'en'
          ? `${confirmDelete.label} removed successfully.`
          : `${confirmDelete.label} eliminado correctamente.`,
        language === 'en' ? 'Deleted' : 'Eliminado'
      );
      setConfirmDelete(null);
      onRefreshData?.();
    } catch (err: unknown) {
      toastError(err instanceof Error ? err.message : 'Error deleting record');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Bar: Portfolio Summary & View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-white/60">
          <span className="font-semibold text-white">
            {filteredProps.length}{' '}
            {language === 'en' ? 'Properties / Companies' : 'Propiedades / Compañías'}
          </span>
          <span className="text-white/25">&bull;</span>
          <span>
            {units.length} {language === 'en' ? 'Total Suites' : 'Suites Totales'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewSuite}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-xs text-[#F3D270] bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 border border-[#D4AF37]/30 transition-all cursor-pointer"
          >
            <Plus size={13} />
            <span>{language === 'en' ? 'Add Suite' : 'Agregar Suite'}</span>
          </button>

          <div className="inline-flex items-center p-1 rounded-xl bg-[#0B1526] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18]'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              <List size={13} />
              <span>{language === 'en' ? 'Table' : 'Tabla'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#B89222] text-[#070D18]'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              <LayoutGrid size={13} />
              <span>{language === 'en' ? 'Cards' : 'Tarjetas'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* VIEW 1: EXECUTIVE MASTER-DETAIL ACCORDION TABLE (DEFAULT)             */}
      {/* ===================================================================== */}
      {viewMode === 'table' ? (
        <div className="glass-card rounded-2xl border border-white/[0.08] overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.02] text-[10px] text-white/50 font-semibold uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-8" />
                  <th className="py-3.5 px-3">{language === 'en' ? 'Property / Company' : 'Propiedad / Compañía'}</th>
                  <th className="py-3.5 px-3">{language === 'en' ? 'Category' : 'Categoría'}</th>
                  <th className="py-3.5 px-3">{language === 'en' ? 'Address' : 'Dirección'}</th>
                  <th className="py-3.5 px-3">{language === 'en' ? 'Suites' : 'Suites'}</th>
                  <th className="py-3.5 px-3">{language === 'en' ? 'Occupancy' : 'Ocupación'}</th>
                  <th className="py-3.5 px-4 text-right">{language === 'en' ? 'Actions' : 'Acciones'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredProps.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-white/40 text-xs">
                      {language === 'en' ? 'No properties match the current filters.' : 'No hay propiedades con los filtros actuales.'}
                    </td>
                  </tr>
                ) : (
                  filteredProps.map((prop) => {
                    const isExpanded = expandedPropIds.includes(prop.id);
                    const propUnits = units.filter((u) => Number(u.property_id) === Number(prop.id));
                    const displayType = prop.type === 'Industrial' ? 'Commercial' : prop.type;
                    const occ = Number(prop.occupancy_rate) || 0;
                    const totalU = Number(prop.total_units) || propUnits.length;
                    const availU = Number(prop.available_units) || 0;
                    const occupiedU = Math.max(0, totalU - availU);

                    return (
                      <React.Fragment key={prop.id}>
                        <tr
                          onClick={() => toggleExpand(prop.id)}
                          className="hover:bg-white/[0.03] transition-colors cursor-pointer group"
                        >
                          <td className="py-3.5 px-4 text-white/40 group-hover:text-[#F3D270]">
                            {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          </td>

                          {/* Property Thumbnail + Name + Legal LLC */}
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-[#0F1E36] border border-[#D4AF37]/25 overflow-hidden flex items-center justify-center shrink-0">
                                {prop.image_url ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={prop.image_url}
                                    alt={prop.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Building2 size={17} className="text-[#F3D270]" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-white group-hover:text-[#F3D270] transition-colors truncate">
                                  {prop.name}
                                </div>
                                {prop.legal_name && prop.legal_name !== prop.name && (
                                  <div className="text-[10px] text-white/45 truncate">
                                    {prop.legal_name}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Category */}
                          <td className="py-3.5 px-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                displayType === 'Residential'
                                  ? 'bg-white/[0.06] text-white/80 border-white/15'
                                  : 'bg-[#D4AF37]/10 text-[#F3D270] border-[#D4AF37]/25'
                              }`}
                            >
                              {displayType}
                            </span>
                          </td>

                          {/* Address */}
                          <td className="py-3.5 px-3 text-white/70">
                            <div className="flex items-center gap-1.5">
                              <MapPin size={12} className="text-white/35 shrink-0" />
                              <span className="truncate max-w-[220px]">{prop.address}</span>
                            </div>
                          </td>

                          {/* Suites Count */}
                          <td className="py-3.5 px-3 font-mono text-white/80">
                            <span className="font-bold text-white">{occupiedU}</span>
                            <span className="text-white/40"> / {totalU}</span>
                            {availU > 0 && (
                              <span className="ml-1.5 text-[10px] text-[#F3D270]">
                                ({availU} {language === 'en' ? 'avail' : 'disp'})
                              </span>
                            )}
                          </td>

                          {/* Occupancy Progress */}
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2.5 min-w-[120px]">
                              <div className="flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#B89222] to-[#F3D270]"
                                  style={{ width: `${Math.min(100, Math.max(0, occ))}%` }}
                                />
                              </div>
                              <span className="font-mono text-[11px] font-bold text-white/80 w-11 text-right">
                                {occ.toFixed(0)}%
                              </span>
                            </div>
                          </td>

                          {/* Row Actions */}
                          <td
                            className="py-3.5 px-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEditProperty?.(prop)}
                                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-white/70 hover:text-white transition-colors cursor-pointer"
                                title={language === 'en' ? 'Edit Property & Media' : 'Editar Propiedad'}
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onShareProperty({
                                    id: prop.id,
                                    name: prop.name,
                                    address: prop.address,
                                  })
                                }
                                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-[#D4AF37]/20 hover:text-[#F3D270] text-white/50 transition-colors cursor-pointer"
                                title={language === 'en' ? 'Share' : 'Compartir'}
                              >
                                <Share2 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    kind: 'property',
                                    id: prop.id,
                                    label: prop.name,
                                  })
                                }
                                className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors cursor-pointer"
                                title={language === 'en' ? 'Delete Property' : 'Eliminar'}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Nested Suites Drawer Row */}
                        {isExpanded && (
                          <tr className="bg-[#070D18]/70">
                            <td colSpan={7} className="px-6 py-4 border-t border-white/[0.05]">
                              <div className="flex items-center justify-between mb-3">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-[#F3D270]">
                                  {language === 'en'
                                    ? `Suites in ${prop.name} (${propUnits.length})`
                                    : `Suites en ${prop.name} (${propUnits.length})`}
                                </span>
                                <button
                                  type="button"
                                  onClick={onOpenNewSuite}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#070D18] bg-gradient-to-r from-[#F3D270] to-[#D4AF37] cursor-pointer"
                                >
                                  <Plus size={12} />
                                  <span>{language === 'en' ? 'New Suite' : 'Nueva Suite'}</span>
                                </button>
                              </div>

                              {propUnits.length === 0 ? (
                                <div className="py-4 px-3 rounded-xl bg-white/[0.02] border border-white/[0.05] text-xs text-white/45">
                                  {language === 'en'
                                    ? 'No suites registered for this property yet.'
                                    : 'Aún no hay suites registradas en esta propiedad.'}
                                </div>
                              ) : (
                                <div className="rounded-xl border border-white/[0.06] overflow-hidden">
                                  <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                      <tr className="bg-white/[0.02] border-b border-white/[0.06] text-[10px] text-white/45 uppercase tracking-wider">
                                        <th className="py-2.5 px-3">Suite</th>
                                        <th className="py-2.5 px-3">{language === 'en' ? 'Tenant' : 'Inquilino'}</th>
                                        <th className="py-2.5 px-3">Area</th>
                                        <th className="py-2.5 px-3">Rent</th>
                                        <th className="py-2.5 px-3">Status</th>
                                        <th className="py-2.5 px-3 text-right">Actions</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/[0.04]">
                                      {propUnits.map((unit) => {
                                        const matchedTenant = tenants.find((t) => tenantMatchesUnit(t, unit));
                                        return (
                                        <tr key={unit.id} className="hover:bg-white/[0.02]">
                                          <td className="py-2.5 px-3 font-bold text-white">
                                            {unit.unit_number}
                                          </td>
                                          <td className="py-2.5 px-3">
                                            {matchedTenant ? (
                                              <div>
                                                <div className="font-semibold text-white">
                                                  {matchedTenant.company || matchedTenant.name}
                                                </div>
                                                {matchedTenant.company && (
                                                  <div className="text-[10px] text-white/50">
                                                    {matchedTenant.name}
                                                  </div>
                                                )}
                                              </div>
                                            ) : (
                                              <span className="text-white/35">—</span>
                                            )}
                                          </td>
                                          <td className="py-2.5 px-3 font-mono text-white/80">
                                            {Number(unit.area_sqft).toLocaleString()} sqft
                                          </td>
                                          <td className="py-2.5 px-3 font-mono font-bold text-[#F3D270]">
                                            ${parseFloat(String(unit.rent_price)).toLocaleString('en-US', { minimumFractionDigits: 2 })}/mo
                                          </td>
                                          <td className="py-2.5 px-3">
                                            {unit.status === 'AVAILABLE' ? (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D4AF37]/15 text-[#F3D270] border border-[#D4AF37]/30">
                                                <Globe size={10} /> For Lease
                                              </span>
                                            ) : (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/[0.05] text-white/80 border border-white/15">
                                                <CheckCircle2 size={10} className="text-[#F3D270]" /> Occupied
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-2.5 px-3 text-right">
                                            <div className="flex items-center justify-end gap-1">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setUnitToEdit(unit);
                                                  setIsEditSuiteModalOpen(true);
                                                }}
                                                className="p-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-white/70 cursor-pointer"
                                                title="Edit Suite"
                                              >
                                                <Pencil size={12} />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setConfirmDelete({
                                                    kind: 'unit',
                                                    id: unit.id,
                                                    label: `Suite ${unit.unit_number}`,
                                                  })
                                                }
                                                className="p-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                                                title="Delete Suite"
                                              >
                                                <Trash2 size={12} />
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* =================================================================== */
        /* VIEW 2: CARDS GRID + SUITES DIRECTORY (OPTIONAL TOGGLE)             */
        /* =================================================================== */
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 w-full">
            {filteredProps.map((prop) => (
              <PropertyCard
                key={prop.id}
                id={prop.id}
                name={prop.name}
                type={prop.type}
                address={prop.address}
                totalUnits={prop.total_units}
                availableUnits={prop.available_units}
                occupancyRate={prop.occupancy_rate}
                imageUrl={prop.image_url}
                videoUrl={prop.video_url}
                onShare={() =>
                  onShareProperty({
                    id: prop.id,
                    name: prop.name,
                    address: prop.address,
                  })
                }
                onEdit={() => onEditProperty?.(prop)}
                onDelete={() =>
                  setConfirmDelete({
                    kind: 'property',
                    id: prop.id,
                    label: prop.name,
                  })
                }
              />
            ))}
          </div>

          <div className="glass-card rounded-2xl p-6 border border-white/[0.08] w-full">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white tracking-tight">
                {language === 'en' ? 'Live Suites Directory & Lease Status' : 'Directorio de Suites y Disponibilidad'}
              </h3>
              <span className="text-xs text-white/50 bg-white/[0.04] px-3 py-1.5 rounded-lg border border-white/[0.06]">
                {filteredUnits.length} {language === 'en' ? 'Suites' : 'Suites'}
              </span>
            </div>

            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-white/40 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-3">{language === 'en' ? 'Suite / Unit' : 'Suite / Unidad'}</th>
                    <th className="py-3 px-3">{language === 'en' ? 'Property' : 'Propiedad'}</th>
                    <th className="py-3 px-3">{language === 'en' ? 'Tenant' : 'Inquilino'}</th>
                    <th className="py-3 px-3">{language === 'en' ? 'Area (sqft)' : 'Área (sqft)'}</th>
                    <th className="py-3 px-3">{language === 'en' ? 'Monthly Rent' : 'Renta Mensual'}</th>
                    <th className="py-3 px-3">{language === 'en' ? 'Status' : 'Estado'}</th>
                    <th className="py-3 px-3 text-right">{language === 'en' ? 'Actions' : 'Acciones'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {filteredUnits.map((unit) => {
                    const matchedTenant = tenants.find((t) => tenantMatchesUnit(t, unit));
                    return (
                    <tr key={unit.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-3 font-bold text-white">{unit.unit_number}</td>
                      <td className="py-3 px-3 text-white/80">{unit.property_name}</td>
                      <td className="py-3 px-3">
                        {matchedTenant ? (
                          <div>
                            <div className="font-semibold text-white">
                              {matchedTenant.company || matchedTenant.name}
                            </div>
                            {matchedTenant.company && (
                              <div className="text-[10px] text-white/50">{matchedTenant.name}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-white/35">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-white/80 font-medium">{unit.area_sqft} sqft</td>
                      <td className="py-3 px-3 font-bold text-[#F3D270]">
                        ${parseFloat(String(unit.rent_price)).toLocaleString('en-US', { minimumFractionDigits: 2 })}/mo
                      </td>
                      <td className="py-3 px-3">
                        {unit.status === 'AVAILABLE' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D4AF37]/15 text-[#F3D270] border border-[#D4AF37]/30">
                            <Globe size={10} /> For Lease
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/[0.05] text-white/80 border border-white/15">
                            <CheckCircle2 size={10} className="text-[#F3D270]" /> Occupied
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setUnitToEdit(unit);
                              setIsEditSuiteModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-white/70 cursor-pointer"
                            title="Edit Suite"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                kind: 'unit',
                                id: unit.id,
                                label: `Suite ${unit.unit_number}`,
                              })
                            }
                            className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                            title="Delete Suite"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Suite Edit Modal */}
      <EditSuiteModal
        isOpen={isEditSuiteModalOpen}
        onClose={() => setIsEditSuiteModalOpen(false)}
        onSuccess={() => onRefreshData?.()}
        unit={unitToEdit}
      />

      {/* Custom HYCO Delete Confirmation Modal */}
      <Modal
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title={language === 'en' ? 'Confirm Deletion' : 'Confirmar Eliminación'}
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-white/75 leading-relaxed">
            {language === 'en'
              ? `Are you sure you want to delete "${confirmDelete?.label}"? This action cannot be undone.`
              : `¿Estás seguro de eliminar "${confirmDelete?.label}"? Esta acción no se puede deshacer.`}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white/60 hover:text-white cursor-pointer"
            >
              {language === 'en' ? 'Cancel' : 'Cancelar'}
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => void executeConfirmedDelete()}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer disabled:opacity-50"
            >
              {isDeleting
                ? language === 'en' ? 'Deleting...' : 'Eliminando...'
                : language === 'en' ? 'Delete' : 'Eliminar'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
