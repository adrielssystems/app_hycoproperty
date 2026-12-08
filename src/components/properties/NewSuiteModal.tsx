'use client';

import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { CheckCircle2, Plus, Sparkles } from 'lucide-react';
import { MediaUploadProcessor, MediaGalleryItem } from './MediaUploadProcessor';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';

interface NewSuiteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (suite: any) => void;
}

export const NewSuiteModal: React.FC<NewSuiteModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { t, language } = useLanguage();
  const { success: toastSuccess, error: toastError } = useToast();
  const [propertyOptions, setPropertyOptions] = useState<{ id: number; name: string; type: string }[]>([]);
  const [propertyId, setPropertyId] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/properties')
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.properties)) {
          setPropertyOptions(data.properties);
          if (data.properties.length > 0) {
            setPropertyId((prev) => prev || String(data.properties[0].id));
          }
        }
      })
      .catch(() => {});
  }, [isOpen]);
  const [unitNumber, setUnitNumber] = useState('');
  const [unitType, setUnitType] = useState('Corporate Office');
  const [areaSqft, setAreaSqft] = useState('1200');
  const [rentPrice, setRentPrice] = useState('3200');
  const [description, setDescription] = useState('');
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [status, setStatus] = useState('AVAILABLE');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [mediaGallery, setMediaGallery] = useState<MediaGalleryItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleGenerateAIDescription = async () => {
    setIsGeneratingAI(true);
    try {
      const res = await fetch('/api/ai/describe-suite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unitNumber: unitNumber || 'Suite',
          unitType,
          areaSqft,
          rentPrice,
          notes: description,
          language,
        }),
      });
      const data = await res.json();
      if (data.success && data.description) {
        setDescription(data.description);
        toastSuccess(
          language === 'en' ? 'Suite description generated with AI.' : 'Descripción de suite generada con IA.',
          'AI Assistant'
        );
      } else {
        toastError(data.message || 'Error generating description');
      }
    } catch {
      toastError(language === 'en' ? 'Failed to reach AI assistant.' : 'Error al conectar con el asistente IA.');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const res = await fetch('/api/units', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property_id: parseInt(propertyId, 10),
          unit_number: unitNumber,
          unit_type: unitType,
          area_sqft: parseFloat(areaSqft) || 1200,
          rent_price: parseFloat(rentPrice) || 3200,
          floor: 1,
          status,
          image_url: imageUrl,
          video_url: videoUrl,
          media_gallery: mediaGallery,
        }),
      });

      const data = await res.json();
      if (data.success) {
        onSuccess(data.unit);
        onClose();
        // Reset fields
        setUnitNumber('');
        setImageUrl(null);
        setVideoUrl(null);
        setMediaGallery([]);
      } else {
        setErrorMessage(data.message || 'Error guardando suite');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error de conexión');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('modalNewSuiteTitle')}
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Suite Details */}
          <div className="lg:col-span-7 space-y-4">
            {/* Property & Unit Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-white/70 mb-1.5">
                  {language === 'en' ? 'Property' : 'Propiedad'}
                </label>
                <select
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                  required
                  className="w-full py-3 px-3 rounded-xl glass-input text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]/50"
                >
                  {propertyOptions.length === 0 ? (
                    <option value="" className="bg-[#0B1526]">
                      {language === 'en' ? 'No properties registered yet' : 'Sin propiedades registradas'}
                    </option>
                  ) : (
                    propertyOptions.map((p) => (
                      <option key={p.id} value={String(p.id)} className="bg-[#0B1526]">
                        {p.name} ({p.type === 'Industrial' ? 'Commercial' : p.type})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <Input
                label={language === 'en' ? 'Suite / Unit Number' : 'Número de Suite'}
                required
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                placeholder="e.g. Suite 504"
              />
            </div>

            {/* Space Type, Area & Rent */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <Input
                  label={language === 'en' ? 'Unit Type' : 'Tipo de Espacio'}
                  value={unitType}
                  onChange={(e) => setUnitType(e.target.value)}
                  placeholder="e.g. Corporate Office / Warehouse"
                />
              </div>

              <Input
                label={language === 'en' ? 'Area (sqft)' : 'Superficie (sqft)'}
                type="number"
                required
                value={areaSqft}
                onChange={(e) => setAreaSqft(e.target.value)}
                placeholder="1500"
              />

              <Input
                label={language === 'en' ? 'Rent ($/mo)' : 'Renta ($/mes)'}
                type="number"
                required
                value={rentPrice}
                onChange={(e) => setRentPrice(e.target.value)}
                placeholder="3500"
              />
            </div>

            {/* AI Commercial Description Assistant */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-white/70">
                  {language === 'en' ? 'Commercial Description / Notes' : 'Descripción Comercial / Notas'}
                </label>
                <button
                  type="button"
                  onClick={handleGenerateAIDescription}
                  disabled={isGeneratingAI}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#F3D270] to-[#D4AF37] text-[#070D18] text-[11px] font-bold shadow-sm hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Sparkles size={12} />
                  <span>
                    {isGeneratingAI
                      ? language === 'en'
                        ? 'Generating...'
                        : 'Generando...'
                      : language === 'en'
                      ? 'Generate with AI'
                      : 'Generar con IA'}
                  </span>
                </button>
              </div>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  language === 'en'
                    ? 'Enter brief notes (e.g. drive-in door, 18ft clear height) and click Generate with AI...'
                    : 'Ingrese notas breves (ej. portón vehicular, altura libre) y pulse Generar con IA...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#D4AF37]/50 resize-none"
              />
            </div>

            {/* Availability Status */}
            <div>
              <label className="block text-xs font-semibold text-white/70 mb-1.5">
                {language === 'en' ? 'Availability Status' : 'Estado de Disponibilidad'}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setStatus('AVAILABLE')}
                  className={`p-3 rounded-xl border text-xs font-bold transition-all text-left flex items-center justify-between cursor-pointer ${
                    status === 'AVAILABLE'
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F3D270] shadow-md shadow-[#D4AF37]/10'
                      : 'border-white/10 bg-white/[0.02] text-white/60 hover:bg-white/[0.04]'
                  }`}
                >
                  <span>{language === 'en' ? 'Available for Lease' : 'Disponible para Renta'}</span>
                  {status === 'AVAILABLE' && <CheckCircle2 size={15} />}
                </button>

                <button
                  type="button"
                  onClick={() => setStatus('OCCUPIED')}
                  className={`p-3 rounded-xl border text-xs font-bold transition-all text-left flex items-center justify-between cursor-pointer ${
                    status === 'OCCUPIED'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400 shadow-md shadow-emerald-500/10'
                      : 'border-white/10 bg-white/[0.02] text-white/60 hover:bg-white/[0.04]'
                  }`}
                >
                  <span>{language === 'en' ? 'Occupied (Leased)' : 'Ocupada (Arrendada)'}</span>
                  {status === 'OCCUPIED' && <CheckCircle2 size={15} />}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Photo & Video Processor */}
          <div className="lg:col-span-5">
            <label className="block text-xs font-semibold text-[#F3D270] mb-1.5">
              {language === 'en' ? 'Suite Media' : 'Multimedia de la Suite'}
            </label>
            <MediaUploadProcessor
              key={`new-suite-${isOpen ? 'open' : 'closed'}`}
              initialImageUrl={imageUrl}
              initialVideoUrl={videoUrl}
              initialGallery={mediaGallery}
              onImageChange={setImageUrl}
              onVideoChange={setVideoUrl}
              onGalleryChange={setMediaGallery}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.08]">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('modalCancel')}
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            icon={<Plus size={16} />}
          >
            {language === 'en' ? 'Save Suite' : 'Guardar Suite'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
