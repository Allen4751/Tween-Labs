import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, PlayCircle, Plus, Sparkles } from 'lucide-react';
import type { CharacterLook, EngineSnapshot } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import {
  CHAR_DEF,
  SCRIPT_EXAMPLE,
  SCRIPT_PRESETS,
  SCRIPT_SPEC,
  compileScript,
  tolerantParseScript,
} from '../../engine/character';
import {
  buildAiBridgePrompt,
  getAiBridgeDemos,
  parseAndValidateAiBundle,
  tolerantParseAiBundle,
} from '../../engine/aiBridge';
import { generateGeminiScript } from '../../utils/aiClient';
import { DrawerFrame } from './DrawerFrame';

interface ScriptStudioDrawerProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

const CLASSIC_SNIPPETS: { label: string; action: Record<string, unknown> }[] = [
  { label: '+ Enter', action: { do: 'enter', to: 'table' } },
  { label: '+ Walk', action: { do: 'walk', to: 'chair' } },
  { label: '+ Say', action: { do: 'say', text: 'Hello there!', emotion: 'happy', gesture: 'hands' } },
  { label: '+ Turn Front', action: { do: 'turn', to: 'front' } },
  { label: '+ Radio On', action: { do: 'radio', state: 'on' } },
  { label: '+ Pick Book', action: { do: 'pickbook' } },
  { label: '+ Read', action: { do: 'read', sec: 4, pages: 2 } },
  { label: '+ Emote !', action: { do: 'emote', kind: 'exclaim', sec: 1 } },
  { label: '+ Exit', action: { do: 'exit' } },
];

const STORYBOARD_SNIPPETS: { label: string; cmd: Record<string, unknown> }[] = [
  { label: '+ Shape', cmd: { op: 'draw_shape', frame: 1, shape: 'ellipse', x: 480, y: 270, w: 90, h: 90, fill: true, fillColor: '#e8472f', color: '#1b1f2a', strokeWidth: 4, name: 'Prop1' } },
  { label: '+ Title', cmd: { op: 'add_text', frame: 1, text: 'SCENE 1', x: 480, y: 110, fontSize: 44, bold: true, color: '#ffffff', outlineColor: '#1b1f2a', outlineWidth: 4, name: 'Title' } },
  { label: '+ Bubble', cmd: { op: 'add_bubble', frame: 1, text: 'Whoa!', style: 'speech', tail: 'bottom-left', x: 540, y: 160, fontSize: 20, name: 'Bubble1' } },
  { label: '+ Tween', cmd: { op: 'tween_object', frame: 1, target: 'Prop1', frames: 12, to: { dx: 240, dy: -80 }, ease: 'inout' } },
  { label: '+ Walk', cmd: { op: 'walk_character', frame: 1, preset: 'Maya', x1: 180, x2: 760, y: 460, scale: 0.9, frames: 16 } },
  { label: '+ SFX', cmd: { op: 'add_sfx', frame: 1, sfxId: 'pop' } },
];

function isStoryboardPayload(obj: unknown): boolean {
  if (Array.isArray(obj)) return true;
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  return Array.isArray(rec.commands) || Array.isArray(rec.steps);
}

