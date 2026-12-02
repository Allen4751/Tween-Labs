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
