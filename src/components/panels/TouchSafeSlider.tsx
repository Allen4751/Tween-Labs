import React, { useRef, useState } from 'react';

interface TouchSafeSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  ariaLabel?: string;
  className?: string;
}

function quantize(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, raw));
  const snapped = Math.round((clamped - min) / step) * step + min;
  const bounded = Math.min(max, Math.max(min, snapped));
  const decimals = step.toString().includes('.') ? step.toString().split('.')[1].length : 0;
  return Number(bounded.toFixed(decimals));
}

/**
 * Slider that prevents accidental value jumps when starting a vertical scroll swipe on touchscreens.
 * - Mouse / stylus: scrubs immediately on pointerdown.
 * - Touch: waits to see whether the gesture moves vertically (scroll -> ignore) or horizontally (scrub),
 *   or completes as a clean tap.
 */
export const TouchSafeSlider: React.FC<TouchSafeSliderProps> = ({
  value,
  min,
  max,
  step = 1,
  onChange,
  ariaLabel,
  className = 'w-full',
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [scrubbing, setScrubbing] = useState(false);

  const gestureRef = useRef<{
    mode: 'idle' | 'pending' | 'scrub' | 'scroll';
    pointerId: number;
    startX: number;
    startY: number;
    lastVal: number;
  }>({
    mode: 'idle',
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastVal: value,
  });

  const safeStep = step > 0 ? step : 1;
  const span = max - min;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;

  const valueAtClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el || span <= 0) return value;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return value;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return quantize(min + ratio * span, min, max, safeStep);
  };

  const commit = (next: number) => {
    if (next !== gestureRef.current.lastVal) {
      gestureRef.current.lastVal = next;
      onChange(next);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    gestureRef.current.pointerId = e.pointerId;
    gestureRef.current.startX = e.clientX;
    gestureRef.current.startY = e.clientY;
    gestureRef.current.lastVal = value;

    if (e.pointerType === 'touch') {
      // Hold in pending state so a vertical swipe scrolls the drawer cleanly without altering the slider.
      gestureRef.current.mode = 'pending';
      return;
    }

    gestureRef.current.mode = 'scrub';
    setScrubbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    commit(valueAtClientX(e.clientX));
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId || g.mode === 'idle' || g.mode === 'scroll') return;

    if (g.mode === 'pending') {
      const dx = Math.abs(e.clientX - g.startX);
      const dy = Math.abs(e.clientY - g.startY);
      if (dy > 6 && dy > dx * 1.1) {
        g.mode = 'scroll';
        return;
      }
      if (dx > 8 && dx > dy * 1.15) {
        g.mode = 'scrub';
        setScrubbing(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        commit(valueAtClientX(e.clientX));
      }
      return;
    }

    if (g.mode === 'scrub') {
      commit(valueAtClientX(e.clientX));
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;

    if (g.mode === 'pending') {
      const dist = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
      if (dist < 8) {
        commit(valueAtClientX(e.clientX));
      }
    }

    if (g.mode === 'scrub') {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }

    g.mode = 'idle';
    g.pointerId = -1;
    setScrubbing(false);
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gestureRef.current.pointerId === e.pointerId) {
      gestureRef.current.mode = 'idle';
      gestureRef.current.pointerId = -1;
      setScrubbing(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = quantize(value + safeStep, min, max, safeStep);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = quantize(value - safeStep, min, max, safeStep);
    else if (e.key === 'PageUp') next = quantize(value + safeStep * 10, min, max, safeStep);
    else if (e.key === 'PageDown') next = quantize(value - safeStep * 10, min, max, safeStep);
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;

    if (next !== null) {
      e.preventDefault();
      if (next !== value) onChange(next);
    }
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
      className={`relative h-5 flex items-center touch-pan-y select-none cursor-pointer outline-none group ${className}`}
    >
      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden pointer-events-none">
        <div
          className="h-full bg-[#e8472f] rounded-full transition-[width] duration-75"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div
        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#e8472f] border-2 border-white dark:border-[#1c1e24] shadow-sm pointer-events-none transition-transform ${
          scrubbing ? 'scale-125' : 'group-hover:scale-110 group-focus-visible:ring-2 group-focus-visible:ring-[#e8472f]/50'
        }`}
        style={{ left: `${pct}%` }}
      />
    </div>
  );
};
