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
import type { EngineSnapshot, ToolId } from '../types/studio';
import { BASE_SWATCHES, StudioEngine } from '../engine/studioEngine';

interface ToolRailProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
}

const TOOLS: { id: ToolId; label: string; key: string; icon: React.ReactNode }[] = [
  { id: 'sel', label: 'Select / Transform', key: 'V', icon: <MousePointer2 className="w-4 h-4" /> },
  { id: 'lasso', label: 'Lasso Select', key: 'S', icon: <Lasso className="w-4 h-4" /> },
  { id: 'marq', label: 'Marquee Box', key: 'M', icon: <BoxSelect className="w-4 h-4" /> },
  { id: 'pen', label: 'Pen / Brush', key: 'B', icon: <PenTool className="w-4 h-4" /> },
  { id: 'curve', label: 'Bezier Curve Pen', key: 'C', icon: <Spline className="w-4 h-4" /> },
  { id: 'eraser', label: 'Eraser', key: 'E', icon: <Eraser className="w-4 h-4" /> },
  { id: 'line', label: 'Line', key: 'L', icon: <Minus className="w-4 h-4" /> },
  { id: 'rect', label: 'Rectangle', key: 'R', icon: <Square className="w-4 h-4" /> },
  { id: 'ellipse', label: 'Ellipse', key: 'O', icon: <Circle className="w-4 h-4" /> },
  { id: 'text', label: 'Text Tool', key: 'T', icon: <Type className="w-4 h-4" /> },
  { id: 'bubble', label: 'Speech / Thought Bubble', key: 'Q', icon: <MessageCircle className="w-4 h-4" /> },
  { id: 'fill', label: 'Paint Bucket', key: 'G', icon: <PaintBucket className="w-4 h-4" /> },
  { id: 'pick', label: 'Eyedropper', key: 'I', icon: <Pipette className="w-4 h-4" /> },
  { id: 'hand', label: 'Pan Canvas', key: 'H', icon: <Hand className="w-4 h-4" /> },
];

export const ToolRail: React.FC<ToolRailProps> = ({ engine, snap }) => {
  return (
    <aside className="w-11 sm:w-12 md:w-[76px] py-1.5 sm:py-2 px-1 sm:px-1.5 flex flex-col items-center gap-1.5 bg-white dark:bg-[#1c1e24] border-r border-slate-200 dark:border-slate-800 shrink-0 overflow-y-auto studio-scroll select-none">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-1 w-full place-items-center">
        {TOOLS.map((t) => {
          const active = snap.tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => engine.setTool(t.id)}
              title={`${t.label} (${t.key})`}
              aria-label={t.label}
              className={`w-8 h-8 sm:w-9 sm:h-9 md:w-[30px] md:h-[30px] rounded-lg flex items-center justify-center transition cursor-pointer relative shrink-0 ${
                active
                  ? 'bg-[#e8472f] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2a2e38]'
              }`}
            >
              {t.icon}
            </button>
          );
        })}

        {/* Straight Ruler Toggle */}
        <button
          type="button"
          onClick={() => engine.toggleRuler()}
          title="Straight Ruler Guide (U)"
          aria-label="Ruler Guide"
          className={`w-8 h-8 sm:w-9 sm:h-9 md:w-[30px] md:h-[30px] rounded-lg flex items-center justify-center transition cursor-pointer shrink-0 ${
            snap.rulerOn
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2a2e38]'
          }`}
        >
          <Ruler className="w-4 h-4" />
        </button>

        {/* Vertical Mirror Symmetry Toggle */}
        <button
          type="button"
          onClick={() => engine.toggleSymmetry()}
          title="Mirror Symmetry Drawing (Y)"
          aria-label="Mirror Symmetry"
          className={`w-8 h-8 sm:w-9 sm:h-9 md:w-[30px] md:h-[30px] rounded-lg flex items-center justify-center transition cursor-pointer shrink-0 ${
            snap.symmetryOn
              ? 'bg-violet-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2a2e38]'
          }`}
        >
          <FlipHorizontal className="w-4 h-4" />
        </button>
      </div>

      <div className="w-8 md:w-12 h-px bg-slate-200 dark:bg-slate-800 my-0.5 shrink-0" />

      {/* Color Picker */}
      <label
        className="w-8 h-8 md:w-10 md:h-8 rounded-lg border-2 border-slate-300 dark:border-slate-600 cursor-pointer overflow-hidden shrink-0 shadow-inner"
        style={{ backgroundColor: snap.color }}
        title={`Color: ${snap.color}`}
      >
        <input
          type="color"
          value={snap.color}
          onChange={(e) => engine.setColor(e.target.value)}
          className="opacity-0 w-full h-full cursor-pointer"
        />
      </label>

      {/* Base Swatches */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-1 pt-0.5">
        {BASE_SWATCHES.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => engine.setColor(hex)}
            title={hex}
            className={`w-4 h-4 rounded-full border cursor-pointer transition ${
              snap.color === hex ? 'ring-2 ring-[#e8472f] scale-110' : 'border-slate-300 dark:border-slate-700'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>

      {/* Recent Colors */}
      {snap.recentColors.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-1 pt-1 border-t border-slate-200 dark:border-slate-800 mt-0.5">
          {snap.recentColors.slice(0, 6).map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => engine.setColor(hex)}
              title={`Recent: ${hex}`}
              className={`w-4 h-4 rounded-full border cursor-pointer ${
                snap.color === hex ? 'ring-2 ring-[#e8472f]' : 'border-slate-300 dark:border-slate-700'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      )}
    </aside>
  );
};
