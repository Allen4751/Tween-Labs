import type { BSplineNode, BrushId, CurveAnchor, Point, ShapeSpec, TextSpec } from '../types/studio';
import { clamp, hexRGB } from '../utils/color';
import { traceBSplinePath } from './bspline';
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
  if (brush === 'marker') {
    const baseAlpha = g.globalAlpha;
    g.save();
    g.globalAlpha = baseAlpha * 0.78;
    g.strokeStyle = color;
    g.lineWidth = w * 1.15;
    g.lineCap = 'square';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
    g.restore();
    return;
  }
  if (brush === 'highlighter') {
    const baseAlpha = g.globalAlpha;
    g.save();
    g.globalAlpha = Math.min(0.32, baseAlpha * 0.34);
    g.strokeStyle = color;
    g.lineWidth = Math.max(8, w * 1.8);
    g.lineCap = 'butt';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
    g.restore();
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
      g.globalAlpha = baseAlpha * 0.6;
      const k = Math.max(4, Math.round(w * 0.85));
      for (let j = 0; j < k; j++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * w * 0.5;
        g.beginPath();
        g.arc(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, Math.random() * 0.75 + 0.45, 0, Math.PI * 2);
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
  fillColor?: string,
  strokeOn = true,
): void {
  const effectiveStroke = t === 'line' ? true : strokeOn || !fill;
  g.lineWidth = Math.max(1, w);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = color;
  g.fillStyle = fillColor || color;
  g.beginPath();
  if (t === 'line') {
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
  } else if (t === 'rect') {
    const x0 = Math.min(a.x, b.x);
    const y0 = Math.min(a.y, b.y);
    const rw = Math.abs(b.x - a.x);
    const rh = Math.abs(b.y - a.y);
    g.rect(x0, y0, rw, rh);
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
  if (effectiveStroke) g.stroke();
}

export function renderShapeToBitmap(
  sh: ShapeSpec,
): { bmp: HTMLCanvasElement; w: number; h: number; cx0: number; cy0: number } | null {
  if (sh.t === 'curve' && sh.curveAnchors && sh.curveAnchors.length >= 2) {
    const anchors: CurveAnchor[] = sh.curveAnchors;
    const closed = !!sh.closed && anchors.length >= 3;
    const strokeOn = !closed || sh.stroke !== false || !sh.fill;
    const pad = Math.ceil((strokeOn ? Math.max(1, sh.size) : 0) / 2) + 8;
    let minX = 1e9;
    let minY = 1e9;
    let maxX = -1e9;
    let maxY = -1e9;
    for (const pt of anchors) {
      minX = Math.min(minX, pt.x);
      minY = Math.min(minY, pt.y);
      maxX = Math.max(maxX, pt.x);
      maxY = Math.max(maxY, pt.y);
      if (pt.hx != null && pt.hy != null) {
        minX = Math.min(minX, pt.hx, pt.x * 2 - pt.hx);
        minY = Math.min(minY, pt.hy, pt.y * 2 - pt.hy);
        maxX = Math.max(maxX, pt.hx, pt.x * 2 - pt.hx);
        maxY = Math.max(maxY, pt.hy, pt.y * 2 - pt.hy);
      }
    }
    const cw = clamp(Math.ceil(maxX - minX) + pad * 2, 4, 4096);
    const ch = clamp(Math.ceil(maxY - minY) + pad * 2, 4, 4096);
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const g = c.getContext('2d')!;
    const ox = minX - pad;
    const oy = minY - pad;
    g.save();
    g.translate(-ox, -oy);
    g.lineWidth = Math.max(1, sh.size);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = sh.color;
    g.fillStyle = sh.fillColor || sh.color;
    g.beginPath();
    g.moveTo(anchors[0].x, anchors[0].y);
    for (let i = 1; i < anchors.length; i++) {
      const prev = anchors[i - 1];
      const curr = anchors[i];
      const cp1x = prev.hx ?? prev.x;
      const cp1y = prev.hy ?? prev.y;
      const cp2x = curr.hx != null ? curr.x * 2 - curr.hx : curr.x;
      const cp2y = curr.hy != null ? curr.y * 2 - curr.hy : curr.y;
      g.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, curr.x, curr.y);
    }
    if (closed) {
      const prev = anchors[anchors.length - 1];
      const curr = anchors[0];
      const cp1x = prev.hx ?? prev.x;
      const cp1y = prev.hy ?? prev.y;
      const cp2x = curr.hx != null ? curr.x * 2 - curr.hx : curr.x;
      const cp2y = curr.hy != null ? curr.y * 2 - curr.hy : curr.y;
      g.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, curr.x, curr.y);
      g.closePath();
      if (sh.fill) g.fill();
    }
    if (strokeOn) g.stroke();
    g.restore();
    const tr = trimBitmap(c);
    c.width = 0;
    c.height = 0;
    if (!tr) return null;
    return {
      bmp: tr.c,
      w: tr.c.width,
      h: tr.c.height,
      cx0: ox + tr.x0 + tr.c.width / 2,
      cy0: oy + tr.y0 + tr.c.height / 2,
    };
  }

  if (sh.t === 'bspline' && sh.bsplineNodes && sh.bsplineNodes.length >= 2) {
    const nodes: BSplineNode[] = sh.bsplineNodes;
    const closed = !!sh.closed && nodes.length >= 3;
    const strokeOn = !closed || sh.stroke !== false || !sh.fill;
    const pad = Math.ceil((strokeOn ? Math.max(1, sh.size) : 0) / 2) + 8;
    let minX = 1e9;
    let minY = 1e9;
    let maxX = -1e9;
    let maxY = -1e9;
    for (const pt of nodes) {
      minX = Math.min(minX, pt.x);
      minY = Math.min(minY, pt.y);
      maxX = Math.max(maxX, pt.x);
      maxY = Math.max(maxY, pt.y);
    }
    const cw = clamp(Math.ceil(maxX - minX) + pad * 2, 4, 4096);
    const ch = clamp(Math.ceil(maxY - minY) + pad * 2, 4, 4096);
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const g = c.getContext('2d')!;
    const ox = minX - pad;
    const oy = minY - pad;
    g.save();
    g.translate(-ox, -oy);
    g.lineWidth = Math.max(1, sh.size);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = sh.color;
    g.fillStyle = sh.fillColor || sh.color;
    if (traceBSplinePath(g, nodes, closed)) {
      if (closed && sh.fill) g.fill();
      if (strokeOn) g.stroke();
    }
    g.restore();
    const tr = trimBitmap(c);
    c.width = 0;
    c.height = 0;
    if (!tr) return null;
    return {
      bmp: tr.c,
      w: tr.c.width,
      h: tr.c.height,
      cx0: ox + tr.x0 + tr.c.width / 2,
      cy0: oy + tr.y0 + tr.c.height / 2,
    };
  }

  if (sh.t !== 'line' && sh.t !== 'rect' && sh.t !== 'ellipse') return null;
  const strokeOn = sh.t === 'line' ? true : sh.stroke !== false || !sh.fill;
  const pad = Math.ceil((strokeOn ? Math.max(1, sh.size) : 0) / 2) + 4;
  const minX = Math.min(sh.a.x, sh.b.x);
  const minY = Math.min(sh.a.y, sh.b.y);
  const maxX = Math.max(sh.a.x, sh.b.x);
  const maxY = Math.max(sh.a.y, sh.b.y);
  const cw = clamp(Math.ceil(maxX - minX) + pad * 2, 4, 4096);
  const ch = clamp(Math.ceil(maxY - minY) + pad * 2, 4, 4096);
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;
  const ox = minX - pad;
  const oy = minY - pad;
  g.save();
  g.translate(-ox, -oy);
  paintShape(
    g,
    sh.t,
    sh.a,
    sh.b,
    sh.size,
    sh.color,
    sh.fill,
    sh.fillColor || sh.color,
    sh.stroke !== false,
  );
  g.restore();
  const tr = trimBitmap(c);
  c.width = 0;
  c.height = 0;
  if (!tr) return null;
  return {
    bmp: tr.c,
    w: tr.c.width,
    h: tr.c.height,
    cx0: ox + tr.x0 + tr.c.width / 2,
    cy0: oy + tr.y0 + tr.c.height / 2,
  };
}

