'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, FileText, PenTool, RotateCcw, Download, ShieldCheck } from 'lucide-react';
import { jsPDF } from 'jspdf';

interface LeaseAgreementDetail {
  id: number;
  lease_type: string;
  tenant_name: string;
  company_name?: string;
  tenant_email: string;
  property_name: string;
  property_address: string;
  suite_number: string;
  monthly_rent: number | string;
  cam_monthly: number | string;
  security_deposit: number | string;
  lease_start: string;
  lease_end: string;
  rent_increase_pct: number | string;
  next_rent_increase_date?: string;
  rendered_content: string;
  status: string;
  signer_name?: string;
  signed_at?: string;
  signature_data?: string;
}

export default function NativeLeaseSignPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || '';

  const [agreement, setAgreement] = useState<LeaseAgreementDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [signerName, setSignerName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/lease-agreements/sign/${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.agreement) {
          setAgreement(data.agreement);
          setSignerName(data.agreement.tenant_name || '');
        } else {
          setErrorMsg(data.error || 'Lease agreement not found.');
        }
      })
      .catch(() => setErrorMsg('Unable to load lease agreement.'))
      .finally(() => setLoading(false));
  }, [token]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    isDrawingRef.current = true;
    const { x, y } = getPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0F1E36';
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawn(true);
  };

  const stopDraw = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canvasRef.current || !hasDrawn || !signerName.trim() || !agreed) return;

    setSubmitting(true);
    setErrorMsg('');
    try {
      const signatureData = canvasRef.current.toDataURL('image/png');
      const res = await fetch(`/api/lease-agreements/sign/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signer_name: signerName.trim(),
          signature_data: signatureData,
          agreed_to_terms: agreed,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit signature.');
      }
      setAgreement(data.agreement);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Signature failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSignedPDF = () => {
    if (!agreement) return;
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFillColor(7, 13, 24);
    doc.rect(0, 0, pageWidth, 68, 'F');
    doc.setFillColor(212, 175, 55);
    doc.rect(0, 68, pageWidth, 3, 'F');

    doc.setTextColor(243, 210, 112);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('HYCO PROPERTY MANAGEMENT', 36, 26);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.text(`${agreement.lease_type} Lease Agreement — Executed Copy`, 36, 48);

    doc.setTextColor(15, 30, 54);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const lines = doc.splitTextToSize(agreement.rendered_content, pageWidth - 72);
    let y = 94;
    for (const line of lines) {
      if (y > 700) {
        doc.addPage();
        y = 48;
      }
      doc.text(line, 36, y);
      y += 13;
    }

    if (y > 610) {
      doc.addPage();
      y = 48;
    }
    y += 16;
    doc.setDrawColor(203, 213, 225);
    doc.line(36, y, pageWidth - 36, y);
    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.text(`Electronically Signed By: ${agreement.signer_name || agreement.tenant_name}`, 36, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.text(`Signed At: ${agreement.signed_at ? new Date(agreement.signed_at).toUTCString() : ''}`, 36, y);

    if (agreement.signature_data) {
      doc.addImage(agreement.signature_data, 'PNG', 36, y + 10, 180, 60);
    }

    doc.save(`HYCO_Signed_Lease_${agreement.suite_number || agreement.id}.pdf`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070D18] text-white flex items-center justify-center p-6 text-xs">
        Loading Lease Agreement...
      </div>
    );
  }

  if (!agreement) {
    return (
      <div className="min-h-screen bg-[#070D18] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full p-6 rounded-2xl bg-[#0B1526] border border-rose-500/30 text-center space-y-2">
          <h1 className="text-base font-bold text-white">Invalid or Expired Link</h1>
          <p className="text-xs text-white/60">{errorMsg}</p>
        </div>
      </div>
    );
  }

  const isSigned = agreement.status === 'SIGNED';

  return (
    <div className="min-h-screen bg-[#070D18] text-white py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="p-6 rounded-2xl bg-[#0B1526] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#F3D270]">
              HYCO Property Management • Native E-Signature
            </span>
            <h1 className="text-xl font-bold text-white mt-1">
              {agreement.lease_type} Lease Agreement
            </h1>
            <p className="text-xs text-white/60 mt-0.5">
              {agreement.property_name} — {agreement.suite_number} ({agreement.property_address})
            </p>
          </div>
          {isSigned ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 size={14} /> Signed &amp; Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/15 text-[#F3D270] border border-amber-500/30">
              <PenTool size={14} /> Awaiting Signature
            </span>
          )}
        </div>

        {/* Key Terms Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-[#0B1526] border border-white/[0.08]">
            <div className="text-[10px] uppercase tracking-wider text-white/50">Monthly Base Rent</div>
            <div className="text-base font-bold text-white font-mono mt-1">
              ${Number(agreement.monthly_rent).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#0B1526] border border-white/[0.08]">
            <div className="text-[10px] uppercase tracking-wider text-white/50">Monthly CAM</div>
            <div className="text-base font-bold text-[#F3D270] font-mono mt-1">
              ${Number(agreement.cam_monthly || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#0B1526] border border-white/[0.08]">
            <div className="text-[10px] uppercase tracking-wider text-white/50">Annual Escalation</div>
            <div className="text-base font-bold text-white font-mono mt-1">
              +{Number(agreement.rent_increase_pct || 3).toFixed(1)}% / yr
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#0B1526] border border-white/[0.08]">
            <div className="text-[10px] uppercase tracking-wider text-white/50">Lease Term</div>
            <div className="text-xs font-bold text-white font-mono mt-1.5">
              {String(agreement.lease_start).slice(0, 10)} → {String(agreement.lease_end).slice(0, 10)}
            </div>
          </div>
        </div>

        {/* Contract Body */}
        <div className="p-6 rounded-2xl bg-[#0B1526] border border-white/[0.08] space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F3D270]">
            <FileText size={14} />
            <span>Agreement Terms</span>
          </div>
          <pre className="p-4 rounded-xl bg-[#070D18] border border-white/[0.06] text-xs text-white/85 font-mono whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
            {agreement.rendered_content}
          </pre>
        </div>

        {/* Signature Section */}
        {isSigned ? (
          <div className="p-6 rounded-2xl bg-[#0B1526] border border-emerald-500/30 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                <ShieldCheck size={18} />
                <span>Executed by {agreement.signer_name}</span>
              </div>
              <button
                type="button"
                onClick={handleDownloadSignedPDF}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F3D270] via-[#D4AF37] to-[#B89222] text-[#070D18] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} /> Download Signed PDF
              </button>
            </div>
            {agreement.signature_data && (
              <div className="p-3 rounded-xl bg-white w-fit">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={agreement.signature_data} alt="Tenant Signature" className="h-20 w-auto" />
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSignSubmit} className="p-6 rounded-2xl bg-[#0B1526] border border-white/[0.08] space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-white/70 mb-1.5">
                Full Legal Name (Signer)
              </label>
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D18] border border-white/10 text-xs text-white focus:border-[#D4AF37] outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-white/70">
                  Draw Your Electronic Signature Below
                </label>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="text-[11px] text-white/50 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={11} /> Clear
                </button>
              </div>
              <canvas
                ref={canvasRef}
                width={640}
                height={150}
                onPointerDown={startDraw}
                onPointerMove={draw}
                onPointerUp={stopDraw}
                onPointerLeave={stopDraw}
                className="w-full h-36 rounded-xl bg-white border-2 border-[#D4AF37]/40 touch-none cursor-crosshair"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-white/75 cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 accent-[#D4AF37]"
              />
              <span>
                I agree to sign this Lease Agreement electronically under the U.S. ESIGN Act and Indiana UETA, and authorize HYCO Property Management to activate this lease in the CRM.
              </span>
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || !hasDrawn || !agreed || !signerName.trim()}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F3D270] via-[#D4AF37] to-[#B89222] text-[#070D18] text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                {submitting ? 'Executing & Activating Lease...' : 'Sign & Execute Lease'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
