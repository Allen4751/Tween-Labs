import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';

export type GeminiAction = 'status' | 'animate' | 'script' | 'tts' | 'transcribe' | 'critique' | 'skit' | 'skit-plan';

export interface GeminiHttpResult {
  status: number;
  body: Record<string, unknown>;
}

const FREE_TEXT_MODEL = 'gemini-4-hydrogen';
const FREE_FAST_TEXT_MODEL = 'gemini-3.5-flash-lite';
const FREE_TTS_LITE_MODEL = 'gemini-3.8-flash-lite-tts';
const FREE_TTS_PRO_MODEL = 'gemini-3.8-flash-tts';
const FREE_TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';

const VALID_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

let cachedKey = '';
let sharedAi: GoogleGenAI | null = null;
let sharedAudioAi: GoogleGenAI | null = null;

function readApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getClients(): { ai: GoogleGenAI; audioAi: GoogleGenAI } {
  const apiKey = readApiKey();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiRouteError(
      503,
      'Gemini API key is not set on the server. Add GEMINI_API_KEY in AI Studio Settings > Secrets (or Netlify Environment Variables).',
    );
  }
  if (!sharedAi || !sharedAudioAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 55000,
      },
    });
    sharedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 60000,
      },
    });
  }
  return { ai: sharedAi, audioAi: sharedAudioAi };
}

class GeminiRouteError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractStatusAndMessage(err: unknown): { status: number; message: string } {
  if (err instanceof GeminiRouteError) {
    return { status: err.status, message: err.message };
  }
  const obj = (err && typeof err === 'object' ? err : {}) as Record<string, unknown>;
  const rawMsg = typeof obj.message === 'string' ? obj.message : String(err || 'Gemini request failed');
  const rawStatus =
    typeof obj.status === 'number'
      ? obj.status
      : typeof obj.code === 'number'
        ? obj.code
        : 500;

  if (/API_KEY_INVALID|API key not valid/i.test(rawMsg) || rawStatus === 400 && /key/i.test(rawMsg)) {
    return {
      status: 403,
      message: 'Gemini rejected GEMINI_API_KEY. Please verify your key in Settings > Secrets (or Netlify Environment Variables).',
    };
  }
  if (/PERMISSION_DENIED/i.test(rawMsg) || rawStatus === 403) {
    return {
      status: 403,
      message: 'Gemini API access denied for this key. Check GEMINI_API_KEY permissions in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMsg) || rawStatus === 429) {
    return {
      status: 429,
      message: 'Free-tier Gemini rate limit reached. Wait a few seconds and try again.',
    };
  }
  if (/NOT_FOUND/i.test(rawMsg) || rawStatus === 404) {
    return {
      status: 404,
      message: `Requested Gemini model endpoint was not found: ${rawMsg}`,
    };
  }
  if (/DEADLINE_EXCEEDED|timed?\s*out/i.test(rawMsg) || rawStatus === 504) {
    return {
      status: 504,
      message: 'Gemini took too long to respond (504). Try a shorter audio clip or retry.',
    };
  }
  return {
    status: rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500,
    message: rawMsg,
  };
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const { status } = extractStatusAndMessage(err);
      const retryable = status === 429 || status === 502 || status === 503;
      if (!retryable || attempt === 1) break;
      await sleep(750 * (attempt + 1));
    }
  }
  throw lastErr;
}

function asString(v: unknown, maxLen: number): string {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, maxLen);
}

function cleanBase64(v: unknown): string {
  if (typeof v !== 'string') return '';
  const trimmed = v.trim();
  const idx = trimmed.indexOf(';base64,');
  return (idx >= 0 ? trimmed.slice(idx + 8) : trimmed).replace(/\s+/g, '');
}

