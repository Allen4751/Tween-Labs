import { useRef, useState } from 'react';
import { ClipboardCopy, ClipboardPaste, Layers, RotateCcw, Sun, Trash2 } from 'lucide-react';
import type { StudioEngine } from '../engine/studioEngine';
import type { ObjectShadowSpec, ShadowKind } from '../types/studio';
import {
  DEFAULT_SHADOW_SPEC,
  SHADOW_PRESETS,
  angleDistToShadowOffset,
  normalizeShadowSpec,
  shadowOffsetToAngleDist,
} from '../engine/shadowUtils';
import { clamp, normalizeHex } from '../utils/color';
import { TouchSafeSlider } from './panels/TouchSafeSlider';

interface ShadowPanelProps {
  engine: StudioEngine;
  shadow: ObjectShadowSpec | null;
  hasShadowClipboard: boolean;
  compact?: boolean;
}

const SHADOW_SWATCHES = ['#0f172a', '#1e1b4b', '#3b2f2f', '#1e293b', '#000000', '#fde047'];

export function ShadowPanel({ engine, shadow, hasShadowClipboard, compact = false }: ShadowPanelProps) {
  const active = shadow && shadow.enabled ? shadow : null;
  const spec = active || DEFAULT_SHADOW_SPEC;
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const isCast = spec.kind === 'cast';
  const sharpCastPreset = SHADOW_PRESETS.find((p) => p.id === 'sharp-cast') || SHADOW_PRESETS[0];
  const softDropPreset = SHADOW_PRESETS.find((p) => p.id === 'soft-drop') || SHADOW_PRESETS[0];

  const { angleDeg, distance } = isCast
    ? shadowOffsetToAngleDist(spec.skewX * 40, spec.scaleY * 40)
    : shadowOffsetToAngleDist(spec.offsetX, spec.offsetY);
  const maxDialDist = 60;
  const maxCastSkewDial = 2.5;
  const maxCastScaleDial = 1.6;

  let knobX = 50;
  let knobY = 50;
  let dialRightLabel = `${Math.round(distance)} px`;
  if (isCast) {
    const nx = clamp(spec.skewX / maxCastSkewDial, -1, 1);
    const ny = clamp(spec.scaleY / maxCastScaleDial, -1, 1);
    const mag = Math.hypot(nx, ny);
    const sx = mag > 1 ? nx / mag : nx;
    const sy = mag > 1 ? ny / mag : ny;
    knobX = 50 + sx * 38;
    knobY = 50 + sy * 38;
    dialRightLabel = `${Math.round(spec.scaleY * 100)}%`;
  } else {
    const normR = clamp(distance / maxDialDist, 0, 1);
    const rad = (angleDeg * Math.PI) / 180;
    knobX = 50 + Math.cos(rad) * normR * 38;
    knobY = 50 + Math.sin(rad) * normR * 38;
  }

  const updateShadow = (patch: Partial<ObjectShadowSpec>) => {
    engine.setSelectionShadow({ ...spec, enabled: true, ...patch }, true);
  };

  const resetDial = () => {
    if (isCast) {
      updateShadow({ offsetX: 0, offsetY: 0, skewX: 0, scaleY: 0.35 });
    } else {
      updateShadow({ offsetX: 0, offsetY: 0, skewX: 0 });
    }
  };

  const setKind = (mode: 'off' | ShadowKind) => {
    if (mode === 'off') {
      engine.setSelectionShadow(null, true);
      return;
    }
    if (mode === 'cast') {
      const next = active?.kind === 'cast'
        ? spec
        : { ...sharpCastPreset.spec, color: active ? spec.color : sharpCastPreset.spec.color, opacity: active ? spec.opacity : sharpCastPreset.spec.opacity };
      engine.setSelectionShadow({ ...next, kind: 'cast', enabled: true }, true);
    } else {
      const next = active?.kind === 'drop'
        ? spec
        : { ...softDropPreset.spec, color: active ? spec.color : softDropPreset.spec.color, opacity: active ? spec.opacity : softDropPreset.spec.opacity };
      engine.setSelectionShadow({ ...next, kind: 'drop', enabled: true }, true);
    }
  };

  const applyDialPointer = (clientX: number, clientY: number) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rMax = Math.max(12, Math.min(rect.width, rect.height) * 0.4);
    const dx = clientX - cx;
    const dy = clientY - cy;
    if (isCast) {
      const nx = clamp(dx / rMax, -1.6, 1.6);
      const ny = clamp(dy / rMax, -1.5, 1.5);
      const skewX = clamp(Math.round(nx * maxCastSkewDial * 100) / 100, -4, 4);
      const rawScale = ny * maxCastScaleDial;
      const scaleY = clamp(Math.round(rawScale * 100) / 100, -2.5, 2.5);
      // Keep cast shadow feet pinned (leave offsetX/offsetY untouched)
      updateShadow({ skewX, scaleY });
    } else {
      const distPx = Math.hypot(dx, dy);
      const clampedFrac = clamp(distPx / rMax, 0, 1.5);
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      const offset = angleDistToShadowOffset(ang, clampedFrac * maxDialDist);
      updateShadow({ offsetX: offset.offsetX, offsetY: offset.offsetY });
    }
  };

  const displayHex = hexDraft ?? spec.color;

  return (
    <div className={`space-y-2.5 text-xs text-slate-700 dark:text-slate-200 ${compact ? 'w-full' : ''}`}>
      {/* Mode Switch */}
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-200/75 dark:bg-white/[0.06]">
        {(
          [
            { id: 'off', label: 'Off' },
            { id: 'drop', label: 'Drop' },
            { id: 'cast', label: 'Cast' },
          ] as const
        ).map((m) => {
          const isOn = m.id === 'off' ? !active : active?.kind === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setKind(m.id)}
              className={`h-7 rounded-md text-[11px] font-semibold cursor-pointer transition ${
                isOn
                  ? 'bg-white dark:bg-[#252832] text-[#e8472f] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-1">
        {SHADOW_PRESETS.map((p) => {
          const isMatch =
            !!active &&
            active.kind === p.spec.kind &&
            active.blur === p.spec.blur &&
            active.offsetX === p.spec.offsetX &&
            active.offsetY === p.spec.offsetY &&
            active.color === p.spec.color &&
            (p.spec.kind !== 'cast' || (active.scaleY === p.spec.scaleY && active.skewX === p.spec.skewX));
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => engine.setSelectionShadow(normalizeShadowSpec(p.spec), true)}
              className={`h-6 px-2 rounded-md text-[10.5px] font-medium border cursor-pointer transition ${
                isMatch
                  ? 'bg-[#e8472f]/12 border-[#e8472f]/50 text-[#e8472f]'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1e2128] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#2a2e38]'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Light Angle Dial + Color */}
      <div className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200/80 dark:border-slate-800">
        <div
          ref={dialRef}
          role="slider"
          aria-label="Shadow light direction dial"
          aria-valuenow={angleDeg}
          aria-valuemin={0}
          aria-valuemax={360}
          tabIndex={0}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            applyDialPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            e.preventDefault();
            e.stopPropagation();
            applyDialPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              /* ignore */
            }
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
          onDoubleClick={resetDial}
          className="relative w-16 h-16 shrink-0 rounded-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1f222a] cursor-crosshair touch-none select-none shadow-inner"
          title={isCast ? 'Drag to cast forward/back & lean · Double-tap to reset' : 'Drag to aim shadow · Double-tap to center'}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none">
            <line x1="50" y1="12" x2="50" y2="88" stroke="currentColor" className="text-slate-200 dark:text-slate-700" strokeWidth="1.5" />
            <line x1="12" y1="50" x2="88" y2="50" stroke="currentColor" className="text-slate-200 dark:text-slate-700" strokeWidth="1.5" />
            <circle cx="50" cy="50" r="24" fill="none" stroke="currentColor" className="text-slate-200/80 dark:text-slate-700/80" strokeDasharray="3 3" strokeWidth="1.2" />
            <line x1="50" y1="50" x2={knobX} y2={knobY} stroke="#e8472f" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="50" cy="50" r="3.5" fill="currentColor" className="text-slate-400" />
            <circle cx={knobX} cy={knobY} r="7" fill={active ? spec.color : '#94a3b8'} stroke="#ffffff" strokeWidth="2" />
          </svg>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
              <Sun className="w-3 h-3 text-amber-500" />
              <span>{angleDeg}°</span>
            </span>
            <span className="font-mono-num text-slate-500 dark:text-slate-400">{dialRightLabel}</span>
            <button
              type="button"
              onClick={resetDial}
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
              title={isCast ? 'Reset cast shadow angle' : 'Center shadow offset'}
              aria-label={isCast ? 'Reset cast shadow angle' : 'Center shadow offset'}
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="color"
              value={spec.color}
              onChange={(e) => {
                setHexDraft(null);
                updateShadow({ color: e.target.value });
              }}
              aria-label="Shadow color"
              className="w-6 h-6 rounded border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent shrink-0"
            />
            <input
              type="text"
              value={displayHex}
              onChange={(e) => {
                setHexDraft(e.target.value);
                const norm = normalizeHex(e.target.value);
                if (norm) updateShadow({ color: norm });
              }}
              onBlur={() => setHexDraft(null)}
              aria-label="Shadow hex color"
              className="flex-1 min-w-0 h-6 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-[11px] font-mono-num uppercase outline-none focus:border-[#e8472f]"
            />
          </div>

          <div className="flex items-center gap-1">
            {SHADOW_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  setHexDraft(null);
                  updateShadow({ color: hex });
                }}
                aria-label={`Shadow tint ${hex}`}
                title={hex}
                style={{ backgroundColor: hex }}
                className={`w-4 h-4 rounded-full border cursor-pointer transition hover:scale-110 ${
                  spec.color === hex && active
                    ? 'border-[#e8472f] ring-1 ring-[#e8472f]'
                    : 'border-slate-300/80 dark:border-slate-600'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Precision Sliders + Editable Numeric Inputs */}
      <div className="space-y-1.5">
        {isCast ? (
          <>
            <NumericRow
              label="Lean"
              value={Math.round(spec.skewX * 100)}
              min={-400}
              max={400}
              unit="%"
              onChange={(v) => updateShadow({ skewX: v / 100 })}
            />
            <NumericRow
              label="Length"
              value={Math.round(spec.scaleY * 100)}
              min={-250}
              max={250}
              unit="%"
              onChange={(v) => updateShadow({ scaleY: v / 100 })}
            />
            <NumericRow
              label="Blur"
              value={spec.blur}
              min={0}
              max={80}
              unit="px"
              onChange={(v) => updateShadow({ blur: v })}
            />
            <NumericRow
              label="Opacity"
              value={spec.opacity}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => updateShadow({ opacity: v })}
            />
            <NumericRow
              label="Shift X"
              value={spec.offsetX}
              min={-200}
              max={200}
              unit="px"
              onChange={(v) => updateShadow({ offsetX: v })}
            />
            <NumericRow
              label="Shift Y"
              value={spec.offsetY}
              min={-200}
              max={200}
              unit="px"
              onChange={(v) => updateShadow({ offsetY: v })}
            />
          </>
        ) : (
          <>
            <NumericRow
              label="Offset X"
              value={spec.offsetX}
              min={-200}
              max={200}
              unit="px"
              onChange={(v) => updateShadow({ offsetX: v })}
            />
            <NumericRow
              label="Offset Y"
              value={spec.offsetY}
              min={-200}
              max={200}
              unit="px"
              onChange={(v) => updateShadow({ offsetY: v })}
            />
            <NumericRow
              label="Blur"
              value={spec.blur}
              min={0}
              max={80}
              unit="px"
              onChange={(v) => updateShadow({ blur: v })}
            />
            <NumericRow
              label="Opacity"
              value={spec.opacity}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => updateShadow({ opacity: v })}
            />
          </>
        )}
      </div>

      {/* Actions Row */}
      <div className="grid grid-cols-4 gap-1 pt-0.5">
        <button
          type="button"
          disabled={!active}
          onClick={() => engine.copySelectionShadow()}
          className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1f222a] hover:bg-slate-50 dark:hover:bg-[#2a2e38] text-[10.5px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          title="Copy shadow style"
        >
          <ClipboardCopy className="w-3 h-3 shrink-0" />
          <span>Copy</span>
        </button>
        <button
          type="button"
          disabled={!hasShadowClipboard}
          onClick={() => engine.pasteSelectionShadow()}
          className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1f222a] hover:bg-slate-50 dark:hover:bg-[#2a2e38] text-[10.5px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          title="Paste shadow style"
        >
          <ClipboardPaste className="w-3 h-3 shrink-0" />
          <span>Paste</span>
        </button>
        <button
          type="button"
          onClick={() => engine.applySelectionShadowToLayer()}
          className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1f222a] hover:bg-slate-50 dark:hover:bg-[#2a2e38] text-[10.5px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
          title="Apply shadow to all unlocked objects on this layer"
        >
          <Layers className="w-3 h-3 shrink-0" />
          <span>Layer</span>
        </button>
        <button
          type="button"
          disabled={!active}
          onClick={() => engine.clearSelectionShadow()}
          className="h-7 px-1.5 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-300 text-[10.5px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
          title="Remove shadow"
        >
          <Trash2 className="w-3 h-3 shrink-0" />
          <span>Clear</span>
        </button>
      </div>
    </div>
  );
}

function NumericRow({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <TouchSafeSlider
        min={min}
        max={max}
        value={value}
        ariaLabel={`Shadow ${label}`}
        onChange={onChange}
        className="flex-1 min-w-0"
      />
      <div className="flex items-center bg-slate-100/90 dark:bg-[#141519] border border-slate-200 dark:border-slate-700 rounded px-1 h-6 w-14 shrink-0">
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          aria-label={`Shadow ${label} value`}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) onChange(clamp(Math.round(n), min, max));
          }}
          className="w-full min-w-0 bg-transparent text-right text-[10.5px] font-mono-num text-slate-800 dark:text-slate-100 outline-none"
        />
        <span className="text-[9px] text-slate-400 ml-0.5 select-none">{unit}</span>
      </div>
    </div>
  );
}
