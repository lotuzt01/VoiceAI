import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  Mic,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import { StudioHeader } from './components/StudioHeader';
import { WaveformPlayer } from './components/WaveformPlayer';
import {
  SCRIPT_TEMPLATES,
  STYLE_PRESETS,
  VOCAL_CUES,
  VOICES,
  type AudioClip,
  type DialogueSpeaker,
  type DialogueTurn,
  type ScriptTemplate,
  type SingleModelMode,
  type StudioMode,
  type VoiceName,
} from './types/tts';
import { analyzeAudioBuffer, base64ToBlob, formatTimecode, triggerDownload } from './utils/audio';

const DEFAULT_SINGLE_TEXT =
  'Selamat datang di Suara Studio. Cukup ketik naskah atau artikel Anda di sini, pilih karakter suara yang paling sesuai, dan ubah menjadi audio jernih siap pakai dalam hitungan detik.';

const DEFAULT_SPEAKERS: [DialogueSpeaker, DialogueSpeaker] = [
  {
    name: 'Raka',
    voiceName: 'Puck',
    style: 'Antusias, ramah, pembawa acara podcast yang hangat',
  },
  {
    name: 'Sinta',
    voiceName: 'Kore',
    style: 'Jernih, santai, dan komunikatif',
  },
];

const DEFAULT_TURNS: DialogueTurn[] = [
  {
    id: 'turn-1',
    speakerIndex: 0,
    text: 'Halo semuanya! <breath> Hari ini kita mau bahas cara praktis mengubah tulisan menjadi narasi audio.',
  },
  {
    id: 'turn-2',
    speakerIndex: 1,
    text: '|iya| Betul sekali, Raka. Dengan pengaturan gaya bicara yang tepat, hasil audionya terdengar sangat alami.',
  },
];

