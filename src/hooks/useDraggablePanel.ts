import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export interface PanelOffset {
  x: number;
  y: number;
}

export interface RectBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes a clamped translate offset relative to a panel's natural resting rect
 * so at least the grab bar stays reachable inside the visible viewport on both
 * desktop and mobile screens.
 */
export function clampPanelOffset(
  baseRect: RectBounds,
  offset: PanelOffset,
  vw: number,
  vh: number,
  pad = 8,
  minVisibleHeader = 44,
): PanelOffset {
  const safeVw = Math.max(200, vw);
  const safeVh = Math.max(200, vh);
  const minVisibleX = Math.min(baseRect.width, Math.max(96, baseRect.width * 0.35));

  // Keep panel horizontally reachable: left edge can go left until only minVisibleX remains,
  // right edge can go right until only minVisibleX remains.
  const minX = pad + minVisibleX - baseRect.width - baseRect.left;
  const maxX = safeVw - pad - minVisibleX - baseRect.left;

  // Keep panel top edge within [pad, safeVh - pad - minVisibleHeader] so the header is ALWAYS grabbable.
  const minY = pad - baseRect.top;
  const maxY = safeVh - pad - minVisibleHeader - baseRect.top;

  const clampedX = Math.max(Math.min(minX, maxX), Math.min(Math.max(minX, maxX), offset.x));
  const clampedY = Math.max(Math.min(minY, maxY), Math.min(Math.max(minY, maxY), offset.y));

  return {
    x: Math.round(clampedX),
    y: Math.round(clampedY),
  };
}

interface UseDraggablePanelOptions {
  /** Optional localStorage key to remember the panel position across opens. */
  persistKey?: string;
}

function readStoredOffset(key?: string): PanelOffset {
  if (!key) return { x: 0, y: 0 };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { x: 0, y: 0 };
    const p = JSON.parse(raw) as Partial<PanelOffset>;
    if (typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y)) {
      return { x: p.x, y: p.y };
    }
  } catch {
    // ignore storage errors
  }
  return { x: 0, y: 0 };
}

function writeStoredOffset(key: string | undefined, off: PanelOffset): void {
  if (!key) return;
  try {
    if (off.x === 0 && off.y === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(off));
  } catch {
    // ignore storage errors
  }
}

