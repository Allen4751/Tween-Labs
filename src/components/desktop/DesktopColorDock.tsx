import React, { useMemo, useState } from 'react';
import { ChevronDown, Palette } from 'lucide-react';
import { BASE_SWATCHES, type StudioEngine } from '../../engine/studioEngine';
import type { EngineSnapshot } from '../../types/studio';
import { ColorStudioModal } from '../ColorStudioModal';

interface DesktopColorDockProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  widthPx?: number;
}

const DESK_SPECTRUM: string[] = [
  '#000000',
  '#1f2937',
  '#374151',
  '#4b5563',
  '#6b7280',
  '#9ca3af',
  '#d1d5db',
  '#e5e7eb',
  '#f3f4f6',
  '#ffffff',
  // Warm & vibrant
  '#7f1d1d',
  '#b91c1c',
  '#dc2626',
  '#ef4444',
  '#f87171',
  '#9a3412',
  '#c2410c',
  '#ea580c',
  '#f97316',
  '#fb923c',
  '#92400e',
  '#d97706',
  '#f59e0b',
  '#facc15',
  '#fef08a',
  // Greens & teals
  '#365314',
  '#4d7c0f',
  '#65a30d',
  '#84cc16',
  '#bef264',
  '#14532d',
  '#15803d',
  '#16a34a',
  '#22c55e',
  '#86efac',
  '#134e4a',
  '#0f766e',
  '#0d9488',
  '#14b8a6',
  '#5eead4',
  // Blues, indigos, purples, pinks
  '#0c4a6e',
  '#0369a1',
  '#0284c7',
  '#0ea5e9',
  '#7dd3fc',
  '#1e3a8a',
  '#1d4ed8',
  '#2563eb',
  '#3b82f6',
  '#93c5fd',
  '#312e81',
  '#4338ca',
  '#6366f1',
  '#818cf8',
  '#c7d2fe',
  '#4c1d95',
  '#6d28d9',
  '#7c3aed',
  '#a855f7',
  '#d8b4fe',
  '#831843',
  '#be185d',
  '#db2777',
  '#ec4899',
  '#f9a8d4',
  // Skin & earth tones
  '#3b2314',
  '#6f4528',
  '#a06a43',
  '#d19c70',
  '#f2ccb0',
];

export const DesktopColorDock: React.FC<DesktopColorDockProps> = ({ engine, snap, widthPx = 34 }) => {
  const [studioOpen, setStudioOpen] = useState(false);

  const swatches = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of [...BASE_SWATCHES, ...DESK_SPECTRUM, ...snap.recentColors]) {
      const norm = c.toLowerCase();
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      list.push(norm);
    }
    return list;
  }, [snap.recentColors]);

  const shapeActive = snap.selection?.hasShape;
  const activeFill = shapeActive
    ? snap.selection?.shapeFill
      ? snap.selection.shapeFillColor || snap.fillColor
      : null
    : snap.fillShape
      ? snap.fillColor
      : null;
  const activeStroke = shapeActive ? snap.selection?.shapeColor || snap.color : snap.color;

  const cols = Math.max(1, Math.floor((widthPx - 8) / 24));

  return (
    <aside
      aria-label="Color palette dock"
      style={{ width: `min(38vw, ${widthPx}px)` }}
      className="shrink-0 h-full flex flex-col items-center bg-slate-100 dark:bg-[#1a1c22] border-l border-slate-300 dark:border-white/10 select-none z-10 overflow-hidden"
    >
      {/* Top: Open Color Studio */}
      <button
        type="button"
        onClick={() => setStudioOpen(true)}
        title="Open Color Studio (Wheel, Harmonies & Palettes)"
        aria-label="Open Color Studio"
        className="w-full h-7 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#e8472f] border-b border-slate-300/80 dark:border-white/10 cursor-pointer shrink-0 transition-colors"
      >
        <Palette className="w-3.5 h-3.5" />
      </button>

      {/* Active Fill / Outline overlapping preview */}
      <button
        type="button"
        onClick={() => setStudioOpen(true)}
        title={`Fill: ${activeFill ?? 'None'} · Outline: ${activeStroke} (click for Color Studio)`}
        aria-label="Edit active fill and outline colors"
        className="w-full h-8 relative flex items-center justify-center border-b border-slate-300/80 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer shrink-0"
      >
        {/* Outline square behind bottom-right */}
        <span
          className="absolute right-[5px] bottom-[5px] w-3.5 h-3.5 border border-slate-500/70 dark:border-white/40"
          style={{ backgroundColor: activeStroke }}
        />
        {/* Fill square top-left */}
        <span
          className="absolute left-[5px] top-[5px] w-3.5 h-3.5 border border-slate-600/80 dark:border-white/60 overflow-hidden"
          style={{
            backgroundColor: activeFill ?? '#ffffff',
          }}
        >
          {!activeFill && (
            <span className="absolute inset-0 block bg-[linear-gradient(to_top_right,transparent_44%,#dc2626_45%,#dc2626_55%,transparent_56%)]" />
          )}
        </span>
      </button>

      {/* No Fill swatch */}
      <button
        type="button"
        onClick={() => engine.applyNoFill()}
        title="No Fill (transparent)"
        aria-label="No Fill"
        className="w-[22px] h-[18px] mt-1.5 mb-1 shrink-0 relative border border-slate-400 dark:border-white/30 bg-white cursor-pointer hover:ring-1 hover:ring-[#e8472f]"
      >
        <span className="absolute inset-0 block bg-[linear-gradient(to_top_right,transparent_44%,#dc2626_45%,#dc2626_55%,transparent_56%)]" />
      </button>

      {/* Scrollable swatches column / adaptive grid */}
      <div
        className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden no-scrollbar grid gap-[2px] py-1 px-1 place-items-center content-start"
        style={{
          gridTemplateColumns:
            cols <= 1 ? 'minmax(0, 1fr)' : `repeat(auto-fill, minmax(22px, 1fr))`,
        }}
        title="Left-click: fill / brush · Right-click: outline"
      >
        {swatches.map((hex) => {
          const isFill = activeFill?.toLowerCase() === hex;
          const isStroke = activeStroke?.toLowerCase() === hex;
          return (
            <button
              key={hex}
              type="button"
              onClick={() => engine.applyPaletteColor(hex, 'auto')}
              onContextMenu={(e) => {
                e.preventDefault();
                engine.applyPaletteColor(hex, 'stroke');
              }}
              title={`${hex.toUpperCase()} · Left-click: fill/brush · Right-click: outline`}
              aria-label={`Color ${hex}`}
              className={`w-[22px] h-[18px] shrink-0 cursor-pointer border transition-transform hover:scale-110 ${
                isFill || isStroke
                  ? 'border-[#e8472f] ring-1 ring-[#e8472f] z-10'
                  : 'border-black/20 dark:border-white/15'
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}
      </div>

      {/* Bottom chevron: Expand full Color Studio */}
      <button
        type="button"
        onClick={() => setStudioOpen(true)}
        title="More colors & custom palettes"
        aria-label="More colors"
        className="w-full h-6 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#e8472f] border-t border-slate-300/80 dark:border-white/10 cursor-pointer shrink-0 transition-colors"
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      {studioOpen && (
        <ColorStudioModal engine={engine} snap={snap} onClose={() => setStudioOpen(false)} />
      )}
    </aside>
  );
};
