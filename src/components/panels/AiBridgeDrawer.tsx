import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Braces,
  Check,
  ClipboardPaste,
  Copy,
  Play,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { EngineSnapshot } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import {
  type AiPromptScope,
  buildAiBridgePrompt,
  getAiBridgeDemos,
  parseAndValidateAiBundle,
  snapshotSceneForAi,
  tolerantParseAiBundle,
} from '../../engine/aiBridge';

interface AiBridgeDrawerProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

type BridgeTab = 'prompt' | 'run' | 'demos';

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

export const AiBridgeDrawer: React.FC<AiBridgeDrawerProps> = ({ engine, snap, onClose }) => {
  const [tab, setTab] = useState<BridgeTab>('prompt');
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
  const [replaceTimeline, setReplaceTimeline] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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
      engine.toast('Prompt copied — paste into Claude, ChatGPT, DeepSeek, or Gemini');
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
        className={`flex-1 h-8 px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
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
      ? 'Includes the full command guide and current scene snapshot (best for a new AI chat).'
      : scope === 'frame'
        ? `Asks the AI to modify or animate objects on Frame ${snap.frameIndex + 1} without clearing your timeline.`
        : 'Sends only your updated canvas state (best when continuing the same AI chat thread).';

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
        aria-label="AI Bridge"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl lg:max-w-3xl h-[min(760px,92dvh)] sm:h-[min(760px,86vh)] flex flex-col rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-xs"
      >
        {/* Modal Header */}
        <div className="px-3.5 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-[#141519]/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#e8472f]/15 text-[#e8472f] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">AI Bridge</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Use ChatGPT, Claude, DeepSeek, or Gemini to build &amp; animate on your canvas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Bridge"
            className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#2a2e38] text-slate-500 cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Slim Tab Switcher */}
        <div className="px-3.5 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#141519]/40 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
            {tabBtn('prompt', '1. Ask Any AI', '1. Ask AI')}
            {tabBtn('run', '2. Paste & Run', '2. Paste & Run')}
            {tabBtn('demos', 'Ready Demos', 'Demos')}
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div data-wheel-body="true" className="flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto overscroll-contain studio-scroll space-y-3.5">
          {sceneStrip}

          {tab === 'prompt' && (
            <div className="space-y-3">
          {/* Quick visual 1-2-3 steps */}
          <div className="grid grid-cols-3 gap-1.5 text-[10px] sm:text-[11px]">
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
              <div className="font-bold text-[#e8472f]">Step 1</div>
              <div className="text-slate-600 dark:text-slate-300 leading-tight">Describe your idea</div>
            </div>
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
              <div className="font-bold text-[#e8472f]">Step 2</div>
              <div className="text-slate-600 dark:text-slate-300 leading-tight">Copy &amp; ask any AI</div>
            </div>
            <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
              <div className="font-bold text-[#e8472f]">Step 3</div>
              <div className="text-slate-600 dark:text-slate-300 leading-tight">Paste reply in Run</div>
            </div>
          </div>

          {/* Goal Input */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              What do you want the AI to create or edit?
            </label>
            <textarea
              value={goal}
              onChange={(e) => {
                setGoal(e.target.value);
                setCopiedPrompt(false);
              }}
              rows={4}
              placeholder="Example: Draw a red car on the road and make it drive across the screen in 12 frames…"
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]"
            />
          </div>

          {/* Quick Starters */}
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
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scope selector */}
          <div className="space-y-1.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519]/70">
            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">Prompt Mode</div>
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

          {/* Primary Actions */}
          <div className="grid grid-cols-1 sm:flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="sm:flex-1 inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 rounded-xl bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold text-xs shadow-sm cursor-pointer transition"
            >
              {copiedPrompt ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedPrompt ? 'Prompt Copied!' : 'Copy Full AI Prompt'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('run')}
              className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-semibold text-xs cursor-pointer transition"
            >
              <span>Paste Reply</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#e8472f]" />
            </button>
          </div>

          {copiedPrompt && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-[11px] text-emerald-800 dark:text-emerald-200 leading-snug">
                Copied! Paste this into ChatGPT, Claude, DeepSeek, or Gemini, copy its reply, then switch to <strong>Paste &amp; Run</strong>.
              </span>
              <button
                type="button"
                onClick={() => setTab('run')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                Open Paste &amp; Run →
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'run' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500">
              Paste the AI reply (extra text &amp; fences are cleaned automatically):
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
            rows={9}
            spellCheck={false}
            aria-label="AI Command Bridge JSON"
            placeholder='{ "summary": "...", "commands": [ ... ] }'
            className="w-full min-h-[160px] sm:min-h-[210px] p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num text-[11px] leading-relaxed text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]"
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
      )}

      {tab === 'demos' && (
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
                    setTab('run');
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
                    setTab('run');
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
      </div>
    </div>
  );
};
