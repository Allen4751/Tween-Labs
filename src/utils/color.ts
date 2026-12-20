export function hexRGB(h: string): [number, number, number] {
  const clean = /^#[0-9a-f]{6}$/i.test(h) ? h : '#1b1f2a';
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

export function shadeHex(hex: string, factor: number): string {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#1b1f2a';
  const n = parseInt(clean.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round((n >> 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

export function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}

export function isValidHex(c: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(c);
}

export function rgbToHex(r: number, g: number, b: number): string {
  const cr = clamp(Math.round(r), 0, 255);
  const cg = clamp(Math.round(g), 0, 255);
  const cb = clamp(Math.round(b), 0, 255);
  return (
    '#' +
    ((1 << 24) + (cr << 16) + (cg << 8) + cb)
      .toString(16)
      .slice(1)
  );
}

export function normalizeHex(raw: string): string | null {
  const s = raw.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) {
    return `#${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`.toLowerCase();
  }
  if (/^[0-9a-f]{6}$/i.test(s)) {
    return `#${s}`.toLowerCase();
  }
  return null;
}

