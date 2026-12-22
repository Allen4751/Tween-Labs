import React, { useRef, useState } from 'react';
import { clampPanelSize } from '../utils/panelSizes';

interface ResizeHandleProps {
  /** 'horizontal' drags left/right to change panel width; 'vertical' drags up/down to change panel height. */
  axis: 'horizontal' | 'vertical';
  /** Invert delta direction (use true for left edge of right sidebars, or top edge of bottom docks). */
  invert?: boolean;
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  onChange: (next: number) => void;
  onCommit?: (next: number) => void;
  label: string;
  className?: string;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  axis,
  invert = false,
  value,
  min,
  max,
  defaultValue,
  onChange,
  onCommit,
  label,
  className = '',
}) => {
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ pointerId: number; coord: number; val: number } | null>(null);
  const lastValRef = useRef(value);

  const isHoriz = axis === 'horizontal';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const coord = isHoriz ? e.clientX : e.clientY;
    startRef.current = { pointerId: e.pointerId, coord, val: value };
    lastValRef.current = value;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const cur = isHoriz ? e.clientX : e.clientY;
    const rawDelta = cur - start.coord;
    const delta = invert ? -rawDelta : rawDelta;
    const next = clampPanelSize(start.val + delta, min, max);
    if (next !== lastValRef.current) {
      lastValRef.current = next;
      onChange(next);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    startRef.current = null;
    setDragging(false);
    onCommit?.(lastValRef.current);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const next = clampPanelSize(defaultValue, min, max);
    lastValRef.current = next;
    onChange(next);
    onCommit?.(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 24 : 8;
    const decKey = isHoriz ? (invert ? 'ArrowRight' : 'ArrowLeft') : invert ? 'ArrowDown' : 'ArrowUp';
    const incKey = isHoriz ? (invert ? 'ArrowLeft' : 'ArrowRight') : invert ? 'ArrowUp' : 'ArrowDown';
    if (e.key === decKey) {
      e.preventDefault();
      const next = clampPanelSize(value - step, min, max);
      onChange(next);
      onCommit?.(next);
    } else if (e.key === incKey) {
      e.preventDefault();
      const next = clampPanelSize(value + step, min, max);
      onChange(next);
      onCommit?.(next);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const next = clampPanelSize(defaultValue, min, max);
      onChange(next);
      onCommit?.(next);
    }
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={isHoriz ? 'vertical' : 'horizontal'}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      title={`${label} (drag to resize · double-click to reset)`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
      className={`group relative shrink-0 touch-none select-none z-30 flex items-center justify-center outline-none focus-visible:ring-1 focus-visible:ring-[#e8472f] ${
        isHoriz ? 'w-[7px] -mx-[3px] h-full cursor-col-resize' : 'h-[9px] -my-[4px] w-full cursor-row-resize'
      } ${className}`}
    >
      {/* Visual hairline / pill highlight on hover or active drag */}
      <span
        className={`pointer-events-none transition-colors rounded-full ${
          isHoriz ? 'w-[2px] h-full' : 'h-[2px] w-full'
        } ${
          dragging
            ? 'bg-[#e8472f]'
            : 'bg-transparent group-hover:bg-[#e8472f]/65 group-focus-visible:bg-[#e8472f]/75'
        }`}
      />
      {/* Subtle center grip pill */}
      <span
        className={`pointer-events-none absolute rounded-full transition-opacity ${
          isHoriz ? 'w-[3px] h-8' : 'h-[3px] w-10'
        } ${
          dragging
            ? 'bg-[#e8472f] opacity-100'
            : 'bg-slate-400/70 dark:bg-slate-500/80 opacity-45 group-hover:opacity-100 group-hover:bg-[#e8472f]'
        }`}
      />
    </div>
  );
};
