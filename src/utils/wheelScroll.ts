const SCROLL_OVERFLOW_RE = /^(auto|scroll|overlay)$/;

function isScrollableOverflow(val: string): boolean {
  return SCROLL_OVERFLOW_RE.test(val);
}

function normalizeDelta(delta: number, mode: number, pageSize: number): number {
  if (delta === 0) return 0;
  if (mode === 1) return delta * 32;
  if (mode === 2) return delta * (pageSize || 320);
  return delta;
}

export interface ScrollCapabilities {
  canScrollX: boolean;
  canScrollY: boolean;
}

export function getScrollCapabilities(el: HTMLElement): ScrollCapabilities {
  if (el === document.documentElement || el === document.body) {
    return { canScrollX: false, canScrollY: false };
  }
  const style = window.getComputedStyle(el);
  const canScrollX = isScrollableOverflow(style.overflowX) && el.scrollWidth > el.clientWidth + 2;
  const canScrollY = isScrollableOverflow(style.overflowY) && el.scrollHeight > el.clientHeight + 2;
  return { canScrollX, canScrollY };
}

function hasVerticalScrollAncestor(start: HTMLElement | null): boolean {
  let cur = start;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const { canScrollY } = getScrollCapabilities(cur);
    if (canScrollY) return true;
    cur = cur.parentElement;
  }
  return false;
}

function findScopeBody(scope: HTMLElement): HTMLElement | null {
  const marked = scope.querySelectorAll<HTMLElement>('[data-wheel-body="true"]');
  for (const el of marked) {
    const caps = getScrollCapabilities(el);
    if (caps.canScrollY || caps.canScrollX) return el;
  }
  const candidates = scope.querySelectorAll<HTMLElement>('.studio-scroll, [class*="overflow-y-"], [class*="overflow-x-"], [class*="overflow-auto"]');
  for (const el of candidates) {
    const caps = getScrollCapabilities(el);
    if (caps.canScrollY || caps.canScrollX) return el;
  }
  return null;
}

export function handleGlobalWheel(e: WheelEvent): void {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;

  const rawTarget = e.target as Node | null;
  const startEl = rawTarget instanceof HTMLElement ? rawTarget : rawTarget?.parentElement ?? null;
  if (!startEl) return;

  // Canvas stage handles its own wheel zoom & Shift+wheel pan
  if (startEl.closest('[data-canvas-stage="true"]')) return;

  // Let focused number inputs spin natively
  if (
    startEl.tagName === 'INPUT' &&
    (startEl as HTMLInputElement).type === 'number' &&
    document.activeElement === startEl
  ) {
    return;
  }

  // Let scrollable textareas scroll first until they hit top/bottom
  if (startEl.tagName === 'TEXTAREA') {
    const { canScrollY } = getScrollCapabilities(startEl);
    if (canScrollY) {
      const dyArea = normalizeDelta(e.deltaY, e.deltaMode, startEl.clientHeight);
      const canMove =
        (dyArea < 0 && startEl.scrollTop > 0.5) ||
        (dyArea > 0 && startEl.scrollTop + startEl.clientHeight < startEl.scrollHeight - 0.5);
      if (canMove) return;
    }
  }

  let el: HTMLElement | null = startEl;
  while (el && el !== document.body && el !== document.documentElement) {
    const caps = getScrollCapabilities(el);
    const dx = normalizeDelta(e.deltaX, e.deltaMode, el.clientWidth);
    const dy = normalizeDelta(e.deltaY, e.deltaMode, el.clientHeight);

    if (caps.canScrollX && !caps.canScrollY) {
      const delta = Math.abs(dx) > Math.abs(dy) && dx !== 0 ? dx : dy;
      if (delta !== 0) {
        const canMove =
          (delta < 0 && el.scrollLeft > 0.5) ||
          (delta > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 0.5);
        if (canMove) {
          el.scrollLeft += delta;
          e.preventDefault();
          return;
        }
        if (!hasVerticalScrollAncestor(el.parentElement)) {
          e.preventDefault();
          return;
        }
      }
    } else if (caps.canScrollY && !caps.canScrollX) {
      if (dy !== 0 && !e.shiftKey) {
        const canMove =
          (dy < 0 && el.scrollTop > 0.5) ||
          (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 0.5);
        if (canMove) {
          return;
        }
      }
    } else if (caps.canScrollX && caps.canScrollY) {
      if ((e.shiftKey && dy !== 0) || (Math.abs(dx) > Math.abs(dy) && dx !== 0)) {
        const hDelta = Math.abs(dx) > Math.abs(dy) && dx !== 0 ? dx : dy;
        const canMoveX =
          (hDelta < 0 && el.scrollLeft > 0.5) ||
          (hDelta > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 0.5);
        if (canMoveX) {
          el.scrollLeft += hDelta;
          e.preventDefault();
          return;
        }
      } else if (dy !== 0) {
        const canMoveY =
          (dy < 0 && el.scrollTop > 0.5) ||
          (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 0.5);
        if (canMoveY) {
          return;
        }
      }
    }

    if (el.dataset.wheelScope === 'true') {
      const body = findScopeBody(el);
      if (body) {
        const bCaps = getScrollCapabilities(body);
        const bdx = normalizeDelta(e.deltaX, e.deltaMode, body.clientWidth);
        const bdy = normalizeDelta(e.deltaY, e.deltaMode, body.clientHeight);
        if (bCaps.canScrollY && (!bCaps.canScrollX || !e.shiftKey) && bdy !== 0) {
          body.scrollTop += bdy;
          e.preventDefault();
          return;
        }
        if (bCaps.canScrollX) {
          const hDelta = Math.abs(bdx) > Math.abs(bdy) && bdx !== 0 ? bdx : bdy;
          if (hDelta !== 0) {
            body.scrollLeft += hDelta;
            e.preventDefault();
            return;
          }
        }
      }
      // Keep wheel trapped inside modal/window scope so it never leaks out or jumps across sibling panels
      if (el.classList.contains('fixed')) {
        e.preventDefault();
      }
      return;
    }

    el = el.parentElement;
  }
}

export function installGlobalWheelScroll(): () => void {
  document.addEventListener('wheel', handleGlobalWheel, { passive: false });
  return () => {
    document.removeEventListener('wheel', handleGlobalWheel);
  };
}
