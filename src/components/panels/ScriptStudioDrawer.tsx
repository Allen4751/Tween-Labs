import React, { useEffect, useState } from 'react';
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
import { generateGeminiScript } from '../../utils/aiClient';
import { DrawerFrame } from './DrawerFrame';

interface ScriptStudioDrawerProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

const SNIPPETS: { label: string; action: Record<string, unknown> }[] = [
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

export const ScriptStudioDrawer: React.FC<ScriptStudioDrawerProps> = ({ engine, snap, onClose }) => {
  const [jsonText, setJsonText] = useState<string>(() => {
    try {
      return localStorage.getItem('tw-script') || JSON.stringify(SCRIPT_EXAMPLE, null, 2);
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

  const currentLook = (): CharacterLook => {
    try {
      const s = localStorage.getItem('tw-char');
      return s ? Object.assign({}, CHAR_DEF, JSON.parse(s)) : Object.assign({}, CHAR_DEF);
    } catch {
      return Object.assign({}, CHAR_DEF);
    }
  };

  const handleCheck = (textOverride?: string) => {
    try {
      const parsed = tolerantParseScript(textOverride ?? jsonText);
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
      const res = await generateGeminiScript(storyIdea, SCRIPT_SPEC, snap.fps || 12);
      const formatted = JSON.stringify(res.script, null, 2);
      setJsonText(formatted);
      handleCheck(formatted);
      engine.toast('AI wrote your shot script — click Build Animation to render!');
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

  const insertSnippet = (action: Record<string, unknown>) => {
    try {
      const parsed = tolerantParseScript(jsonText);
      if (!Array.isArray(parsed.actions)) parsed.actions = [];
      parsed.actions.push(action as unknown as NonNullable<typeof parsed.actions>[number]);
      setJsonText(JSON.stringify(parsed, null, 2));
    } catch {
      setStatusMsg('Fix JSON syntax before inserting an action');
    }
  };

  return (
    <DrawerFrame
      title="Script-to-Animation Studio"
      subtitle="Describe a story in plain English or edit shot JSON directly"
      onClose={onClose}
      widthClass="sm:w-[520px]"
      mobileSheet
    >
      {/* Plain-English AI Script Writer */}
      <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519]/70 space-y-2">
        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          Plain-English Scene Writer (Gemini)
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
            placeholder="e.g. Maya enters, turns on the radio, waves happy, and jumps!"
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
        {SCRIPT_PRESETS.map((pr) => (
          <button
            key={pr.name}
            type="button"
            onClick={() => {
              setJsonText(JSON.stringify(pr.script, null, 2));
              setStatusMsg(`Loaded "${pr.name}"`);
            }}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] font-medium cursor-pointer"
          >
            {pr.name}
          </button>
        ))}
      </div>

      {/* Quick Action Inserter */}
      <div className="flex flex-wrap gap-1">
        {SNIPPETS.map((sn) => (
          <button
            key={sn.label}
            type="button"
            onClick={() => insertSnippet(sn.action)}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/25 hover:bg-blue-500/20 text-[11px] font-medium cursor-pointer"
          >
            <Plus className="w-2.5 h-2.5" />
            <span>{sn.label.replace(/^\+\s*/, '')}</span>
          </button>
        ))}
      </div>

      {/* Shot List JSON */}
      <textarea
        value={jsonText}
        onChange={(e) => setJsonText(e.target.value)}
        rows={10}
        spellCheck={false}
        aria-label="Animation shot script JSON"
        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num text-[11px] leading-relaxed text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]"
      />

      {/* Options & Actions */}
      <div className="flex flex-wrap items-center gap-2">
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
