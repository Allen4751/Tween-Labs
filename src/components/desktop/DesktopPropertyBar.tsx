import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Layers,
  Lock,
  LockOpen,
  Maximize2,
  Plus,
  RotateCcw,
  RotateCw,
  Sun,
  Trash2,
  Ungroup,
} from 'lucide-react';
import type { BrushId, EngineSnapshot, PaperBgMode } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { ShadowPanel } from '../ShadowPanel';
import { ViewportPopover } from '../ViewportPopover';

interface DesktopPropertyBarProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onOpenCanvasSize: () => void;
}

const BRUSHES: { id: BrushId; label: string }[] = [
  { id: 'round', label: 'Round' },
  { id: 'pencil', label: 'Pencil' },
  { id: 'marker', label: 'Marker' },
  { id: 'highlighter', label: 'Highlighter' },
  { id: 'soft', label: 'Soft' },
  { id: 'chalk', label: 'Chalk' },
  { id: 'chisel', label: 'Chisel' },
  { id: 'calli', label: 'Calligraphy' },
];

const TOOL_LABELS: Record<string, string> = {
  sel: 'Select',
  pen: 'Pen / Brush',
  eraser: 'Eraser',
  curve: 'Bezier Pen',
  bspline: 'B-Spline',
  line: 'Line',
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  text: 'Text',
  bubble: 'Speech Bubble',
  fill: 'Paint Bucket',
  pick: 'Eyedropper',
  lasso: 'Lasso',
  marq: 'Marquee',
  hand: 'Pan Hand',
};

const BG_OPTIONS: { id: PaperBgMode; label: string }[] = [
  { id: 'white', label: 'White' },
  { id: 'cream', label: 'Cream' },
  { id: 'slate', label: 'Dark Slate' },
  { id: 'checker', label: 'Transparent' },
];

const NumField: React.FC<{
  label: string;
  value: number;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  width?: string;
  onCommit: (val: number) => void;
}> = ({ label, value, unit, min, max, step = 1, width = 'w-[54px]', onCommit }) => {
  const [draft, setDraft] = useState(String(Math.round(value * 10) / 10));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(Math.round(value * 10) / 10));
  }, [value, focused]);

  const commit = () => {
    const parsed = parseFloat(draft);
    if (Number.isFinite(parsed)) {
      let v = parsed;
      if (min !== undefined) v = Math.max(min, v);
      if (max !== undefined) v = Math.min(max, v);
      onCommit(v);
      setDraft(String(Math.round(v * 10) / 10));
    } else {
      setDraft(String(Math.round(value * 10) / 10));
    }
  };

  return (
    <label className="inline-flex items-center gap-1 text-[10.5px] text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
      <span className="font-semibold">{label}</span>
      <input
        type="number"
        value={draft}
        min={min}
        max={max}
        step={step}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit();
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            setDraft(String(Math.round(value * 10) / 10));
            (e.target as HTMLInputElement).blur();
          }
        }}
        className={`${width} h-[22px] px-1 rounded-sm bg-white dark:bg-[#141519] border border-slate-300 dark:border-white/15 text-[11px] font-mono-num text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]`}
      />
      {unit && <span className="text-[10px] opacity-70">{unit}</span>}
    </label>
  );
};

