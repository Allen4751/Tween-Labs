import type { BrushId, Point, TextSpec } from '../types/studio';
import { clamp, hexRGB } from '../utils/color';
import { trimBitmap } from './nodeUtils';

export function paintDot(g: CanvasRenderingContext2D, p: Point, w: number): void {
  g.beginPath();
  g.arc(p.x, p.y, Math.max(0.5, w / 2), 0, Math.PI * 2);
  g.fill();
}

export function paintSeg(g: CanvasRenderingContext2D, a: Point, b: Point, w: number): void {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 0.01) {
    paintDot(g, a, w);
    return;
  }
  g.lineWidth = w;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.stroke();
}

export function brushSeg(
  g: CanvasRenderingContext2D,
  a: Point,
  b: Point,
  w: number,
  color: string,
  brush: BrushId,
): void {
  if (brush === 'round') {
    g.strokeStyle = color;
    g.fillStyle = color;
    paintSeg(g, a, b, w);
    return;
  }
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const sp = Math.max(0.8, w * (brush === 'soft' ? 0.1 : brush === 'pencil' ? 0.35 : 0.12));
  const n = Math.max(1, Math.ceil(len / sp));
  const c = hexRGB(color);
  const baseAlpha = g.globalAlpha;
  g.save();
  g.fillStyle = color;
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    if (brush === 'soft') {
      const r = w * 0.75;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.30)`);
      gr.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    } else if (brush === 'pencil') {
      g.globalAlpha = baseAlpha * 0.55;
      const k = Math.max(2, Math.round(w * 0.6));
      for (let j = 0; j < k; j++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * w * 0.5;
        g.beginPath();
        g.arc(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, Math.random() * 0.7 + 0.4, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = baseAlpha;
    } else if (brush === 'chisel') {
      g.save();
      g.translate(x, y);
      g.rotate(-0.7);
      g.fillRect(-w * 0.6, -w * 0.16, w * 1.2, w * 0.32);
      g.restore();
    } else if (brush === 'calli') {
      g.beginPath();
      g.ellipse(x, y, w * 0.5, w * 0.17, -0.8, 0, Math.PI * 2);
      g.fill();
    } else if (brush === 'chalk') {
      g.globalAlpha = baseAlpha * 0.7;
      const k = Math.max(3, Math.round(w * 0.9));
      for (let j = 0; j < k; j++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * w * 0.55;
        g.fillRect(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, 1.6, 1.6);
      }
      g.globalAlpha = baseAlpha;
    }
  }
  g.restore();
}

export function paintShape(
  g: CanvasRenderingContext2D,
  t: 'line' | 'rect' | 'ellipse',
  a: Point,
  b: Point,
  w: number,
  color: string,
  fill: boolean,
): void {
  g.lineWidth = w;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = color;
  g.fillStyle = color;
  g.beginPath();
  if (t === 'line') {
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
  } else if (t === 'rect') {
    g.rect(a.x, a.y, b.x - a.x, b.y - a.y);
  } else {
    g.ellipse(
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      Math.max(0.5, Math.abs(b.x - a.x) / 2),
      Math.max(0.5, Math.abs(b.y - a.y) / 2),
      0,
      0,
      Math.PI * 2,
    );
  }
  if (fill && t !== 'line') g.fill();
  g.stroke();
}

export function renderTextToBitmap(spec: TextSpec): { bmp: HTMLCanvasElement; w: number; h: number } | null {
  const lines = spec.text.split(/\r?\n/);
  if (!lines.some((l) => l.trim().length > 0)) return null;
  const pad = Math.ceil(spec.fontSize * 0.5) + 12;
  const probe = document.createElement('canvas').getContext('2d')!;
  const fontStr = `${spec.italic ? 'italic ' : ''}${spec.bold ? 'bold ' : ''}${spec.fontSize}px ${spec.fontFamily}`;
  probe.font = fontStr;
  let maxW = 20;
  lines.forEach((l) => {
    const m = probe.measureText(l || ' ');
    maxW = Math.max(maxW, m.width);
  });
  const lineH = Math.ceil(spec.fontSize * 1.24);
  const cw = Math.min(2400, Math.ceil(maxW + pad * 2));
  const ch = Math.min(2400, Math.ceil(lines.length * lineH + pad * 2));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;
  g.font = fontStr;
  g.fillStyle = spec.color;
  g.textBaseline = 'top';
  g.textAlign = spec.align;
  const tx = spec.align === 'left' ? pad : spec.align === 'right' ? cw - pad : cw / 2;
  lines.forEach((l, i) => {
    g.fillText(l, tx, pad + i * lineH);
  });
  const trimmed = trimBitmap(c);
  if (!trimmed) return null;
  return { bmp: trimmed.c, w: trimmed.c.width, h: trimmed.c.height };
}

export function floodFillCanvas(
  L: HTMLCanvasElement,
  sx: number,
  sy: number,
  W: number,
  H: number,
  color: string,
  alpha: number,
): void {
  sx = Math.floor(sx);
  sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
  const g = L.getContext('2d')!;
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const [r, gr, b] = hexRGB(color);
  const a = Math.round(alpha * 255);
  const i0 = (sy * W + sx) * 4;
  const tr = d[i0];
  const tg = d[i0 + 1];
  const tb = d[i0 + 2];
  const ta = d[i0 + 3];
  if (ta === a && tr === r && tg === gr && tb === b) return;
  const match = (i: number) =>
    Math.abs(d[i] - tr) + Math.abs(d[i + 1] - tg) + Math.abs(d[i + 2] - tb) + Math.abs(d[i + 3] - ta) <= 48;
  const seen = new Uint8Array(W * H);
  const st: number[] = [sx, sy];
  while (st.length) {
    const y = st.pop()!;
    let x = st.pop()!;
    while (x >= 0 && !seen[y * W + x] && match((y * W + x) * 4)) x--;
    x++;
    let up = false;
    let dn = false;
    while (x < W && !seen[y * W + x] && match((y * W + x) * 4)) {
      seen[y * W + x] = 1;
      if (y > 0) {
        const m = !seen[(y - 1) * W + x] && match(((y - 1) * W + x) * 4);
        if (m && !up) {
          st.push(x, y - 1);
          up = true;
        } else if (!m) up = false;
      }
      if (y < H - 1) {
        const m = !seen[(y + 1) * W + x] && match(((y + 1) * W + x) * 4);
        if (m && !dn) {
          st.push(x, y + 1);
          dn = true;
        } else if (!m) dn = false;
      }
      x++;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (seen[p] === 1) {
        if (x > 0 && seen[p - 1] === 0) seen[p - 1] = 2;
        if (x < W - 1 && seen[p + 1] === 0) seen[p + 1] = 2;
        if (y > 0 && seen[p - W] === 0) seen[p - W] = 2;
        if (y < H - 1 && seen[p + W] === 0) seen[p + W] = 2;
      }
    }
  }
  for (let p = 0; p < W * H; p++) {
    if (seen[p] === 1) {
      const i = p * 4;
      d[i] = r;
      d[i + 1] = gr;
      d[i + 2] = b;
      d[i + 3] = a;
    } else if (seen[p] === 2) {
      const i = p * 4;
      const dstA = d[i + 3] / 255;
      if (dstA <= 0.02) {
        d[i] = r;
        d[i + 1] = gr;
        d[i + 2] = b;
        d[i + 3] = a;
      } else {
        // Composite fill behind existing anti-aliased ink edges (destination-over)
        const srcA = a / 255;
        const outA = dstA + srcA * (1 - dstA);
        if (outA > 0) {
          d[i] = Math.round((d[i] * dstA + r * srcA * (1 - dstA)) / outA);
          d[i + 1] = Math.round((d[i + 1] * dstA + gr * srcA * (1 - dstA)) / outA);
          d[i + 2] = Math.round((d[i + 2] * dstA + b * srcA * (1 - dstA)) / outA);
          d[i + 3] = Math.round(outA * 255);
        }
      }
    }
  }
  g.putImageData(img, 0, 0);
}

export interface MaskResult {
  mask: Uint8Array;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  exact?: boolean;
}

export function buildColorFamilyMask(d: Uint8ClampedArray, seeds: number[], W: number, H: number): MaskResult | null {
  const mask = new Uint8Array(W * H);
  const st: number[] = [];
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  const seed = seeds.find((q) => d[q * 4 + 3] > 24);
  if (seed == null) return null;
  if (seeds.length > 1) {
    for (const q of seeds) if (d[q * 4 + 3] > 24) mask[q] = 1;
    for (let q = 0; q < mask.length; q++) {
      if (mask[q]) {
        const x = q % W;
        const y = (q / W) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    return x1 < 0 ? null : { mask, x0, y0, x1, y1, exact: true };
  }
  const sr = d[seed * 4];
  const sg = d[seed * 4 + 1];
  const sb = d[seed * 4 + 2];
  const tol = 52;
  const match = (q: number) =>
    d[q * 4 + 3] > 24 &&
    Math.abs(d[q * 4] - sr) + Math.abs(d[q * 4 + 1] - sg) + Math.abs(d[q * 4 + 2] - sb) <= tol * 3;
  for (const q0 of seeds) {
    if (!match(q0) || mask[q0]) continue;
    mask[q0] = 1;
    st.push(q0);
  }
  if (!st.length) {
    mask[seed] = 1;
    st.push(seed);
  }
  while (st.length) {
    const q = st.pop()!;
    const x = q % W;
    const y = (q / W) | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx && dy) continue;
        const xx = x + dx;
        if (xx < 0 || xx >= W) continue;
        const n = yy * W + xx;
        if (!mask[n] && match(n)) {
          mask[n] = 1;
          st.push(n);
        }
      }
    }
  }
  return x1 < 0 ? null : { mask, x0, y0, x1, y1 };
}

export function wholeLayerMask(d: Uint8ClampedArray, W: number, H: number): MaskResult | null {
  const mask = new Uint8Array(W * H);
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let q = 0; q < mask.length; q++) {
    if (d[q * 4 + 3] > 24) {
      mask[q] = 1;
      const x = q % W;
      const y = (q / W) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { mask, x0, y0, x1, y1, exact: true };
}

export function seedNear(d: Uint8ClampedArray, x: number, y: number, r: number, W: number, H: number): number {
  let best = -1;
  let bd = 1e9;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      if (d[(yy * W + xx) * 4 + 3] > 24) {
        const q = dx * dx + dy * dy;
        if (q < bd) {
          bd = q;
          best = yy * W + xx;
        }
      }
    }
  }
  return best;
}

export interface RulerState {
  on: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function rulerVec(ruler: RulerState) {
  const dx = ruler.x2 - ruler.x1;
  const dy = ruler.y2 - ruler.y1;
  const L = Math.hypot(dx, dy) || 1;
  return { L, ux: dx / L, uy: dy / L };
}

export function projectOnRuler(ruler: RulerState, p: Point): Point {
  const v = rulerVec(ruler);
  const t = clamp((p.x - ruler.x1) * v.ux + (p.y - ruler.y1) * v.uy, 0, v.L);
  return { x: ruler.x1 + v.ux * t, y: ruler.y1 + v.uy * t };
}

export function nearRuler(ruler: RulerState, p: Point, zoom: number): boolean {
  const q = projectOnRuler(ruler, p);
  return Math.hypot(p.x - q.x, p.y - q.y) <= 20 / Math.max(0.1, zoom);
}