function normalizeServerAudioMime(v: unknown, fallback = 'audio/wav'): string {
  const base = asString(v, 96).split(';')[0].trim().toLowerCase();
  if (!base) return fallback;
  if (base === 'audio/x-wav' || base === 'audio/wave' || base === 'audio/wav') return 'audio/wav';
  if (base === 'audio/opus' || base === 'audio/ogg' || base === 'application/ogg') return 'audio/ogg';
  if (base === 'audio/x-m4a' || base === 'audio/m4a' || base === 'audio/mp4') return 'audio/mp4';
  if (base === 'audio/mp3' || base === 'audio/mpeg') return 'audio/mpeg';
  if (base === 'audio/x-aac' || base === 'audio/aac') return 'audio/aac';
  if (base === 'video/webm' || base === 'audio/webm') return 'audio/webm';
  if (base.startsWith('audio/')) return base;
  return fallback;
}

async function runTextInteractionWithFallback(
  ai: GoogleGenAI,
  opts: {
    preferFast?: boolean;
    thinkingLevel?: 'low' | 'medium';
    system_instruction: string;
    input: Parameters<GoogleGenAI['interactions']['create']>[0]['input'];
    response_format: Parameters<GoogleGenAI['interactions']['create']>[0]['response_format'];
  },
): Promise<{ output_text?: string; model: string }> {
  const models = opts.preferFast
    ? [FREE_FAST_TEXT_MODEL, FREE_TEXT_MODEL]
    : [FREE_TEXT_MODEL, FREE_FAST_TEXT_MODEL];
  let lastErr: unknown;
  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: opts.system_instruction,
        input: opts.input,
        response_format: opts.response_format,
        ...(model === FREE_TEXT_MODEL && opts.thinkingLevel
          ? { generation_config: { thinking_level: opts.thinkingLevel } }
          : {}),
        store: false,
      });
      return { output_text: interaction.output_text, model };
    } catch (err) {
      lastErr = err;
      const { status } = extractStatusAndMessage(err);
      const shouldFallback = status === 503 || status === 504 || status === 429 || status === 502;
      if (!shouldFallback || i === models.length - 1) {
        throw err;
      }
    }
  }
  throw lastErr;
}

async function handleAnimate(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const promptText = asString(body.promptText, 40000);
  if (!promptText) {
    throw new GeminiRouteError(400, 'promptText is required.');
  }
  const { ai } = getClients();
  const interaction = await runTextInteractionWithFallback(ai, {
    thinkingLevel: 'low',
    system_instruction: [
      'You are Tween Studio Animation Director. Return ONLY valid JSON with {"summary": string, "commands": [...]} matching the schema in the prompt. Do not include markdown fences or prose.',
      'Craft visually clean, high-contrast 2D animations: place static scenery on Layer 1, add a foreground Action layer with allFrames: true, use explicit frame: 1 (or select_frame) whenever animating parallel objects, and keep linked parts synchronized across identical frame counts and eases.',
    ].join(' '),
    input: promptText,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
    },
  });

  const text = interaction.output_text?.trim() || '';
  if (!text) {
    throw new GeminiRouteError(502, 'Gemini returned an empty animation response.');
  }
  return { ok: true, text, model: interaction.model };
}