export function renderTextToBitmap(spec: TextSpec): { bmp: HTMLCanvasElement; w: number; h: number } | null {
  const lines = spec.text.split(/\r?\n/);
  if (!lines.some((l) => l.trim().length > 0)) return null;
  const outW = Math.max(0, spec.outlineWidth || 0);
  const pad = Math.ceil(spec.fontSize * 0.5 + outW) + 12;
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
  g.textBaseline = 'top';
  g.textAlign = spec.align;
  const tx = spec.align === 'left' ? pad : spec.align === 'right' ? cw - pad : cw / 2;
  if (outW > 0 && spec.outlineColor) {
    g.strokeStyle = spec.outlineColor;
    g.lineWidth = outW * 2;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    lines.forEach((l, i) => {
      g.strokeText(l, tx, pad + i * lineH);
    });
  }
  g.fillStyle = spec.color;
  lines.forEach((l, i) => {
    g.fillText(l, tx, pad + i * lineH);
  });
  const trimmed = trimBitmap(c);
  c.width = 0;
  c.height = 0;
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
  tolerance = 44,
  gapClose = 0,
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
  const transparentSeed = ta < 16;
  const tolSum = clamp(Math.round(tolerance), 4, 240);
  const tolA = clamp(Math.round(tolSum * 0.8), 12, 180);

  // Optional gap-closing barrier mask: dilate non-matching edge pixels by `gapClose` px
  // so small openings in ink lines do not leak fill across the whole canvas.
  const gRad = clamp(Math.round(gapClose), 0, 4);
  let barrier: Uint8Array | null = null;
  if (gRad > 0 && transparentSeed) {
    const raw = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) {
      if (d[p * 4 + 3] > 24) raw[p] = 1;
    }
    const dil = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - gRad);
      const y1 = Math.min(H - 1, y + gRad);
      for (let x = 0; x < W; x++) {
        if (!raw[y * W + x]) continue;
        const x0 = Math.max(0, x - gRad);
        const x1 = Math.min(W - 1, x + gRad);
        for (let yy = y0; yy <= y1; yy++) {
          const row = yy * W;
          for (let xx = x0; xx <= x1; xx++) dil[row + xx] = 1;
        }
      }
    }
    barrier = dil;
  }

  const match = (i: number) => {
    const p = i >> 2;
    if (barrier && barrier[p]) return false;
    if (transparentSeed) return d[i + 3] <= 24;
    return (
      Math.abs(d[i + 3] - ta) <= tolA &&
      Math.abs(d[i] - tr) + Math.abs(d[i + 1] - tg) + Math.abs(d[i + 2] - tb) <= tolSum
    );
  };
  const seen = new Uint8Array(W * H);
  // If the seed itself falls inside the dilated barrier margin, still fill directly when open
  if (barrier && barrier[sy * W + sx] && d[i0 + 3] <= 24) {
    barrier = null;
  }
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
  // If gap closing was active, expand the filled mask back up to the true ink edge
  // using 8-neighbor steps to match the square barrier dilation and avoid diagonal pinholes.
  if (gRad > 0 && transparentSeed && barrier) {
    for (let step = 0; step < gRad; step++) {
      const next = seen.slice();
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = y * W + x;
          if (seen[p] !== 1) continue;
          const x0 = Math.max(0, x - 1);
          const x1 = Math.min(W - 1, x + 1);
          const y0 = Math.max(0, y - 1);
          const y1 = Math.min(H - 1, y + 1);
          for (let yy = y0; yy <= y1; yy++) {
            const row = yy * W;
            for (let xx = x0; xx <= x1; xx++) {
              const np = row + xx;
              if (next[np] === 0 && d[np * 4 + 3] <= 24) next[np] = 1;
            }
          }
        }
      }
      seen.set(next);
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
  const t = (p.x - ruler.x1) * v.ux + (p.y - ruler.y1) * v.uy;
  return { x: ruler.x1 + v.ux * t, y: ruler.y1 + v.uy * t };
}

export function nearRuler(ruler: RulerState, p: Point, zoom: number): boolean {
  const q = projectOnRuler(ruler, p);
  return Math.hypot(p.x - q.x, p.y - q.y) <= 20 / Math.max(0.1, zoom);
}