export function useDraggablePanel(options: UseDraggablePanelOptions = {}) {
  const { persistKey } = options;
  const panelRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState<PanelOffset>(() => readStoredOffset(persistKey));
  const [dragging, setDragging] = useState(false);

  const offsetRef = useRef(offset);
  offsetRef.current = offset;

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startOffX: number;
    startOffY: number;
    baseRect: RectBounds;
    rafId: number | null;
    liveX: number;
    liveY: number;
    handleEl: HTMLElement | null;
  } | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const getViewport = () => {
    const vv = window.visualViewport;
    return {
      vw: vv ? vv.width : window.innerWidth,
      vh: vv ? vv.height : window.innerHeight,
    };
  };

  const applyTransform = useCallback((el: HTMLElement | null, x: number, y: number) => {
    if (!el) return;
    if (x === 0 && y === 0) {
      el.style.transform = '';
    } else {
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  }, []);

  // Re-clamp on viewport resize / orientation change so modals never stay off-screen on mobile
  useEffect(() => {
    const reclamp = () => {
      const el = panelRef.current;
      if (!el || dragRef.current) return;
      const cur = offsetRef.current;
      if (cur.x === 0 && cur.y === 0) return;
      const r = el.getBoundingClientRect();
      const baseRect: RectBounds = {
        left: r.left - cur.x,
        top: r.top - cur.y,
        width: r.width,
        height: r.height,
      };
      const { vw, vh } = getViewport();
      const next = clampPanelOffset(baseRect, cur, vw, vh);
      if (next.x !== cur.x || next.y !== cur.y) {
        offsetRef.current = next;
        setOffset(next);
        applyTransform(el, next.x, next.y);
        writeStoredOffset(persistKey, next);
      }
    };
    // Initial clamp after mount for persisted drawer positions
    const raf = requestAnimationFrame(reclamp);
    window.addEventListener('resize', reclamp);
    window.visualViewport?.addEventListener('resize', reclamp);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', reclamp);
      window.visualViewport?.removeEventListener('resize', reclamp);
    };
  }, [applyTransform, persistKey]);

  // Clean up if unmounted mid-drag
  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      if (dragRef.current) {
        if (dragRef.current.rafId != null) cancelAnimationFrame(dragRef.current.rafId);
        dragRef.current = null;
        delete document.body.dataset.dockDragging;
        document.body.style.userSelect = '';
      }
    };
  }, []);

  const resetPosition = useCallback(() => {
    const zero = { x: 0, y: 0 };
    offsetRef.current = zero;
    setOffset(zero);
    applyTransform(panelRef.current, 0, 0);
    writeStoredOffset(persistKey, zero);
  }, [applyTransform, persistKey]);

  const onDragStart = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, select, textarea, a, [role="slider"], [data-no-drag="true"]')) {
        return;
      }
      const el = panelRef.current;
      if (!el) return;

      e.preventDefault();
      e.stopPropagation();

      const cur = offsetRef.current;
      const r = el.getBoundingClientRect();
      const baseRect: RectBounds = {
        left: r.left - cur.x,
        top: r.top - cur.y,
        width: r.width,
        height: r.height,
      };
      const handleEl = e.currentTarget;

      dragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startOffX: cur.x,
        startOffY: cur.y,
        baseRect,
        rafId: null,
        liveX: cur.x,
        liveY: cur.y,
        handleEl,
      };

      document.body.dataset.dockDragging = '1';
      document.body.style.userSelect = 'none';
      setDragging(true);

      try {
        handleEl.setPointerCapture(e.pointerId);
      } catch {
        // window capture listeners still track smoothly
      }

      const endDrag = () => {
        const d = dragRef.current;
        if (!d) return;
        if (d.rafId != null) cancelAnimationFrame(d.rafId);
        const finalOff = { x: d.liveX, y: d.liveY };
        dragRef.current = null;
        cleanupRef.current?.();
        cleanupRef.current = null;
        delete document.body.dataset.dockDragging;
        document.body.style.userSelect = '';
        setDragging(false);
        offsetRef.current = finalOff;
        setOffset(finalOff);
        writeStoredOffset(persistKey, finalOff);
      };

      const onWinMove = (ev: PointerEvent) => {
        const d = dragRef.current;
        if (!d || d.pointerId !== ev.pointerId) return;
        ev.preventDefault();
        const rawNext: PanelOffset = {
          x: d.startOffX + (ev.clientX - d.startClientX),
          y: d.startOffY + (ev.clientY - d.startClientY),
        };
        const { vw, vh } = getViewport();
        const clamped = clampPanelOffset(d.baseRect, rawNext, vw, vh);
        d.liveX = clamped.x;
        d.liveY = clamped.y;
        if (d.rafId == null) {
          d.rafId = requestAnimationFrame(() => {
            const curDrag = dragRef.current;
            if (!curDrag) return;
            curDrag.rafId = null;
            applyTransform(panelRef.current, curDrag.liveX, curDrag.liveY);
          });
        }
      };

      const onWinEnd = (ev: PointerEvent) => {
        const d = dragRef.current;
        if (!d || d.pointerId !== ev.pointerId) return;
        try {
          if (handleEl.hasPointerCapture(ev.pointerId)) {
            handleEl.releasePointerCapture(ev.pointerId);
          }
        } catch {
          // ignore
        }
        endDrag();
      };

      const onWinTouchMove = (ev: TouchEvent) => {
        if (dragRef.current) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      };

      const onWinBlur = () => endDrag();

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
    },
    [applyTransform, persistKey],
  );

  const panelStyle: React.CSSProperties | undefined =
    offset.x !== 0 || offset.y !== 0
      ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }
      : undefined;

  const dragHandleProps = {
    onPointerDown: onDragStart,
    onDoubleClick: (e: React.MouseEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, select, textarea, a, [role="slider"]')) return;
      resetPosition();
    },
    title: 'Drag to move · Double-click to reset position',
  };

  return {
    panelRef,
    panelStyle,
    dragHandleProps,
    dragging,
    offset,
    resetPosition,
  };
}
