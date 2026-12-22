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
  X,
  Tag,
  Maximize2,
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

  const selectedIndex = selectedImageId
    ? filteredImages.findIndex((img) => img.id === selectedImageId)
    : -1;
  const selectedImage = selectedIndex >= 0 ? filteredImages[selectedIndex] : null;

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

          {/* Spotlight Preview & Editor Panel */}
          {selectedImage && (
            <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#070D18] overflow-hidden">
              <div className="relative h-56 sm:h-64 bg-black flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedImage.url}
                  alt={selectedImage.tag || `Photo ${selectedIndex + 1}`}
                  className="w-full h-full object-contain"
                />

                {selectedIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedImageId(filteredImages[selectedIndex - 1].id)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-[#070D18]/80 hover:bg-[#D4AF37] text-white hover:text-[#070D18] border border-white/15 transition-colors cursor-pointer"
                    title={language === 'en' ? 'Previous photo' : 'Foto anterior'}
                  >
                    <ChevronLeft size={16} />
                  </button>
                )}

                {selectedIndex < filteredImages.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedImageId(filteredImages[selectedIndex + 1].id)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-[#070D18]/80 hover:bg-[#D4AF37] text-white hover:text-[#070D18] border border-white/15 transition-colors cursor-pointer"
                    title={language === 'en' ? 'Next photo' : 'Siguiente foto'}
                  >
                    <ChevronRight size={16} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedImageId(null)}
                  className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-[#070D18]/85 hover:bg-white/15 text-white/75 hover:text-white border border-white/15 transition-colors cursor-pointer"
                  title={language === 'en' ? 'Close preview' : 'Cerrar vista previa'}
                >
                  <X size={14} />
                </button>

                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#070D18]/85 border border-white/15 text-[10px] font-mono font-bold text-[#F3D270]">
                  #{selectedIndex + 1} / {filteredImages.length}
                </div>
              </div>

              {/* Editor Toolbar */}
              <div className="p-2.5 bg-[#0B1526] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                  <Tag size={13} className="text-[#F3D270] shrink-0" />
                  <input
                    type="text"
                    value={selectedImage.tag || ''}
                    onChange={(e) => handleUpdateTag(selectedImage.id, e.target.value)}
                    placeholder={
                      language === 'en'
                        ? 'Label (e.g. Suite A, Exterior, Parking)...'
                        : 'Etiqueta (ej. Suite A, Fachada, Parking)...'
                    }
                    className="w-full bg-[#070D18] border border-white/10 focus:border-[#D4AF37]/50 rounded-lg px-2.5 py-1 text-xs text-white placeholder-white/35 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleMoveImage(selectedImage.id, -1)}
                    disabled={imageItems[0]?.id === selectedImage.id}
                    className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-30 text-white/80 border border-white/10 transition-colors cursor-pointer"
                    title={language === 'en' ? 'Move earlier' : 'Mover antes'}
                  >
                    <ArrowLeft size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveImage(selectedImage.id, 1)}
                    disabled={imageItems[imageItems.length - 1]?.id === selectedImage.id}
                    className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-30 text-white/80 border border-white/10 transition-colors cursor-pointer"
                    title={language === 'en' ? 'Move later' : 'Mover después'}
                  >
                    <ArrowRight size={13} />
                  </button>
                  {imageItems[0]?.id !== selectedImage.id && (
                    <button
                      type="button"
                      onClick={() => handleSetCoverImage(selectedImage.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#F3D270] border border-[#D4AF37]/30 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Star size={11} />
                      <span>{language === 'en' ? 'Set Cover' : 'Portada'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(selectedImage.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Trash2 size={11} />
                    <span>{language === 'en' ? 'Delete' : 'Eliminar'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4-Column Scalable Grid for 30+ Photos */}
          {filteredImages.length > 0 && (
            <div
              className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 overflow-y-auto pr-1 scrollbar-thin ${
                selectedImage ? 'max-h-48' : 'max-h-[360px]'
              }`}
            >
              {filteredImages.map((img, idx) => {
                const isCover = imageItems[0]?.id === img.id;
                const isSelected = selectedImage?.id === img.id;
                return (
                  <div
                    key={img.id}
                    onClick={() => setSelectedImageId(img.id)}
                    className={`relative rounded-xl overflow-hidden bg-[#070D18] group aspect-[4/3] cursor-pointer transition-all border ${
                      isSelected
                        ? 'border-[#F3D270] ring-2 ring-[#D4AF37]/40'
                        : isCover
                        ? 'border-[#D4AF37]/50'
                        : 'border-white/[0.08] hover:border-[#D4AF37]/40'
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url}
                      alt={img.tag || `Property photo ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />

                    {/* Top Left: Cover or Index */}
                    {isCover ? (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-[#070D18]/90 text-[#F3D270] border border-[#D4AF37]/40 flex items-center gap-0.5">
                        <Star size={9} className="fill-[#F3D270]" />
                        {language === 'en' ? 'Cover' : 'Portada'}
                      </span>
                    ) : (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold bg-[#070D18]/80 text-white/75 border border-white/10">
                        #{idx + 1}
                      </span>
                    )}

                    {/* Top Right: Quick Hover Actions */}
                    <div
                      className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedImageId(img.id)}
                        className="p-1 rounded-lg bg-[#070D18]/85 hover:bg-[#D4AF37] text-white hover:text-[#070D18] border border-white/15 transition-colors cursor-pointer"
                        title={language === 'en' ? 'Inspect & Edit' : 'Ver y Editar'}
                      >
                        <Maximize2 size={10} />
                      </button>
                      {!isCover && (
                        <button
                          type="button"
                          onClick={() => handleSetCoverImage(img.id)}
                          className="p-1 rounded-lg bg-[#070D18]/85 hover:bg-[#D4AF37] text-[#F3D270] hover:text-[#070D18] border border-[#D4AF37]/30 transition-colors cursor-pointer"
                          title={language === 'en' ? 'Set as Cover' : 'Usar de Portada'}
                        >
                          <Star size={10} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(img.id)}
                        className="p-1 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white transition-colors cursor-pointer shadow-md"
                        title={language === 'en' ? 'Remove photo' : 'Eliminar foto'}
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>

                    {/* Bottom Tag Pill */}
                    {img.tag && (
                      <div className="absolute bottom-1.5 left-1.5 right-1.5 truncate px-2 py-0.5 rounded-md bg-[#070D18]/85 border border-white/10 text-[9px] font-semibold text-white/90">
                        {img.tag}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Always-available Add / Drop Photos Box */}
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
            className={`border-2 border-dashed rounded-2xl text-center cursor-pointer transition-all group ${
              imageItems.length > 0 ? 'p-3' : 'p-8'
            } ${
              isDraggingImage
                ? 'border-[#F3D270] bg-[#D4AF37]/15 scale-[1.01] shadow-lg shadow-[#D4AF37]/15'
                : 'border-white/15 hover:border-[#D4AF37]/50 bg-white/[0.01] hover:bg-white/[0.04]'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-white">
              {imageItems.length > 0 ? (
                <Plus size={15} className="text-[#F3D270]" />
              ) : (
                <Upload size={16} className="text-[#F3D270]" />
              )}
              <span>
                {isDraggingImage
                  ? language === 'en'
                    ? 'Drop photos here (supports 30+ batch upload)'
                    : 'Suelta las fotos aquí (soporta lotes de 30+)'
                  : imageItems.length > 0
                  ? language === 'en'
                    ? 'Drop or click to add more photos (multi-select supported)'
                    : 'Arrastra o haz clic para agregar más fotos (selección múltiple)'
                  : language === 'en'
                  ? 'Upload Photos'
                  : 'Subir Fotos'}
              </span>
            </div>
            {imageItems.length === 0 && (
              <p className="text-[11px] text-white/40 mt-1">
                {language === 'en'
                  ? 'Any format → AVIF + HYCO Watermark'
                  : 'Cualquier formato → AVIF + Marca de Agua HYCO'}
              </p>
            )}
          </div>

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

          {videoItems.length > 0 && (
            <div
              className={`grid gap-3 max-h-[420px] overflow-y-auto pr-1 scrollbar-thin ${
                videoItems.length === 1 ? 'grid-cols-1 max-w-md' : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {videoItems.map((vid, idx) => (
                <div
                  key={vid.id}
                  className="rounded-2xl overflow-hidden border border-white/[0.1] bg-[#070D18] flex flex-col"
                >
                  <div className="px-3 py-2 bg-[#0B1526] border-b border-white/[0.08] flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#070D18] text-[#F3D270] border border-[#D4AF37]/30 shrink-0">
                      Video #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={vid.tag || ''}
                      onChange={(e) => handleUpdateTag(vid.id, e.target.value)}
                      placeholder={language === 'en' ? 'Label (e.g. Suite A)...' : 'Etiqueta (ej. Suite A)...'}
                      className="w-full min-w-0 bg-[#070D18] border border-white/10 focus:border-[#D4AF37]/50 rounded-lg px-2 py-1 text-[11px] text-white placeholder-white/35 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(vid.id)}
                      className="p-1.5 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white transition-colors cursor-pointer shrink-0"
                      title={language === 'en' ? 'Remove video' : 'Eliminar video'}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <div className="relative h-64 bg-black flex items-center justify-center p-1">
                    <video
                      src={vid.url}
                      controls
                      poster={vid.posterUrl || undefined}
                      className="max-h-full max-w-full w-auto h-full object-contain rounded"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Always-available Add / Drop Video Box */}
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
            className={`border-2 border-dashed rounded-2xl text-center cursor-pointer transition-all group ${
              videoItems.length > 0 ? 'p-3' : 'p-5'
            } ${
              isDraggingVideo
                ? 'border-[#F3D270] bg-[#D4AF37]/15 scale-[1.01] shadow-lg shadow-[#D4AF37]/15'
                : 'border-white/15 hover:border-[#D4AF37]/50 bg-white/[0.01] hover:bg-white/[0.04]'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-white">
              {videoItems.length > 0 ? (
                <Plus size={15} className="text-[#F3D270]" />
              ) : (
                <Video size={16} className="text-[#F3D270]" />
              )}
              <span>
                {isDraggingVideo
                  ? language === 'en'
                    ? 'Drop video here'
                    : 'Suelta el video aquí'
                  : videoItems.length > 0
                  ? language === 'en'
                    ? 'Add Another Video'
                    : 'Agregar Otro Video'
                  : language === 'en'
                  ? 'Upload Video'
                  : 'Subir Video'}
              </span>
            </div>
            {videoItems.length === 0 && (
              <p className="text-[11px] text-white/40 mt-1">
                {language === 'en'
                  ? 'Up to 500 MB → Compressed H.264 MP4 stream'
                  : 'Hasta 500 MB → MP4 H.264 optimizado'}
              </p>
            )}
          </div>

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