async function handleScript(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const description = asString(body.description, 4000);
  const commandPrompt = asString(body.commandPrompt, 40000);
  const scriptSpec = asString(body.scriptSpec, 12000);
  const fps = Math.max(4, Math.min(30, Math.round(Number(body.fps) || 12)));
  const width = Math.max(160, Math.min(3840, Math.round(Number(body.width) || 960)));
  const height = Math.max(160, Math.min(2160, Math.round(Number(body.height) || 540)));
  if (!description) {
    throw new GeminiRouteError(400, 'Please enter a plain-English scene description.');
  }

  const { ai } = getClients();
  const useStoryboard = Boolean(commandPrompt);
  const interaction = await runTextInteractionWithFallback(ai, {
    thinkingLevel: 'low',
    system_instruction: useStoryboard
      ? [
          'You are Tween Studio Storyboard & Script Director. Convert ANY user story into a faithful, vivid, visually coherent animation storyboard JSON object {"summary": string, "commands": [...]} following the exact op schema provided.',
          `Target canvas is ${width}x${height} at ${fps} FPS. Build a real setting/background on Layer 1 matching the story (sky, ground, stars, field, stage, etc.), add an Action layer with allFrames: true, draw clear recognizable subjects & dialogue bubbles/titles, and synchronize parallel tweens with frame: 1.`,
          'Return ONLY valid JSON with no markdown fences or extra prose.',
        ].join(' ')
      : 'Convert the user story into a deterministic Tween Studio Script Studio JSON object. Follow every action name, place ("door", "table", "chair", "left", "center", "right"), emotion, and gesture strictly from the provided specification. Output compact choreography that runs ~4-14 seconds.',
    input: useStoryboard
      ? commandPrompt
      : `${scriptSpec ? `### Script Studio Format Specification\n${scriptSpec}\n\n` : ''}Target FPS: ${fps}\nUser Story Request: ${description}`,
    response_format: useStoryboard
      ? {
          type: 'text',
          mime_type: 'application/json',
        }
      : {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              fps: { type: 'integer' },
              background: { type: 'string' },
              actions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    do: { type: 'string' },
                    to: { type: 'string' },
                    run: { type: 'boolean' },
                    sec: { type: 'number' },
                    text: { type: 'string' },
                    emotion: { type: 'string' },
                    gesture: { type: 'string' },
                    state: { type: 'string' },
                    pages: { type: 'integer' },
                    name: { type: 'string' },
                    eyes: { type: 'string' },
                    mouth: { type: 'string' },
                    brow: { type: 'number' },
                    kind: { type: 'string' },
                    scale: { type: 'number' },
                  },
                  required: ['do'],
                },
              },
            },
            required: ['fps', 'background', 'actions'],
          },
        },
  });

  const jsonStr = interaction.output_text?.trim() || '';
  if (!jsonStr) {
    throw new GeminiRouteError(502, 'Gemini returned an empty script.');
  }
  const script = JSON.parse(jsonStr) as Record<string, unknown>;
  return { ok: true, script, model: interaction.model };
}

async function handleTts(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const text = asString(body.text, 2500);
  if (!text) {
    throw new GeminiRouteError(400, 'Please enter dialogue or narration text to speak.');
  }
  const requestedVoice = asString(body.voice, 32);
  const voice = VALID_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
  const style = asString(body.style, 240);
  const multiSpeaker = Boolean(body.multiSpeaker);
  const secondVoiceRaw = asString(body.secondVoice, 32);
  const secondVoice = VALID_VOICES.has(secondVoiceRaw) ? secondVoiceRaw : 'Puck';

  const { audioAi } = getClients();

  if (multiSpeaker) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const speakerNames: string[] = [];
    const blocks = lines.map((line, idx) => {
      const m = line.match(/^([A-Za-z][A-Za-z0-9 _-]{0,24}):\s*(.+)$/);
      const speaker = m ? m[1].trim() : idx % 2 === 0 ? 'Speaker 1' : 'Speaker 2';
      if (!speakerNames.includes(speaker)) speakerNames.push(speaker);
      return {
        type: 'text' as const,
        text: line,
        annotations: [
          {
            type: 'speech_metadata' as const,
            speaker,
            ...(style ? { style } : {}),
          },
        ],
      };
    });

    if (speakerNames.length >= 2) {
      const s1 = speakerNames[0];
      const s2 = speakerNames[1];
      const normalizedBlocks = blocks.map((b, idx) => {
        const currentSpeaker = b.annotations[0].speaker;
        const mappedSpeaker = currentSpeaker === s1 || currentSpeaker === s2 ? currentSpeaker : idx % 2 === 0 ? s1 : s2;
        return {
          ...b,
          annotations: [{ ...b.annotations[0], speaker: mappedSpeaker }],
        };
      });
      const interaction = await withRetry(() =>
        audioAi.interactions.create({
          model: FREE_TTS_PRO_MODEL,
          input: normalizedBlocks,
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: s1, voice },
                { speaker: s2, voice: secondVoice },
              ],
            },
          },
          store: false,
        }),
      );
      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new GeminiRouteError(502, 'Gemini TTS did not return audio data.');
      }
      return {
        ok: true,
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        model: FREE_TTS_PRO_MODEL,
      };
    }
  }

  const useExpressive = /<(?:laugh|gasp|breath|sigh)>|\|[^|]+\|/i.test(text);
  const model = useExpressive ? FREE_TTS_PRO_MODEL : FREE_TTS_LITE_MODEL;

  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model,
      input: style
        ? [
            {
              type: 'text',
              text,
              annotations: [{ type: 'speech_metadata', style }],
            },
          ]
        : text,
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice,
          },
        ],
      },
      store: false,
    }),
  );

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new GeminiRouteError(502, 'Gemini TTS did not return audio data.');
  }
  return {
    ok: true,
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
    model,
  };
}

