export interface RulerStep {
  major: number;
  minor: number;
}

const MAJOR_CANDIDATES = [5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000];
const MINOR_DIVISOR: Record<number, number> = {
  5: 5,
  10: 5,
  20: 4,
  25: 5,
  50: 5,
  100: 5,
  200: 4,
  500: 5,
  1000: 5,
  2000: 4,
  5000: 5,
};

/**
 * Picks clean canvas-pixel tick intervals so major ticks remain at least ~48px apart
 * on screen regardless of zoom level.
 */
export function pickRulerStep(zoom: number): RulerStep {
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const minScreenPx = 48;
  for (const major of MAJOR_CANDIDATES) {
    if (major * safeZoom >= minScreenPx) {
      const div = MINOR_DIVISOR[major] ?? 5;
      return { major, minor: major / div };
    }
  }
  return { major: 5000, minor: 1000 };
}

export function formatRulerLabel(value: number): string {
  const rounded = Math.round(value);
  return Object.is(rounded, -0) ? '0' : String(rounded);
}
