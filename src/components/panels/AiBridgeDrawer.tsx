import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Braces,
  Check,
  ClipboardPaste,
  Copy,
  Eye,
  FileAudio,
  Loader2,
  MessageSquarePlus,
  Mic,
  Palette,
  Play,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { EngineSnapshot, SpeechBubbleSpec } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import {
  type AiPromptScope,
  buildAiBridgePrompt,
  getAiBridgeDemos,
  parseAndValidateAiBundle,
  snapshotSceneForAi,
  tolerantParseAiBundle,
} from '../../engine/aiBridge';
import {
  type FrameCritiqueResult,
  type TtsVoice,
  base64ToBlob,
  blobToBase64,
  critiqueGeminiFrame,
  generateGeminiAnimation,
  generateGeminiSpeech,
  transcribeGeminiAudio,
} from '../../utils/aiClient';

interface AiBridgeDrawerProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

type BridgeTab = 'animate' | 'critic' | 'voice' | 'json';

const QUICK_GOALS: { label: string; scope: AiPromptScope; text: string }[] = [
  {
    label: 'Bouncing Ball',
    scope: 'scene',
    text: 'Create a smooth bouncing neon ball animation across 14 frames with a bounce ease and SFX',
  },
  {
    label: 'Title Reveal',
    scope: 'scene',
    text: 'Design an animated bold title card with geometric accent bars and a smooth camera zoom-in',
  },
  {
    label: 'Character Wave',
    scope: 'scene',
    text: 'Place Maya on stage waving with an animated speech bubble saying "Welcome to Tween Studio!"',
  },
  {
    label: 'Animate Current Frame',
    scope: 'frame',
    text: 'Inspect the objects on my current frame and animate the main subject smoothly across 12 frames',
  },
];

const TTS_VOICES: { id: TtsVoice; label: string }[] = [
  { id: 'Kore', label: 'Kore (Clear, balanced)' },
  { id: 'Puck', label: 'Puck (Upbeat, lively)' },
  { id: 'Charon', label: 'Charon (Warm, deep)' },
  { id: 'Fenrir', label: 'Fenrir (Bold, dramatic)' },
  { id: 'Zephyr', label: 'Zephyr (Light, friendly)' },
];

