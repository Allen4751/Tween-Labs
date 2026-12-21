export interface ViewportClampStyle {
  top: number;
  left: number;
  maxWidth: number;
  maxHeight: number;
}

/**
 * Pure clamping math shared across tests and popovers so no fixed menu
 * can ever render outside the visible viewport.
 */
export function computeClampedPopoverBox(opts: {
  anchor: { left: number; right: number; top: number; bottom: number };
  popW: number;
  popH: number;
  vw: number;
  vh: number;
  placement: 'bottom' | 'top' | 'side-right' | 'side-left';
  align?: 'start' | 'end';
  gap?: number;
  pad?: number;
}): ViewportClampStyle {
  const { anchor, popW, popH, vw, vh, placement, align = 'start', gap = 6, pad = 8 } = opts;
  const maxWidth = Math.max(120, vw - pad * 2);
  const w = Math.min(popW, maxWidth);

  let left: number;
  let top: number;
  let maxHeight = Math.max(80, vh - pad * 2);

  if (placement === 'side-right' || placement === 'side-left') {
    const rightSpace = vw - anchor.right - gap - pad;
    const leftSpace = anchor.left - gap - pad;
    if (placement === 'side-right') {
      if (rightSpace >= Math.min(w, 180) || rightSpace >= leftSpace) {
        left = anchor.right + gap;
      } else {
        left = anchor.left - gap - w;
      }
    } else {
      if (leftSpace >= Math.min(w, 180) || leftSpace >= rightSpace) {
        left = anchor.left - gap - w;
      } else {
        left = anchor.right + gap;
      }
    }
    left = Math.max(pad, Math.min(left, vw - w - pad));
    const idealTop = anchor.top - 8;
    top = Math.max(pad, Math.min(idealTop, vh - Math.min(popH, maxHeight) - pad));
    maxHeight = Math.max(80, vh - top - pad);
    if (popH > maxHeight && top > pad) {
      top = Math.max(pad, vh - Math.min(popH, vh - pad * 2) - pad);
      maxHeight = Math.max(80, vh - top - pad);
    }
  } else {
    left = align === 'end' ? anchor.right - w : anchor.left;
    left = Math.max(pad, Math.min(left, vw - w - pad));

    const spaceBelow = vh - anchor.bottom - gap - pad;
    const spaceAbove = anchor.top - gap - pad;

    if (placement === 'top') {
      if (spaceAbove >= popH || spaceAbove >= spaceBelow) {
        maxHeight = Math.max(80, spaceAbove);
        const effH = Math.min(popH, maxHeight);
        top = Math.max(pad, anchor.top - gap - effH);
      } else {
        maxHeight = Math.max(80, spaceBelow);
        top = Math.min(vh - pad - Math.min(popH, maxHeight), anchor.bottom + gap);
      }
    } else {
      if (spaceBelow >= popH || spaceBelow >= spaceAbove) {
        maxHeight = Math.max(80, spaceBelow);
        top = Math.max(pad, anchor.bottom + gap);
      } else {
        maxHeight = Math.max(80, spaceAbove);
        const effH = Math.min(popH, maxHeight);
        top = Math.max(pad, anchor.top - gap - effH);
      }
    }

    // Final hard clamp so bottom edge never leaves [pad, vh - pad]
    const finalH = Math.min(popH, maxHeight);
    if (top + finalH > vh - pad) top = Math.max(pad, vh - pad - finalH);
    if (top < pad) {
      top = pad;
      maxHeight = Math.max(80, vh - pad * 2);
    }
  }

  return { top, left, maxWidth, maxHeight };
}