export const ScriptStudioDrawer: React.FC<ScriptStudioDrawerProps> = ({ engine, snap, onClose }) => {
  const storyboardDemos = useMemo(() => getAiBridgeDemos(snap.width, snap.height), [snap.width, snap.height]);

  const [jsonText, setJsonText] = useState<string>(() => {
    try {
      return localStorage.getItem('tw-script') || JSON.stringify(getAiBridgeDemos(960, 540)[3].bundle, null, 2);
    } catch {
      return JSON.stringify(SCRIPT_EXAMPLE, null, 2);
    }
  });
  const [storyIdea, setStoryIdea] = useState('');
  const [writingScript, setWritingScript] = useState(false);
  const [hold, setHold] = useState(2);
  const [replaceAll, setReplaceAll] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [dialogue, setDialogue] = useState<{ text: string; start: number; end: number }[]>([]);
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('tw-script', jsonText);
    } catch {
      // ignore
    }
  }, [jsonText]);

  const isStoryboardMode = useMemo(() => {
    try {
      return isStoryboardPayload(tolerantParseAiBundle(jsonText));
    } catch {
      return /"commands"\s*:|"steps"\s*:/.test(jsonText);
    }
  }, [jsonText]);

  const currentLook = (): CharacterLook => {
    try {
      const s = localStorage.getItem('tw-char');
      return s ? Object.assign({}, CHAR_DEF, JSON.parse(s)) : Object.assign({}, CHAR_DEF);
    } catch {
      return Object.assign({}, CHAR_DEF);
    }
  };

  const handleCheck = (textOverride?: string) => {
    const src = textOverride ?? jsonText;
    try {
      const raw = tolerantParseAiBundle(src);
      if (isStoryboardPayload(raw)) {
        const check = parseAndValidateAiBundle(src);
        setWarnings([...check.errors, ...check.warnings]);
        setDialogue([]);
        if (check.ok) {
          setStatusMsg(`Valid storyboard: ${check.commands.length} steps${check.summary ? ` · ${check.summary}` : ''}`);
        } else {
          setStatusMsg('Storyboard JSON error');
        }
        return;
      }

      const parsed = tolerantParseScript(src);
      const res = compileScript(parsed, currentLook(), { hold });
      setWarnings(res.warn);
      setDialogue(res.dialogue);
      setStatusMsg(`Valid: ${res.shots.length} drawn steps (${res.frames} ticks · ${res.secs.toFixed(1)}s at ${res.fps} FPS)`);
    } catch (e) {
      setWarnings([(e as Error).message]);
      setStatusMsg('Script JSON error');
    }
  };

  const handleWriteWithAi = async () => {
    if (!storyIdea.trim()) return;
    setWritingScript(true);
    setWarnings([]);
    try {
      const commandPrompt = buildAiBridgePrompt(storyIdea, engine, 'scene');
      const res = await generateGeminiScript(storyIdea, SCRIPT_SPEC, snap.fps || 12, {
        width: snap.width,
        height: snap.height,
        commandPrompt,
      });
      const formatted = JSON.stringify(res.script, null, 2);
      setJsonText(formatted);
      handleCheck(formatted);
      engine.toast('AI wrote your storyboard script — click Build Animation to render!');
    } catch (e) {
      setWarnings([(e as Error).message]);
      setStatusMsg('Could not generate script');
    } finally {
      setWritingScript(false);
    }
  };

  const handleBuild = async () => {
    setBuilding(true);
    try {
      const raw = tolerantParseAiBundle(jsonText);
      if (isStoryboardPayload(raw)) {
        const check = parseAndValidateAiBundle(jsonText);
        if (!check.ok) {
          setWarnings([...check.errors, ...check.warnings]);
          setStatusMsg('Fix storyboard JSON issues before building');
          return;
        }
        const res = await engine.executeAiBundle(jsonText, { resetTimeline: replaceAll });
        setWarnings([...res.errors, ...res.warnings]);
        setDialogue([]);
        if (res.ok) {
          setStatusMsg(`Built ${res.framesCount} frames from ${res.appliedCount} storyboard steps`);
          engine.toast(`Storyboard built (${res.framesCount} frames)`);
        } else {
          setStatusMsg('Could not build storyboard');
        }
        return;
      }

      const parsed = tolerantParseScript(jsonText);
      const res = await engine.buildFromScript(parsed, currentLook(), hold, replaceAll);
      setWarnings(res.warn);
      setDialogue(res.dialogue);
      if (res.cancelled) {
        setStatusMsg('Scene build cancelled');
      } else {
        setStatusMsg(`Built ${res.shots.length} frames (${res.secs.toFixed(1)}s)`);
        engine.toast(`Script animation built (${res.shots.length} frames)`);
      }
    } catch (e) {
      setWarnings([(e as Error).message]);
      setStatusMsg('Could not build script');
    } finally {
      setBuilding(false);
    }
  };

  const insertClassicSnippet = (action: Record<string, unknown>) => {
    try {
      const parsed = tolerantParseScript(jsonText);
      if (!Array.isArray(parsed.actions)) parsed.actions = [];
      parsed.actions.push(action as unknown as NonNullable<typeof parsed.actions>[number]);
      setJsonText(JSON.stringify(parsed, null, 2));
    } catch {
      setStatusMsg('Fix JSON syntax before inserting an action');
    }
  };

  const insertStoryboardSnippet = (cmd: Record<string, unknown>) => {
    try {
      const parsed = tolerantParseAiBundle(jsonText);
      if (Array.isArray(parsed)) {
        parsed.push(cmd);
        setJsonText(JSON.stringify(parsed, null, 2));
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (!Array.isArray(obj.commands)) obj.commands = [];
        (obj.commands as unknown[]).push(cmd);
        setJsonText(JSON.stringify(obj, null, 2));
      }
    } catch {
      setStatusMsg('Fix JSON syntax before inserting a step');
    }
  };

  return (
    <DrawerFrame
      title="Script-to-Animation Studio"
      subtitle="Describe any story in plain English or customize storyboard JSON"
      onClose={onClose}
      widthClass="sm:w-[520px]"
      mobileSheet
    >
      {/* Plain-English AI Script Writer */}
      <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519]/70 space-y-2">
        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          Plain-English Story Writer (Gemini)
        </div>
        <div className="flex flex-col sm:flex-row gap-1.5">
          <input
            type="text"
            value={storyIdea}
            onChange={(e) => setStoryIdea(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !writingScript && storyIdea.trim()) {
                void handleWriteWithAi();
              }
            }}
            placeholder="e.g. A red rocket blasts off into starry space past a glowing moon"
            className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs outline-none focus:border-[#e8472f]"
          />
          <button
            type="button"
            disabled={writingScript || !storyIdea.trim()}
            onClick={() => void handleWriteWithAi()}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-45 text-white text-[11px] font-semibold cursor-pointer shrink-0"
          >
            {writingScript ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{writingScript ? 'Writing…' : 'Write Script'}</span>
          </button>
        </div>
      </div>

      {/* Story Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-500">Presets:</span>
        {storyboardDemos.slice(0, 4).map((demo) => (
          <button
            key={demo.name}
            type="button"
            onClick={() => {
              const formatted = JSON.stringify(demo.bundle, null, 2);
              setJsonText(formatted);
              setWarnings([]);
              setDialogue([]);
              setStatusMsg(`Loaded "${demo.name}" storyboard`);
            }}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] font-medium cursor-pointer"
          >
            {demo.name}
          </button>
        ))}
        {SCRIPT_PRESETS.slice(0, 2).map((pr) => (
          <button
            key={pr.name}
            type="button"
            onClick={() => {
              const formatted = JSON.stringify(pr.script, null, 2);
              setJsonText(formatted);
              setWarnings([]);
              setDialogue([]);
              setStatusMsg(`Loaded "${pr.name}" shot script`);
            }}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] font-medium cursor-pointer"
          >
            {pr.name}
          </button>
        ))}
      </div>

      {/* Quick Step Inserter */}
      <div className="flex flex-wrap gap-1">
        {isStoryboardMode
          ? STORYBOARD_SNIPPETS.map((sn) => (
              <button
                key={sn.label}
                type="button"
                onClick={() => insertStoryboardSnippet(sn.cmd)}
                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/25 hover:bg-blue-500/20 text-[11px] font-medium cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>{sn.label.replace(/^\+\s*/, '')}</span>
              </button>
            ))
          : CLASSIC_SNIPPETS.map((sn) => (
              <button
                key={sn.label}
                type="button"
                onClick={() => insertClassicSnippet(sn.action)}
                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/25 hover:bg-blue-500/20 text-[11px] font-medium cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>{sn.label.replace(/^\+\s*/, '')}</span>
              </button>
            ))}
      </div>

      {/* Shot List / Storyboard JSON */}
      <textarea
        value={jsonText}
        onChange={(e) => setJsonText(e.target.value)}
        rows={10}
        spellCheck={false}
        aria-label="Animation storyboard or shot script JSON"
        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num text-[11px] leading-relaxed text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]"
      />

      {/* Options & Actions */}
      <div className="flex flex-wrap items-center gap-2">
        {!isStoryboardMode && (
          <label className="flex items-center gap-1.5">
            <span className="text-slate-500">Step Hold</span>
            <input
              type="number"
              min={1}
              max={6}
              value={hold}
              onChange={(e) => setHold(Math.max(1, Number(e.target.value)))}
              className="w-12 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num text-center"
            />
          </label>
        )}
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={replaceAll} onChange={(e) => setReplaceAll(e.target.checked)} className="accent-[#e8472f]" />
          <span>Replace timeline</span>
        </label>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => handleCheck()}
          className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-semibold cursor-pointer"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          <span>Validate</span>
        </button>
        <button
          type="button"
          disabled={building}
          onClick={() => void handleBuild()}
          className="inline-flex items-center gap-1 h-8 px-3.5 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-50 text-white font-semibold cursor-pointer"
        >
          <PlayCircle className="w-3.5 h-3.5" />
          <span>{building ? 'Building…' : 'Build Animation'}</span>
        </button>
      </div>

      {(statusMsg || warnings.length > 0) && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1">
          {statusMsg && <div className="font-semibold text-slate-900 dark:text-white">{statusMsg}</div>}
          {warnings.map((w, i) => (
            <div key={i} className="text-[11px] text-amber-600 dark:text-amber-400">
              • {w}
            </div>
          ))}
        </div>
      )}

      {dialogue.length > 0 && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Dialogue Timing Sheet</div>
          {dialogue.map((d, i) => (
            <div key={i} className="flex justify-between gap-2 text-[11px]">
              <span className="text-slate-800 dark:text-slate-200">“{d.text}”</span>
              <span className="font-mono-num text-slate-500 shrink-0">
                {(d.start / snap.fps).toFixed(1)}s – {(d.end / snap.fps).toFixed(1)}s
              </span>
            </div>
          ))}
        </div>
      )}
    </DrawerFrame>
  );
};
