'use client';

import React, { useState, useRef } from 'react';
import {
  Upload,
  Image as ImageIcon,
  Video,
  CheckCircle2,
  Trash2,
  Star,
  Plus,
  Zap,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  Tag,
  Play,
} from 'lucide-react';
import {
  formatBytes,
  OptimizedImageResult,
  OptimizedVideoResult,
} from '@/lib/mediaOptimizer';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';

export interface MediaGalleryItem {
  id: string;
  kind: 'image' | 'video';
  url: string;
  posterUrl?: string;
  fileName?: string;
  tag?: string;
}

interface MediaUploadProcessorProps {
  initialImageUrl?: string | null;
  initialVideoUrl?: string | null;
  initialGallery?: MediaGalleryItem[];
  onImageChange: (imageUrl: string | null) => void;
  onVideoChange: (videoUrl: string | null) => void;
  onGalleryChange?: (gallery: MediaGalleryItem[]) => void;
}

function buildInitialGallery(
  initialGallery?: MediaGalleryItem[],
  initialImageUrl?: string | null,
  initialVideoUrl?: string | null
): MediaGalleryItem[] {
  if (Array.isArray(initialGallery) && initialGallery.length > 0) {
    return initialGallery;
  }
  const items: MediaGalleryItem[] = [];
  if (initialImageUrl) {
    items.push({ id: 'cover-img', kind: 'image', url: initialImageUrl });
  }
  if (initialVideoUrl) {
    items.push({ id: 'cover-vid', kind: 'video', url: initialVideoUrl });
  }
  return items;
}