async function transcribeAudioWithFallback(
  audioBase64: string,
  mimeType: string,
  prompt: string,
): Promise<{ transcript: string; model: string }> {
  const { ai, audioAi } = getClients();
  const attempts: Array<{ client: GoogleGenAI; model: string; thinking?: 'low' }> = [
    { client: audioAi, model: FREE_TRANSCRIBE_MODEL },
    { client: ai, model: FREE_TEXT_MODEL, thinking: 'low' },
  ];

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i += 1) {
    const { client, model, thinking } = attempts[i];
    try {
      const interaction = await client.interactions.create({
        model,
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        ...(thinking ? { generation_config: { thinking_level: thinking } } : {}),
        store: false,
      });
      const transcript = interaction.output_text?.trim() || '';
      if (!transcript) {
        throw new GeminiRouteError(422, 'No speech was detected in this audio clip.');
      }
      return { transcript, model };
    } catch (err) {
      lastErr = err;
      if (err instanceof GeminiRouteError && err.status === 422) {
        throw err;
      }
      const { status, message } = extractStatusAndMessage(err);
      const shouldFallback =
        status === 504 ||
        status === 503 ||
        status === 502 ||
        status === 429 ||
        /DEADLINE_EXCEEDED|timed?\s*out/i.test(message);
      if (!shouldFallback || i === attempts.length - 1) {
        throw err;
      }
    }
  }
  throw lastErr;
}

