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
    throw new Error(res.ok ? 'Invalid response from AI server.' : `AI server error (${res.status}).`);
  }

  if (!res.ok || parsed.ok === false) {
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
): Promise<{
  ok: boolean;
  script: { fps?: number; background?: string; actions?: ScriptAction[] };
  model: string;
}> {
  return requestGemini('script', { description, scriptSpec, fps });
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
  mode?: 'plain' | 'timed';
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

export async function generateAudioSkit(opts: {
  audioBase64: string;
  mimeType: string;
  fps: number;
  durationSec?: number;
  contextNote?: string;
  scriptSpec?: string;
}): Promise<{
  ok: boolean;
  transcript: string;
  skit: AudioSkitPlan;
  models: { transcribe: string; director: string };
}> {
  return requestGemini('skit', opts as unknown as Record<string, unknown>);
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
