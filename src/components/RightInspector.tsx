import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Ungroup,
  Unlock,
  X,
} from 'lucide-react';
import type { EasingId, EngineSnapshot } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { TouchSafeSlider } from './panels/TouchSafeSlider';
import { TouchSafeSlider } from './panels/TouchSafeSlider';

interface RightInspectorProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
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
];

export const RightInspector: React.FC<RightInspectorProps> = ({ engine, snap, onClose }) => {
  const [tweenFrames, setTweenFrames] = useState(8);
  const [tweenEase, setTweenEase] = useState<EasingId>('inout');
  const [editingLayer, setEditingLayer] = useState<number | null>(null);
  const [layerDraft, setLayerDraft] = useState('');

  const sel = snap.selection;
  const smBtn =
    'inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#2a2e38] cursor-pointer transition';

  const curLayerMeta = snap.layers[snap.layerIndex];
  const hasAnyGroup = !!curLayerMeta?.groupId || snap.multiLayerIndices.length >= 2;

  return (
    <aside className="w-[min(86vw,18rem)] md:w-64 lg:w-72 h-full flex flex-col bg-white dark:bg-[#1c1e24] border-l border-slate-200 dark:border-slate-800 shrink-0 overflow-hidden select-none">
      {onClose && (
        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 md:hidden">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white">
            Inspector & Layers
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Selection Object Properties */}
      {snap.hasSelection && sel && (
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 overflow-y-auto max-h-[55%] studio-scroll">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#e8472f]">
              Object Properties
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {sel.isGroup ? `${sel.kidCount} items` : sel.hasText ? 'Text' : sel.hasShape ? 'Shape' : 'Graphic'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <label className="flex items-center justify-between gap-1 bg-slate-50 dark:bg-[#141519] px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Color</span>
              <input
                type="color"
                value={sel.hasText ? sel.textColor : sel.hasShape ? sel.shapeColor : snap.color}
                onChange={(e) => engine.recolorSelection(e.target.value)}
                className="w-6 h-5 rounded border-0 cursor-pointer bg-transparent"
              />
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

          {sel.shapeEditable && (
            <div className="flex items-center gap-2 text-xs">
              <div className="flex-1 flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span>Stroke</span>
                <TouchSafeSlider
                  min={1}
                  max={60}
                  value={sel.shapeSize}
                  ariaLabel="Shape stroke width"
                  onChange={(v) => engine.setSelectionShape({ size: v })}
                  className="flex-1"
                />
                <span className="font-mono-num w-5 text-right">{sel.shapeSize}</span>
              </div>
              <label className="flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sel.shapeFill}
                  onChange={(e) => engine.setSelectionShape({ fill: e.target.checked })}
                  className="accent-[#e8472f]"
                />
                <span>Fill</span>
              </label>
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            {[
              { label: 'X', val: sel.x, fn: (v: number) => engine.setSelectionBox({ x: v }) },
              { label: 'Y', val: sel.y, fn: (v: number) => engine.setSelectionBox({ y: v }) },
              { label: 'Rot°', val: sel.rotDeg, fn: (v: number) => engine.setSelectionBox({ rotDeg: v }) },
              { label: 'W', val: sel.w, fn: (v: number) => engine.setSelectionBox({ w: v }) },
              { label: 'H', val: sel.h, fn: (v: number) => engine.setSelectionBox({ h: v }) },
            ].map((fld) => (
              <label
                key={fld.label}
                className="flex items-center justify-between bg-slate-50 dark:bg-[#141519] px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800"
              >
                <span className="text-slate-400">{fld.label}</span>
                <input
                  type="number"
                  value={fld.val}
                  onChange={(e) => fld.fn(Number(e.target.value))}
                  className="w-11 text-right font-mono-num bg-transparent text-slate-900 dark:text-white outline-none"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-1">
            <button type="button" onClick={() => engine.flipSelection('h')} className={smBtn} title="Flip horizontal">
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => engine.flipSelection('v')} className={smBtn} title="Flip vertical">
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => engine.thickenSelection(1)} className={smBtn} title="Thicken strokes">
              +Bold
            </button>
            <button type="button" onClick={() => engine.thickenSelection(-1)} className={smBtn} title="Thin strokes">
              -Thin
            </button>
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
            <button type="button" onClick={() => engine.duplicateSelection()} className={smBtn} title="Duplicate">
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => engine.deleteSelection()} className={smBtn} title="Delete">
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            </button>
          </div>

          {/* Object Tween Box */}
          <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              Tween Motion Across Frames
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={120}
                value={tweenFrames}
                onChange={(e) => setTweenFrames(Math.max(1, Number(e.target.value)))}
                className="w-12 h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-xs font-mono-num text-center"
                title="Number of frames"
              />
              <select
                value={tweenEase}
                onChange={(e) => setTweenEase(e.target.value as EasingId)}
                className="flex-1 h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-xs"
              >
                {EASINGS.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => engine.applyObjTween(tweenFrames, tweenEase)}
                className="h-7 px-2.5 rounded-md bg-[#e8472f] hover:bg-[#d13b24] text-white text-xs font-semibold cursor-pointer"
              >
                Tween
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Layers Header */}
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1 shrink-0">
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
        </div>
      </div>

      {/* Layer Opacity, Depth & Group Actions */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 space-y-2 text-xs shrink-0">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <span className="w-12">Opacity</span>
          <TouchSafeSlider
            min={0}
            max={100}
            value={snap.layerOpacityPct}
            ariaLabel="Layer opacity"
            onChange={(v) => engine.setLayerOpacity(v)}
            className="flex-1"
          />
          <span className="font-mono-num w-8 text-right">{snap.layerOpacityPct}%</span>
        </div>
        <div
          className="flex items-center gap-2 text-slate-600 dark:text-slate-300"
          title="Camera parallax depth (0% = static, 100% = normal, 150% = foreground)"
        >
          <span className="w-12">Depth</span>
          <TouchSafeSlider
            min={0}
            max={200}
            value={snap.layerDepthPct}
            ariaLabel="Layer camera parallax depth"
            onChange={(v) => engine.setLayerDepth(v)}
            className="flex-1"
          />
          <span className="font-mono-num w-9 text-right">{snap.layerDepthPct}%</span>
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
      <div className="flex-1 overflow-y-auto p-2 space-y-1 studio-scroll">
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
                  className="p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/60 text-slate-500 cursor-pointer"
                >
                  {m.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-45" />}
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
                  className={`p-0.5 rounded cursor-pointer ${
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
                    className="p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/60 cursor-pointer"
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
                    className="p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/60 cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
      </div>
    </aside>
  );
};