async function handleTranscribe(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const audioBase64 = cleanBase64(body.audioBase64);
  if (!audioBase64) {
    throw new GeminiRouteError(400, 'audioBase64 is required.');
  }
  if (audioBase64.length > 14_000_000) {
    throw new GeminiRouteError(413, 'Audio clip is too large for inline transcription (keep under ~10 MB).');
  }
  const mimeType = normalizeServerAudioMime(body.mimeType, 'audio/wav');
  const contextNote = asString(body.contextNote, 600);
  const mode = body.mode === 'skit' ? 'skit' : body.mode === 'timed' ? 'timed' : 'plain';
  const prompt =
    mode === 'skit'
      ? [
          'Transcribe this comedy/skit audio clip with accurate [MM:SS.d - MM:SS.d] timestamps on every spoken phrase, joke, gasp, laugh, or dramatic pause.',
          'Label speaker changes (Speaker A, Speaker B, etc.) and note comedic delivery tone in brackets (e.g. [shocked], [laughing], [whispering], [angry]).',
          contextNote ? `Context: ${contextNote}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : mode === 'timed'
        ? 'Transcribe this audio accurately. Format short spoken lines on separate lines with brief [mm:ss] timestamps if multiple phrases occur.'
        : 'Transcribe all spoken words cleanly as plain text suitable for a comic speech bubble or caption. Return only the spoken words.';

  const { transcript, model } = await transcribeAudioWithFallback(audioBase64, mimeType, prompt);
  return { ok: true, transcript, model };
}

async function handleCritique(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const imageBase64 = cleanBase64(body.imageBase64);
  if (!imageBase64) {
    throw new GeminiRouteError(400, 'Frame snapshot imageBase64 is required.');
  }
  if (imageBase64.length > 8_000_000) {
    throw new GeminiRouteError(413, 'Frame image is too large.');
  }
  const mimeRaw = asString(body.mimeType, 64).toLowerCase() || 'image/png';
  const mimeType = mimeRaw === 'image/jpeg' || mimeRaw === 'image/webp' ? mimeRaw : 'image/png';
  const sceneSummary = asString(body.sceneSummary, 4000);
  const focus = asString(body.focus, 500);

  const { ai } = getClients();
  const interaction = await runTextInteractionWithFallback(ai, {
    thinkingLevel: 'low',
    system_instruction:
      'You are a friendly 2D animation supervisor & color director reviewing a single frame from Tween Studio. Give specific, actionable feedback on silhouette, spacing/timing, staging, and suggest a harmonious 5-color hex palette tailored to the artwork.',
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: imageBase64,
      },
      {
        type: 'text',
        text: [
          sceneSummary ? `Scene metadata:\n${sceneSummary}` : '',
          focus ? `Animator focus question: ${focus}` : 'Review this frame and suggest timing/posing improvements plus a 5-color hex palette.',
        ]
          .filter(Boolean)
          .join('\n\n'),
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          timingTips: { type: 'array', items: { type: 'string' } },
          palette: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                hex: { type: 'string' },
                role: { type: 'string' },
              },
              required: ['hex', 'role'],
            },
          },
          nextPromptIdea: { type: 'string' },
        },
        required: ['summary', 'strengths', 'timingTips', 'palette', 'nextPromptIdea'],
      },
    },
  });

  const jsonStr = interaction.output_text?.trim() || '';
  if (!jsonStr) {
    throw new GeminiRouteError(502, 'Gemini returned an empty frame review.');
  }
  const critique = JSON.parse(jsonStr) as Record<string, unknown>;
  return { ok: true, critique, model: interaction.model };
}

async function buildSkitPlanFromTranscript(
  ai: GoogleGenAI,
  opts: {
    transcript: string;
    fps: number;
    durationSec: number;
    contextNote: string;
    scriptSpec: string;
  },
): Promise<{ skit: Record<string, unknown>; model: string }> {
  const directorRes = await runTextInteractionWithFallback(ai, {
    preferFast: true,
    thinkingLevel: 'low',
    system_instruction:
      'You are an animation director turning a timestamped comedy audio transcript into a frame-accurate Tween Studio animation plan. Match every spoken phrase and pause to exact startSec/endSec timings, expressive comedy emotions/gestures/poses, optional comic SFX ("none","pop","whoosh","boing","footstep","knock","chime","zap","sparkle"), and matching Script Studio actions whose "sec" durations add up to match the audio timeline.',
    input: [
      `Target FPS: ${opts.fps}`,
      opts.durationSec > 0 ? `Known audio duration: ${opts.durationSec.toFixed(2)} seconds` : '',
      opts.contextNote ? `Animator context note: ${opts.contextNote}` : '',
      `### Timestamped Comedy Audio Transcript\n${opts.transcript}`,
      opts.scriptSpec ? `### Script Studio Format Specification\n${opts.scriptSpec}` : '',
      `Valid character poses: Stand (front), Wave (front), Point, Shrug, Laugh, Think, Surprised, Talk, Cheer, Jump, Sit (front).`,
      `Build: 1) ordered "beats" array covering every comedic line/reaction with accurate startSec & endSec; 2) "scriptActions" array using wait/enter/turn/say/emote/pose/mood so the character acts out the audio on timing.`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          beats: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                startSec: { type: 'number' },
                endSec: { type: 'number' },
                speaker: { type: 'string' },
                text: { type: 'string' },
                emotion: { type: 'string' },
                gesture: { type: 'string' },
                pose: { type: 'string' },
                emote: { type: 'string' },
                sfx: { type: 'string' },
              },
              required: ['startSec', 'endSec', 'speaker', 'text', 'emotion', 'gesture', 'pose', 'emote', 'sfx'],
            },
          },
          scriptActions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                do: { type: 'string' },
                to: { type: 'string' },
                sec: { type: 'number' },
                text: { type: 'string' },
                emotion: { type: 'string' },
                gesture: { type: 'string' },
                name: { type: 'string' },
                kind: { type: 'string' },
              },
              required: ['do'],
            },
          },
        },
        required: ['summary', 'beats', 'scriptActions'],
      },
    },
  });

  const jsonStr = directorRes.output_text?.trim() || '';
  if (!jsonStr) {
    throw new GeminiRouteError(502, 'Gemini returned an empty skit plan.');
  }
  return {
    skit: JSON.parse(jsonStr) as Record<string, unknown>,
    model: directorRes.model,
  };
}

