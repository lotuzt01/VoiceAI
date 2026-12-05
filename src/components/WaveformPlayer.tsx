import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { AudioClip } from '../types/tts';
import { formatTimecode, triggerDownload } from '../utils/audio';

interface WaveformPlayerProps {
  clip: AudioClip | null;
  isGenerating: boolean;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

export function WaveformPlayer({ clip, isGenerating }: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(clip?.durationSec ?? 0);

    const el = audioRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    el.playbackRate = playbackRate;
    el.muted = isMuted;

    if (clip?.audioUrl) {
      el.load();
    }
  }, [clip?.id, clip?.audioUrl]);

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.muted = isMuted;
    }
  }, [isMuted]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !clip) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (ratio: number) => {
    const el = audioRef.current;
    const total = duration || clip?.durationSec || 0;
    if (!el || !clip || total <= 0) return;
    const nextTime = Math.max(0, Math.min(total, ratio * total));
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleDownload = () => {
    if (!clip) return;
    const safeSlug = clip.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    triggerDownload(clip.blob, `${safeSlug || 'suara-studio'}.wav`);
  };

  const totalDuration = duration || clip?.durationSec || 0;
  const progressRatio = totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;

  return (
    <section
      aria-label="Pemutar audio hasil konversi"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Hasil Audio
          </h2>
          {clip ? (
            <p className="mt-1 truncate text-xs text-slate-500">
              {clip.mode === 'single' ? 'Narasi Tunggal' : 'Dialog Podcast'}
              <span aria-hidden="true"> · </span>
              {clip.voiceSummary}
              <span aria-hidden="true"> · </span>
              WAV 24 kHz
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              Format WAV 24 kHz · Siap putar & unduh
            </p>
          )}
        </div>

        {clip && !isGenerating && (
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Unduh WAV
          </button>
        )}
      </div>

      <audio
        ref={audioRef}
        src={clip?.audioUrl}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        className="hidden"
      />

      {isGenerating ? (
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Sedang memproses suara...</span>
            <span className="font-mono text-slate-500">24 kHz WAV</span>
          </div>
          <div className="mt-4 flex h-14 items-center gap-1" aria-hidden="true">
            {Array.from({ length: 40 }).map((_, idx) => (
              <div
                key={idx}
                className="flex-1 rounded-sm bg-slate-200"
                style={{
                  height: `${24 + ((idx * 17) % 52)}%`,
                }}
              />
            ))}
          </div>
        </div>
      ) : !clip ? (
        <div className="mt-6 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-5 py-8 text-center">
          <p className="text-sm font-medium text-slate-700">
            Belum ada audio yang dihasilkan
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Tulis naskah di panel kiri, pilih karakter suara, lalu tekan tombol Buat Audio.
          </p>
        </div>
      ) : (
        <div className="mt-6">
          <div className="rounded-lg border border-slate-200 bg-slate-950 p-4 text-white">
            <div className="flex items-center justify-between gap-3">
              <p className="truncate text-sm font-medium text-slate-100">
                {clip.title}
              </p>
              <span className="font-mono text-xs text-slate-300 shrink-0">
                {formatTimecode(currentTime)} / {formatTimecode(totalDuration)}
              </span>
            </div>

            <div
              role="slider"
              tabIndex={0}
              aria-label="Posisi pemutaran audio"
              aria-valuemin={0}
              aria-valuemax={Math.round(totalDuration)}
              aria-valuenow={Math.round(currentTime)}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = (e.clientX - rect.left) / rect.width;
                handleSeek(ratio);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  handleSeek(Math.min(1, progressRatio + 0.05));
                } else if (e.key === 'ArrowLeft') {
                  handleSeek(Math.max(0, progressRatio - 0.05));
                }
              }}
              className="mt-4 flex h-16 cursor-pointer items-center gap-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded"
            >
              {clip.peaks.map((peak, idx) => {
                const barRatio = idx / clip.peaks.length;
                const isPlayed = barRatio <= progressRatio;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-xs transition-colors duration-100 ${
                      isPlayed ? 'bg-blue-500' : 'bg-slate-700 hover:bg-slate-600'
                    }`}
                    style={{
                      height: `${Math.max(14, Math.round(peak * 100))}%`,
                    }}
                  />
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Jeda audio' : 'Putar audio'}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-0.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsMuted((prev) => !prev)}
                  aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setPlaybackRate(rate)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      playbackRate === rate
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
