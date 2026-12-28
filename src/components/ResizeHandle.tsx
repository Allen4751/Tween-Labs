import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  const onChangeRef = useRef(onChange);
  const onCommitRef = useRef(onCommit);
  const boundsRef = useRef({ min, max, invert, isHoriz: axis === 'horizontal' });

  onChangeRef.current = onChange;
  onCommitRef.current = onCommit;
  boundsRef.current = { min, max, invert, isHoriz: axis === 'horizontal' };

  const isHoriz = axis === 'horizontal';

  const cleanupRef = useRef<(() => void) | null>(null);

  const endDrag = useCallback(() => {
    if (!startRef.current) return;
    const finalVal = lastValRef.current;
    startRef.current = null;
    cleanupRef.current?.();
    cleanupRef.current = null;
    delete document.body.dataset.dockDragging;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    setDragging(false);
    onCommitRef.current?.(finalVal);
  }, []);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      if (startRef.current) {
        delete document.body.dataset.dockDragging;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        startRef.current = null;
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const coord = isHoriz ? e.clientX : e.clientY;
    startRef.current = { pointerId: e.pointerId, coord, val: value };
    lastValRef.current = value;
    setDragging(true);

    // Lock body cursor/selection and block canvas drawing during resize drags
    document.body.dataset.dockDragging = '1';
    document.body.style.cursor = isHoriz ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';

    const el = e.currentTarget;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }

    const onWinMove = (ev: PointerEvent) => {
      const start = startRef.current;
      if (!start || start.pointerId !== ev.pointerId) return;
      ev.preventDefault();
      const b = boundsRef.current;
      const cur = b.isHoriz ? ev.clientX : ev.clientY;
      const rawDelta = cur - start.coord;
      const delta = b.invert ? -rawDelta : rawDelta;
      const next = clampPanelSize(start.val + delta, b.min, b.max);
      if (next !== lastValRef.current) {
        lastValRef.current = next;
        onChangeRef.current(next);
      }
    };

    const onWinEnd = (ev: PointerEvent) => {
      const start = startRef.current;
      if (!start || start.pointerId !== ev.pointerId) return;
      try {
        if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
      endDrag();
    };

    const onWinBlur = () => endDrag();
    const onWinTouchMove = (ev: TouchEvent) => {
      if (startRef.current) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    };

    window.addEventListener('pointermove', onWinMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onWinEnd, { capture: true });
    window.addEventListener('pointercancel', onWinEnd, { capture: true });
    window.addEventListener('touchmove', onWinTouchMove, { capture: true, passive: false });
    window.addEventListener('blur', onWinBlur);

    cleanupRef.current = () => {
      window.removeEventListener('pointermove', onWinMove, { capture: true });
      window.removeEventListener('pointerup', onWinEnd, { capture: true });
      window.removeEventListener('pointercancel', onWinEnd, { capture: true });
      window.removeEventListener('touchmove', onWinTouchMove, { capture: true });
      window.removeEventListener('blur', onWinBlur);
    };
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
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
      className={`group relative shrink-0 touch-none select-none z-30 flex items-center justify-center outline-none focus-visible:ring-1 focus-visible:ring-[#e8472f] ${
        isHoriz
          ? 'w-[12px] -mx-[5.5px] md:w-[8px] md:-mx-[3.5px] h-full cursor-col-resize'
          : 'h-[14px] -my-[6.5px] md:h-[10px] md:-my-[4.5px] w-full cursor-row-resize'
      } ${className}`}
    >
      {/* Visual hairline highlight on hover or active drag */}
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
          isHoriz ? 'w-[3px] h-9' : 'h-[3px] w-11'
        } ${
          dragging
            ? 'bg-[#e8472f] opacity-100'
            : 'bg-slate-400/70 dark:bg-slate-500/80 opacity-50 group-hover:opacity-100 group-hover:bg-[#e8472f]'
        }`}
      />
    </div>
  );
};