async function handleSkitPlan(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const transcript = asString(body.transcript, 16000);
  if (!transcript) {
    throw new GeminiRouteError(400, 'transcript is required.');
  }
  const fps = Math.max(4, Math.min(30, Math.round(Number(body.fps) || 12)));
  const durationSec = Math.max(0, Number(body.durationSec) || 0);
  const contextNote = asString(body.contextNote, 800);
  const scriptSpec = asString(body.scriptSpec, 12000);

  const { ai } = getClients();
  const { skit, model } = await buildSkitPlanFromTranscript(ai, {
    transcript,
    fps,
    durationSec,
    contextNote,
    scriptSpec,
  });
  return { ok: true, skit, model };
}

async function handleSkit(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const audioBase64 = cleanBase64(body.audioBase64);
  if (!audioBase64) {
    throw new GeminiRouteError(400, 'audioBase64 is required.');
  }
  if (audioBase64.length > 14_000_000) {
    throw new GeminiRouteError(413, 'Audio clip is too large for inline analysis (keep under ~10 MB).');
  }
  const mimeType = normalizeServerAudioMime(body.mimeType, 'audio/wav');
  const fps = Math.max(4, Math.min(30, Math.round(Number(body.fps) || 12)));
  const durationSec = Math.max(0, Number(body.durationSec) || 0);
  const contextNote = asString(body.contextNote, 800);
  const scriptSpec = asString(body.scriptSpec, 12000);

  const { ai } = getClients();

  const prompt = [
    'Transcribe this comedy/skit audio clip with accurate [MM:SS.d - MM:SS.d] timestamps on every spoken phrase, joke, gasp, laugh, or dramatic pause.',
    'Label speaker changes (Speaker A, Speaker B, etc.) and note comedic delivery tone in brackets (e.g. [shocked], [laughing], [whispering], [angry]).',
    contextNote ? `Context: ${contextNote}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const { transcript, model: transcribeModel } = await transcribeAudioWithFallback(audioBase64, mimeType, prompt);

  const { skit, model } = await buildSkitPlanFromTranscript(ai, {
    transcript,
    fps,
    durationSec,
    contextNote,
    scriptSpec,
  });
  return {
    ok: true,
    transcript,
    skit,
    models: { transcribe: transcribeModel, director: model },
  };
}

export async function dispatchGeminiAction(
  actionRaw: string,
  body: Record<string, unknown> = {},
): Promise<GeminiHttpResult> {
  const action = actionRaw.replace(/^\/+|\/+$/g, '').toLowerCase() as GeminiAction;
  try {
    if (action === 'status') {
      return {
        status: 200,
        body: {
          ok: true,
          configured: Boolean(readApiKey() && readApiKey() !== 'MY_GEMINI_API_KEY'),
          models: {
            textVision: FREE_TEXT_MODEL,
            tts: [FREE_TTS_LITE_MODEL, FREE_TTS_PRO_MODEL],
            transcribe: FREE_TRANSCRIBE_MODEL,
          },
        },
      };
    }
    if (action === 'animate') {
      return { status: 200, body: await handleAnimate(body) };
    }
    if (action === 'script') {
      return { status: 200, body: await handleScript(body) };
    }
    if (action === 'tts') {
      return { status: 200, body: await handleTts(body) };
    }
    if (action === 'transcribe') {
      return { status: 200, body: await handleTranscribe(body) };
    }
    if (action === 'critique') {
      return { status: 200, body: await handleCritique(body) };
    }
    if (action === 'skit-plan') {
      return { status: 200, body: await handleSkitPlan(body) };
    }
    if (action === 'skit') {
      return { status: 200, body: await handleSkit(body) };
    }
    return {
      status: 404,
      body: { ok: false, error: `Unknown Gemini action: "${actionRaw}"` },
    };
  } catch (err) {
    const { status, message } = extractStatusAndMessage(err);
    return {
      status,
      body: { ok: false, error: message },
    };
  }
}
