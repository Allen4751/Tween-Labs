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
    headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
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

export async function transcribeGeminiAudio(opts: {
  audioBase64: string;
  mimeType: string;
  mode?: 'plain' | 'timed' | 'skit';
  contextNote?: string;
}): Promise<{ ok: boolean; transcript: string; model: string }> {
  return requestGemini('transcribe', opts as unknown as Record<string, unknown>);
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
  audioBase64: string;
  mimeType: string;
  fps: number;
  durationSec?: number;
  contextNote?: string;
  scriptSpec?: string;
  onProgress?: (stage: 'transcribe' | 'plan') => void;
}): Promise<{
  ok: boolean;
  transcript: string;
  skit: AudioSkitPlan;
  models: { transcribe: string; director: string };
}> {
  opts.onProgress?.('transcribe');
  const transcribed = await transcribeGeminiAudio({
    audioBase64: opts.audioBase64,
    mimeType: opts.mimeType,
    mode: 'skit',
    contextNote: opts.contextNote,
  });

  opts.onProgress?.('plan');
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
