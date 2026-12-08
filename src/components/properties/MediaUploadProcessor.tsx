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
    commitGallery(gallery.filter((item) => item.id !== id));
  };

  const handleSetCoverImage = (id: string) => {
    const target = gallery.find((g) => g.id === id && g.kind === 'image');
    if (!target) return;
    const rest = gallery.filter((g) => g.id !== id);
    commitGallery([target, ...rest]);
  };

  return (
    <div className="space-y-3 w-full">
      {/* Sub-Tabs: Photo / Video with live counts */}
      <div className="flex items-center gap-2 border-b border-white/[0.08] pb-2">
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

      {/* PHOTO GALLERY + MULTI-UPLOAD */}
      {activeTab === 'image' && (
        <div className="space-y-2.5">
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

          {imageItems.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
              {imageItems.map((img, idx) => (
                <div
                  key={img.id}
                  className="relative rounded-xl overflow-hidden border border-white/[0.1] bg-black/40 group h-24"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={`Property photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />

                  {idx === 0 ? (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-[#070D18]/85 text-[#F3D270] border border-[#D4AF37]/40 flex items-center gap-0.5">
                      <Star size={9} className="fill-[#F3D270]" />
                      {language === 'en' ? 'Cover' : 'Portada'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSetCoverImage(img.id)}
                      className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-[#070D18]/85 text-white/80 hover:text-[#F3D270] border border-white/20 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title={language === 'en' ? 'Set as Cover' : 'Usar de Portada'}
                    >
                      {language === 'en' ? 'Set Cover' : 'Portada'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveItem(img.id)}
                    className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white transition-colors cursor-pointer shadow-md"
                    title={language === 'en' ? 'Remove photo' : 'Eliminar foto'}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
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
              imageItems.length > 0 ? 'p-3' : 'p-5'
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
                    ? 'Drop photos here'
                    : 'Suelta las fotos aquí'
                  : imageItems.length > 0
                  ? language === 'en'
                    ? 'Add More Photos'
                    : 'Agregar Más Fotos'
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
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1 text-emerald-400 font-bold">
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
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
              {videoItems.map((vid, idx) => (
                <div
                  key={vid.id}
                  className="relative rounded-xl overflow-hidden border border-white/[0.1] bg-black flex items-center justify-between"
                >
                  <video
                    src={vid.url}
                    controls
                    poster={vid.posterUrl || undefined}
                    className="w-full max-h-32 object-contain"
                  />
                  <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#070D18]/85 text-[#F3D270] border border-[#D4AF37]/30">
                    Video #{idx + 1}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(vid.id)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white transition-colors cursor-pointer shadow-md"
                    title={language === 'en' ? 'Remove video' : 'Eliminar video'}
                  >
                    <Trash2 size={12} />
                  </button>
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
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1 text-emerald-400 font-bold">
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