function createTurnId(): string {
  return `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [mode, setMode] = useState<StudioMode>('single');

  // Single speaker state
  const [singleText, setSingleText] = useState<string>(DEFAULT_SINGLE_TEXT);
  const [singleVoice, setSingleVoice] = useState<VoiceName>('Kore');
  const [singleStyle, setSingleStyle] = useState<string>('');
  const [singleModelMode, setSingleModelMode] = useState<SingleModelMode>('standard');

  // Dialogue state
  const [speakers, setSpeakers] = useState<[DialogueSpeaker, DialogueSpeaker]>(DEFAULT_SPEAKERS);
  const [turns, setTurns] = useState<DialogueTurn[]>(DEFAULT_TURNS);
  const [activeTurnId, setActiveTurnId] = useState<string>(DEFAULT_TURNS[0].id);

  // Generation & audio state
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clips, setClips] = useState<AudioClip[]>([]);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  // Voice preview state
  const [previewingVoice, setPreviewingVoice] = useState<VoiceName | null>(null);
  const [loadingPreviewVoice, setLoadingPreviewVoice] = useState<VoiceName | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const singleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const turnInputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const clipsRef = useRef<AudioClip[]>([]);

  useEffect(() => {
    clipsRef.current = clips;
  }, [clips]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      for (const clip of clipsRef.current) {
        URL.revokeObjectURL(clip.audioUrl);
      }
    };
  }, []);

  const activeClip = clips.find((c) => c.id === activeClipId) ?? clips[0] ?? null;

  const stopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewingVoice(null);
  };

  const handlePreviewVoice = async (voiceId: VoiceName) => {
    if (previewingVoice === voiceId) {
      stopPreview();
      return;
    }
    stopPreview();

    const voiceMeta = VOICES.find((v) => v.id === voiceId);
    if (!voiceMeta) return;

    setLoadingPreviewVoice(voiceId);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/tts/single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: voiceMeta.sampleLine,
          voiceName: voiceId,
          style: 'Jelas dan natural',
          model: 'standard',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuat contoh suara.');
      }

      const blob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;

      const audio = new Audio(url);
      previewAudioRef.current = audio;
      setPreviewingVoice(voiceId);

      audio.onended = () => {
        stopPreview();
      };
      audio.onerror = () => {
        stopPreview();
      };
      await audio.play();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memutar contoh suara.');
      stopPreview();
    } finally {
      setLoadingPreviewVoice(null);
    }
  };

  const handleGenerate = async () => {
    stopPreview();
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      let endpoint = '/api/tts/single';
      let payload: Record<string, unknown>;
      let clipTitle = '';
      let voiceSummary = '';

      if (mode === 'single') {
        const trimmed = singleText.trim();
        if (!trimmed) {
          throw new Error('Silakan isi teks naskah terlebih dahulu.');
        }
        payload = {
          text: trimmed,
          voiceName: singleVoice,
          style: singleStyle.trim(),
          model: singleModelMode,
        };
        clipTitle = trimmed.slice(0, 54) + (trimmed.length > 54 ? '...' : '');
        voiceSummary = singleVoice;
      } else {
        endpoint = '/api/tts/dialogue';
        const nonEmptyTurns = turns.filter((t) => t.text.trim().length > 0);
        if (nonEmptyTurns.length === 0) {
          throw new Error('Tambahkan minimal satu baris dialog yang berisi teks.');
        }
        payload = {
          speakers,
          turns: nonEmptyTurns.map((t) => ({
            speakerIndex: t.speakerIndex,
            text: t.text.trim(),
          })),
        };
        const firstLine = nonEmptyTurns[0].text.trim();
        clipTitle = `${speakers[0].name} & ${speakers[1].name}: ${firstLine.slice(0, 36)}${
          firstLine.length > 36 ? '...' : ''
        }`;
        voiceSummary = `${speakers[0].voiceName} & ${speakers[1].voiceName}`;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Terjadi kesalahan saat membuat audio.');
      }

      const blob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
      const audioUrl = URL.createObjectURL(blob);
      const { durationSec, peaks } = await analyzeAudioBuffer(blob, 56);

      const now = new Date();
      const createdAt = now.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const newClip: AudioClip = {
        id: `clip-${Date.now()}`,
        title: clipTitle,
        mode,
        voiceSummary,
        modelUsed: data.model || '',
        audioUrl,
        blob,
        durationSec,
        peaks,
        createdAt,
      };

      setClips((prev) => [newClip, ...prev]);
      setActiveClipId(newClip.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghasilkan audio.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleInsertCue = (token: string) => {
    if (mode === 'single') {
      const textarea = singleTextareaRef.current;
      if (!textarea) {
        setSingleText((prev) => (prev ? `${prev} ${token}` : token));
        return;
      }
      const start = textarea.selectionStart ?? singleText.length;
      const end = textarea.selectionEnd ?? singleText.length;
      const prefix = singleText.slice(0, start);
      const suffix = singleText.slice(end);
      const needsLeadingSpace = prefix.length > 0 && !/\s$/.test(prefix);
      const needsTrailingSpace = suffix.length > 0 && !/^\s/.test(suffix);
      const inserted = `${needsLeadingSpace ? ' ' : ''}${token}${needsTrailingSpace ? ' ' : ''}`;
      const nextValue = `${prefix}${inserted}${suffix}`;
      setSingleText(nextValue);

      requestAnimationFrame(() => {
        textarea.focus();
        const cursor = start + inserted.length;
        textarea.setSelectionRange(cursor, cursor);
      });
    } else {
      const targetId = turns.some((t) => t.id === activeTurnId) ? activeTurnId : turns[0]?.id;
      if (!targetId) return;
      const textarea = turnInputRefs.current[targetId];
      setTurns((prev) =>
        prev.map((turn) => {
          if (turn.id !== targetId) return turn;
          const start = textarea?.selectionStart ?? turn.text.length;
          const end = textarea?.selectionEnd ?? turn.text.length;
          const prefix = turn.text.slice(0, start);
          const suffix = turn.text.slice(end);
          const needsLeadingSpace = prefix.length > 0 && !/\s$/.test(prefix);
          const needsTrailingSpace = suffix.length > 0 && !/^\s/.test(suffix);
          const inserted = `${needsLeadingSpace ? ' ' : ''}${token}${needsTrailingSpace ? ' ' : ''}`;
          return {
            ...turn,
            text: `${prefix}${inserted}${suffix}`,
          };
        })
      );
      if (textarea) {
        requestAnimationFrame(() => textarea.focus());
      }
    }
  };

  const handleApplyTemplate = (template: ScriptTemplate) => {
    setErrorMsg(null);
    if (template.mode === 'single' && template.singleData) {
      setMode('single');
      setSingleText(template.singleData.text);
      setSingleVoice(template.singleData.voiceName);
      setSingleStyle(template.singleData.style);
      setSingleModelMode(template.singleData.modelMode);
    } else if (template.mode === 'dialogue' && template.dialogueData) {
      setMode('dialogue');
      setSpeakers(template.dialogueData.speakers);
      const nextTurns = template.dialogueData.turns.map((t) => ({
        id: createTurnId(),
        speakerIndex: t.speakerIndex,
        text: t.text,
      }));
      setTurns(nextTurns);
      if (nextTurns[0]) {
        setActiveTurnId(nextTurns[0].id);
      }
    }
    handleNavigate('studio');
  };

  const handleNewScript = () => {
    setErrorMsg(null);
    if (mode === 'single') {
      setSingleText('');
      setSingleStyle('');
      requestAnimationFrame(() => singleTextareaRef.current?.focus());
    } else {
      const freshTurn: DialogueTurn = {
        id: createTurnId(),
        speakerIndex: 0,
        text: '',
      };
      setTurns([freshTurn]);
      setActiveTurnId(freshTurn.id);
    }
  };

  const handleCopySingleText = async () => {
    if (!singleText) return;
    try {
      await navigator.clipboard.writeText(singleText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleNavigate = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const updateSpeaker = (index: 0 | 1, patch: Partial<DialogueSpeaker>) => {
    setSpeakers((prev) => {
      const next: [DialogueSpeaker, DialogueSpeaker] = [{ ...prev[0] }, { ...prev[1] }];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  const addTurn = () => {
    const lastTurn = turns[turns.length - 1];
    const nextSpeaker: 0 | 1 = lastTurn?.speakerIndex === 0 ? 1 : 0;
    const newTurn: DialogueTurn = {
      id: createTurnId(),
      speakerIndex: nextSpeaker,
      text: '',
    };
    setTurns((prev) => [...prev, newTurn]);
    setActiveTurnId(newTurn.id);
    requestAnimationFrame(() => {
      turnInputRefs.current[newTurn.id]?.focus();
    });
  };

  const removeTurn = (id: string) => {
    if (turns.length <= 1) return;
    setTurns((prev) => prev.filter((t) => t.id !== id));
  };

  const dialogueCharCount = turns.reduce((acc, t) => acc + t.text.trim().length, 0);
  const currentCharCount = mode === 'single' ? singleText.length : dialogueCharCount;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <StudioHeader onNewScript={handleNewScript} onNavigate={handleNavigate} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Studio Header Intro */}
        <section id="studio" className="scroll-mt-20">
          <div className="max-w-3xl">
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Ubah Teks Menjadi Audio Natural
            </h1>
            <p className="mt-2.5 text-base leading-relaxed text-slate-600">
              Tulis naskah narasi tunggal atau dialog dua pembicara, atur intonasi suara yang diinginkan, lalu putar dan unduh hasilnya dalam format WAV siap pakai.
            </p>
          </div>

          {/* Primary Two-Column Studio Workspace */}
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            {/* Left Column: Script & Voice Controls */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
              {/* Mode Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div
                  role="tablist"
                  aria-label="Mode pembuatan audio"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'single'}
                    onClick={() => {
                      setMode('single');
                      setErrorMsg(null);
                    }}
                    className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === 'single'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    Narasi Tunggal
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'dialogue'}
                    onClick={() => {
                      setMode('dialogue');
                      setErrorMsg(null);
                    }}
                    className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === 'dialogue'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Dialog Podcast
                  </button>
                </div>

                <span className="font-mono text-xs text-slate-500">
                  {currentCharCount.toLocaleString('id-ID')} / 5.000 karakter
                </span>
              </div>

              {/* Single Speaker Mode */}
              {mode === 'single' ? (
                <div className="mt-5 space-y-6">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="single-script-input"
                        className="text-sm font-medium text-slate-900"
                      >
                        Naskah Teks
                      </label>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={handleCopySingleText}
                          disabled={!singleText}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {copiedText ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              Salin
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSingleText('')}
                          disabled={!singleText}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Bersihkan
                        </button>
                      </div>
                    </div>

                    <textarea
                      ref={singleTextareaRef}
                      id="single-script-input"
                      rows={6}
                      maxLength={5000}
                      value={singleText}
                      onChange={(e) => setSingleText(e.target.value)}
                      placeholder="Ketik atau tempel naskah yang ingin diubah menjadi audio..."
                      className="mt-2 block w-full rounded-lg border border-slate-200 bg-slate-50/50 px-4 py-3 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                    />

                    {/* Quick Expressive Cues */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-500">Sisipkan ekspresi:</span>
                      {VOCAL_CUES.map((cue) => (
                        <button
                          key={cue.token}
                          type="button"
                          onClick={() => handleInsertCue(cue.token)}
                          title={cue.desc}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {cue.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Voice Picker */}
                  <div className="border-t border-slate-100 pt-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium text-slate-900">
                        Pilih Karakter Suara
                      </h3>
                      <span className="text-xs text-slate-500">
                        Klik ikon speaker untuk dengar contoh
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {VOICES.map((voice) => {
                        const isSelected = singleVoice === voice.id;
                        const isPlayingSample = previewingVoice === voice.id;
                        const isLoadingSample = loadingPreviewVoice === voice.id;
                        return (
                          <div
                            key={voice.id}
                            className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${
                              isSelected
                                ? 'border-blue-600 bg-blue-50/40'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSingleVoice(voice.id)}
                              className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none"
                            >
                              <div className="text-sm font-semibold text-slate-900">
                                {voice.name}
                              </div>
                              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                                {voice.character}
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => handlePreviewVoice(voice.id)}
                              aria-label={
                                isPlayingSample
                                  ? `Hentikan contoh suara ${voice.name}`
                                  : `Dengar contoh suara ${voice.name}`
                              }
                              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                                isPlayingSample
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              {isLoadingSample ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : isPlayingSample ? (
                                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                              ) : (
                                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Style & Delivery */}
                  <div className="border-t border-slate-100 pt-5 space-y-4">
                    <div>
                      <label
                        htmlFor="single-style-input"
                        className="block text-sm font-medium text-slate-900"
                      >
                        Gaya Bicara & Intonasi (Opsional)
                      </label>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {STYLE_PRESETS.map((preset) => {
                          const active = singleStyle === preset.prompt;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setSingleStyle(preset.prompt)}
                              className={`min-h-9 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                active
                                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        id="single-style-input"
                        type="text"
                        maxLength={240}
                        value={singleStyle}
                        onChange={(e) => setSingleStyle(e.target.value)}
                        placeholder="Atau tulis arahan khusus, misal: Ramah, tempo sedang, artikulasi jelas"
                        className="mt-3 block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div>
                        <span className="text-sm font-medium text-slate-900">Mode Pengucapan</span>
                        <p className="text-xs text-slate-500">
                          Gunakan Ekspresif untuk jeda napas, tawa, atau intonasi mendalam.
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                        <button
                          type="button"
                          onClick={() => setSingleModelMode('standard')}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            singleModelMode === 'standard'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Standar Cepat
                        </button>
                        <button
                          type="button"
                          onClick={() => setSingleModelMode('expressive')}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            singleModelMode === 'expressive'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Ekspresif
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Dual Speaker Dialogue Mode */
                <div className="mt-5 space-y-6">
                  {/* Speaker Configurations */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {([0, 1] as const).map((idx) => {
                      const sp = speakers[idx];
                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-700">
                              Pembicara {idx + 1}
                            </span>
                            <span className="text-xs text-slate-500">{sp.voiceName}</span>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label
                                htmlFor={`speaker-name-${idx}`}
                                className="block text-xs font-medium text-slate-600"
                              >
                                Nama
                              </label>
                              <input
                                id={`speaker-name-${idx}`}
                                type="text"
                                maxLength={40}
                                value={sp.name}
                                onChange={(e) => updateSpeaker(idx, { name: e.target.value })}
                                className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`speaker-voice-${idx}`}
                                className="block text-xs font-medium text-slate-600"
                              >
                                Suara
                              </label>
                              <select
                                id={`speaker-voice-${idx}`}
                                value={sp.voiceName}
                                onChange={(e) =>
                                  updateSpeaker(idx, { voiceName: e.target.value as VoiceName })
                                }
                                className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                              >
                                {VOICES.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor={`speaker-style-${idx}`}
                              className="block text-xs font-medium text-slate-600"
                            >
                              Gaya Bicara
                            </label>
                            <input
                              id={`speaker-style-${idx}`}
                              type="text"
                              maxLength={200}
                              value={sp.style}
                              onChange={(e) => updateSpeaker(idx, { style: e.target.value })}
                              placeholder="Misal: Santai dan antusias"
                              className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Dialogue Script Turns */}
                  <div className="border-t border-slate-100 pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-medium text-slate-900">
                        Naskah Percakapan
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {VOCAL_CUES.map((cue) => (
                          <button
                            key={cue.token}
                            type="button"
                            onClick={() => handleInsertCue(cue.token)}
                            title={cue.desc}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {cue.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 space-y-3">
                      {turns.map((turn, index) => {
                        const speakerName = speakers[turn.speakerIndex].name || `Pembicara ${turn.speakerIndex + 1}`;
                        return (
                          <div
                            key={turn.id}
                            className="rounded-lg border border-slate-200 bg-white p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs text-slate-400">
                                  {String(index + 1).padStart(2, '0')}
                                </span>
                                <div className="inline-flex rounded-md bg-slate-100 p-0.5">
                                  {([0, 1] as const).map((spIdx) => (
                                    <button
                                      key={spIdx}
                                      type="button"
                                      onClick={() =>
                                        setTurns((prev) =>
                                          prev.map((t) =>
                                            t.id === turn.id ? { ...t, speakerIndex: spIdx } : t
                                          )
                                        )
                                      }
                                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                        turn.speakerIndex === spIdx
                                          ? 'bg-white text-slate-900 shadow-xs'
                                          : 'text-slate-600 hover:text-slate-900'
                                      }`}
                                    >
                                      {speakers[spIdx].name || `Pembicara ${spIdx + 1}`}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => removeTurn(turn.id)}
                                disabled={turns.length <= 1}
                                aria-label={`Hapus baris dialog ${index + 1}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            <textarea
                              ref={(el) => {
                                turnInputRefs.current[turn.id] = el;
                              }}
                              rows={2}
                              value={turn.text}
                              onFocus={() => setActiveTurnId(turn.id)}
                              onChange={(e) =>
                                setTurns((prev) =>
                                  prev.map((t) =>
                                    t.id === turn.id ? { ...t, text: e.target.value } : t
                                  )
                                )
                              }
                              placeholder={`Tulis ucapan ${speakerName} di sini...`}
                              className="mt-2 block w-full resize-y rounded-md border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={addTurn}
                      className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Tambah Baris Dialog
                    </button>
                  </div>
                </div>
              )}

              {/* Error Alert */}
              {errorMsg && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Primary Action */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
                <p className="text-xs text-slate-500">
                  Hasil audio berformat WAV 24 kHz dan dapat langsung diunduh.
                </p>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 active:scale-[0.99] disabled:opacity-60 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Membuat Audio...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      Buat Audio
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right Column: Audio Player & Session History */}
            <div className="lg:col-span-5 space-y-6">
              <WaveformPlayer clip={activeClip} isGenerating={isGenerating} />

              <section
                id="riwayat"
                aria-label="Riwayat audio sesi ini"
                className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-6"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Riwayat Sesi
                  </h2>
                  <span className="font-mono text-xs text-slate-500">
                    {clips.length} klip
                  </span>
                </div>

                {clips.length === 0 ? (
                  <p className="mt-4 text-sm leading-relaxed text-slate-500">
                    Audio yang Anda hasilkan selama sesi ini akan tersimpan sementara di daftar ini agar mudah diputar ulang atau diunduh kembali.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {clips.map((clip) => {
                      const isCurrent = activeClip?.id === clip.id;
                      return (
                        <li
                          key={clip.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveClipId(clip.id)}
                            className="min-w-0 flex-1 text-left cursor-pointer group focus-visible:outline-none"
                          >
                            <p
                              className={`truncate text-sm font-medium ${
                                isCurrent
                                  ? 'text-blue-700'
                                  : 'text-slate-900 group-hover:text-blue-700'
                              }`}
                            >
                              {clip.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {clip.voiceSummary}
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono">{formatTimecode(clip.durationSec)}</span>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono">{clip.createdAt}</span>
                            </p>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setActiveClipId(clip.id)}
                              aria-label={`Pilih dan putar ${clip.title}`}
                              className={`inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                triggerDownload(clip.blob, `suara-studio-${clip.id}.wav`)
                              }
                              aria-label={`Unduh ${clip.title}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </section>

        {/* Ready-to-Use Templates */}
        <section id="contoh-naskah" className="mt-14 scroll-mt-24 border-t border-slate-200 pt-10">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Contoh Naskah Siap Pakai
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Muat salah satu contoh naskah berikut ke dalam studio untuk langsung mencoba pengaturan suara dan intonasi.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {SCRIPT_TEMPLATES.map((tpl) => (
              <article
                key={tpl.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">{tpl.category}</p>
                  <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900">
                    {tpl.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {tpl.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="mt-5 inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:border-blue-600 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Gunakan Naskah
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Expression & Delivery Guide */}
        <section id="panduan-ekspresi" className="mt-14 scroll-mt-24 border-t border-slate-200 pt-10 pb-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Panduan Ekspresi & Intonasi
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Tambahkan penanda ekspresi langsung ke dalam naskah atau gunakan deskripsi gaya bicara untuk membentuk karakter audio yang natural.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-base font-semibold text-slate-900">
                1. Penanda Napas & Emosi
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Gunakan penanda di dalam kurung siku untuk memberi jeda napas atau reaksi spontan sebelum atau di tengah kalimat.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {VOCAL_CUES.slice(0, 3).map((cue) => (
                  <button
                    key={cue.token}
                    type="button"
                    onClick={() => {
                      handleInsertCue(cue.token);
                      handleNavigate('studio');
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-800 hover:border-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    {cue.token}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-base font-semibold text-slate-900">
                2. Respon Alami Percakapan
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Dalam dialog podcast, gunakan tanda garis vertikal untuk menyisipkan gumaman atau respon singkat agar terasa seperti obrolan nyata.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {VOCAL_CUES.slice(3).map((cue) => (
                  <button
                    key={cue.token}
                    type="button"
                    onClick={() => {
                      handleInsertCue(cue.token);
                      handleNavigate('studio');
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-800 hover:border-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    {cue.token}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-base font-semibold text-slate-900">
                3. Arahan Gaya Bicara
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Tulis konteks pembicara pada kolom Gaya Bicara, misalnya kecepatan bicara, suasana hati, atau peran seperti penyiar radio dan guru.
              </p>
              <p className="mt-4 font-mono text-xs text-slate-500">
                Contoh: &ldquo;Hangat, artikulasi jelas, tempo santai&rdquo;
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
