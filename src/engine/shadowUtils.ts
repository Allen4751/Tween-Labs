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
    id: 'contact-ground',
    label: 'Contact',
    spec: {
      enabled: true,
      kind: 'cast',
      color: '#0f172a',
      opacity: 34,
      blur: 8,
      offsetX: 0,
      offsetY: 2,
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
      opacity: 30,
      blur: 6,
      offsetX: 12,
      offsetY: 4,
      scaleY: 0.44,
      skewX: -0.65,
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
    scaleY: clamp(Math.round(numOr(raw.scaleY, DEFAULT_SHADOW_SPEC.scaleY) * 100) / 100, 0.1, 1.2),
    skewX: clamp(Math.round(numOr(raw.skewX, DEFAULT_SHADOW_SPEC.skewX) * 100) / 100, -1.5, 1.5),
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
