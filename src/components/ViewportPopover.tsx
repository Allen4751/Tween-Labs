import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { computeClampedPopoverBox, type ViewportClampStyle } from '../utils/popoverClamp';

export { computeClampedPopoverBox, type ViewportClampStyle };

interface ViewportPopoverProps {
  open?: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  anchorRect?: { left: number; right: number; top: number; bottom: number } | null;
  placement?: 'bottom' | 'top' | 'side-right' | 'side-left';
  align?: 'start' | 'end';
  gap?: number;
  pad?: number;
  widthPx?: number;
  className?: string;
  innerRef?: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}

export const ViewportPopover: React.FC<ViewportPopoverProps> = ({
  open = true,
  anchorRef,
  anchorRect,
  placement = 'bottom',
  align = 'start',
  gap = 6,
  pad = 8,
  widthPx,
  className = '',
  innerRef,
  children,
}) => {
  const localRef = useRef<HTMLDivElement>(null);
  const elRef = innerRef || localRef;
  const [box, setBox] = useState<ViewportClampStyle>({
    top: pad,
    left: pad,
    maxWidth: typeof window !== 'undefined' ? Math.max(120, window.innerWidth - pad * 2) : 320,
    maxHeight: typeof window !== 'undefined' ? Math.max(120, window.innerHeight - pad * 2) : 480,
  });

  useLayoutEffect(() => {
    if (!open) return;

    const recalc = () => {
      const el = elRef.current;
      if (!el) return;
      const vv = window.visualViewport;
      const vw = vv ? vv.width : window.innerWidth;
      const vh = vv ? vv.height : window.innerHeight;
      const aEl = anchorRef?.current;
      const r = anchorRect || (aEl ? aEl.getBoundingClientRect() : null);
      if (!r) return;
      // Measure natural size (temporarily clear maxHeight so content can expand if room exists)
      const prevMaxH = el.style.maxHeight;
      el.style.maxHeight = 'none';
      const popW = widthPx ? Math.min(widthPx, vw - pad * 2) : el.offsetWidth;
      const popH = el.scrollHeight || el.offsetHeight;
      el.style.maxHeight = prevMaxH;

      const next = computeClampedPopoverBox({
        anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
        popW,
        popH,
        vw,
        vh,
        placement,
        align,
        gap,
        pad,
      });
      setBox((prev) =>
        Math.abs(prev.top - next.top) < 0.5 &&
        Math.abs(prev.left - next.left) < 0.5 &&
        Math.abs(prev.maxWidth - next.maxWidth) < 0.5 &&
        Math.abs(prev.maxHeight - next.maxHeight) < 0.5
          ? prev
          : next,
      );
    };

    recalc();
    const el = elRef.current;
    const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(recalc) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener('resize', recalc);
    window.visualViewport?.addEventListener('resize', recalc);
    window.visualViewport?.addEventListener('scroll', recalc);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', recalc);
      window.visualViewport?.removeEventListener('resize', recalc);
      window.visualViewport?.removeEventListener('scroll', recalc);
    };
  }, [open, anchorRef, anchorRect, placement, align, gap, pad, widthPx, elRef]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={elRef}
      data-wheel-scope="true"
      style={{
        top: box.top,
        left: box.left,
        maxWidth: box.maxWidth,
        maxHeight: box.maxHeight,
        width: widthPx ? Math.min(widthPx, box.maxWidth) : undefined,
      }}
      className={`fixed z-[80] overflow-y-auto overflow-x-hidden overscroll-contain studio-scroll ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
};