export const AiBridgeDrawer: React.FC<AiBridgeDrawerProps> = ({ engine, snap, onClose }) => {
  const [tab, setTab] = useState<BridgeTab>('animate');
  const [jsonSubView, setJsonSubView] = useState<'editor' | 'demos'>('editor');

  const [scope, setScope] = useState<AiPromptScope>('scene');
  const [goal, setGoal] = useState<string>(() => {
    try {
      return localStorage.getItem('tw-ai-goal') || QUICK_GOALS[0].text;
    } catch {
      return QUICK_GOALS[0].text;
    }
  });
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedScene, setCopiedScene] = useState(false);

  const demos = useMemo(() => getAiBridgeDemos(snap.width, snap.height), [snap.width, snap.height]);

  const [jsonText, setJsonText] = useState<string>(() => {
    try {
      return localStorage.getItem('tw-ai-json') || JSON.stringify(getAiBridgeDemos(960, 540)[0].bundle, null, 2);
    } catch {
      return JSON.stringify(getAiBridgeDemos(960, 540)[0].bundle, null, 2);
    }
  });

  const [execResult, setExecResult] = useState<{
    ok: boolean;
    message: string;
    warnings: string[];
    errors: string[];
  } | null>(null);
  const [running, setRunning] = useState(false);
  const [generatingAnim, setGeneratingAnim] = useState(false);
  const [animError, setAnimError] = useState<string | null>(null);
  const [replaceTimeline, setReplaceTimeline] = useState(false);

  // Frame Critic & Palette state
  const [criticFocus, setCriticFocus] = useState('');
  const [critiquing, setCritiquing] = useState(false);
  const [criticError, setCriticError] = useState<string | null>(null);
  const [critique, setCritique] = useState<FrameCritiqueResult | null>(null);

  // Voice (TTS) & Transcription state
  const [ttsText, setTtsText] = useState('Welcome to Tween Studio! Let us bring this drawing to life.');
  const [ttsVoice, setTtsVoice] = useState<TtsVoice>('Kore');
  const [ttsStyle, setTtsStyle] = useState('Warm, expressive cartoon character');
  const [multiSpeaker, setMultiSpeaker] = useState(false);
  const [secondVoice, setSecondVoice] = useState<TtsVoice>('Puck');
  const [generatingVoice, setGeneratingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [generatedAudio, setGeneratedAudio] = useState<{ blob: Blob; url: string; label: string } | null>(null);

  const [transcribing, setTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [transcriptText, setTranscriptText] = useState('');
  const [bubbleStyle, setBubbleStyle] = useState<SpeechBubbleSpec['style']>('speech');
  const transcribeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (generatedAudio?.url) {
        URL.revokeObjectURL(generatedAudio.url);
      }
    };
  }, [generatedAudio]);

  useEffect(() => {
    try {
      localStorage.setItem('tw-ai-goal', goal);
    } catch {
      // ignore
    }
  }, [goal]);

  useEffect(() => {
    try {
      localStorage.setItem('tw-ai-json', jsonText);
    } catch {
      // ignore
    }
  }, [jsonText]);

  const liveValidation = useMemo(() => {
    if (!jsonText.trim()) return null;
    return parseAndValidateAiBundle(jsonText);
  }, [jsonText]);

  const sceneSummary = useMemo(() => {
    const s = snapshotSceneForAi(engine);
    return {
      dims: `${s.canvas.width}×${s.canvas.height}`,
      fps: s.canvas.fps,
      frame: `${s.timeline.currentFrame}/${s.timeline.totalFrames}`,
      layer: s.layers[s.timeline.currentLayer - 1]?.name || `Layer ${s.timeline.currentLayer}`,
      objs: s.currentLayerObjects.length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, snap.frameIndex, snap.frameCount, snap.layerIndex, snap.fps, snap.width, snap.height, snap.hasSelection]);

  const copyText = async (txt: string, onSuccess: () => void) => {
    try {
      await navigator.clipboard.writeText(txt);
      onSuccess();
    } catch {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onSuccess();
    }
  };

  const handleCopyPrompt = () => {
    const prompt = buildAiBridgePrompt(goal, engine, scope);
    void copyText(prompt, () => {
      setCopiedPrompt(true);
      engine.toast('Prompt copied — paste into any external AI chat');
    });
  };

  const handleCopySceneOnly = () => {
    const scene = JSON.stringify(snapshotSceneForAi(engine), null, 2);
    void copyText(scene, () => {
      setCopiedScene(true);
      engine.toast('Current scene snapshot copied');
      setTimeout(() => setCopiedScene(false), 1800);
    });
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setJsonText(text);
        setExecResult(null);
      } else {
        engine.toast('Clipboard is empty');
      }
    } catch {
      engine.toast('Paste with Ctrl+V / long-press Paste inside the text box');
    }
  };

  const handleFormatJson = () => {
    try {
      const parsed = tolerantParseAiBundle(jsonText);
      setJsonText(JSON.stringify(parsed, null, 2));
      setExecResult(null);
    } catch (e) {
      engine.toast((e as Error).message);
    }
  };

  const handleApply = async (rawOrText: string = jsonText) => {
    setRunning(true);
    setExecResult(null);
    try {
      const check = parseAndValidateAiBundle(rawOrText);
      if (!check.ok) {
        setExecResult({
          ok: false,
          message: 'Fix the issues below before running.',
          warnings: check.warnings,
          errors: check.errors,
        });
        return;
      }
      const res = await engine.executeAiBundle(rawOrText, { resetTimeline: replaceTimeline });
      if (res.ok) {
        setExecResult({
          ok: true,
          message: `Done! Applied ${res.appliedCount} step${res.appliedCount === 1 ? '' : 's'} across ${res.framesCount} frame${res.framesCount === 1 ? '' : 's'}.`,
          warnings: res.warnings,
          errors: [],
        });
      } else {
        setExecResult({
          ok: false,
          message: 'Could not execute AI commands.',
          warnings: res.warnings,
          errors: res.errors,
        });
      }
    } finally {
      setRunning(false);
    }
  };

  const handleGeminiDirectAnimate = async () => {
    setGeneratingAnim(true);
    setAnimError(null);
    setExecResult(null);
    try {
      const effectiveScope: AiPromptScope = scope === 'followup' ? 'scene' : scope;
      const prompt = buildAiBridgePrompt(goal, engine, effectiveScope);
      const res = await generateGeminiAnimation(prompt);
      let formatted = res.text;
      try {
        formatted = JSON.stringify(tolerantParseAiBundle(res.text), null, 2);
      } catch {
        // pass raw text to validator below
      }
      setJsonText(formatted);
      await handleApply(formatted);
    } catch (err) {
      setAnimError(err instanceof Error ? err.message : 'Failed to generate animation.');
    } finally {
      setGeneratingAnim(false);
    }
  };

  const handleCritiqueFrame = async () => {
    setCritiquing(true);
    setCriticError(null);
    try {
      const imageBase64 = engine.exportCurrentFramePngBase64(960);
      const sceneJson = JSON.stringify(snapshotSceneForAi(engine), null, 2);
      const res = await critiqueGeminiFrame({
        imageBase64,
        mimeType: 'image/png',
        sceneSummary: sceneJson,
        focus: criticFocus.trim() || undefined,
      });
      setCritique(res.critique);
    } catch (err) {
      setCriticError(err instanceof Error ? err.message : 'Could not analyze current frame.');
    } finally {
      setCritiquing(false);
    }
  };

  const handleGenerateVoice = async () => {
    setGeneratingVoice(true);
    setVoiceError(null);
    try {
      const res = await generateGeminiSpeech({
        text: ttsText,
        voice: ttsVoice,
        style: ttsStyle.trim() || undefined,
        multiSpeaker,
        secondVoice,
      });
      const mime = res.mimeType || 'audio/wav';
      const blob = base64ToBlob(res.audioBase64, mime);
      const url = URL.createObjectURL(blob);
      const label = `gemini-${ttsVoice.toLowerCase()}.wav`;
      setGeneratedAudio({ blob, url, label });
      engine.toast('AI voice clip ready');
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Could not generate speech.');
    } finally {
      setGeneratingVoice(false);
    }
  };

  const handleTranscribeBlob = async (blob: Blob) => {
    setTranscribing(true);
    setTranscribeError(null);
    try {
      const audioBase64 = await blobToBase64(blob);
      const mimeType = blob.type || 'audio/wav';
      const res = await transcribeGeminiAudio({ audioBase64, mimeType, mode: 'plain' });
      setTranscriptText(res.transcript);
      engine.toast('Audio transcribed');
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Could not transcribe audio.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleInsertBubble = () => {
    const clean = transcriptText.trim();
    if (!clean) return;
    engine.placeSpeechBubble(
      {
        text: clean,
        style: bubbleStyle,
        tail: 'bottom-left',
        fontSize: 22,
        fillColor: '#ffffff',
        strokeColor: '#1b1f2a',
        textColor: '#1b1f2a',
      },
      { x: Math.round(snap.width * 0.52), y: Math.round(snap.height * 0.26) },
    );
    onClose();
  };

  const handlePlayPreview = () => {
    engine.selectFrame(0);
    engine.play();
    onClose();
  };

  const tabBtn = (id: BridgeTab, fullLabel: string, shortLabel: string) => {
    const active = tab === id;
    return (
      <button
        type="button"
        onClick={() => setTab(id)}
        className={`flex-1 h-8 px-2 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
          active
            ? 'bg-[#e8472f] text-white shadow-sm'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2a2e38]'
        }`}
      >
        <span className="sm:hidden">{shortLabel}</span>
        <span className="hidden sm:inline">{fullLabel}</span>
      </button>
    );
  };

  const scopeHint =
    scope === 'scene'
      ? 'Creates a fresh multi-step animation tailored to your canvas.'
      : scope === 'frame'
        ? `Edits or animates objects on Frame ${snap.frameIndex + 1} without clearing your timeline.`
        : 'Copies a compact follow-up prompt for an existing external AI chat.';

  const sceneStrip = (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 text-[11px]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-600 dark:text-slate-300 min-w-0 flex-1">
        <span className="font-mono-num font-semibold text-slate-900 dark:text-white">{sceneSummary.dims}</span>
        <span className="text-slate-400">·</span>
        <span className="font-mono-num">{sceneSummary.fps} FPS</span>
        <span className="text-slate-400">·</span>
        <span>Frame {sceneSummary.frame}</span>
        <span className="text-slate-400">·</span>
        <span className="truncate max-w-[160px] sm:max-w-[260px]">
          {sceneSummary.layer} ({sceneSummary.objs} obj)
        </span>
      </div>
      <button
        type="button"
        onClick={handleCopySceneOnly}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#22252d] border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:border-[#e8472f] cursor-pointer shrink-0"
      >
        {copiedScene ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
        <span>{copiedScene ? 'Copied' : 'Copy Scene'}</span>
      </button>
    </div>
  );

  return (
    <div
      data-wheel-scope="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-5 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI Studio Bridge"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl lg:max-w-3xl h-[min(780px,92dvh)] sm:h-[min(780px,88vh)] flex flex-col rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-xs"
      >
        {/* Modal Header */}
        <div className="px-3.5 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-[#141519]/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#e8472f]/15 text-[#e8472f] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">AI Studio &amp; Bridge</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                1-click Gemini animation, frame critic &amp; colors, AI character voices, and JSON bridge
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Studio & Bridge"
            className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#2a2e38] text-slate-500 cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Slim Tab Switcher */}
        <div className="px-3.5 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#141519]/40 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
            {tabBtn('animate', '1-Click Animate', 'Animate')}
            {tabBtn('critic', 'Critic & Colors', 'Critic')}
            {tabBtn('voice', 'Voice & Captions', 'Voice')}
            {tabBtn('json', 'JSON & Demos', 'JSON / Demos')}
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div data-wheel-body="true" className="flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto overscroll-contain studio-scroll space-y-3.5">
          {sceneStrip}

          {tab === 'animate' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Describe what you want animated
                </label>
                <textarea
                  value={goal}
                  onChange={(e) => {
                    setGoal(e.target.value);
                    setCopiedPrompt(false);
                    setAnimError(null);
                  }}
                  rows={4}
                  placeholder="Example: Draw a red car on the road and make it drive across the screen in 12 frames…"
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-slate-500">Quick Idea Starters:</span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_GOALS.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        setGoal(q.text);
                        setScope(q.scope);
                        setCopiedPrompt(false);
                        setAnimError(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519]/70">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Target Mode</div>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-200/60 dark:bg-[#22252d]">
                  {[
                    { id: 'scene' as AiPromptScope, label: 'Build Scene' },
                    { id: 'frame' as AiPromptScope, label: `Edit F${snap.frameIndex + 1}` },
                    { id: 'followup' as AiPromptScope, label: 'Follow-up' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setScope(m.id);
                        setCopiedPrompt(false);
                      }}
                      className={`h-7 px-2 rounded-md text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${
                        scope === m.id
                          ? 'bg-white dark:bg-[#1c1e24] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">{scopeHint}</p>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={replaceTimeline}
                  onChange={(e) => setReplaceTimeline(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 accent-[#e8472f] cursor-pointer"
                />
                <span>Replace existing timeline (start fresh on 1 blank frame before running)</span>
              </label>

              {/* Primary 1-click Gemini Action + Manual Copy Fallback */}
              <div className="grid grid-cols-1 sm:flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={generatingAnim || running || !goal.trim()}
                  onClick={() => void handleGeminiDirectAnimate()}
                  className="sm:flex-1 inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 rounded-xl bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-50 text-white font-semibold text-xs shadow-sm cursor-pointer transition"
                >
                  {generatingAnim || running ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{generatingAnim ? 'Gemini is animating…' : 'Generate & Animate'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-semibold text-xs cursor-pointer transition"
                >
                  {copiedPrompt ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPrompt ? 'Copied' : 'Copy Prompt'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJsonSubView('editor');
                    setTab('json');
                  }}
                  className="inline-flex items-center justify-center gap-1 h-10 sm:h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-semibold text-xs cursor-pointer transition"
                >
                  <span>Inspect JSON</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#e8472f]" />
                </button>
              </div>

              {animError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-300">
                  {animError}
                </div>
              )}

              {execResult && (
                <div
                  className={`p-2.5 rounded-xl border space-y-2 ${
                    execResult.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-rose-500/10 border-rose-500/30'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-white">{execResult.message}</div>
                  {execResult.ok && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handlePlayPreview}
                        className="inline-flex items-center gap-1 h-7 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Play Animation</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          engine.undo();
                          setExecResult(null);
                        }}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#22252d] text-[11px] font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3 text-amber-500" />
                        <span>Undo</span>
                      </button>
                    </div>
                  )}
                  {execResult.errors.map((err, i) => (
                    <div key={i} className="text-[11px] text-rose-600 dark:text-rose-300">
                      • {err}
                    </div>
                  ))}
                  {execResult.warnings.map((w, i) => (
                    <div key={i} className="text-[11px] text-amber-600 dark:text-amber-300">
                      • {w}
                    </div>
                  ))}
                </div>
              )}

              {copiedPrompt && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-[11px] text-emerald-800 dark:text-emerald-200 leading-snug">
                    Prompt copied for external AI chats. Copy its JSON reply, then open <strong>JSON / Demos</strong> to run it.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setJsonSubView('editor');
                      setTab('json');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Open JSON Runner →
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'critic' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519]/70 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <Eye className="w-4 h-4 text-[#e8472f]" />
                  <span>AI Frame Critic &amp; Color Helper</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Sends a snapshot of Frame {snap.frameIndex + 1} to Gemini to review silhouette, spacing/timing, and suggest a matching 5-color palette you can apply in 1 click.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={criticFocus}
                    onChange={(e) => setCriticFocus(e.target.value)}
                    placeholder="Optional focus (e.g. Check pose contrast or sunset palette)…"
                    className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs outline-none focus:border-[#e8472f]"
                  />
                  <button
                    type="button"
                    disabled={critiquing}
                    onClick={() => void handleCritiqueFrame()}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-50 text-white font-semibold cursor-pointer shrink-0"
                  >
                    {critiquing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{critiquing ? 'Analyzing…' : `Analyze Frame ${snap.frameIndex + 1}`}</span>
                  </button>
                </div>
              </div>

              {criticError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-300">
                  {criticError}
                </div>
              )}

              {critique && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141519] space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Director Notes</div>
                    <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">{critique.summary}</p>
                    {critique.strengths.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">What Works Well</div>
                        {critique.strengths.map((item, i) => (
                          <div key={i} className="text-[11px] text-slate-700 dark:text-slate-300">
                            • {item}
                          </div>
                        ))}
                      </div>
                    )}
                    {critique.timingTips.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="text-[11px] font-semibold text-[#e8472f]">Timing &amp; Posing Tips</div>
                        {critique.timingTips.map((tip, i) => (
                          <div key={i} className="text-[11px] text-slate-700 dark:text-slate-300">
                            • {tip}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {critique.palette.length > 0 && (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141519] space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <Palette className="w-3.5 h-3.5 text-[#e8472f]" />
                        <span>Suggested Palette (Click to Apply)</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {critique.palette.map((sw, idx) => (
                          <div
                            key={`${sw.hex}-${idx}`}
                            className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-6 h-6 rounded-md border border-black/15 shrink-0"
                                style={{ backgroundColor: sw.hex }}
                              />
                              <div className="min-w-0">
                                <div className="font-mono-num font-semibold text-[11px] text-slate-900 dark:text-white">
                                  {sw.hex}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">{sw.role}</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  engine.setColor(sw.hex);
                                  engine.toast(`Brush color set to ${sw.hex}`);
                                }}
                                className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#e8472f] text-[10px] font-semibold cursor-pointer"
                              >
                                Brush
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  engine.setFillColor(sw.hex);
                                  engine.toast(`Fill color set to ${sw.hex}`);
                                }}
                                className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#e8472f] text-[10px] font-semibold cursor-pointer"
                              >
                                Fill
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {critique.nextPromptIdea && (
                    <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141519] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-[11px] text-slate-700 dark:text-slate-200">
                        <strong className="text-slate-900 dark:text-white">Next step idea: </strong>
                        {critique.nextPromptIdea}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setGoal(critique.nextPromptIdea);
                          setScope('frame');
                          setTab('animate');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                      >
                        Animate This →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'voice' && (
            <div className="space-y-4">
              {/* TTS Section */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519]/70 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                    <Volume2 className="w-4 h-4 text-[#e8472f]" />
                    <span>AI Character Voice Generator (TTS)</span>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={multiSpeaker}
                      onChange={(e) => setMultiSpeaker(e.target.checked)}
                      className="accent-[#e8472f]"
                    />
                    <span>2-Speaker Dialogue</span>
                  </label>
                </div>

                <textarea
                  value={ttsText}
                  onChange={(e) => setTtsText(e.target.value)}
                  rows={3}
                  placeholder={
                    multiSpeaker
                      ? 'Maya: Ready for adventure?\nAlex: Always! Let us roll.'
                      : 'Enter character dialogue or narration…'
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs outline-none focus:border-[#e8472f]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold uppercase text-slate-500">
                      {multiSpeaker ? 'Speaker 1 Voice' : 'Voice'}
                    </span>
                    <select
                      value={ttsVoice}
                      onChange={(e) => setTtsVoice(e.target.value as TtsVoice)}
                      className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs"
                    >
                      {TTS_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {multiSpeaker ? (
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-slate-500">Speaker 2 Voice</span>
                      <select
                        value={secondVoice}
                        onChange={(e) => setSecondVoice(e.target.value as TtsVoice)}
                        className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs"
                      >
                        {TTS_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  <label className={`block space-y-1 ${multiSpeaker ? '' : 'sm:col-span-2'}`}>
                    <span className="text-[10px] font-semibold uppercase text-slate-500">Delivery Style (optional)</span>
                    <input
                      type="text"
                      value={ttsStyle}
                      onChange={(e) => setTtsStyle(e.target.value)}
                      placeholder="e.g. Cheerful, whispering, excited hero"
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs outline-none focus:border-[#e8472f]"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={generatingVoice || !ttsText.trim()}
                  onClick={() => void handleGenerateVoice()}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-50 text-white font-semibold cursor-pointer"
                >
                  {generatingVoice ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                  <span>{generatingVoice ? 'Generating Voice…' : 'Generate Voice Clip'}</span>
                </button>

                {voiceError && (
                  <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-300">
                    {voiceError}
                  </div>
                )}

                {generatedAudio && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 space-y-2">
                    <audio controls src={generatedAudio.url} className="w-full h-8" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => void engine.loadAudioBlob(generatedAudio.blob, generatedAudio.label)}
                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Load as Main Soundtrack
                      </button>
                      <button
                        type="button"
                        onClick={() => void engine.addExtraAudioClip(generatedAudio.blob, generatedAudio.label)}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#e8472f] text-[11px] font-semibold cursor-pointer"
                      >
                        Add as Audio Track
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Audio Transcription -> Speech Bubble */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519]/70 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <MessageSquarePlus className="w-4 h-4 text-[#e8472f]" />
                  <span>Audio Transcription → Speech Bubble</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Upload any voice recording or audio clip to transcribe the dialogue and drop it directly onto Frame {snap.frameIndex + 1} as a speech bubble.
                </p>

                <input
                  ref={transcribeInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleTranscribeBlob(file);
                    e.target.value = '';
                  }}
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={transcribing}
                    onClick={() => transcribeInputRef.current?.click()}
                    className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] hover:border-[#e8472f] text-[11px] font-semibold cursor-pointer"
                  >
                    {transcribing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileAudio className="w-3.5 h-3.5 text-[#e8472f]" />}
                    <span>{transcribing ? 'Transcribing…' : 'Upload Audio to Transcribe'}</span>
                  </button>
                  {generatedAudio && (
                    <button
                      type="button"
                      disabled={transcribing}
                      onClick={() => void handleTranscribeBlob(generatedAudio.blob)}
                      className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] hover:border-[#e8472f] text-[11px] font-semibold cursor-pointer"
                    >
                      <span>Transcribe Generated Clip</span>
                    </button>
                  )}
                </div>

                {transcribeError && (
                  <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-300">
                    {transcribeError}
                  </div>
                )}

                {transcriptText && (
                  <div className="space-y-2 pt-1">
                    <textarea
                      value={transcriptText}
                      onChange={(e) => setTranscriptText(e.target.value)}
                      rows={2}
                      className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs outline-none focus:border-[#e8472f]"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={bubbleStyle}
                        onChange={(e) => setBubbleStyle(e.target.value as SpeechBubbleSpec['style'])}
                        className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs"
                      >
                        <option value="speech">Speech Bubble</option>
                        <option value="thought">Thought Bubble</option>
                        <option value="shout">Shout Burst</option>
                        <option value="caption">Caption Box</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleInsertBubble}
                        className="flex-1 h-8 px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Insert Bubble on Frame {snap.frameIndex + 1}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'json' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setJsonSubView('editor')}
                  className={`h-7 rounded-md text-[11px] font-semibold cursor-pointer transition ${
                    jsonSubView === 'editor'
                      ? 'bg-white dark:bg-[#1c1e24] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  JSON Editor &amp; Runner
                </button>
                <button
                  type="button"
                  onClick={() => setJsonSubView('demos')}
                  className={`h-7 rounded-md text-[11px] font-semibold cursor-pointer transition ${
                    jsonSubView === 'demos'
                      ? 'bg-white dark:bg-[#1c1e24] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Ready Demos ({demos.length})
                </button>
              </div>

              {jsonSubView === 'editor' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Edit or paste AI Command Bridge JSON:
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handlePasteClipboard()}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] text-[11px] font-semibold cursor-pointer"
                      >
                        <ClipboardPaste className="w-3 h-3 text-blue-500" />
                        <span>Paste</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleFormatJson}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] text-[11px] font-semibold cursor-pointer"
                        title="Pretty-print JSON"
                      >
                        <Braces className="w-3 h-3 text-indigo-500" />
                        <span>Format</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setJsonText('');
                          setExecResult(null);
                        }}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-rose-500 text-[11px] font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3 text-rose-500" />
                        <span>Clear</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={jsonText}
                    onChange={(e) => {
                      setJsonText(e.target.value);
                      setExecResult(null);
                    }}
                    rows={8}
                    spellCheck={false}
                    aria-label="AI Command Bridge JSON"
                    placeholder='{ "summary": "...", "commands": [ ... ] }'
                    className="w-full min-h-[160px] sm:min-h-[200px] p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num text-[11px] leading-relaxed text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]"
                  />

                  <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={replaceTimeline}
                      onChange={(e) => setReplaceTimeline(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#e8472f] cursor-pointer"
                    />
                    <span>Replace existing timeline (start fresh on 1 blank frame before running)</span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={running || !liveValidation?.ok}
                      onClick={() => void handleApply(jsonText)}
                      className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 rounded-xl bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-45 text-white font-semibold cursor-pointer transition"
                    >
                      <PlayCircle className="w-4 h-4" />
                      <span>{running ? 'Applying…' : 'Apply to Studio'}</span>
                    </button>

                    {snap.canUndo && (
                      <button
                        type="button"
                        onClick={() => {
                          engine.undo();
                          setExecResult(null);
                        }}
                        title="Revert the last applied AI batch in one step"
                        className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] text-xs font-semibold cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                        <span>Undo Last</span>
                      </button>
                    )}
                  </div>

                  {execResult && (
                    <div
                      className={`p-2.5 rounded-xl border space-y-2 ${
                        execResult.ok
                          ? 'bg-emerald-500/10 border-emerald-500/30'
                          : 'bg-rose-500/10 border-rose-500/30'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">{execResult.message}</div>
                      {execResult.ok && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handlePlayPreview}
                            className="inline-flex items-center gap-1 h-7 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Play Animation</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              engine.undo();
                              setExecResult(null);
                            }}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#22252d] text-[11px] font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3 text-amber-500" />
                            <span>Undo</span>
                          </button>
                        </div>
                      )}
                      {execResult.errors.map((err, i) => (
                        <div key={i} className="text-[11px] text-rose-600 dark:text-rose-300">
                          • {err}
                        </div>
                      ))}
                      {execResult.warnings.map((w, i) => (
                        <div key={i} className="text-[11px] text-amber-600 dark:text-amber-300">
                          • {w}
                        </div>
                      ))}
                    </div>
                  )}

                  {liveValidation && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`text-[11px] font-bold uppercase tracking-wider ${
                            liveValidation.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {liveValidation.ok
                            ? `Ready: ${liveValidation.commands.length} step${liveValidation.commands.length === 1 ? '' : 's'}`
                            : 'Needs Fix'}
                        </span>
                        {liveValidation.summary && (
                          <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-full">
                            {liveValidation.summary}
                          </span>
                        )}
                      </div>

                      {liveValidation.errors.map((err, i) => (
                        <div key={i} className="text-[11px] text-rose-600 dark:text-rose-400">
                          • {err}
                        </div>
                      ))}

                      {liveValidation.warnings.map((w, i) => (
                        <div key={i} className="text-[11px] text-amber-600 dark:text-amber-400">
                          • {w}
                        </div>
                      ))}

                      {liveValidation.previewLines.length > 0 && (
                        <div className="max-h-44 overflow-y-auto overscroll-contain studio-scroll space-y-0.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                          {liveValidation.previewLines.map((line, i) => (
                            <div key={i} className="text-[11px] font-mono-num text-slate-700 dark:text-slate-300">
                              {line}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="text-[11px] text-slate-500 leading-snug">
                    Run any example immediately (scaled automatically to your {snap.width}×{snap.height} canvas), or inspect its commands.
                  </div>
                  {demos.map((demo) => (
                    <div
                      key={demo.name}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141519] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#e8472f] shrink-0" />
                          <span className="font-semibold text-slate-900 dark:text-white">{demo.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                            {demo.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-snug">{demo.bundle.summary}</p>
                      </div>
                      <div className="grid grid-cols-2 sm:flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const formatted = JSON.stringify(demo.bundle, null, 2);
                            setJsonText(formatted);
                            setExecResult(null);
                            setJsonSubView('editor');
                          }}
                          className="h-8 sm:h-7 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] hover:border-[#e8472f] text-[11px] font-semibold cursor-pointer"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          disabled={running}
                          onClick={() => {
                            const formatted = JSON.stringify(demo.bundle, null, 2);
                            setJsonText(formatted);
                            setJsonSubView('editor');
                            void handleApply(formatted);
                          }}
                          className="inline-flex items-center justify-center gap-1 h-8 sm:h-7 px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Bot className="w-3 h-3" />
                          <span>Run Demo</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
