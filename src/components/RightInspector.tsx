import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Crosshair,
  Eye,
  EyeOff,
  Group,
  Layers,
  Layers2,
  Lock,
  Plus,
  RotateCcw,
  Shapes,
  Spline,
  Sun,
  Trash2,
  Type,
  Ungroup,
  Unlock,
  X,
} from 'lucide-react';
import type { EasingId, EngineSnapshot, LayerBlendMode } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { EASE_MAP, evalCubicBezier } from '../engine/nodeUtils';
import { ShadowPanel } from './ShadowPanel';
import { TouchSafeSlider } from './panels/TouchSafeSlider';
import { ViewportPopover } from './ViewportPopover';

export type InspectorTab = 'split' | 'properties' | 'layers';

interface RightInspectorProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  activeTab?: InspectorTab;
  widthPx?: number;
  onChangeTab?: (tab: InspectorTab) => void;
  onClose?: () => void;
}

const EASINGS: { id: EasingId; label: string }[] = [
  { id: 'inout', label: 'Ease In-Out' },
  { id: 'linear', label: 'Linear' },
  { id: 'in', label: 'Ease In' },
  { id: 'out', label: 'Ease Out' },
  { id: 'back', label: 'Overshoot' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'elastic', label: 'Elastic' },
  { id: 'custom', label: 'Custom Curve' },
];

const BLEND_MODES: { id: LayerBlendMode; label: string }[] = [
  { id: 'source-over', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'darken', label: 'Darken' },
  { id: 'lighten', label: 'Lighten' },
];

