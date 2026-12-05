export function base64ToBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binaryStr = atob(base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function analyzeAudioBuffer(blob: Blob, barCount = 56): Promise<{ durationSec: number; peaks: number[] }> {
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { durationSec: 0, peaks: new Array(barCount).fill(0.25) };
    }
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const channelData = audioBuffer.getChannelData(0);
      const step = Math.max(1, Math.floor(channelData.length / barCount));
      const peaks: number[] = [];

      let maxPeak = 0;
      for (let i = 0; i < barCount; i++) {
        const start = i * step;
        const end = Math.min(start + step, channelData.length);
        let sumSq = 0;
        let count = 0;
        for (let j = start; j < end; j++) {
          const val = Math.abs(channelData[j]);
          sumSq += val * val;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        if (rms > maxPeak) maxPeak = rms;
        peaks.push(rms);
      }

      const normalized = peaks.map((p) => {
        if (maxPeak <= 0.0001) return 0.15;
        return Math.max(0.12, Math.min(1, p / maxPeak));
      });

      return {
        durationSec: audioBuffer.duration,
        peaks: normalized,
      };
    } finally {
      await ctx.close();
    }
  } catch {
    return {
      durationSec: 0,
      peaks: new Array(barCount).fill(0.25),
    };
  }
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