export const DesktopPropertyBar: React.FC<DesktopPropertyBarProps> = ({
  engine,
  snap,
  onOpenCanvasSize,
}) => {
  const [shadowOpen, setShadowOpen] = useState(false);
  const shadowBtnRef = useRef<HTMLButtonElement>(null);
  const shadowPopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shadowOpen) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (shadowBtnRef.current?.contains(t) || shadowPopRef.current?.contains(t)) return;
      setShadowOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShadowOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [shadowOpen]);

  const iconBtn =
    'w-[24px] h-[22px] inline-flex items-center justify-center rounded-sm text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer shrink-0 transition-colors';
  const sep = <div className="w-px h-4 mx-1 bg-slate-300 dark:bg-white/15 shrink-0" />;

  const sel = snap.selection;
  const isShapeTool = ['rect', 'ellipse', 'line', 'curve', 'bspline'].includes(snap.tool);
  const isDrawTool = ['pen', 'eraser', 'fill'].includes(snap.tool) || isShapeTool;
  const activeLayer = snap.layers[snap.layerIndex];

  return (
    <div
      role="toolbar"
      aria-label="Property bar"
      className="h-[34px] px-2 flex items-center gap-1.5 bg-slate-100/95 dark:bg-[#1a1c22] border-b border-slate-300 dark:border-white/10 overflow-x-auto no-scrollbar select-none shrink-0 z-10 text-[11px]"
    >
      {/* Mode 1: Object Selected */}
      {snap.hasSelection && sel ? (
        <>
          <input
            type="text"
            value={sel.objectName}
            onChange={(e) => engine.setSelectionName(e.target.value)}
            aria-label="Selected object name"
            className="w-[100px] h-[22px] px-1.5 rounded-sm bg-white dark:bg-[#141519] border border-slate-300 dark:border-white/15 text-[11px] font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f] shrink-0"
          />

          {sep}

          <NumField label="X" value={sel.x} onCommit={(v) => engine.setSelectionBox({ x: v })} />
          <NumField label="Y" value={sel.y} onCommit={(v) => engine.setSelectionBox({ y: v })} />
          <NumField label="W" value={sel.w} min={2} onCommit={(v) => engine.setSelectionBox({ w: v })} />
          <NumField label="H" value={sel.h} min={2} onCommit={(v) => engine.setSelectionBox({ h: v })} />
          <NumField label="∠" value={sel.rotDeg} unit="°" width="w-[46px]" onCommit={(v) => engine.setSelectionBox({ rotDeg: v })} />
          <NumField label="α" value={sel.alphaPct} unit="%" min={0} max={100} width="w-[44px]" onCommit={(v) => engine.setSelectionOpacity(v)} />

          {sep}

          <button type="button" onClick={() => engine.rotateSelectionBy(-90)} title="Rotate −90°" className={iconBtn}>
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => engine.rotateSelectionBy(90)} title="Rotate +90°" className={iconBtn}>
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => engine.flipSelection('h')} title="Flip horizontally" className={iconBtn}>
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => engine.flipSelection('v')} title="Flip vertically" className={iconBtn}>
            <FlipVertical2 className="w-3.5 h-3.5" />
          </button>

          {sep}

          <button type="button" onClick={() => engine.reorderSelection('forward')} title="Bring forward" className={iconBtn}>
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => engine.reorderSelection('backward')} title="Send backward" className={iconBtn}>
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          {sel.isTempGroup && (
            <button type="button" onClick={() => engine.groupSelection()} title="Group selected objects" className={iconBtn}>
              <Group className="w-3.5 h-3.5" />
            </button>
          )}
          {sel.isGroup && (
            <button type="button" onClick={() => engine.ungroupSelection()} title="Ungroup" className={iconBtn}>
              <Ungroup className="w-3.5 h-3.5" />
            </button>
          )}

          {sep}

          <button
            ref={shadowBtnRef}
            type="button"
            onClick={() => setShadowOpen((v) => !v)}
            title="Object Shadow (Drop / Cast)"
            className={`h-[22px] px-2 inline-flex items-center gap-1 rounded-sm font-medium cursor-pointer shrink-0 transition-colors ${
              sel.shadow?.enabled
                ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-inset ring-[#e8472f]/40'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
            }`}
          >
            <Sun className="w-3 h-3" />
            <span>Shadow</span>
          </button>

          <button
            type="button"
            onClick={() => engine.setSelectionLocked(!sel.locked)}
            title={sel.locked ? 'Unlock selected object' : 'Lock selected object'}
            className={`h-[22px] px-1.5 inline-flex items-center gap-1 rounded-sm font-medium cursor-pointer shrink-0 transition-colors ${
              sel.locked
                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 ring-1 ring-inset ring-amber-500/40'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
            }`}
          >
            {sel.locked ? <Lock className="w-3 h-3" /> : <LockOpen className="w-3 h-3" />}
            <span>{sel.locked ? 'Locked' : 'Lock'}</span>
          </button>

          <button type="button" onClick={() => engine.deleteSelection()} title="Delete object (Del)" className={`${iconBtn} text-rose-600 dark:text-rose-400`}>
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => engine.commitFloat()}
            title="Commit selection (Enter)"
            className="h-[22px] px-2 inline-flex items-center gap-1 rounded-sm bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer shrink-0"
          >
            <Check className="w-3 h-3" />
            <span>Done</span>
          </button>

          {shadowOpen && (
            <ViewportPopover
              anchorRef={shadowBtnRef}
              innerRef={shadowPopRef}
              placement="bottom"
              align="start"
              gap={4}
              widthPx={268}
              className="rounded-lg bg-white dark:bg-[#1c1e24] border border-slate-300 dark:border-white/15 shadow-2xl p-2.5"
            >
              <ShadowPanel
                engine={engine}
                shadow={sel.shadow}
                hasShadowClipboard={snap.hasShadowClipboard}
                compact
              />
            </ViewportPopover>
          )}
        </>
      ) : isDrawTool ? (
        /* Mode 2: Active Drawing / Shape / Fill / Eraser Tool */
        <>
          <span className="px-1.5 py-0.5 rounded-sm bg-slate-200/80 dark:bg-white/10 font-semibold text-slate-800 dark:text-slate-100 shrink-0 whitespace-nowrap">
            {TOOL_LABELS[snap.tool] || snap.tool}
          </span>

          {sep}

          {snap.tool === 'pen' && (
            <label className="inline-flex items-center gap-1 text-[10.5px] text-slate-600 dark:text-slate-400 shrink-0">
              <span className="font-semibold">Brush</span>
              <select
                value={snap.brush}
                onChange={(e) => engine.setToolProp({ brush: e.target.value as BrushId })}
                className="h-[22px] px-1.5 rounded-sm bg-white dark:bg-[#141519] border border-slate-300 dark:border-white/15 text-[11px] text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]"
              >
                {BRUSHES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {snap.tool !== 'fill' && (
            <>
              <NumField
                label="Size"
                value={snap.size}
                unit="px"
                min={1}
                max={200}
                width="w-[46px]"
                onCommit={(v) => engine.setToolProp({ size: v })}
              />
              <NumField
                label="Opacity"
                value={snap.alphaPct}
                unit="%"
                min={1}
                max={100}
                width="w-[46px]"
                onCommit={(v) => engine.setToolProp({ alphaPct: v })}
              />
            </>
          )}

          {snap.tool === 'pen' && (
            <>
              <NumField
                label="Smooth"
                value={snap.smooth}
                unit="%"
                min={0}
                max={100}
                width="w-[44px]"
                onCommit={(v) => engine.setToolProp({ smooth: v })}
              />
              <button
                type="button"
                onClick={() => engine.setToolProp({ press: !snap.pressureOn })}
                className={`h-[22px] px-2 rounded-sm font-medium cursor-pointer shrink-0 transition-colors ${
                  snap.pressureOn
                    ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-inset ring-[#e8472f]/40'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                Pressure
              </button>
            </>
          )}

          {isShapeTool && (
            <>
              {sep}
              <button
                type="button"
                onClick={() => engine.setFillShape(!snap.fillShape)}
                className={`h-[22px] px-2 inline-flex items-center gap-1.5 rounded-sm font-medium cursor-pointer shrink-0 ${
                  snap.fillShape
                    ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-inset ring-[#e8472f]/40'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <span
                  className="w-3 h-3 border border-slate-500/60 shrink-0"
                  style={{ backgroundColor: snap.fillShape ? snap.fillColor : 'transparent' }}
                />
                <span>Fill</span>
              </button>
              <button
                type="button"
                onClick={() => engine.applyNoFill()}
                title="Set transparent / No Fill"
                className="h-[22px] px-1.5 inline-flex items-center gap-1 rounded-sm text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <span className="w-3 h-3 relative border border-slate-400 bg-white shrink-0">
                  <span className="absolute inset-0 block bg-[linear-gradient(to_top_right,transparent_44%,#dc2626_45%,#dc2626_55%,transparent_56%)]" />
                </span>
                <span>None</span>
              </button>
              <button
                type="button"
                onClick={() => engine.setOutlineShape(!snap.outlineShape)}
                className={`h-[22px] px-2 inline-flex items-center gap-1.5 rounded-sm font-medium cursor-pointer shrink-0 ${
                  snap.outlineShape
                    ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-inset ring-[#e8472f]/40'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <span
                  className="w-3 h-3 border-2 shrink-0"
                  style={{ borderColor: snap.color }}
                />
                <span>Outline</span>
              </button>
            </>
          )}

          {snap.tool === 'fill' && (
            <>
              <NumField
                label="Tolerance"
                value={snap.fillTol}
                min={0}
                max={255}
                width="w-[46px]"
                onCommit={(v) => engine.setFillOptions({ tolerance: v })}
              />
              <NumField
                label="Gap Close"
                value={snap.fillGapClose}
                unit="px"
                min={0}
                max={12}
                width="w-[42px]"
                onCommit={(v) => engine.setFillOptions({ gapClose: v })}
              />
            </>
          )}
        </>
      ) : (
        /* Mode 3: Document Properties */
        <>
          <button
            type="button"
            onClick={onOpenCanvasSize}
            title="Edit canvas size, presets & background"
            className="h-[22px] px-2 inline-flex items-center gap-1.5 rounded-sm bg-white dark:bg-[#141519] border border-slate-300 dark:border-white/15 font-mono-num font-semibold text-slate-800 dark:text-slate-100 hover:border-[#e8472f] cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Maximize2 className="w-3 h-3 text-[#e8472f]" />
            <span>
              {snap.width} × {snap.height} px
            </span>
          </button>

          <button
            type="button"
            onClick={() => engine.setCanvasSizeAndBg(snap.height, snap.width, 'center', snap.paperBg)}
            title="Swap portrait / landscape orientation"
            className="h-[22px] px-2 inline-flex items-center gap-1 rounded-sm text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RotateCw className="w-3 h-3" />
            <span>{snap.width >= snap.height ? 'Landscape' : 'Portrait'}</span>
          </button>

          {sep}

          <NumField label="FPS" value={snap.fps} min={1} max={60} width="w-[42px]" onCommit={(v) => engine.setFps(v)} />
          <NumField label="Hold" value={snap.frameHold} unit="fr" min={1} max={60} width="w-[40px]" onCommit={(v) => engine.setFrameHold(v)} />

          {sep}

          <label className="inline-flex items-center gap-1 text-[10.5px] text-slate-600 dark:text-slate-400 shrink-0">
            <span className="font-semibold">Paper</span>
            <select
              value={snap.paperBg}
              onChange={(e) => engine.setCanvasSizeAndBg(snap.width, snap.height, 'center', e.target.value as PaperBgMode)}
              className="h-[22px] px-1.5 rounded-sm bg-white dark:bg-[#141519] border border-slate-300 dark:border-white/15 text-[11px] text-slate-900 dark:text-slate-100 outline-none focus:border-[#e8472f]"
            >
              {BG_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          {sep}

          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 shrink-0 whitespace-nowrap">
            <Layers className="w-3 h-3 text-[#e8472f]" />
            <span className="font-medium max-w-[110px] truncate">{activeLayer?.name || `Layer ${snap.layerIndex + 1}`}</span>
          </span>
          <button
            type="button"
            onClick={() => engine.toggleLayerLock(snap.layerIndex)}
            title={activeLayer?.locked ? 'Unlock active layer' : 'Lock active layer'}
            className={iconBtn}
          >
            {activeLayer?.locked ? <Lock className="w-3 h-3 text-amber-500" /> : <LockOpen className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => engine.addLayer(false)}
            title="Add new layer"
            className={iconBtn}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </>
      )}

      {/* Always show Unlock All pill when locked objects exist on active layer */}
      {snap.lockedObjectCount > 0 && (
        <>
          <div className="flex-1 min-w-[6px]" />
          <button
            type="button"
            onClick={() => engine.unlockAllObjectsOnLayer()}
            title="Unlock all locked objects on this layer"
            className="h-[22px] px-2 inline-flex items-center gap-1 rounded-sm bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40 font-semibold cursor-pointer shrink-0 whitespace-nowrap hover:bg-amber-500/25"
          >
            <Lock className="w-3 h-3" />
            <span>{snap.lockedObjectCount} locked · Unlock</span>
          </button>
        </>
      )}
    </div>
  );
};
