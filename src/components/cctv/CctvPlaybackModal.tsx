'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  History,
  Search,
  Play,
  Download,
  Calendar,
  Clock,
  Loader2,
  Film,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';

interface RecordingClip {
  id: string;
  trackId: number;
  startTime: string;
  endTime: string;
  playbackURI: string;
  durationSec: number;
}

interface CctvPlaybackModalProps {
  isOpen: boolean;
  onClose: () => void;
  propertyId: string;
  propertyName: string;
  channelId: number;
  channelName: string;
}

function todayStr(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatDvrDate(isoStr: string): string {
  if (!isoStr || isoStr.length < 10) return isoStr;
  return isoStr.slice(0, 10);
}

function formatDvrTime(isoStr: string): string {
  if (!isoStr || isoStr.length < 19) return isoStr;
  return isoStr.slice(11, 19);
}

const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_NAMES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const CctvPlaybackContent: React.FC<Omit<CctvPlaybackModalProps, 'isOpen' | 'onClose'>> = ({
  propertyId,
  channelId,
  channelName,
}) => {
  const { language } = useLanguage();
  const { error: toastError, info: toastInfo } = useToast();

  const initialToday = useMemo(() => todayStr(), []);
  const [date, setDate] = useState(initialToday);
  const [startTime, setStartTime] = useState('00:00');
  const [endTime, setEndTime] = useState('23:59');

  const [calYear, setCalYear] = useState(() => Number(initialToday.slice(0, 4)));
  const [calMonth, setCalMonth] = useState(() => Number(initialToday.slice(5, 7)));
  const [recordedDays, setRecordedDays] = useState<number[]>([]);
  const [isLoadingCalendar] = useState(false);

  const [isSearching, setIsSearching] = useState(false);
  const [clips, setClips] = useState<RecordingClip[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeStreamUrl, setActiveStreamUrl] = useState<string>('');
  const [activeDownloadUrl, setActiveDownloadUrl] = useState<string>('');
  const [activeClipId, setActiveClipId] = useState<string>('');
  const [videoError, setVideoError] = useState<string>('');

  const runSearch = useCallback(
    async (targetDate: string, sTime: string, eTime: string, showEmptyToast = true) => {
      setIsSearching(true);
      setHasSearched(true);
      setVideoError('');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const startIso = `${targetDate}T${sTime}:00Z`;
        const endIso = `${targetDate}T${eTime}:59Z`;
        const res = await fetch('/api/cctv/playback/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            propertyId,
            channel: channelId,
            startTime: startIso,
            endTime: endIso,
          }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Error searching NVR');
        }
        const found: RecordingClip[] = Array.isArray(data.clips) ? data.clips : [];
        setClips(found);
        if (found.length === 0 && showEmptyToast) {
          toastInfo(
            language === 'en'
              ? 'No segmented clips returned for that range. You can still try Play Range directly.'
              : 'El NVR no devolvió clips segmentados en ese rango. Puedes intentar reproducir el rango directo.',
            'NVR Playback'
          );
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error && err.name === 'AbortError'
            ? language === 'en'
              ? 'NVR search timed out (30s). Check DVR connection.'
              : 'Tiempo de espera agotado (30s) al consultar el NVR.'
            : err instanceof Error
            ? err.message
            : 'Error searching NVR';
        toastError(msg, 'Playback Search');
        setClips([]);
      } finally {
        clearTimeout(timer);
        setIsSearching(false);
      }
    },
    [propertyId, channelId, language, toastError, toastInfo]
  );

  useEffect(() => {
    let active = true;
    fetch(
      `/api/cctv/playback/calendar?propertyId=${encodeURIComponent(
        propertyId
      )}&channel=${channelId}&year=${calYear}&month=${calMonth}`
    )
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.success && Array.isArray(data.recordedDays)) {
          setRecordedDays(data.recordedDays);
        } else {
          setRecordedDays([]);
        }
      })
      .catch(() => {
        if (active) setRecordedDays([]);
      });
    return () => {
      active = false;
    };
  }, [propertyId, channelId, calYear, calMonth]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    fetch('/api/cctv/playback/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        propertyId,
        channel: channelId,
        startTime: `${initialToday}T00:00:00Z`,
        endTime: `${initialToday}T23:59:59Z`,
      }),
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setHasSearched(true);
        if (data.success && Array.isArray(data.clips)) {
          setClips(data.clips);
        }
      })
      .catch(() => {
        // User can retry via Search Clips
      })
      .finally(() => {
        clearTimeout(timer);
      });
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [propertyId, channelId, initialToday]);

  const handleSearch = () => {
    void runSearch(date, startTime, endTime, true);
  };

  const playRange = (
    startIso: string,
    endIso: string,
    clipId: string,
    playbackUri?: string
  ) => {
    setVideoError('');
    setActiveClipId(clipId);
    const params = new URLSearchParams({
      propertyId,
      channel: String(channelId),
      startTime: startIso,
      endTime: endIso,
    });
    if (playbackUri) {
      params.set('playbackUri', playbackUri);
    }
    setActiveStreamUrl(`/api/cctv/playback/stream?${params.toString()}`);
    params.set('download', '1');
    setActiveDownloadUrl(`/api/cctv/playback/stream?${params.toString()}`);
  };

  const handlePlayCustomRange = () => {
    playRange(`${date}T${startTime}:00Z`, `${date}T${endTime}:59Z`, 'custom-range');
  };

  const handleSelectDay = (dayNum: number) => {
    const dStr = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    setDate(dStr);
    setStartTime('00:00');
    setEndTime('23:59');
    void runSearch(dStr, '00:00', '23:59', true);
  };

  const handlePrevMonth = () => {
    if (calMonth === 1) {
      setCalMonth(12);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 12) {
      setCalMonth(1);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const applyPreset = (preset: 'last1h' | 'today' | 'yesterday') => {
    const now = new Date();
    if (preset === 'last1h') {
      const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      const dStr = todayStr();
      const s = `${String(oneHourAgo.getHours()).padStart(2, '0')}:${String(
        oneHourAgo.getMinutes()
      ).padStart(2, '0')}`;
      const e = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
        2,
        '0'
      )}`;
      setDate(dStr);
      setStartTime(s);
      setEndTime(e);
      void runSearch(dStr, s, e, true);
    } else if (preset === 'today') {
      const dStr = todayStr();
      setDate(dStr);
      setStartTime('00:00');
      setEndTime('23:59');
      void runSearch(dStr, '00:00', '23:59', true);
    } else {
      const y = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(
        y.getDate()
      ).padStart(2, '0')}`;
      setDate(yStr);
      setStartTime('00:00');
      setEndTime('23:59');
      void runSearch(yStr, '00:00', '23:59', true);
    }
  };

  // Build calendar grid cells
  const calendarCells = useMemo(() => {
    const firstDow = new Date(calYear, calMonth - 1, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth, 0).getDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [calYear, calMonth]);

  const recordedSet = useMemo(() => new Set(recordedDays), [recordedDays]);
  const selectedYear = Number(date.slice(0, 4));
  const selectedMonth = Number(date.slice(5, 7));
  const selectedDay = Number(date.slice(8, 10));

  return (
    <div className="space-y-3">
      {/* Compact Top Search Filter Bar */}
      <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex flex-wrap items-end gap-2.5">
        <div className="w-36">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/55 mb-1 flex items-center gap-1">
            <Calendar size={10} />
            {language === 'en' ? 'Date' : 'Fecha'}
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => {
              const val = e.target.value;
              setDate(val);
              if (val.length === 10) {
                setCalYear(Number(val.slice(0, 4)));
                setCalMonth(Number(val.slice(5, 7)));
              }
            }}
            className="w-full px-2.5 py-1.5 rounded-xl glass-input text-xs text-white"
          />
        </div>

        <div className="w-28">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/55 mb-1 flex items-center gap-1">
            <Clock size={10} />
            {language === 'en' ? 'Start' : 'Inicio'}
          </label>
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-xl glass-input text-xs text-white"
          />
        </div>

        <div className="w-28">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/55 mb-1 flex items-center gap-1">
            <Clock size={10} />
            {language === 'en' ? 'End' : 'Fin'}
          </label>
          <input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-xl glass-input text-xs text-white"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-1 justify-end flex-wrap">
          <button
            type="button"
            onClick={() => applyPreset('last1h')}
            className="px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-semibold text-white/75 cursor-pointer"
          >
            {language === 'en' ? 'Last 1h' : 'Última 1h'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('today')}
            className="px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-semibold text-white/75 cursor-pointer"
          >
            {language === 'en' ? 'Today' : 'Hoy'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('yesterday')}
            className="px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-semibold text-white/75 cursor-pointer"
          >
            {language === 'en' ? 'Yesterday' : 'Ayer'}
          </button>

          <button
            type="button"
            onClick={handleSearch}
            disabled={isSearching}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-xl font-bold text-xs text-[#070D18] bg-gradient-to-r from-[#F3D270] via-[#D4AF37] to-[#B89222] hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSearching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            <span>{language === 'en' ? 'Search Clips' : 'Buscar Clips'}</span>
          </button>

          <button
            type="button"
            onClick={handlePlayCustomRange}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold text-xs text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 transition-all cursor-pointer whitespace-nowrap"
            title={language === 'en' ? 'Stream selected time window directly' : 'Reproducir rango directo'}
          >
            <Play size={13} className="text-[#F3D270]" />
            <span>{language === 'en' ? 'Play Range' : 'Reproducir'}</span>
          </button>
        </div>
      </div>

      {/* 3-Column Executive Layout: Player (6) | Calendar (3) | Clips (3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* Video Player (6 cols) */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-2">
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
            {activeStreamUrl ? (
              <video
                key={activeStreamUrl}
                src={activeStreamUrl}
                controls
                autoPlay
                playsInline
                onError={() =>
                  setVideoError(
                    language === 'en'
                      ? 'Could not stream recording from NVR. Verify RTSP port 554 & recording availability.'
                      : 'No se pudo reproducir la grabación desde el NVR. Verifica el puerto RTSP 554 y disponibilidad.'
                  )
                }
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <div className="text-center p-6 space-y-2">
                <Film className="w-8 h-8 text-white/25 mx-auto" />
                <p className="text-xs text-white/50">
                  {language === 'en'
                    ? 'Select a highlighted day or recording clip to play.'
                    : 'Selecciona un día con grabación o un clip de la lista para reproducir.'}
                </p>
              </div>
            )}
          </div>

          {videoError && (
            <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-[11px] flex items-center gap-2">
              <AlertCircle size={13} className="shrink-0" />
              <span>{videoError}</span>
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-white/45 px-1">
            <span className="flex items-center gap-1.5 font-mono">
              <History size={12} className="text-[#F3D270]" />
              {channelName}
            </span>
            {activeDownloadUrl && (
              <a
                href={activeDownloadUrl}
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 text-xs font-semibold text-white transition-colors"
              >
                <Download size={13} className="text-[#F3D270]" />
                <span>{language === 'en' ? 'Download MP4 Evidence' : 'Descargar MP4'}</span>
              </a>
            )}
          </div>
        </div>

        {/* Monthly Recording Calendar (3 cols) */}
        <div className="lg:col-span-3 rounded-2xl bg-white/[0.02] border border-white/[0.08] p-3 flex flex-col justify-between space-y-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.06]">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-white/70 cursor-pointer"
              >
                <ChevronLeft size={13} />
              </button>
              <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
                {language === 'en' ? MONTH_NAMES_EN[calMonth - 1] : MONTH_NAMES_ES[calMonth - 1]}{' '}
                {calYear}
                {isLoadingCalendar && <Loader2 size={10} className="animate-spin text-[#F3D270]" />}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-white/70 cursor-pointer"
              >
                <ChevronRight size={13} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[9px] font-semibold text-white/40">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {calendarCells.map((dayNum, i) => {
                if (!dayNum) return <div key={`empty-${i}`} />;
                const hasRec = recordedSet.has(dayNum);
                const isSelectedDay =
                  selectedYear === calYear && selectedMonth === calMonth && selectedDay === dayNum;
                return (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => handleSelectDay(dayNum)}
                    className={`relative py-1.5 rounded-lg text-[10px] font-mono transition-all cursor-pointer ${
                      isSelectedDay
                        ? 'bg-[#D4AF37] text-[#070D18] font-bold'
                        : hasRec
                        ? 'bg-white/[0.06] hover:bg-white/[0.12] text-white font-semibold border border-[#D4AF37]/30'
                        : 'text-white/30 hover:bg-white/[0.03]'
                    }`}
                    title={
                      hasRec
                        ? language === 'en'
                          ? 'Recordings available'
                          : 'Con grabación'
                        : language === 'en'
                        ? 'No recordings'
                        : 'Sin grabación'
                    }
                  >
                    {dayNum}
                    {hasRec && !isSelectedDay && (
                      <span className="absolute bottom-0.5 right-0.5 w-1 h-1 rounded-full bg-[#F3D270]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-white/50">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#F3D270]" />
              {language === 'en' ? 'Recorded Day' : 'Con grabación'}
            </span>
            <span className="font-mono text-white/70">{recordedDays.length}d</span>
          </div>
        </div>

        {/* Recorded Clips List (3 cols) */}
        <div className="lg:col-span-3 rounded-2xl bg-white/[0.02] border border-white/[0.08] p-3 flex flex-col max-h-[340px]">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/[0.06]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              {language === 'en' ? 'Recorded Clips' : 'Clips Grabados'}
            </span>
            <span className="text-[11px] font-mono text-[#F3D270]">{clips.length}</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
            {!hasSearched ? (
              <p className="text-[11px] text-white/40 text-center py-6">
                {language === 'en'
                  ? 'Click "Search Clips" to query NVR history.'
                  : 'Pulsa "Buscar Clips" para consultar el NVR.'}
              </p>
            ) : isSearching ? (
              <div className="flex items-center justify-center py-6 text-white/50 text-xs gap-2">
                <Loader2 size={14} className="animate-spin text-[#F3D270]" />
                <span>{language === 'en' ? 'Querying NVR...' : 'Consultando NVR...'}</span>
              </div>
            ) : clips.length === 0 ? (
              <p className="text-[11px] text-white/40 text-center py-6">
                {language === 'en'
                  ? 'No clips found for this window.'
                  : 'Sin clips encontrados en este rango.'}
              </p>
            ) : (
              clips.map((clip) => {
                const isSelected = clip.id === activeClipId;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() =>
                      playRange(clip.startTime, clip.endTime, clip.id, clip.playbackURI)
                    }
                    className={`w-full p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60 text-white'
                        : 'bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.06] text-white/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono font-bold text-white truncate">
                        {formatDvrDate(clip.startTime)}
                      </div>
                      <div className="text-[10px] font-mono text-white/75 truncate">
                        {formatDvrTime(clip.startTime)} → {formatDvrTime(clip.endTime)}
                      </div>
                      <div className="text-[9px] text-white/45 font-mono">
                        {formatDuration(clip.durationSec)}
                      </div>
                    </div>
                    <Play
                      size={12}
                      className={isSelected ? 'text-[#F3D270] shrink-0' : 'text-white/45 shrink-0'}
                    />
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const CctvPlaybackModal: React.FC<CctvPlaybackModalProps> = ({
  isOpen,
  onClose,
  propertyId,
  propertyName,
  channelId,
  channelName,
}) => {
  const { language } = useLanguage();
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="4xl"
      title={
        language === 'en'
          ? `Recording History — CH ${channelId < 10 ? `0${channelId}` : channelId}`
          : `Historial de Grabación — CH ${channelId < 10 ? `0${channelId}` : channelId}`
      }
      subtitle={`${propertyName} · ${channelName}`}
    >
      {isOpen && (
        <CctvPlaybackContent
          key={`${propertyId}-${channelId}`}
          propertyId={propertyId}
          propertyName={propertyName}
          channelId={channelId}
          channelName={channelName}
        />
      )}
    </Modal>
  );
};
