/**
 * Records a short voice note in the browser as a WAV file.
 *
 * WAV (16 kHz mono PCM) is used instead of MediaRecorder because MediaRecorder
 * gives WebM on Android and MP4 on iPhone, and WhatsApp does not play WebM.
 * A WAV plays everywhere; 30 seconds is about 1 MB.
 */
export const VOICE_MAX_SECONDS = 30;
const RATE = 16000;

export function canRecordVoice(): boolean {
  return typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
    && !!((window as any).AudioContext || (window as any).webkitAudioContext);
}

export type Recorder = { stop: () => Promise<Blob>; cancel: () => void };

export async function startRecording(onTick?: (seconds: number) => void): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
  const ctx: AudioContext = new Ctx();
  const src = ctx.createMediaStreamSource(stream);
  const node = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let length = 0;
  node.onaudioprocess = (e) => {
    const d = e.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(d));
    length += d.length;
    onTick?.(length / ctx.sampleRate);
  };
  src.connect(node);
  node.connect(ctx.destination);
  const close = () => {
    node.disconnect(); src.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  };
  return {
    stop: async () => {
      const rate = ctx.sampleRate;
      close();
      const all = new Float32Array(length);
      let o = 0;
      for (const c of chunks) { all.set(c, o); o += c.length; }
      return encodeWav(downsample(all, rate, RATE), RATE);
    },
    cancel: close,
  };
}

/** Averages samples down to the target rate, which also filters out hiss above it. */
export function downsample(data: Float32Array, from: number, to: number): Float32Array {
  if (from <= to) return data;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(data.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio), b = Math.min(data.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += data[j];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

/** Normalises the level so quiet recordings are still clear, then writes 16-bit PCM WAV. */
export function encodeWav(samples: Float32Array, rate: number): Blob {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const gain = peak > 0.01 ? Math.min(4, 0.9 / peak) : 1;
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] * gain));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/**
 * Shares the voice note through the phone's share sheet (pick WhatsApp there).
 * Where files can't be shared (most laptops), downloads it instead.
 */
export async function shareVoiceNote(blob: Blob, fileName: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], fileName, { type: 'audio/wav' });
  const nav = navigator as any;
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file] }); return 'shared'; }
    catch (e: any) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}
