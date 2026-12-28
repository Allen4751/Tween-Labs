import type { ObjectShadowSpec, ShadowKind } from '../types/studio';
import { clamp, normalizeHex } from '../utils/color.ts';

export const DEFAULT_SHADOW_SPEC: ObjectShadowSpec = {
  enabled: true,
  kind: 'drop',
  color: '#0f172a',
  opacity: 38,
  blur: 14,
  offsetX: 8,
  offsetY: 12,
  scaleY: 0.28,
  skewX: 0,
};

export interface ShadowPreset {
  id: string;
  label: string;
  spec: ObjectShadowSpec;
}

export const SHADOW_PRESETS: ShadowPreset[] = [
  {
    id: 'soft-drop',
    label: 'Soft Drop',
    spec: {
      enabled: true,
      kind: 'drop',
      color: '#0f172a',
      opacity: 38,
      blur: 14,
      offsetX: 8,
      offsetY: 12,
      scaleY: 0.28,
      skewX: 0,
    },
  },
  {
    id: 'hard-cel',
    label: 'Hard Cel',
    spec: {
      enabled: true,
      kind: 'drop',
      color: '#1e1b4b',
      opacity: 44,
      blur: 0,
      offsetX: 10,
      offsetY: 10,
      scaleY: 0.28,
      skewX: 0,
    },
  },
  {
    id: 'sharp-cast',
    label: 'Sharp Cast',
    spec: {
      enabled: true,
      kind: 'cast',
      color: '#0f172a',
      opacity: 42,
      blur: 0,
      offsetX: 0,
      offsetY: 0,
      scaleY: 0.45,
      skewX: 0.85,
    },
  },
  {
    id: 'contact-ground',
    label: 'Contact',
    spec: {
      enabled: true,
      kind: 'cast',
      color: '#0f172a',
      opacity: 34,
      blur: 8,
      offsetX: 0,
      offsetY: 0,
      scaleY: 0.22,
      skewX: 0,
    },
  },
  {
    id: 'long-cast',
    label: 'Long Cast',
    spec: {
      enabled: true,
      kind: 'cast',
      color: '#1e293b',
      opacity: 34,
      blur: 0,
      offsetX: 0,
      offsetY: 0,
      scaleY: 0.55,
      skewX: 1.45,
    },
  },
  {
    id: 'backlit-glow',
    label: 'Rim Glow',
    spec: {
      enabled: true,
      kind: 'drop',
      color: '#fde047',
      opacity: 72,
      blur: 18,
      offsetX: 0,
      offsetY: 0,
      scaleY: 0.28,
      skewX: 0,
    },
  },
];

export interface ShadowPt {
  x: number;
  y: number;
}

function numOr(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeShadowSpec(raw: Partial<ObjectShadowSpec> | null | undefined): ObjectShadowSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const kind: ShadowKind = raw.kind === 'cast' ? 'cast' : 'drop';
  const color = (typeof raw.color === 'string' && normalizeHex(raw.color)) || DEFAULT_SHADOW_SPEC.color;
  return {
    enabled: raw.enabled !== false,
    kind,
    color,
    opacity: clamp(Math.round(numOr(raw.opacity, DEFAULT_SHADOW_SPEC.opacity)), 0, 100),
    blur: clamp(Math.round(numOr(raw.blur, DEFAULT_SHADOW_SPEC.blur)), 0, 80),
    offsetX: clamp(Math.round(numOr(raw.offsetX, DEFAULT_SHADOW_SPEC.offsetX)), -200, 200),
    offsetY: clamp(Math.round(numOr(raw.offsetY, DEFAULT_SHADOW_SPEC.offsetY)), -200, 200),
    scaleY: clamp(Math.round(numOr(raw.scaleY, DEFAULT_SHADOW_SPEC.scaleY) * 100) / 100, -2.5, 2.5),
    skewX: clamp(Math.round(numOr(raw.skewX, DEFAULT_SHADOW_SPEC.skewX) * 100) / 100, -4, 4),
  };
}

export function cloneShadowSpec(s: ObjectShadowSpec | null | undefined): ObjectShadowSpec | null {
  return s ? normalizeShadowSpec(s) : null;
}

/**
 * Converts shadow XY offset to clockwise screen angle (0° right, 90° down, 180° left, 270° up)
 * and distance in pixels.
 */
export function shadowOffsetToAngleDist(offsetX: number, offsetY: number): { angleDeg: number; distance: number } {
  const dist = Math.hypot(offsetX, offsetY);
  const rawDeg = (Math.atan2(offsetY, offsetX) * 180) / Math.PI;
  const angleDeg = ((Math.round(rawDeg) % 360) + 360) % 360;
  return { angleDeg, distance: Math.round(dist * 10) / 10 };
}

