import type { ScriptAction } from '../engine/character';
import { getStoredLiveSyncUrl } from './appUpdates';

export type TtsVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface PaletteSuggestion {
  hex: string;
  role: string;
}

export interface FrameCritiqueResult {
  summary: string;
  strengths: string[];
  timingTips: string[];
  palette: PaletteSuggestion[];
  nextPromptIdea: string;
}

export interface SkitBeat {
  startSec: number;
  endSec: number;
  speaker: string;
  text: string;
  emotion: string;
  gesture: string;
  pose: string;
  emote: string;
  sfx: string;
}

export interface AudioSkitPlan {
  summary: string;
  beats: SkitBeat[];
  scriptActions: ScriptAction[];
}

function resolveGeminiUrl(action: string): string {
  const clean = action.replace(/^\/+/, '');
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol;
    const isBundledShell = proto === 'file:' || proto === 'capacitor:' || proto === 'app:';
    if (isBundledShell) {
      const remoteBase = getStoredLiveSyncUrl();
      if (remoteBase) {
        return `${remoteBase}/api/gemini/${clean}`;
      }
    }
  }
  return `/api/gemini/${clean}`;
}

async function requestGemini<T>(
  action: string,
  payload?: Record<string, unknown>,
  method: 'GET' | 'POST' = 'POST',
): Promise<T> {
  const url = resolveGeminiUrl(action);
  const res = await fetch(url, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/json', 'X-Tween-Client': 'tween-studio' } : { 'X-Tween-Client': 'tween-studio' },
    body: method === 'POST' ? JSON.stringify(payload || {}) : undefined,
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = (text ? JSON.parse(text) : {}) as Record<string, unknown>;
  } catch {
    if (res.status === 504) {
      throw new Error('AI gateway timed out (504). Try a shorter audio clip (under 60s) or retry.');
    }
    throw new Error(res.ok ? 'Invalid response from AI server.' : `AI server error (${res.status}).`);
  }

  if (!res.ok || parsed.ok === false) {
    if (res.status === 504) {
      throw new Error('AI request timed out (504). Try again or use a shorter clip/prompt.');
    }
    const msg =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error.trim()
        : `AI request failed (${res.status}).`;
    throw new Error(msg);
  }

  return parsed as unknown as T;
}

export async function fetchGeminiStatus(): Promise<{ ok: boolean; configured: boolean }> {
  return requestGemini<{ ok: boolean; configured: boolean }>('status', undefined, 'GET');
}

export async function generateGeminiAnimation(promptText: string): Promise<{ ok: boolean; text: string; model: string }> {
  return requestGemini('animate', { promptText });
}

export async function generateGeminiScript(
  description: string,
  scriptSpec: string,
  fps: number,
  extra?: { width?: number; height?: number; commandPrompt?: string },
): Promise<{
  ok: boolean;
  script: Record<string, unknown>;
  model: string;
}> {
  return requestGemini('script', {
    description,
    scriptSpec,
    fps,
    ...(extra?.width ? { width: extra.width } : {}),
    ...(extra?.height ? { height: extra.height } : {}),
    ...(extra?.commandPrompt ? { commandPrompt: extra.commandPrompt } : {}),
  });
}

export async function generateGeminiSpeech(opts: {
  text: string;
  voice: TtsVoice;
  style?: string;
  multiSpeaker?: boolean;
  secondVoice?: TtsVoice;
}): Promise<{ ok: boolean; audioBase64: string; mimeType: string; model: string }> {
  return requestGemini('tts', opts as unknown as Record<string, unknown>);
}

export interface AudioChunkInput {
  base64: string;
  mimeType: string;
  offsetSec: number;
  durationSec?: number;
}

export async function transcribeGeminiAudio(opts: {
  audioBase64: string;
  mimeType: string;
  mode?: 'plain' | 'timed' | 'skit';
  contextNote?: string;
}): Promise<{ ok: boolean; transcript: string; model: string }> {
  return requestGemini('transcribe', opts as unknown as Record<string, unknown>);
}