export const MediaUploadProcessor: React.FC<MediaUploadProcessorProps> = ({
  initialImageUrl = null,
  initialVideoUrl = null,
  initialGallery,
  onImageChange,
  onVideoChange,
  onGalleryChange,
}) => {
  const { language } = useLanguage();
  const { success: toastSuccess, error: toastError } = useToast();
  const [activeTab, setActiveTab] = useState<'image' | 'video'>('image');

  const [gallery, setGallery] = useState<MediaGalleryItem[]>(() =>
    buildInitialGallery(initialGallery, initialImageUrl, initialVideoUrl)
  );
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState<string>('ALL');

  // Drag and drop hover states
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);

  // Processing states
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [lastImageStats, setLastImageStats] = useState<OptimizedImageResult | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [lastVideoStats, setLastVideoStats] = useState<OptimizedVideoResult | null>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const imageItems = gallery.filter((g) => g.kind === 'image');
  const videoItems = gallery.filter((g) => g.kind === 'video');

  const commitGallery = (nextGallery: MediaGalleryItem[]) => {
    setGallery(nextGallery);
    onGalleryChange?.(nextGallery);
    const firstImg = nextGallery.find((g) => g.kind === 'image');
    const firstVid = nextGallery.find((g) => g.kind === 'video');
    onImageChange(firstImg ? firstImg.url : null);
    onVideoChange(firstVid ? firstVid.url : null);
  };

  // Process one or multiple image files -> AVIF + HYCO Watermark
  const processImageFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileArr.length === 0) return;

    setIsProcessingImage(true);
    let workingGallery = [...gallery];
    try {
      for (const file of fileArr) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('kind', 'image');

        const res = await fetch('/api/media/upload', {
          method: 'POST',
          body: formData,
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Image processing failed');
        }

        const newItem: MediaGalleryItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind: 'image',
          url: data.url,
          fileName: data.fileName,
        };
        workingGallery = [...workingGallery, newItem];
        commitGallery(workingGallery);

        setLastImageStats({
          dataUrl: data.url,
          originalSize: data.originalSize,
          optimizedSize: data.optimizedSize,
          savingsPercent: data.savingsPercent,
          width: data.width,
          height: data.height,
          format: 'image/avif',
          fileName: data.fileName,
        });
      }

      toastSuccess(
        language === 'en'
          ? `${fileArr.length} photo(s) converted to AVIF with HYCO watermark.`
          : `${fileArr.length} foto(s) convertida(s) a AVIF con marca de agua HYCO.`,
        'AVIF Media Processor'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error optimizing image';
      toastError(msg, language === 'en' ? 'Image Error' : 'Error de Imagen');
    } finally {
      setIsProcessingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  // Process video file on server (up to 500 MB) -> H.264 MP4 faststart + AVIF poster
  const processVideoFile = async (file: File) => {
    const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
    if (file.size > MAX_VIDEO_BYTES) {
      toastError(
        language === 'en' ? 'Video exceeds 500 MB limit.' : 'El video supera el límite de 500 MB.',
        'Video Too Large'
      );
      return;
    }

    setIsProcessingVideo(true);
    setVideoProgress(0);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', 'video');

      interface VideoUploadResponse {
        success: boolean;
        url: string;
        posterUrl?: string;
        originalSize: number;
        optimizedSize: number;
        savingsPercent: number;
        codec?: string;
        fileName: string;
        error?: string;
      }

      const data = await new Promise<VideoUploadResponse>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/media/upload');
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            setVideoProgress(Math.round((ev.loaded / ev.total) * 100));
          }
        };
        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
              resolve(parsed);
            } else {
              reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
            }
          } catch {
            reject(new Error('Invalid server response during video upload'));
          }
        };
        xhr.onerror = () => reject(new Error('Network error uploading video'));
        xhr.send(formData);
      });

      const newVideo: MediaGalleryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        kind: 'video',
        url: data.url,
        posterUrl: data.posterUrl || undefined,
        fileName: data.fileName,
      };
      commitGallery([...gallery, newVideo]);

      setLastVideoStats({
        videoUrl: data.url,
        posterUrl: data.posterUrl || '',
        duration: 0,
        durationFormatted: 'HD Stream',
        width: 1920,
        height: 1080,
        aspectRatio: '16:9',
        originalSize: data.originalSize,
        optimizedSize: data.optimizedSize,
        savingsPercent: data.savingsPercent,
        codec: data.codec || 'H.264 / AAC',
        fileName: data.fileName,
      });

      toastSuccess(
        language === 'en'
          ? `Video compressed to H.264 MP4 (-${data.savingsPercent}%).`
          : `Video comprimido a MP4 H.264 (-${data.savingsPercent}%).`,
        'Video Processor'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error processing video';
      toastError(msg, language === 'en' ? 'Video Error' : 'Error de Video');
    } finally {
      setIsProcessingVideo(false);
      setVideoProgress(0);
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  };

  const handleRemoveItem = (id: string) => {
    if (selectedImageId === id) {
      setSelectedImageId(null);
    }
    commitGallery(gallery.filter((item) => item.id !== id));
  };

  const handleSetCoverImage = (id: string) => {
    const target = gallery.find((g) => g.id === id && g.kind === 'image');
    if (!target) return;
    const rest = gallery.filter((g) => g.id !== id);
    commitGallery([target, ...rest]);
  };

  const handleMoveImage = (id: string, direction: -1 | 1) => {
    const currentImages = gallery.filter((g) => g.kind === 'image');
    const otherItems = gallery.filter((g) => g.kind !== 'image');
    const idx = currentImages.findIndex((g) => g.id === id);
    if (idx === -1) return;
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= currentImages.length) return;
    const reordered = [...currentImages];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(nextIdx, 0, moved);
    commitGallery([...reordered, ...otherItems]);
  };

  const handleUpdateTag = (id: string, tag: string) => {
    const trimmed = tag.trim();
    commitGallery(
      gallery.map((item) =>
        item.id === id ? { ...item, tag: trimmed || undefined } : item
      )
    );
  };

  const uniqueTags = Array.from(
    new Set(imageItems.map((img) => img.tag).filter((t): t is string => Boolean(t)))
  );

  const filteredImages =
    tagFilter === 'ALL'
      ? imageItems
      : tagFilter === '__UNTAGGED__'
      ? imageItems.filter((img) => !img.tag)
      : imageItems.filter((img) => img.tag === tagFilter);

  const rawSelectedIdx = selectedImageId
    ? filteredImages.findIndex((img) => img.id === selectedImageId)
    : 0;
  const selectedIndex = rawSelectedIdx >= 0 ? rawSelectedIdx : 0;
  const selectedImage = filteredImages[selectedIndex] || null;

  const activeVideoIndex = selectedVideoId
    ? Math.max(
        0,
        videoItems.findIndex((v) => v.id === selectedVideoId)
      )
    : 0;
  const activeVideo = videoItems[activeVideoIndex] || null;
  const QUICK_TAGS = ['Exterior', 'Interior', 'Parking', 'Warehouse', 'Lobby'];

  return (
    <div className="space-y-3 w-full">
      {/* Top Bar: Sub-Tabs + Quick Upload Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('image')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'image'
                ? 'bg-[#D4AF37]/15 text-[#F3D270] border border-[#D4AF37]/30 shadow-sm'
                : 'text-white/50 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <ImageIcon size={14} />
            <span>
              {language === 'en' ? 'Photos' : 'Fotos'} ({imageItems.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'video'
                ? 'bg-[#D4AF37]/15 text-[#F3D270] border border-[#D4AF37]/30 shadow-sm'
                : 'text-white/50 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Video size={14} />
            <span>
              {language === 'en' ? 'Videos' : 'Videos'} ({videoItems.length})
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            activeTab === 'image'
              ? imageInputRef.current?.click()
              : videoInputRef.current?.click()
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#F3D270] border border-[#D4AF37]/35 transition-all cursor-pointer"
        >
          <Plus size={13} />
          <span>
            {activeTab === 'image'
              ? language === 'en'
                ? 'Add Photos'
                : 'Agregar Fotos'
              : language === 'en'
              ? 'Add Video'
              : 'Agregar Video'}
          </span>
        </button>
      </div>

      {/* PHOTO GALLERY + SPOTLIGHT STUDIO */}
      {activeTab === 'image' && (
        <div className="space-y-3">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void processImageFiles(e.target.files);
              }
            }}
          />

          {/* Tag / Suite Filter Bar (shown when tags exist) */}
          {imageItems.length > 0 && uniqueTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTagFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                  tagFilter === 'ALL'
                    ? 'bg-[#D4AF37] text-[#070D18]'
                    : 'bg-[#070D18]/70 text-white/60 hover:text-white border border-white/10'
                }`}
              >
                {language === 'en' ? 'All' : 'Todas'} ({imageItems.length})
              </button>
              {uniqueTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTagFilter(t)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                    tagFilter === t
                      ? 'bg-[#D4AF37] text-[#070D18]'
                      : 'bg-[#070D18]/70 text-white/65 hover:text-white border border-white/10'
                  }`}
                >
                  {t} ({imageItems.filter((i) => i.tag === t).length})
                </button>
              ))}
              {imageItems.some((i) => !i.tag) && (
                <button
                  type="button"
                  onClick={() => setTagFilter('__UNTAGGED__')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                    tagFilter === '__UNTAGGED__'
                      ? 'bg-[#D4AF37] text-[#070D18]'
                      : 'bg-[#070D18]/70 text-white/50 hover:text-white border border-white/10'
                  }`}
                >
                  {language === 'en' ? 'Untagged' : 'Sin etiqueta'} (
                  {imageItems.filter((i) => !i.tag).length})
                </button>
              )}
            </div>
          )}

          {/* Always-On Photo Studio: Stage (7 cols) + Inspector & Upload (5 cols) */}
          {selectedImage ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                {/* Left: Ambient Photo Stage */}
                <div className="lg:col-span-7 relative h-64 rounded-2xl overflow-hidden border border-white/[0.1] bg-[#070D18] flex items-center justify-center p-2">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.12)_0%,transparent_72%)] pointer-events-none" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedImage.url}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-20 blur-2xl scale-110 pointer-events-none"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedImage.url}
                    alt={selectedImage.tag || `Photo ${selectedIndex + 1}`}
                    className="relative z-10 max-h-full max-w-full object-contain rounded-xl shadow-2xl border border-white/15"
                  />

                  {selectedIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedImageId(filteredImages[selectedIndex - 1].id)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-[#070D18]/85 hover:bg-[#D4AF37] text-white hover:text-[#070D18] border border-white/15 transition-colors cursor-pointer"
                      title={language === 'en' ? 'Previous photo' : 'Foto anterior'}
                    >
                      <ChevronLeft size={16} />
                    </button>
                  )}

                  {selectedIndex < filteredImages.length - 1 && (
                    <button
                      type="button"
                      onClick={() => setSelectedImageId(filteredImages[selectedIndex + 1].id)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-[#070D18]/85 hover:bg-[#D4AF37] text-white hover:text-[#070D18] border border-white/15 transition-colors cursor-pointer"
                      title={language === 'en' ? 'Next photo' : 'Siguiente foto'}
                    >
                      <ChevronRight size={16} />
                    </button>
                  )}

                  <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#070D18]/85 border border-white/15 text-[10px] font-mono font-bold text-[#F3D270]">
                      #{selectedIndex + 1} / {filteredImages.length}
                    </span>
                    {imageItems[0]?.id === selectedImage.id && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#070D18]/90 text-[#F3D270] border border-[#D4AF37]/40 flex items-center gap-1">
                        <Star size={9} className="fill-[#F3D270]" />
                        {language === 'en' ? 'Cover' : 'Portada'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right: Inspector, Quick Tags, Reorder & Integrated Upload */}
                <div className="lg:col-span-5 flex flex-col justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-[#070D18]/80 p-3.5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#F3D270]">
                        {language === 'en' ? 'Photo Inspector' : 'Inspector de Foto'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveImage(selectedImage.id, -1)}
                          disabled={imageItems[0]?.id === selectedImage.id}
                          className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-30 text-white/80 border border-white/10 transition-colors cursor-pointer"
                          title={language === 'en' ? 'Move earlier' : 'Mover antes'}
                        >
                          <ArrowLeft size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveImage(selectedImage.id, 1)}
                          disabled={imageItems[imageItems.length - 1]?.id === selectedImage.id}
                          className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-30 text-white/80 border border-white/10 transition-colors cursor-pointer"
                          title={language === 'en' ? 'Move later' : 'Mover después'}
                        >
                          <ArrowRight size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(selectedImage.id)}
                          className="p-1.5 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white transition-colors cursor-pointer"
                          title={language === 'en' ? 'Delete photo' : 'Eliminar foto'}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Tag size={13} className="text-[#F3D270] shrink-0" />
                      <input
                        type="text"
                        value={selectedImage.tag || ''}
                        onChange={(e) => handleUpdateTag(selectedImage.id, e.target.value)}
                        placeholder={
                          language === 'en'
                            ? 'Label (e.g. Suite A, Exterior)...'
                            : 'Etiqueta (ej. Suite A, Fachada)...'
                        }
                        className="w-full bg-[#0B1526] border border-white/10 focus:border-[#D4AF37]/50 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-white/35 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {QUICK_TAGS.map((qt) => (
                        <button
                          key={qt}
                          type="button"
                          onClick={() => handleUpdateTag(selectedImage.id, qt)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                            selectedImage.tag === qt
                              ? 'bg-[#D4AF37]/20 text-[#F3D270] border-[#D4AF37]/40'
                              : 'bg-[#0B1526] text-white/55 hover:text-white border-white/10'
                          }`}
                        >
                          {qt}
                        </button>
                      ))}
                    </div>

                    {imageItems[0]?.id !== selectedImage.id && (
                      <button
                        type="button"
                        onClick={() => handleSetCoverImage(selectedImage.id)}
                        className="w-full py-1.5 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#F3D270] border border-[#D4AF37]/30 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Star size={11} />
                        <span>{language === 'en' ? 'Set as Property Cover' : 'Usar como Portada'}</span>
                      </button>
                    )}
                  </div>

                  {/* Integrated Batch Dropzone */}
                  <div
                    onClick={() => imageInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingImage(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      setIsDraggingImage(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingImage(false);
                      if (e.dataTransfer.files?.length) {
                        void processImageFiles(e.dataTransfer.files);
                      }
                    }}
                    className={`border border-dashed rounded-xl p-2.5 text-center cursor-pointer transition-all ${
                      isDraggingImage
                        ? 'border-[#F3D270] bg-[#D4AF37]/15'
                        : 'border-white/15 hover:border-[#D4AF37]/50 bg-[#0B1526]/60 hover:bg-[#0B1526]'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-white">
                      <Plus size={14} className="text-[#F3D270]" />
                      <span>
                        {language === 'en' ? 'Add More Photos' : 'Agregar Más Fotos'}
                      </span>
                    </div>
                    <p className="text-[10px] text-white/40 mt-0.5">
                      {language === 'en' ? 'Drag & drop or batch select (AVIF + Watermark)' : 'Arrastra o selecciona lotes (AVIF + Marca)'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Contact Sheet Strip (6 columns for 30+ photos) */}
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-40 overflow-y-auto pr-1 scrollbar-thin">
                {filteredImages.map((img, idx) => {
                  const isCover = imageItems[0]?.id === img.id;
                  const isSelected = selectedImage.id === img.id;
                  return (
                    <div
                      key={img.id}
                      onClick={() => setSelectedImageId(img.id)}
                      className={`relative rounded-xl overflow-hidden bg-[#070D18] group aspect-[4/3] cursor-pointer transition-all border ${
                        isSelected
                          ? 'border-[#F3D270] ring-2 ring-[#D4AF37]/40'
                          : isCover
                          ? 'border-[#D4AF37]/45'
                          : 'border-white/[0.08] hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={img.tag || `Property photo ${idx + 1}`}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                      />

                      {isCover ? (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full text-[8px] font-bold bg-[#070D18]/90 text-[#F3D270] border border-[#D4AF37]/40 flex items-center gap-0.5">
                          <Star size={8} className="fill-[#F3D270]" />
                          {language === 'en' ? 'Cover' : 'Portada'}
                        </span>
                      ) : (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[8px] font-mono font-bold bg-[#070D18]/80 text-white/75">
                          #{idx + 1}
                        </span>
                      )}

                      {img.tag && (
                        <div className="absolute bottom-1 left-1 right-1 truncate px-1.5 py-0.5 rounded bg-[#070D18]/85 text-[8px] font-semibold text-white/90">
                          {img.tag}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              onClick={() => imageInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingImage(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDraggingImage(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingImage(false);
                if (e.dataTransfer.files?.length) {
                  void processImageFiles(e.dataTransfer.files);
                }
              }}
              className={`border-2 border-dashed rounded-2xl text-center cursor-pointer transition-all p-10 ${
                isDraggingImage
                  ? 'border-[#F3D270] bg-[#D4AF37]/15 scale-[1.01]'
                  : 'border-white/15 hover:border-[#D4AF37]/50 bg-white/[0.01] hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-white">
                <Upload size={16} className="text-[#F3D270]" />
                <span>
                  {isDraggingImage
                    ? language === 'en'
                      ? 'Drop photos here (supports 30+ batch upload)'
                      : 'Suelta las fotos aquí (soporta lotes de 30+)'
                    : language === 'en'
                    ? 'Upload Photos'
                    : 'Subir Fotos'}
                </span>
              </div>
              <p className="text-[11px] text-white/40 mt-1">
                {language === 'en'
                  ? 'Any format → AVIF + HYCO Watermark'
                  : 'Cualquier formato → AVIF + Marca de Agua HYCO'}
              </p>
            </div>
          )}

          {lastImageStats && (
            <div className="p-2 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1 text-[#F3D270] font-bold">
                <CheckCircle2 size={12} /> AVIF + HYCO
              </span>
              <span className="text-white/70">
                {formatBytes(lastImageStats.originalSize)} &rarr;{' '}
                <strong className="text-white">{formatBytes(lastImageStats.optimizedSize)}</strong> (
                -{lastImageStats.savingsPercent}%)
              </span>
            </div>
          )}

          {isProcessingImage && (
            <div className="flex items-center justify-center gap-2 text-xs text-[#F3D270] py-1 animate-pulse font-medium">
              <Zap size={13} className="animate-spin" />
              <span>
                {language === 'en' ? 'Applying watermark & encoding AVIF...' : 'Aplicando marca de agua y AVIF...'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* VIDEO GALLERY + MULTI-UPLOAD */}
      {activeTab === 'video' && (
        <div className="space-y-2.5">
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void processVideoFile(file);
            }}
          />

          {activeVideo ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              {/* Left: Ambient Cinema Stage */}
              <div className="lg:col-span-7 relative h-72 rounded-2xl overflow-hidden border border-white/[0.1] bg-[#070D18] flex items-center justify-center p-3">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.14)_0%,transparent_72%)] pointer-events-none" />
                {(activeVideo.posterUrl || imageItems[0]?.url) && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={activeVideo.posterUrl || imageItems[0]?.url}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-20 blur-2xl scale-110 pointer-events-none"
                  />
                )}
                <video
                  key={activeVideo.id}
                  src={activeVideo.url}
                  controls
                  poster={activeVideo.posterUrl || undefined}
                  className="relative z-10 max-h-full max-w-full w-auto h-full object-contain rounded-xl shadow-2xl border border-white/15 bg-black"
                />
                <div className="absolute top-2.5 left-2.5 z-20 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#070D18]/85 text-[#F3D270] border border-[#D4AF37]/30">
                  Video #{activeVideoIndex + 1} / {videoItems.length}
                </div>
              </div>

              {/* Right: Video Inspector, Playlist & Upload */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#070D18]/80 p-3.5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#F3D270]">
                      {language === 'en' ? 'Selected Clip' : 'Video Seleccionado'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(activeVideo.id)}
                      className="px-2 py-1 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Trash2 size={11} />
                      <span>{language === 'en' ? 'Delete' : 'Eliminar'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Tag size={13} className="text-[#F3D270] shrink-0" />
                    <input
                      type="text"
                      value={activeVideo.tag || ''}
                      onChange={(e) => handleUpdateTag(activeVideo.id, e.target.value)}
                      placeholder={
                        language === 'en'
                          ? 'Label (e.g. Exterior Tour, Suite A)...'
                          : 'Etiqueta (ej. Recorrido, Suite A)...'
                      }
                      className="w-full bg-[#0B1526] border border-white/10 focus:border-[#D4AF37]/50 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-white/35 focus:outline-none"
                    />
                  </div>

                  {/* Quick Tag Chips */}
                  <div className="flex flex-wrap gap-1">
                    {QUICK_TAGS.map((qt) => (
                      <button
                        key={qt}
                        type="button"
                        onClick={() => handleUpdateTag(activeVideo.id, qt)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                          activeVideo.tag === qt
                            ? 'bg-[#D4AF37]/20 text-[#F3D270] border-[#D4AF37]/40'
                            : 'bg-[#0B1526] text-white/55 hover:text-white border-white/10'
                        }`}
                      >
                        {qt}
                      </button>
                    ))}
                  </div>

                  {/* Playlist when multiple videos exist */}
                  {videoItems.length > 1 && (
                    <div className="space-y-1 max-h-24 overflow-y-auto pr-1 scrollbar-thin pt-1 border-t border-white/[0.06]">
                      {videoItems.map((vid, idx) => (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => setSelectedVideoId(vid.id)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-[11px] transition-colors cursor-pointer ${
                            vid.id === activeVideo.id
                              ? 'bg-[#D4AF37]/15 text-[#F3D270] border border-[#D4AF37]/30 font-bold'
                              : 'bg-[#0B1526]/60 text-white/70 hover:text-white border border-white/[0.06]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <Play size={10} />
                            <span>
                              Video #{idx + 1} {vid.tag ? `• ${vid.tag}` : ''}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Compact Upload Box integrated inside right panel */}
                <div
                  onClick={() => videoInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingVideo(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setIsDraggingVideo(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingVideo(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file && file.type.startsWith('video/')) {
                      void processVideoFile(file);
                    }
                  }}
                  className={`border border-dashed rounded-xl p-3 text-center cursor-pointer transition-all ${
                    isDraggingVideo
                      ? 'border-[#F3D270] bg-[#D4AF37]/15'
                      : 'border-white/15 hover:border-[#D4AF37]/50 bg-[#0B1526]/60 hover:bg-[#0B1526]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-white">
                    <Plus size={14} className="text-[#F3D270]" />
                    <span>
                      {language === 'en' ? 'Add Another Video' : 'Agregar Otro Video'}
                    </span>
                  </div>
                  <p className="text-[10px] text-white/40 mt-0.5">
                    {language === 'en' ? 'H.264 MP4 up to 500 MB' : 'MP4 H.264 hasta 500 MB'}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div
              onClick={() => videoInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingVideo(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDraggingVideo(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingVideo(false);
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith('video/')) {
                  void processVideoFile(file);
                }
              }}
              className={`border-2 border-dashed rounded-2xl text-center cursor-pointer transition-all p-10 ${
                isDraggingVideo
                  ? 'border-[#F3D270] bg-[#D4AF37]/15 scale-[1.01]'
                  : 'border-white/15 hover:border-[#D4AF37]/50 bg-white/[0.01] hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-white">
                <Video size={16} className="text-[#F3D270]" />
                <span>
                  {isDraggingVideo
                    ? language === 'en'
                      ? 'Drop video here'
                      : 'Suelta el video aquí'
                    : language === 'en'
                    ? 'Upload Property Video'
                    : 'Subir Video de la Propiedad'}
                </span>
              </div>
              <p className="text-[11px] text-white/40 mt-1">
                {language === 'en'
                  ? 'Up to 500 MB → Compressed H.264 MP4 stream'
                  : 'Hasta 500 MB → MP4 H.264 optimizado'}
              </p>
            </div>
          )}

          {lastVideoStats && (
            <div className="p-2 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1 text-[#F3D270] font-bold">
                <CheckCircle2 size={12} /> MP4 H.264
              </span>
              <span className="text-white/70">
                {formatBytes(lastVideoStats.originalSize)} &rarr;{' '}
                <strong className="text-white">{formatBytes(lastVideoStats.optimizedSize)}</strong> (
                -{lastVideoStats.savingsPercent}%)
              </span>
            </div>
          )}

          {isProcessingVideo && (
            <div className="flex items-center justify-center gap-2 text-xs text-[#F3D270] py-1 animate-pulse font-medium">
              <Zap size={13} className="animate-spin" />
              <span>
                {videoProgress < 100
                  ? `${language === 'en' ? 'Uploading video' : 'Subiendo video'} (${videoProgress}%)...`
                  : language === 'en'
                  ? 'Compressing to H.264 MP4...'
                  : 'Comprimiendo a MP4 H.264...'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