/**
 * Converts clockwise screen angle (degrees) and distance (px) back to clamped XY offsets.
 */
export function angleDistToShadowOffset(angleDeg: number, distance: number): { offsetX: number; offsetY: number } {
  const d = clamp(distance, 0, 200);
  const rad = (angleDeg * Math.PI) / 180;
  return {
    offsetX: clamp(Math.round(Math.cos(rad) * d), -200, 200),
    offsetY: clamp(Math.round(Math.sin(rad) * d), -200, 200),
  };
}

/**
 * Andrew's monotone chain 2D convex hull.
 * Used to find exact pixel-tight ground contact anchors for rotated/scaled objects.
 */
export function computeConvexHull(pts: ShadowPt[]): ShadowPt[] {
  if (pts.length <= 2) return pts.slice();
  const sorted = pts.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: ShadowPt, a: ShadowPt, b: ShadowPt) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: ShadowPt[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: ShadowPt[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Computes the exact ground contact point (contactX, bottomY) in world coordinates
 * from a node's tight visible local hull points (relative to bitmap center).
 */
export function computeGroundContactFromHull(
  hullLocal: ShadowPt[],
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  rot: number,
): { contactX: number; bottomY: number; minY: number; visH: number } {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  let bottomY = -Infinity;
  let minY = Infinity;
  const worldPts: ShadowPt[] = new Array(hullLocal.length);

  for (let i = 0; i < hullLocal.length; i++) {
    const u = hullLocal[i].x * sx;
    const v = hullLocal[i].y * sy;
    const wx = cx + u * c - v * s;
    const wy = cy + u * s + v * c;
    worldPts[i] = { x: wx, y: wy };
    if (wy > bottomY) bottomY = wy;
    if (wy < minY) minY = wy;
  }

  let minContactX = Infinity;
  let maxContactX = -Infinity;
  const tol = 1.5;
  for (let i = 0; i < worldPts.length; i++) {
    if (bottomY - worldPts[i].y <= tol) {
      const wx = worldPts[i].x;
      if (wx < minContactX) minContactX = wx;
      if (wx > maxContactX) maxContactX = wx;
    }
  }
  const contactX = Number.isFinite(minContactX) ? (minContactX + maxContactX) * 0.5 : cx;
  const visH = Math.max(1, bottomY - minY);
  return { contactX, bottomY, minY, visH };
}

/**
 * Projects a node's tight local hull through the cast shadow transform to obtain
 * an exact world-space bounding box for scratch-canvas blur rendering.
 */
export function computeCastShadowBounds(
  hullLocal: ShadowPt[],
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  rot: number,
  contactX: number,
  bottomY: number,
  offsetX: number,
  offsetY: number,
  skewX: number,
  scaleY: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;

  for (let i = 0; i < hullLocal.length; i++) {
    const u = hullLocal[i].x * sx;
    const v = hullLocal[i].y * sy;
    const wx = cx + u * c - v * s;
    const wy = cy + u * s + v * c;
    const h = bottomY - wy;
    const px = contactX + offsetX + (wx - contactX) + skewX * h;
    const py = bottomY + offsetY + scaleY * h;
    if (px < x0) x0 = px;
    if (px > x1) x1 = px;
    if (py < y0) y0 = py;
    if (py > y1) y1 = py;
  }

  return { x0, y0, x1, y1 };
}

/**
 * Smoothly interpolates two shadow specs for object tweening.
 * If only one endpoint has an enabled shadow, fades its opacity from/to 0 cleanly.
 */
export function interpolateShadowSpec(
  a: ObjectShadowSpec | null | undefined,
  b: ObjectShadowSpec | null | undefined,
  u: number,
): ObjectShadowSpec | null {
  const aOn = a && a.enabled ? a : null;
  const bOn = b && b.enabled ? b : null;
  if (!aOn && !bOn) return null;
  if (aOn && bOn) {
    const lerp = (x: number, y: number) => x + (y - x) * u;
    return normalizeShadowSpec({
      enabled: true,
      kind: u < 0.5 ? aOn.kind : bOn.kind,
      color: u < 0.5 ? aOn.color : bOn.color,
      opacity: lerp(aOn.opacity, bOn.opacity),
      blur: lerp(aOn.blur, bOn.blur),
      offsetX: lerp(aOn.offsetX, bOn.offsetX),
      offsetY: lerp(aOn.offsetY, bOn.offsetY),
      scaleY: lerp(aOn.scaleY, bOn.scaleY),
      skewX: lerp(aOn.skewX, bOn.skewX),
    });
  }
  const src = (aOn || bOn)!;
  const op = aOn ? src.opacity * (1 - u) : src.opacity * u;
  return normalizeShadowSpec({
    ...src,
    enabled: true,
    opacity: op,
  });
}
