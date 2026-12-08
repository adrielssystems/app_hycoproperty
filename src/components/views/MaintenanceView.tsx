'use client';

import React, { useMemo } from 'react';
import {
  Wrench,
  CheckCircle2,
  Clock,
  UserCheck,
  Building2,
  Flame,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

interface Ticket {
  id: number;
  ticket_code: string;
  property_name: string;
  suite_number: string;
  tenant_name: string;
  category: string;
  priority: string;
  status: string;
  assigned_technician: string;
  description: string;
  created_at: string;
}

interface MaintenanceViewProps {
  tickets: Ticket[];
  currentFilter?: string;
  searchQuery?: string;
  onRefresh?: () => void;
  userRole?: string;
  userName?: string;
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  tickets,
  currentFilter = 'ALL',
  searchQuery = '',
  onRefresh,
  userRole,
  userName,
}) => {
  const { language } = useLanguage();

  const fallbackTickets: Ticket[] = useMemo(() => {
    return Array.isArray(tickets) ? tickets : [];
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    return fallbackTickets.filter((item) => {
      // Subcontractors ONLY see tickets explicitly assigned to them
      if (userRole === 'SUBCONTRACTOR') {
        const tech = (item.assigned_technician || '').toLowerCase();
        const nameMatch = userName ? tech.includes(userName.toLowerCase()) : false;
        if (!nameMatch) return false;
      }

      const matchSearch =
        !searchQuery ||
        item.ticket_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.property_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.suite_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.tenant_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchStatus =
        !currentFilter ||
        currentFilter === 'ALL' ||
        currentFilter === 'all' ||
        currentFilter === 'tickets' ||
        item.status.toLowerCase() === currentFilter.toLowerCase();

      return matchSearch && matchStatus;
    });
  }, [fallbackTickets, searchQuery, currentFilter, userRole, userName]);

  const activeCount = useMemo(() => {
    return fallbackTickets.filter((t) => t.status !== 'RESOLVED').length;
  }, [fallbackTickets]);

  const resolvedCount = useMemo(() => {
    return fallbackTickets.filter((t) => t.status === 'RESOLVED').length;
  }, [fallbackTickets]);

  return (
    <div className="space-y-6 w-full">
      {/* Tickets List - Full Screen Cards */}
      <div className="space-y-3.5">
        {filteredTickets.map((ticket) => (
          <div
            key={ticket.id}
            className="glass-card rounded-2xl p-5 border border-white/[0.08] hover:border-white/20 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-2 flex-1">
              {/* Top row with badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-xs text-[#F3D270] tracking-wider bg-[#D4AF37]/10 px-2 py-0.5 rounded-md border border-[#D4AF37]/25">
                  {ticket.ticket_code}
                </span>

                <span className="text-white/40">&bull;</span>

                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Building2 size={13} className="text-[#D4AF37]" />
                  {ticket.property_name} ({ticket.suite_number})
                </span>

                {/* Priority */}
                {ticket.priority === 'HIGH' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                    <Flame size={10} /> HIGH PRIORITY
                  </span>
                )}
                {ticket.priority === 'MEDIUM' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    MEDIUM
                  </span>
                )}
                {ticket.priority === 'LOW' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.08] text-white/60">
                    STANDARD
                  </span>
                )}

                {/* Category Badge */}
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white/[0.04] text-white/70 border border-white/[0.06]">
                  {ticket.category}
                </span>
              </div>

              {/* Description */}
              <p className="text-xs text-white/80 font-medium leading-relaxed">
                {ticket.description}
              </p>

              {/* Sub-info: Tenant & Technician */}
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-white/50 pt-1">
                <span>
                  {language === 'en' ? 'Tenant:' : 'Inquilino:'}{' '}
                  <strong className="text-white font-medium">{ticket.tenant_name}</strong>
                </span>
                <span>&bull;</span>
                <span>
                  {language === 'en' ? 'Assigned Tech:' : 'Técnico Asignado:'}{' '}
                  <strong className="text-[#F3D270] font-medium">{ticket.assigned_technician}</strong>
                </span>
                <span>&bull;</span>
                <span className="text-white/40">{ticket.created_at}</span>
              </div>
            </div>

            {/* Right Status & Action button */}
            <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-white/[0.05]">
              {ticket.status === 'RESOLVED' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <CheckCircle2 size={12} />
                  {language === 'en' ? 'Resolved' : 'Resuelto'}
                </span>
              ) : ticket.status === 'ASSIGNED' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  <Clock size={12} />
                  {language === 'en' ? 'In Progress' : 'En Curso'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                  <Clock size={12} />
                  {language === 'en' ? 'Received' : 'Recibido'}
                </span>
              )}

              <button
                onClick={() => alert(`Gestionando orden ${ticket.ticket_code}`)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-white transition-colors cursor-pointer"
              >
                {language === 'en' ? 'View Work Details' : 'Ver Detalles'} &rarr;
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
