import { encodeWavMono } from '../engine/mediaAndExport';
import { blobToBase64 } from './aiClient';

export interface PreparedGeminiAudio {
  base64: string;
  mimeType: string;
  durationSec: number;
  compressed: boolean;
}

const MAX_INLINE_AUDIO_BYTES = 7 * 1024 * 1024; // ~9.3 MB base64, comfortably under serverless caps

export function normalizeAudioMimeType(rawMime?: string, fileName?: string): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (base === 'audio/x-wav' || base === 'audio/wave' || base === 'audio/wav') return 'audio/wav';
  if (base === 'audio/opus' || base === 'audio/ogg' || base === 'application/ogg') return 'audio/ogg';
  if (base === 'audio/x-m4a' || base === 'audio/m4a' || base === 'audio/mp4') return 'audio/mp4';
  if (base === 'audio/mp3' || base === 'audio/mpeg') return 'audio/mpeg';
  if (base === 'audio/aac' || base === 'audio/x-aac') return 'audio/aac';
  if (base === 'audio/webm' || base === 'video/webm') return 'audio/webm';
  if (base === 'audio/flac') return 'audio/flac';
  if (base.startsWith('audio/')) return base;

  const lowerName = (fileName || '').toLowerCase();
  if (lowerName.endsWith('.opus') || lowerName.endsWith('.ogg') || lowerName.endsWith('.oga')) return 'audio/ogg';
  if (lowerName.endsWith('.m4a') || lowerName.endsWith('.mp4')) return 'audio/mp4';
  if (lowerName.endsWith('.aac')) return 'audio/aac';
  if (lowerName.endsWith('.webm')) return 'audio/webm';
  if (lowerName.endsWith('.mp3')) return 'audio/mpeg';
  if (lowerName.endsWith('.flac')) return 'audio/flac';
  return 'audio/wav';
}

async function decodeToBuffer(blob: Blob): Promise<AudioBuffer | null> {
  const Ctx =
    typeof window !== 'undefined'
      ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!Ctx) return null;
  const ctx = new Ctx();
  try {
    const arr = await blob.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  } catch {
    return null;
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Downsamples WhatsApp / TikTok / voice clips (opus, ogg, m4a, mp3, webm, large wav)
 * into compact 16 kHz (or 12 kHz for longer clips) mono 16-bit PCM WAV so Gemini
 * transcription never stalls on exotic codecs or oversized uploads.
 */
export async function prepareAudioForGemini(
  blob: Blob,
  opts?: { fileName?: string; decodedBuffer?: AudioBuffer | null },
): Promise<PreparedGeminiAudio> {
  const fallbackMime = normalizeAudioMimeType(blob.type, opts?.fileName);
  let audioBuf = opts?.decodedBuffer ?? null;
  if (!audioBuf) {
    audioBuf = await decodeToBuffer(blob);
  }

  if (audioBuf && audioBuf.duration > 0 && typeof OfflineAudioContext !== 'undefined') {
    try {
      const durationSec = audioBuf.duration;
      // Pick 16kHz for <= 160s (~5.1MB max WAV), or 12kHz up to 240s (~5.7MB WAV)
      const targetSr = durationSec > 160 ? 12000 : 16000;
      const cappedDur = Math.min(durationSec, 240);
      const length = Math.max(1, Math.ceil(cappedDur * targetSr));
      const offline = new OfflineAudioContext(1, length, targetSr);
      const source = offline.createBufferSource();
      source.buffer = audioBuf;
      source.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      const wavBlob = encodeWavMono(rendered.getChannelData(0), targetSr);

      if (wavBlob.size <= MAX_INLINE_AUDIO_BYTES) {
        const base64 = await blobToBase64(wavBlob);
        return {
          base64,
          mimeType: 'audio/wav',
          durationSec,
          compressed: true,
        };
      }
    } catch {
      // Fall through to original blob if OfflineAudioContext fails
    }
  }

  if (blob.size > MAX_INLINE_AUDIO_BYTES) {
    throw new Error(
      'This audio clip is too large for inline AI analysis. Try trimming it under 3 minutes first.',
    );
  }

  const base64 = await blobToBase64(blob);
  return {
    base64,
    mimeType: fallbackMime,
    durationSec: audioBuf?.duration || 0,
    compressed: false,
  };
}

export interface PreparedAudioChunk {
  base64: string;
  mimeType: string;
  offsetSec: number;
  durationSec: number;
  totalDurationSec: number;
  index: number;
  count: number;
}

const CHUNK_TRIGGER_SEC = 38;
const CHUNK_LENGTH_SEC = 35;
const MAX_CHUNKS = 8; // caps at ~4.6 minutes inline

/**
 * Splits audio longer than ~38 seconds into compact 16 kHz mono WAV chunks (~1.1 MB each)
 * so every AI transcription request finishes well below reverse-proxy 504 timeout limits.
 */
export async function prepareAudioChunksForGemini(
  blob: Blob,
  opts?: { fileName?: string; decodedBuffer?: AudioBuffer | null; chunkSec?: number },
): Promise<PreparedAudioChunk[]> {
  let audioBuf = opts?.decodedBuffer ?? null;
  if (!audioBuf) {
    audioBuf = await decodeToBuffer(blob);
  }

  const chunkSec = Math.max(15, Math.min(45, opts?.chunkSec || CHUNK_LENGTH_SEC));
  if (audioBuf && audioBuf.duration > 0 && typeof OfflineAudioContext !== 'undefined') {
    const totalDurationSec = audioBuf.duration;
    if (totalDurationSec <= CHUNK_TRIGGER_SEC) {
      const single = await prepareAudioForGemini(blob, {
        fileName: opts?.fileName,
        decodedBuffer: audioBuf,
      });
      return [
        {
          base64: single.base64,
          mimeType: single.mimeType,
          offsetSec: 0,
          durationSec: totalDurationSec,
          totalDurationSec,
          index: 0,
          count: 1,
        },
      ];
    }

    const cappedTotal = Math.min(totalDurationSec, chunkSec * MAX_CHUNKS);
    const targetSr = 16000;
    const chunks: PreparedAudioChunk[] = [];
    const totalCount = Math.ceil(cappedTotal / chunkSec);

    for (let i = 0; i < totalCount; i += 1) {
      const offsetSec = i * chunkSec;
      const durationSec = Math.min(chunkSec, cappedTotal - offsetSec);
      if (durationSec <= 0.1) break;
      const length = Math.max(1, Math.ceil(durationSec * targetSr));
      const offline = new OfflineAudioContext(1, length, targetSr);
      const source = offline.createBufferSource();
      source.buffer = audioBuf;
      source.connect(offline.destination);
      source.start(0, offsetSec, durationSec);
      const rendered = await offline.startRendering();
      const wavBlob = encodeWavMono(rendered.getChannelData(0), targetSr);
      const base64 = await blobToBase64(wavBlob);
      chunks.push({
        base64,
        mimeType: 'audio/wav',
        offsetSec,
        durationSec,
        totalDurationSec,
        index: i,
        count: totalCount,
      });
    }

    if (chunks.length > 0) {
      return chunks.map((c, idx) => ({ ...c, index: idx, count: chunks.length }));
    }
  }

  const single = await prepareAudioForGemini(blob, {
    fileName: opts?.fileName,
    decodedBuffer: audioBuf,
  });
  return [
    {
      base64: single.base64,
      mimeType: single.mimeType,
      offsetSec: 0,
      durationSec: single.durationSec,
      totalDurationSec: single.durationSec,
      index: 0,
      count: 1,
    },
  ];
}

