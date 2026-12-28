import React from 'react';
import {
  BoxSelect,
  Circle,
  Eraser,
  FlipHorizontal,
  Hand,
  Lasso,
  MessageCircle,
  Minus,
  MousePointer2,
  PaintBucket,
  PenTool,
  Pipette,
  Ruler,
  Spline,
  Square,
  Type,
} from 'lucide-react';
import type { EngineSnapshot, ToolId } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';

interface DesktopToolboxProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  widthPx?: number;
}

const BSplineIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="w-[15px] h-[15px]"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 18 C 5 6, 19 6, 20 18" />
    <path d="M4 18 L 7 6 L 17 6 L 20 18" strokeDasharray="2 2" strokeWidth="1.2" opacity="0.65" />
    <circle cx="4" cy="18" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="7" cy="6" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="17" cy="6" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="20" cy="18" r="1.5" fill="currentColor" stroke="none" />
  </svg>
);

const TOOLS: { id: ToolId; label: string; shortLabel: string; key: string; icon: React.ReactNode }[] = [
  { id: 'sel', label: 'Select / Transform', shortLabel: 'Select', key: 'V', icon: <MousePointer2 className="w-[15px] h-[15px]" /> },
  { id: 'lasso', label: 'Lasso Select', shortLabel: 'Lasso', key: 'S', icon: <Lasso className="w-[15px] h-[15px]" /> },
  { id: 'marq', label: 'Marquee Box', shortLabel: 'Marquee', key: 'M', icon: <BoxSelect className="w-[15px] h-[15px]" /> },
  { id: 'curve', label: 'Bezier Curve Pen', shortLabel: 'Bezier', key: 'C', icon: <Spline className="w-[15px] h-[15px]" /> },
  { id: 'bspline', label: 'B-Spline Curve', shortLabel: 'B-Spline', key: 'P', icon: <BSplineIcon /> },
  { id: 'pen', label: 'Pen / Brush', shortLabel: 'Brush', key: 'B', icon: <PenTool className="w-[15px] h-[15px]" /> },
  { id: 'line', label: 'Line', shortLabel: 'Line', key: 'L', icon: <Minus className="w-[15px] h-[15px]" /> },
  { id: 'rect', label: 'Rectangle', shortLabel: 'Rect', key: 'R', icon: <Square className="w-[15px] h-[15px]" /> },
  { id: 'ellipse', label: 'Ellipse', shortLabel: 'Ellipse', key: 'O', icon: <Circle className="w-[15px] h-[15px]" /> },
  { id: 'text', label: 'Text', shortLabel: 'Text', key: 'T', icon: <Type className="w-[15px] h-[15px]" /> },
  { id: 'bubble', label: 'Speech Bubble', shortLabel: 'Bubble', key: 'Q', icon: <MessageCircle className="w-[15px] h-[15px]" /> },
  { id: 'fill', label: 'Paint Bucket', shortLabel: 'Fill', key: 'G', icon: <PaintBucket className="w-[15px] h-[15px]" /> },
  { id: 'pick', label: 'Eyedropper', shortLabel: 'Picker', key: 'I', icon: <Pipette className="w-[15px] h-[15px]" /> },
  { id: 'eraser', label: 'Eraser', shortLabel: 'Eraser', key: 'E', icon: <Eraser className="w-[15px] h-[15px]" /> },
  { id: 'hand', label: 'Pan Canvas', shortLabel: 'Pan', key: 'H', icon: <Hand className="w-[15px] h-[15px]" /> },
];

export const DesktopToolbox: React.FC<DesktopToolboxProps> = ({ engine, snap, widthPx = 38 }) => {
  const showLabels = widthPx >= 104;
  const twoCol = !showLabels && widthPx >= 68;

  return (
    <aside
      aria-label="Toolbox"
      style={{ width: `min(42vw, ${widthPx}px)` }}
      className="shrink-0 h-full flex flex-col items-center py-1 bg-slate-100 dark:bg-[#1a1c22] border-r border-slate-300 dark:border-white/10 select-none z-10 overflow-y-auto no-scrollbar"
    >
      <div
        className={`w-full px-1 ${
          twoCol ? 'grid grid-cols-2 gap-[2px] place-items-center' : 'flex flex-col items-center gap-[2px]'
        }`}
      >
        {TOOLS.map((t) => {
          const active = snap.tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => engine.setTool(t.id)}
              title={`${t.label} (${t.key})`}
              aria-label={t.label}
              aria-pressed={active}
              className={`${
                showLabels ? 'w-full px-2 justify-start gap-2' : 'w-[30px] justify-center'
              } h-[28px] inline-flex items-center rounded-sm cursor-pointer transition-colors shrink-0 ${
                active
                  ? 'bg-[#e8472f] text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
              }`}
            >
              <span className="shrink-0">{t.icon}</span>
              {showLabels && (
                <span className="text-[11px] font-medium truncate flex-1 text-left">{t.shortLabel}</span>
              )}
              {showLabels && <span className="text-[9.5px] font-mono opacity-55 shrink-0">{t.key}</span>}
            </button>
          );
        })}
      </div>

      <div className={`${showLabels ? 'w-[calc(100%-12px)]' : 'w-5'} my-1.5 border-t border-slate-300 dark:border-white/15 shrink-0`} />

      <div
        className={`w-full px-1 mt-auto pb-0.5 ${
          twoCol ? 'grid grid-cols-2 gap-[2px] place-items-center' : 'flex flex-col items-center gap-[2px]'
        }`}
      >
        <button
          type="button"
          onClick={() => engine.toggleRuler()}
          title="Straightedge Ruler"
          aria-label="Straightedge Ruler"
          aria-pressed={snap.rulerOn}
          className={`${
            showLabels ? 'w-full px-2 justify-start gap-2' : 'w-[30px] justify-center'
          } h-[28px] inline-flex items-center rounded-sm cursor-pointer transition-colors shrink-0 ${
            snap.rulerOn
              ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-inset ring-[#e8472f]/40'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
          }`}
        >
          <Ruler className="w-[15px] h-[15px] shrink-0" />
          {showLabels && <span className="text-[11px] font-medium truncate">Ruler</span>}
        </button>
        <button
          type="button"
          onClick={() => engine.toggleSymmetry()}
          title="Mirror / Symmetry"
          aria-label="Mirror / Symmetry"
          aria-pressed={snap.symmetryOn}
          className={`${
            showLabels ? 'w-full px-2 justify-start gap-2' : 'w-[30px] justify-center'
          } h-[28px] inline-flex items-center rounded-sm cursor-pointer transition-colors shrink-0 ${
            snap.symmetryOn
              ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-inset ring-[#e8472f]/40'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
          }`}
        >
          <FlipHorizontal className="w-[15px] h-[15px] shrink-0" />
          {showLabels && <span className="text-[11px] font-medium truncate">Mirror</span>}
        </button>
      </div>
    </aside>
  );
};