function formatTranscriptTime(totalSec: number): string {
  const clamped = Math.max(0, totalSec);
  const mins = Math.floor(clamped / 60);
  const secs = clamped - mins * 60;
  const whole = Math.floor(secs);
  const tenths = Math.floor((secs - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

function shiftTranscriptTimestamps(text: string, offsetSec: number): string {
  if (!offsetSec || offsetSec <= 0) return text.trim();
  return text
    .split(/\r?\n/)
    .map((line) => {
      const rangeMatch = line.match(/^(\s*)\[(\d+:\d+(?:\.\d+)?)\s*([-–])\s*(\d+:\d+(?:\.\d+)?)\](.*)$/);
      if (rangeMatch) {
        const start = parseTranscriptTime(rangeMatch[2]) + offsetSec;
        const end = parseTranscriptTime(rangeMatch[4]) + offsetSec;
        return `${rangeMatch[1]}[${formatTranscriptTime(start)} - ${formatTranscriptTime(end)}]${rangeMatch[5]}`;
      }
      const singleMatch = line.match(/^(\s*)\[(\d+:\d+(?:\.\d+)?)\](.*)$/);
      if (singleMatch) {
        const t = parseTranscriptTime(singleMatch[2]) + offsetSec;
        return `${singleMatch[1]}[${formatTranscriptTime(t)}]${singleMatch[3]}`;
      }
      return line;
    })
    .join('\n')
    .trim();
}

export async function transcribeGeminiAudioChunks(opts: {
  chunks: AudioChunkInput[];
  mode?: 'plain' | 'timed' | 'skit';
  contextNote?: string;
  onChunkProgress?: (index: number, total: number) => void;
}): Promise<{ ok: boolean; transcript: string; model: string }> {
  const valid = opts.chunks.filter((c) => Boolean(c.base64));
  if (!valid.length) {
    throw new Error('No audio data available to transcribe.');
  }
  const parts: string[] = [];
  let modelUsed = '';
  for (let i = 0; i < valid.length; i += 1) {
    opts.onChunkProgress?.(i, valid.length);
    const chunk = valid[i];
    try {
      const res = await transcribeGeminiAudio({
        audioBase64: chunk.base64,
        mimeType: chunk.mimeType,
        mode: opts.mode,
        contextNote:
          valid.length > 1
            ? `${opts.contextNote ? `${opts.contextNote} — ` : ''}Segment ${i + 1}/${valid.length}. Start timestamps at 00:00.0 for this segment.`
            : opts.contextNote,
      });
      modelUsed = res.model || modelUsed;
      const shifted =
        opts.mode === 'plain' ? res.transcript.trim() : shiftTranscriptTimestamps(res.transcript, chunk.offsetSec);
      if (shifted) parts.push(shifted);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      // If a trailing/quiet chunk contains no speech, continue gracefully when other chunks succeed
      if (/no speech/i.test(msg) && valid.length > 1) {
        continue;
      }
      throw err;
    }
  }
  const transcript = parts.join(opts.mode === 'plain' ? ' ' : '\n').trim();
  if (!transcript) {
    throw new Error('No speech was detected in this audio clip.');
  }
  return { ok: true, transcript, model: modelUsed || 'gemini-3.5-transcribe' };
}

export async function critiqueGeminiFrame(opts: {
  imageBase64: string;
  mimeType?: string;
  sceneSummary?: string;
  focus?: string;
}): Promise<{ ok: boolean; critique: FrameCritiqueResult; model: string }> {
  return requestGemini('critique', opts as unknown as Record<string, unknown>);
}

export async function planSkitFromTranscript(opts: {
  transcript: string;
  fps: number;
  durationSec?: number;
  contextNote?: string;
  scriptSpec?: string;
}): Promise<{ ok: boolean; skit: AudioSkitPlan; model: string }> {
  return requestGemini('skit-plan', opts as unknown as Record<string, unknown>);
}

function parseTranscriptTime(raw: string): number {
  const parts = raw.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return Number(raw) || 0;
}

function buildSkitPlanFromTranscriptFallback(transcript: string, durationSec = 0): AudioSkitPlan {
  const lines = transcript
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const beats: SkitBeat[] = [];
  const totalLines = Math.max(1, lines.length);
  const estTotal = durationSec > 0 ? durationSec : totalLines * 2.5;

  for (let i = 0; i < lines.length; i += 1) {
    let rest = lines[i];
    let startSec = (i / totalLines) * estTotal;
    let endSec = ((i + 1) / totalLines) * estTotal;

    const rangeMatch = rest.match(/^\[(\d+:\d+(?:\.\d+)?)\s*[-–]\s*(\d+:\d+(?:\.\d+)?)\]\s*(.*)$/);
    const singleMatch = !rangeMatch ? rest.match(/^\[(\d+:\d+(?:\.\d+)?)\]\s*(.*)$/) : null;
    if (rangeMatch) {
      startSec = parseTranscriptTime(rangeMatch[1]);
      endSec = Math.max(startSec + 0.4, parseTranscriptTime(rangeMatch[2]));
      rest = rangeMatch[3];
    } else if (singleMatch) {
      startSec = parseTranscriptTime(singleMatch[1]);
      endSec = startSec + 2.0;
      rest = singleMatch[2];
    }

    let speaker = 'Speaker A';
    const spkMatch = rest.match(/^([A-Za-z][A-Za-z0-9 _-]{0,24})(?:\s*\[[^\]]+\])?\s*:\s*(.*)$/);
    if (spkMatch) {
      speaker = spkMatch[1].trim();
      rest = rest.slice(spkMatch[0].length - spkMatch[2].length);
    }

    let tone = '';
    const toneMatch = lines[i].match(/\[(shocked|laughing|whispering|angry|happy|sad|surprised|confused|excited|sarcastic)\]/i);
    if (toneMatch) {
      tone = toneMatch[1].toLowerCase();
      rest = rest.replace(toneMatch[0], '').trim();
    }

    const cleanText = rest.replace(/^["“]|["”]$/g, '').trim();
    if (!cleanText) continue;

    const emotion =
      tone === 'shocked' || tone === 'surprised'
        ? 'surprised'
        : tone === 'angry' || tone === 'sarcastic'
          ? 'angry'
          : tone === 'sad'
            ? 'sad'
            : tone === 'laughing' || tone === 'happy' || tone === 'excited'
              ? 'happy'
              : 'neutral';
    const pose =
      emotion === 'surprised'
        ? 'Surprised'
        : emotion === 'happy'
          ? 'Laugh'
          : emotion === 'angry'
            ? 'Point'
            : 'Talk';
    const gesture = emotion === 'surprised' ? 'hands' : emotion === 'angry' ? 'point' : 'nod';
    const emote = emotion === 'surprised' ? 'exclaim' : emotion === 'happy' ? 'notes' : 'none';
    const sfx = emotion === 'surprised' ? 'zap' : cleanText.includes('!') ? 'pop' : 'none';

    beats.push({
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      speaker,
      text: cleanText,
      emotion,
      gesture,
      pose,
      emote,
      sfx,
    });
  }

  const scriptActions: ScriptAction[] = [{ do: 'enter', to: 'center', sec: 0.6 }];
  let cursor = 0;
  for (const b of beats) {
    if (b.startSec > cursor + 0.25) {
      scriptActions.push({ do: 'wait', sec: Number((b.startSec - cursor).toFixed(2)) });
    }
    const dur = Math.max(0.5, Number((b.endSec - b.startSec).toFixed(2)));
    scriptActions.push({
      do: 'say',
      text: b.text,
      sec: dur,
      emotion: b.emotion,
      gesture: b.gesture,
    });
    cursor = Math.max(cursor, b.endSec);
  }

  return {
    summary: `Synced ${beats.length} comedy beats directly from the timed audio transcript.`,
    beats,
    scriptActions,
  };
}

export async function generateAudioSkit(opts: {
  audioBase64?: string;
  mimeType?: string;
  chunks?: AudioChunkInput[];
  fps: number;
  durationSec?: number;
  contextNote?: string;
  scriptSpec?: string;
  onProgress?: (stage: 'transcribe' | 'plan', label?: string) => void;
}): Promise<{
  ok: boolean;
  transcript: string;
  skit: AudioSkitPlan;
  models: { transcribe: string; director: string };
}> {
  const chunkList: AudioChunkInput[] =
    opts.chunks && opts.chunks.length > 0
      ? opts.chunks
      : opts.audioBase64
        ? [{ base64: opts.audioBase64, mimeType: opts.mimeType || 'audio/wav', offsetSec: 0, durationSec: opts.durationSec }]
        : [];

  opts.onProgress?.('transcribe', chunkList.length > 1 ? `1/2 Transcribing part 1/${chunkList.length}…` : undefined);
  const transcribed = await transcribeGeminiAudioChunks({
    chunks: chunkList,
    mode: 'skit',
    contextNote: opts.contextNote,
    onChunkProgress: (idx, total) => {
      if (total > 1) {
        opts.onProgress?.('transcribe', `1/2 Transcribing part ${idx + 1}/${total}…`);
      } else {
        opts.onProgress?.('transcribe', '1/2 Listening & timing speech…');
      }
    },
  });

  opts.onProgress?.('plan', '2/2 Building comedy beats…');
  try {
    const planned = await planSkitFromTranscript({
      transcript: transcribed.transcript,
      fps: opts.fps,
      durationSec: opts.durationSec,
      contextNote: opts.contextNote,
      scriptSpec: opts.scriptSpec,
    });

    return {
      ok: true,
      transcript: transcribed.transcript,
      skit: planned.skit,
      models: {
        transcribe: transcribed.model,
        director: planned.model,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/503|504|timed?\s*out|high demand/i.test(msg)) {
      return {
        ok: true,
        transcript: transcribed.transcript,
        skit: buildSkitPlanFromTranscriptFallback(transcribed.transcript, opts.durationSec),
        models: {
          transcribe: transcribed.model,
          director: 'timed-transcript-sync',
        },
      };
    }
    throw err;
  }
}

export function base64ToBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const clean = base64.replace(/^data:[^;]+;base64,/, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(';base64,');
      resolve(idx >= 0 ? result.slice(idx + 8) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio file.'));
    reader.readAsDataURL(blob);
  });
}