export const RightInspector: React.FC<RightInspectorProps> = ({
  engine,
  snap,
  activeTab = 'split',
  widthPx,
  onChangeTab,
  onClose,
}) => {
  const [tweenFrames, setTweenFrames] = useState(8);
  const [tweenEase, setTweenEase] = useState<EasingId>('inout');
  const [customBezier, setCustomBezier] = useState<[number, number, number, number]>([0.25, 0.1, 0.25, 1]);
  const [editingLayer, setEditingLayer] = useState<number | null>(null);
  const [layerDraft, setLayerDraft] = useState('');
  const [objPropsOpen, setObjPropsOpen] = useState(true);
  const [internalTab, setInternalTab] = useState<InspectorTab>(activeTab);
  const [layerCtx, setLayerCtx] = useState<{ idx: number; x: number; y: number } | null>(null);
  const layerCtxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!layerCtx) return;
    const onDown = (e: PointerEvent) => {
      if (layerCtxRef.current?.contains(e.target as Node)) return;
      setLayerCtx(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLayerCtx(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [layerCtx]);

  const curTab = onChangeTab ? activeTab : internalTab;
  const setTab = (next: InspectorTab) => {
    if (onChangeTab) onChangeTab(next);
    else setInternalTab(next);
  };
  const showProps = curTab === 'split' || curTab === 'properties';
  const showLayers = curTab === 'split' || curTab === 'layers';

  const curvePath = useMemo(() => {
    const pts: string[] = [];
    const fn =
      tweenEase === 'custom'
        ? (t: number) => evalCubicBezier(t, customBezier[0], customBezier[1], customBezier[2], customBezier[3])
        : EASE_MAP[tweenEase] || EASE_MAP.inout;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const yVal = fn(t);
      const sx = 6 + t * 88;
      const sy = 50 - Math.max(-0.2, Math.min(1.2, yVal)) * 40;
      pts.push(`${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [tweenEase, customBezier]);

  const sel = snap.selection;
  const smBtn =
    'inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border border-transparent bg-slate-100/85 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] cursor-pointer transition';

  const curLayerMeta = snap.layers[snap.layerIndex];
  const hasAnyGroup = !!curLayerMeta?.groupId || snap.multiLayerIndices.length >= 2;

  return (
    <aside
      data-wheel-scope="true"
      style={widthPx ? { width: `min(88vw, ${widthPx}px)` } : undefined}
      className={`${
        widthPx ? '' : 'w-[min(80vw,17.5rem)] md:w-64 lg:w-72 xl:w-80'
      } h-full flex flex-col bg-white/95 dark:bg-[#191b22]/95 border-l border-slate-200/70 dark:border-white/[0.06] shrink-0 overflow-hidden select-none`}
    >
      {/* Unified Non-Blocking Tab Switcher & Close Header */}
      <div className="px-2 py-1.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1 shrink-0 bg-slate-50/70 dark:bg-[#141519]/70">
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] min-w-0 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'properties', label: 'Props' },
              { id: 'layers', label: 'Layers' },
              { id: 'split', label: 'Both' },
            ] as const
          ).map((tab) => {
            const on = curTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTab(tab.id)}
                className={`px-2 h-7 rounded-md text-[11px] font-semibold cursor-pointer transition shrink-0 whitespace-nowrap ${
                  on
                    ? 'bg-white dark:bg-[#252832] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector panel"
            title="Close panel"
            className="inline-flex items-center justify-center w-7 h-7 rounded-md hover:bg-slate-200/80 dark:hover:bg-white/[0.1] text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className={`flex-1 min-h-0 flex flex-col ${curTab === 'split' ? 'overflow-y-auto studio-scroll' : 'overflow-hidden'}`}>

      {/* Selection Object Properties */}
      {showProps && !snap.hasSelection && curTab === 'properties' && (
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll flex flex-col p-3 gap-3">
          {snap.layerObjects.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Objects ({snap.layerObjects.length})
                </span>
                {snap.lockedObjectCount > 0 && (
                  <button
                    type="button"
                    onClick={() => engine.unlockAllObjectsOnLayer()}
                    className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold cursor-pointer"
                    title="Unlock all locked objects on this layer"
                  >
                    <Unlock className="w-3 h-3" />
                    <span>Unlock All ({snap.lockedObjectCount})</span>
                  </button>
                )}
              </div>
              <div className="space-y-1">
                {snap.layerObjects.map((obj) => (
                  <div
                    key={obj.id}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs transition ${
                      obj.locked
                        ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-800/40'
                        : 'bg-slate-50 dark:bg-[#141519] border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => engine.selectObjectById(obj.id)}
                      className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                      title={obj.locked ? 'Locked — click padlock to unlock' : 'Select object'}
                    >
                      <span className="text-slate-400 shrink-0">
                        {obj.kind === 'group' ? (
                          <Group className="w-3.5 h-3.5" />
                        ) : obj.kind === 'text' ? (
                          <Type className="w-3.5 h-3.5" />
                        ) : obj.kind === 'shape' ? (
                          <Shapes className="w-3.5 h-3.5" />
                        ) : (
                          <Layers2 className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <span className={`truncate font-medium ${obj.locked ? 'text-slate-500 dark:text-slate-400' : 'text-slate-800 dark:text-slate-100'}`}>
                        {obj.name}
                      </span>
                      {obj.hasShadow && (
                        <span
                          className="inline-flex items-center justify-center w-4 h-4 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0"
                          title={`Has ${obj.shadowKind === 'cast' ? 'cast' : 'drop'} shadow`}
                        >
                          <Sun className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.toggleObjectLocked(obj.id)}
                      aria-label={obj.locked ? `Unlock ${obj.name}` : `Lock ${obj.name}`}
                      title={obj.locked ? 'Unlock object' : 'Lock object'}
                      className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition shrink-0 ${
                        obj.locked
                          ? 'bg-amber-500 text-white hover:bg-amber-600'
                          : 'text-slate-400 hover:bg-slate-200/80 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      {obj.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    </button>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Tap an object to edit its fill, stroke, shadow, or tween motion.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 gap-2 text-xs text-slate-500 dark:text-slate-400">
              <p className="max-w-[14rem] leading-relaxed">
                Select any object on the canvas to adjust fill, stroke, shadow, locking, dimensions, rotation, and tweening.
              </p>
              <button
                type="button"
                onClick={() => setTab('layers')}
                className={smBtn}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Open Layers</span>
              </button>
            </div>
          )}
        </div>
      )}

      {showProps && snap.hasSelection && sel && (
        <div
          data-wheel-scope="true"
          className={`border-b border-slate-200 dark:border-slate-800 ${
            objPropsOpen
              ? `${curTab === 'properties' ? 'flex-1 min-h-0' : 'shrink-0 max-h-[50%]'} p-3 space-y-2.5 overflow-y-auto studio-scroll`
              : 'px-3 py-2 shrink-0'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => setObjPropsOpen((v) => !v)}
              className="flex-1 flex items-center justify-between text-left cursor-pointer"
              title={objPropsOpen ? 'Collapse Object Properties' : 'Expand Object Properties'}
            >
              <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#e8472f]">
                {objPropsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                <span>Object Properties</span>
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {sel.isGroup ? `${sel.kidCount} items` : sel.hasText ? 'Text' : sel.hasShape ? 'Shape' : 'Graphic'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => engine.setSelectionLocked(true)}
              aria-label="Lock object"
              title="Lock object so it cannot be moved, erased, or edited"
              className="p-1 md:p-0.5 rounded hover:bg-amber-500/15 text-slate-500 hover:text-amber-600 dark:hover:text-amber-300 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (curTab === 'split') setTab('layers');
                else onClose?.();
              }}
              aria-label="Close Object Properties"
              title="Close Object Properties"
              className="p-1 md:p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-white/[0.1] text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {objPropsOpen && (
            <>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => engine.duplicateSelection()}
              className={`${smBtn} h-8 text-[11px] font-semibold`}
              title="Duplicate selected object (Ctrl+D)"
            >
              <CopyPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() => engine.deleteSelection()}
              className="inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg text-[11px] font-semibold border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/55 cursor-pointer transition"
              title="Delete selected object (Del)"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <label className="flex items-center justify-between gap-1 bg-slate-50 dark:bg-[#141519] px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">
                {sel.shapeClosed ? (sel.shapeFill ? 'Fill' : 'Fill: None') : 'Color'}
              </span>
              {sel.shapeClosed && !sel.shapeFill ? (
                <button
                  type="button"
                  onClick={() => engine.setSelectionShape({ fill: true })}
                  title="Currently No Fill (Transparent). Click to enable fill."
                  className="w-6 h-5 rounded swatch-none border border-slate-300 dark:border-slate-600 cursor-pointer shrink-0"
                />
              ) : (
                <input
                  type="color"
                  value={
                    sel.hasText
                      ? sel.textColor
                      : sel.hasShape
                        ? sel.shapeClosed
                          ? sel.shapeFillColor
                          : sel.shapeColor
                        : snap.color
                  }
                  onChange={(e) => engine.recolorSelection(e.target.value)}
                  onBlur={(e) => engine.commitRecentColor(e.target.value)}
                  className="w-6 h-5 rounded border-0 cursor-pointer bg-transparent"
                />
              )}
            </label>
            <label className="flex items-center justify-between gap-1 bg-slate-50 dark:bg-[#141519] px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Alpha</span>
              <input
                type="number"
                min={5}
                max={100}
                value={sel.alphaPct}
                onChange={(e) => engine.setSelectionOpacity(Number(e.target.value))}
                className="w-11 text-right font-mono-num bg-transparent text-slate-900 dark:text-white outline-none"
              />
            </label>
          </div>

          {sel.hasShape ? (
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                {sel.shapeClosed ? (
                  <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sel.shapeStroke}
                      onChange={(e) => engine.setSelectionShape({ stroke: e.target.checked })}
                      className="accent-[#e8472f]"
                    />
                    <span>Outline</span>
                  </label>
                ) : (
                  <span className="text-slate-700 dark:text-slate-200 font-medium">Stroke</span>
                )}
                {(sel.shapeStroke || !sel.shapeClosed) && (
                  <input
                    type="color"
                    value={sel.shapeColor}
                    onChange={(e) => engine.setSelectionShape({ color: e.target.value })}
                    onBlur={(e) => engine.commitRecentColor(e.target.value)}
                    aria-label="Shape outline color"
                    className="w-6 h-5 rounded border-0 cursor-pointer bg-transparent"
                  />
                )}
              </div>
              {(sel.shapeStroke || !sel.shapeClosed) && (
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="shrink-0">Width</span>
                  <TouchSafeSlider
                    min={1}
                    max={60}
                    value={sel.shapeSize}
                    ariaLabel="Shape outline width"
                    onChange={(v) => engine.setSelectionShape({ size: v })}
                    className="flex-1"
                  />
                  <span className="font-mono-num w-5 text-right">{sel.shapeSize}</span>
                </div>
              )}
              {sel.shapeClosed && (
                <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sel.shapeFill}
                        onChange={(e) => engine.setSelectionShape({ fill: e.target.checked })}
                        className="accent-[#e8472f]"
                      />
                      <span>{sel.shapeFill ? 'Fill' : 'No Fill (Transparent)'}</span>
                    </label>
                    {sel.shapeFill ? (
                      <input
                        type="color"
                        value={sel.shapeFillColor}
                        onChange={(e) => engine.setSelectionShape({ fillColor: e.target.value })}
                        onBlur={(e) => engine.commitRecentColor(e.target.value)}
                        aria-label="Shape fill color"
                        className="w-6 h-5 rounded border-0 cursor-pointer bg-transparent"
                      />
                    ) : (
                      <span
                        className="w-6 h-5 rounded swatch-none border border-slate-300 dark:border-slate-600 inline-block shrink-0"
                        title="No Fill (Transparent)"
                      />
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => engine.applyNoFill()}
                      className={`inline-flex items-center justify-center gap-1 h-6 rounded border text-[11px] font-medium cursor-pointer ${
                        !sel.shapeFill
                          ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-sm swatch-none border border-slate-400 inline-block" />
                      <span>None</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.setSelectionShape({ fill: true, fillColor: '#ffffff' })}
                      className={`inline-flex items-center justify-center gap-1 h-6 rounded border text-[11px] font-medium cursor-pointer ${
                        sel.shapeFill && sel.shapeFillColor.toLowerCase() === '#ffffff'
                          ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-sm bg-white border border-slate-400 inline-block" />
                      <span>White</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sel.hasOutline}
                    onChange={(e) => engine.setSelectionOutline({ on: e.target.checked })}
                    className="accent-[#e8472f]"
                  />
                  <span>Outline</span>
                </label>
                {sel.hasOutline && (
                  <input
                    type="color"
                    value={sel.outlineColor}
                    onChange={(e) => engine.setSelectionOutline({ color: e.target.value })}
                    aria-label="Selection outline color"
                    className="w-6 h-5 rounded border-0 cursor-pointer bg-transparent"
                  />
                )}
              </div>
              {sel.hasOutline && (
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="shrink-0">Width</span>
                  <TouchSafeSlider
                    min={1}
                    max={24}
                    value={sel.outlineWidth}
                    ariaLabel="Selection outline width"
                    onChange={(v) => engine.setSelectionOutline({ width: v })}
                    className="flex-1"
                  />
                  <span className="font-mono-num w-5 text-right">{sel.outlineWidth}</span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px]">
            {[
              { label: 'X', val: sel.x, fn: (v: number) => engine.setSelectionBox({ x: v }) },
              { label: 'Y', val: sel.y, fn: (v: number) => engine.setSelectionBox({ y: v }) },
              { label: 'Rot°', val: sel.rotDeg, fn: (v: number) => engine.setSelectionBox({ rotDeg: v }) },
              { label: 'W', val: sel.w, fn: (v: number) => engine.setSelectionBox({ w: v }) },
              { label: 'H', val: sel.h, fn: (v: number) => engine.setSelectionBox({ h: v }) },
            ].map((fld) => (
              <label
                key={fld.label}
                className="flex items-center justify-between gap-1 bg-slate-50 dark:bg-[#141519] px-1.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 min-w-0"
              >
                <span className="text-slate-400 shrink-0">{fld.label}</span>
                <input
                  type="number"
                  value={fld.val}
                  onChange={(e) => fld.fn(Number(e.target.value))}
                  className="flex-1 min-w-0 w-9 text-right font-mono-num bg-transparent text-slate-900 dark:text-white outline-none"
                />
              </label>
            ))}
          </div>

          {/* Stroke Weight & Z-Order Extremes */}
          <div className="grid grid-cols-2 gap-1">
            <button type="button" onClick={() => engine.thickenSelection(1)} className={smBtn} title="Thicken strokes">
              +Bold
            </button>
            <button type="button" onClick={() => engine.thickenSelection(-1)} className={smBtn} title="Thin strokes">
              -Thin
            </button>
          </div>

          <div className="space-y-1">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                disabled={sel.zCount <= 1 || sel.zIndex <= 0}
                onClick={() => engine.reorderSelection('back')}
                className={`${smBtn} disabled:opacity-35 disabled:pointer-events-none`}
                title="Send to Back"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>To Back</span>
              </button>
              <button
                type="button"
                disabled={sel.zCount <= 1 || sel.zIndex >= sel.zCount - 1}
                onClick={() => engine.reorderSelection('front')}
                className={`${smBtn} disabled:opacity-35 disabled:pointer-events-none`}
                title="Bring to Front"
              >
                <ArrowUpToLine className="w-3.5 h-3.5" />
                <span>To Front</span>
              </button>
            </div>
            <div className="grid grid-cols-3 lg:grid-cols-6 gap-1">
              <button type="button" onClick={() => engine.alignSelection('left')} className={smBtn} title="Align Left edge to stage">
                <AlignLeft className="w-3 h-3" />
              </button>
              <button type="button" onClick={() => engine.alignSelection('centerX')} className={smBtn} title="Center Horizontally on stage">
                <AlignCenterHorizontal className="w-3 h-3" />
              </button>
              <button type="button" onClick={() => engine.alignSelection('right')} className={smBtn} title="Align Right edge to stage">
                <AlignRight className="w-3 h-3" />
              </button>
              <button type="button" onClick={() => engine.alignSelection('top')} className={smBtn} title="Align Top edge to stage">
                <AlignVerticalJustifyStart className="w-3 h-3" />
              </button>
              <button type="button" onClick={() => engine.alignSelection('centerY')} className={smBtn} title="Center Vertically on stage">
                <AlignCenterVertical className="w-3 h-3" />
              </button>
              <button type="button" onClick={() => engine.alignSelection('bottom')} className={smBtn} title="Align Bottom edge to stage">
                <AlignVerticalJustifyEnd className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => engine.togglePickPivot()}
              className={`flex-1 ${smBtn} ${snap.pickingMode === 'pivot' ? 'ring-2 ring-blue-500 text-blue-600' : ''}`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>Set Pivot</span>
            </button>
            {sel.hasPivot && (
              <button type="button" onClick={() => engine.clearPivot()} className={smBtn} title="Reset pivot to center">
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Shadow Tool (Drop & Ground Cast) */}
          <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <Sun className={`w-3.5 h-3.5 ${sel.shadow?.enabled ? 'text-[#e8472f]' : 'text-slate-400'}`} />
                <span>Shadow</span>
              </span>
              <span className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                {sel.shadow?.enabled ? (sel.shadow.kind === 'cast' ? 'Cast' : 'Drop') : 'Off'}
              </span>
            </div>
            <ShadowPanel
              engine={engine}
              shadow={sel.shadow}
              hasShadowClipboard={snap.hasShadowClipboard}
              compact
            />
          </div>

          {/* Object Tween Box + Visual Easing Curve & Arc Motion Path */}
          <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                Tween Motion
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => engine.toggleMotionArc()}
                  className={`inline-flex items-center gap-1 h-5 px-1.5 rounded text-[10px] font-semibold border cursor-pointer ${
                    snap.motionArcOn
                      ? 'bg-amber-500/15 border-amber-500/50 text-amber-600 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                  title="Enable curved Bezier arc handle on canvas"
                >
                  <Spline className="w-3 h-3" />
                  <span>Arc</span>
                </button>
                {snap.motionArcOn && (
                  <button
                    type="button"
                    onClick={() => engine.resetMotionArc()}
                    className="h-5 px-1 rounded border border-slate-200 dark:border-slate-700 text-[10px] text-slate-500 hover:text-slate-800 cursor-pointer"
                    title="Reset motion arc midpoint"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            </div>

            <svg
              viewBox="0 0 100 58"
              className="w-full h-14 rounded-md bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-800"
            >
              <line x1="6" y1="50" x2="94" y2="50" stroke="currentColor" className="text-slate-200 dark:text-slate-700" strokeWidth="1" />
              <line x1="6" y1="10" x2="94" y2="10" stroke="currentColor" className="text-slate-200 dark:text-slate-700" strokeWidth="1" strokeDasharray="3 3" />
              {tweenEase === 'custom' && (
                <>
                  <line
                    x1="6"
                    y1="50"
                    x2={6 + customBezier[0] * 88}
                    y2={50 - customBezier[1] * 40}
                    stroke="#3b82f6"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  <line
                    x1="94"
                    y1="10"
                    x2={6 + customBezier[2] * 88}
                    y2={50 - customBezier[3] * 40}
                    stroke="#3b82f6"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  <circle cx={6 + customBezier[0] * 88} cy={50 - customBezier[1] * 40} r="2.6" fill="#3b82f6" />
                  <circle cx={6 + customBezier[2] * 88} cy={50 - customBezier[3] * 40} r="2.6" fill="#3b82f6" />
                </>
              )}
              <path d={curvePath} fill="none" stroke="#e8472f" strokeWidth="2.2" strokeLinecap="round" />
            </svg>

            {tweenEase === 'custom' && (
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-slate-500">
                {[
                  { idx: 0 as const, label: 'P1 X', min: 0.05, max: 0.95 },
                  { idx: 1 as const, label: 'P1 Y', min: -0.35, max: 1.35 },
                  { idx: 2 as const, label: 'P2 X', min: 0.05, max: 0.95 },
                  { idx: 3 as const, label: 'P2 Y', min: -0.35, max: 1.35 },
                ].map((ctrl) => (
                  <div key={ctrl.label} className="space-y-0.5">
                    <div className="flex justify-between">
                      <span>{ctrl.label}</span>
                      <span className="font-mono-num">{customBezier[ctrl.idx].toFixed(2)}</span>
                    </div>
                    <TouchSafeSlider
                      min={ctrl.min}
                      max={ctrl.max}
                      step={0.05}
                      value={customBezier[ctrl.idx]}
                      ariaLabel={`Custom ease ${ctrl.label}`}
                      onChange={(v) =>
                        setCustomBezier((prev) => {
                          const next: [number, number, number, number] = [prev[0], prev[1], prev[2], prev[3]];
                          next[ctrl.idx] = v;
                          return next;
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={120}
                value={tweenFrames}
                onChange={(e) => setTweenFrames(Math.max(1, Number(e.target.value)))}
                className="w-11 h-7 px-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-xs font-mono-num text-center shrink-0"
                title="Number of frames"
              />
              <select
                value={tweenEase}
                onChange={(e) => setTweenEase(e.target.value as EasingId)}
                className="flex-1 min-w-0 h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-xs"
              >
                {EASINGS.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => engine.applyObjTween(tweenFrames, tweenEase, customBezier)}
                className="h-7 px-2.5 rounded-md bg-[#e8472f] hover:bg-[#d13b24] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Tween
              </button>
            </div>
          </div>

          {/* Layer Objects List (quick select / unlock locked objects) */}
          {snap.layerObjects.length > 0 && (
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Layer Objects ({snap.layerObjects.length})
                </span>
                {snap.lockedObjectCount > 0 && (
                  <button
                    type="button"
                    onClick={() => engine.unlockAllObjectsOnLayer()}
                    className="inline-flex items-center gap-0.5 h-5 px-1.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold cursor-pointer"
                  >
                    <Unlock className="w-2.5 h-2.5" />
                    <span>Unlock All</span>
                  </button>
                )}
              </div>
              <div className="space-y-0.5 max-h-36 overflow-y-auto studio-scroll">
                {snap.layerObjects.map((obj) => (
                  <div
                    key={obj.id}
                    className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] ${
                      obj.selected
                        ? 'bg-[#e8472f]/12 text-[#e8472f]'
                        : obj.locked
                          ? 'bg-amber-500/10 text-slate-500 dark:text-slate-400'
                          : 'hover:bg-slate-200/60 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => engine.selectObjectById(obj.id)}
                      className="flex-1 min-w-0 flex items-center gap-1 text-left cursor-pointer"
                    >
                      <span className="truncate font-medium">{obj.name}</span>
                      {obj.hasShadow && <Sun className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.toggleObjectLocked(obj.id)}
                      aria-label={obj.locked ? `Unlock ${obj.name}` : `Lock ${obj.name}`}
                      title={obj.locked ? 'Unlock object' : 'Lock object'}
                      className={`w-5 h-5 rounded flex items-center justify-center cursor-pointer shrink-0 ${
                        obj.locked
                          ? 'bg-amber-500 text-white'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      {obj.locked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
            </>
          )}
        </div>
      )}

      {showLayers && (
        <>
          {/* Layers Header */}
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1 shrink-0">
            <div className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Layers
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => engine.addLayer(false)} className={smBtn} title="Add layer on current frame">
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => engine.addLayer(true)} className={smBtn} title="Add layer to all frames">
                +All
              </button>
              <button
                type="button"
                onClick={() => engine.setLayMultiMode(!snap.layMultiMode)}
                className={`${smBtn} ${snap.layMultiMode ? 'ring-2 ring-[#e8472f] text-[#e8472f]' : ''}`}
                title="Select multiple layers"
              >
                Sel
              </button>
              <button type="button" onClick={() => engine.deleteLayer()} className={smBtn} title="Delete current layer">
                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (curTab === 'split') setTab('properties');
                  else onClose?.();
                }}
                aria-label="Close Layers tab"
                title="Close Layers"
                className="inline-flex items-center justify-center w-7 h-7 md:w-6 md:h-6 rounded-md hover:bg-slate-200/80 dark:hover:bg-white/[0.1] text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

      {/* Layer Opacity, Depth, Blend Mode & Layer Actions */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 space-y-2 text-xs shrink-0">
        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-11 shrink-0">Opacity</span>
          <TouchSafeSlider
            min={0}
            max={100}
            value={snap.layerOpacityPct}
            ariaLabel="Layer opacity"
            onChange={(v) => engine.setLayerOpacity(v)}
            className="flex-1 min-w-0"
          />
          <span className="font-mono-num w-8 text-right shrink-0">{snap.layerOpacityPct}%</span>
          {snap.frameCount > 1 && (
            <button
              type="button"
              onClick={() => engine.applyLayerOpacityToAllFrames()}
              title="Apply current layer opacity across all frames"
              className="px-1.5 h-5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-[10px] font-medium hover:border-[#e8472f] hover:text-[#e8472f] cursor-pointer whitespace-nowrap shrink-0"
            >
              All
            </button>
          )}
        </div>
        <div
          className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
          title="Camera parallax depth (0% = static, 100% = normal, 150% = foreground)"
        >
          <span className="w-11 shrink-0">Depth</span>
          <TouchSafeSlider
            min={0}
            max={200}
            value={snap.layerDepthPct}
            ariaLabel="Layer camera parallax depth"
            onChange={(v) => engine.setLayerDepth(v)}
            className="flex-1 min-w-0"
          />
          <span className="font-mono-num w-9 text-right shrink-0">{snap.layerDepthPct}%</span>
        </div>
        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-11 shrink-0">Blend</span>
          <select
            value={snap.layerBlendMode}
            onChange={(e) => engine.setLayerBlendMode(e.target.value as LayerBlendMode)}
            aria-label="Layer blend mode"
            className="flex-1 min-w-0 h-6 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-[11px] font-medium text-slate-800 dark:text-slate-100"
          >
            {BLEND_MODES.map((bm) => (
              <option key={bm.id} value={bm.id}>
                {bm.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => engine.duplicateLayer()}
            className={`${smBtn} px-1.5 text-[11px] min-w-0`}
            title="Duplicate active layer on current frame"
          >
            <CopyPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Duplicate</span>
          </button>
          <button
            type="button"
            disabled={snap.layerIndex <= 0}
            onClick={() => engine.mergeLayerDown()}
            className={`${smBtn} px-1.5 text-[11px] min-w-0 disabled:opacity-40 disabled:pointer-events-none`}
            title="Merge active layer into the layer below"
          >
            <Layers2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Merge Down</span>
          </button>
        </div>

        {hasAnyGroup && (
          <div className="flex items-center gap-1 pt-0.5">
            {snap.multiLayerIndices.length >= 2 && (
              <button type="button" onClick={() => engine.groupSelectedLayers()} className={`flex-1 ${smBtn}`}>
                <Group className="w-3.5 h-3.5" />
                <span>Group ({snap.multiLayerIndices.length})</span>
              </button>
            )}
            {curLayerMeta?.groupId && (
              <button type="button" onClick={() => engine.ungroupSelectedLayers()} className={`flex-1 ${smBtn}`}>
                <Ungroup className="w-3.5 h-3.5" />
                <span>Ungroup</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Layer Stack (Top-most layer rendered first) */}
      <div data-wheel-body="true" className="flex-1 min-h-[140px] overflow-y-auto p-2 space-y-1 studio-scroll">
        {[...snap.layers]
          .map((m, i) => ({ m, i }))
          .reverse()
          .map(({ m, i }) => {
            const active = i === snap.layerIndex;
            const checked = snap.multiLayerIndices.includes(i);
            return (
              <div
                key={i}
                onClick={(e) => {
                  if (snap.layMultiMode || e.shiftKey) engine.toggleLayerMulti(i);
                  else engine.selectLayer(i);
                }}
                onDoubleClick={() => {
                  setEditingLayer(i);
                  setLayerDraft(m.name);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engine.selectLayer(i);
                  setLayerCtx({ idx: i, x: e.clientX, y: e.clientY });
                }}
                className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                  active
                    ? 'bg-[#e8472f]/10 border-[#e8472f]/40 text-slate-900 dark:text-white'
                    : 'bg-slate-50/70 dark:bg-[#141519]/60 border-transparent hover:border-slate-200 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {snap.layMultiMode && (
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => engine.toggleLayerMulti(i)}
                    onClick={(e) => e.stopPropagation()}
                    className="accent-[#e8472f]"
                  />
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    engine.toggleLayerVisible(i);
                  }}
                  title={m.visible ? 'Hide layer' : 'Show layer'}
                  className="p-1 md:p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/60 text-slate-500 cursor-pointer shrink-0"
                >
                  {m.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-45" />}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    engine.toggleLayerSolo(i);
                  }}
                  title={snap.soloLayerIndex === i ? 'Exit solo view' : 'Solo this layer while editing'}
                  className={`w-5 h-5 md:w-4 md:h-4 rounded text-[9px] font-bold flex items-center justify-center shrink-0 cursor-pointer transition ${
                    snap.soloLayerIndex === i
                      ? 'bg-amber-500 text-white'
                      : 'text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 opacity-100 md:opacity-0 md:group-hover:opacity-100'
                  }`}
                >
                  S
                </button>

                <div className="flex-1 min-w-0">
                  {editingLayer === i ? (
                    <input
                      autoFocus
                      value={layerDraft}
                      onChange={(e) => setLayerDraft(e.target.value)}
                      onBlur={() => {
                        engine.renameLayer(i, layerDraft);
                        setEditingLayer(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          engine.renameLayer(i, layerDraft);
                          setEditingLayer(null);
                        } else if (e.key === 'Escape') {
                          setEditingLayer(null);
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full px-1 py-0.5 rounded bg-white dark:bg-[#22252d] border border-[#e8472f] text-xs outline-none"
                    />
                  ) : (
                    <div className="truncate font-medium">
                      {m.name}
                      {m.blendMode && m.blendMode !== 'source-over' && (
                        <span className="ml-1 text-[9px] px-1 rounded bg-purple-500/15 text-purple-600 dark:text-purple-300 uppercase">
                          {m.blendMode}
                        </span>
                      )}
                      {m.groupName && (
                        <span className="ml-1 text-[10px] px-1 py-0.2 rounded bg-blue-500/15 text-blue-600 dark:text-blue-300">
                          {m.groupName}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    engine.toggleLayerLock(i);
                  }}
                  title={m.locked ? 'Unlock layer' : 'Lock layer across frames'}
                  className={`p-1 md:p-0.5 rounded cursor-pointer ${
                    m.locked
                      ? 'text-amber-500'
                      : 'text-slate-400 opacity-100 md:opacity-0 md:group-hover:opacity-100'
                  }`}
                >
                  {m.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>

                <div className="flex items-center opacity-100 md:opacity-0 md:group-hover:opacity-100 transition">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      engine.moveLayer(i, 1);
                    }}
                    title="Move layer up"
                    className="p-1 md:p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/60 cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      engine.moveLayer(i, -1);
                    }}
                    title="Move layer down"
                    className="p-1 md:p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/60 cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
      </div>
        </>
      )}
      </div>
      {layerCtx && snap.layers[layerCtx.idx] && (() => {
        const idx = layerCtx.idx;
        const meta = snap.layers[idx];
        const ctxItem =
          'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors';
        return (
          <ViewportPopover
            anchorRect={{ left: layerCtx.x, right: layerCtx.x + 1, top: layerCtx.y, bottom: layerCtx.y + 1 }}
            innerRef={layerCtxRef}
            placement="bottom"
            align="start"
            gap={2}
            pad={8}
            widthPx={196}
            className="rounded-xl bg-white/98 dark:bg-[#1c1e24]/98 backdrop-blur-md border border-slate-200 dark:border-white/15 shadow-2xl p-1.5 select-none"
          >
            <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
              {meta.name}
            </div>
            <button
              type="button"
              onClick={() => {
                setLayerCtx(null);
                setEditingLayer(idx);
                setLayerDraft(meta.name);
              }}
              className={ctxItem}
            >
              <span>Rename Layer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLayerCtx(null);
                engine.selectLayer(idx);
                engine.duplicateLayer();
              }}
              className={ctxItem}
            >
              <CopyPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Duplicate Layer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLayerCtx(null);
                engine.toggleLayerLock(idx);
              }}
              className={ctxItem}
            >
              {meta.locked ? <Unlock className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
              <span>{meta.locked ? 'Unlock Layer' : 'Lock Layer'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLayerCtx(null);
                engine.toggleLayerVisible(idx);
              }}
              className={ctxItem}
            >
              {meta.visible ? <EyeOff className="w-3.5 h-3.5 shrink-0" /> : <Eye className="w-3.5 h-3.5 shrink-0" />}
              <span>{meta.visible ? 'Hide Layer' : 'Show Layer'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLayerCtx(null);
                engine.toggleLayerSolo(idx);
              }}
              className={ctxItem}
            >
              <span>{snap.soloLayerIndex === idx ? 'Exit Solo View' : 'Solo Layer'}</span>
            </button>
            <div className="my-1 border-t border-slate-200 dark:border-white/10" />
            <button
              type="button"
              onClick={() => {
                setLayerCtx(null);
                engine.selectLayer(idx);
                engine.clearActiveLayer();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white cursor-pointer transition-colors"
            >
              <span>Clear Layer Art</span>
            </button>
            <button
              type="button"
              disabled={snap.layers.length <= 1}
              onClick={() => {
                setLayerCtx(null);
                engine.selectLayer(idx);
                engine.deleteLayer();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete Layer</span>
            </button>
          </ViewportPopover>
        );
      })()}
    </aside>
  );
};
