import type {
  EasingId,
  FrameData,
  FrameFx,
  LayerCanvas,
  LayerMeta,
  Point,
  SceneNode,
} from '../types/studio';
import { clamp } from '../utils/color';

export const EASE_MAP: Record<EasingId, (t: number) => number> = {
  back: (t) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  },
  bounce: (t) => {
    const n = 7.5625;
    const d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
  elastic: (t) =>
    t === 0 || t === 1
      ? t
      : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
  linear: (t) => t,
  inout: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  custom: (t) => t * t * (3 - 2 * t),
};

export function evalCubicBezier(t: number, x1: number, y1: number, x2: number, y2: number): number {
  const u = clamp(t, 0, 1);
  if (u === 0 || u === 1) return u;
  let lo = 0;
  let hi = 1;
  let mid = u;
  for (let i = 0; i < 16; i++) {
    mid = (lo + hi) * 0.5;
    const inv = 1 - mid;
    const x = 3 * inv * inv * mid * x1 + 3 * inv * mid * mid * x2 + mid * mid * mid;
    if (Math.abs(x - u) < 1e-4) break;
    if (x < u) lo = mid;
    else hi = mid;
  }
  const inv = 1 - mid;
  return 3 * inv * inv * mid * y1 + 3 * inv * mid * mid * y2 + mid * mid * mid;
}

export const FX_DEF: FrameFx = {
  bri: 100,
  con: 100,
  sat: 100,
  hue: 0,
  blur: 0,
  op: 100,
  rot: 0,
  zoom: 100,
  fh: 0,
  fv: 0,
  inv: 0,
};

export const FX_NUM_KEYS: (keyof FrameFx)[] = ['bri', 'con', 'sat', 'hue', 'blur', 'op', 'rot', 'zoom'];
export const FX_BOOL_KEYS: (keyof FrameFx)[] = ['fh', 'fv', 'inv'];

export function colorFxActive(fx: FrameFx | null | undefined): boolean {
  return (
    !!fx &&
    (fx.bri !== 100 ||
      fx.con !== 100 ||
      fx.sat !== 100 ||
      fx.hue !== 0 ||
      fx.blur > 0 ||
      fx.op !== 100 ||
      !!fx.inv)
  );
}

export function fxActive(fx: FrameFx | null | undefined): boolean {
  return (
    !!fx &&
    (colorFxActive(fx) || fx.rot !== 0 || fx.zoom !== 100 || !!fx.fh || !!fx.fv)
  );
}

export function cleanFx(x: Partial<FrameFx> | null | undefined): FrameFx | null {
  if (!x || typeof x !== 'object') return null;
  const o: FrameFx = Object.assign({}, FX_DEF);
  FX_NUM_KEYS.forEach((k) => {
    const v = Number(x[k]);
    if (Number.isFinite(v)) o[k] = v;
  });
  FX_BOOL_KEYS.forEach((k) => {
    o[k] = x[k] ? 1 : 0;
  });
  o.bri = clamp(o.bri, 0, 300);
  o.con = clamp(o.con, 0, 300);
  o.sat = clamp(o.sat, 0, 400);
  o.hue = clamp(o.hue, -180, 180);
  o.blur = clamp(o.blur, 0, 20);
  o.op = clamp(o.op, 5, 100);
  o.rot = clamp(o.rot, -180, 180);
  o.zoom = clamp(o.zoom, 25, 300);
  return fxActive(o) ? o : null;
}

export function cloneFx(x: FrameFx | null | undefined): FrameFx | null {
  return x ? Object.assign({}, x) : null;
}

let objCounter = 1;
export function nextOid(): string {
  return 'o' + objCounter++ + '_' + Date.now().toString(36).slice(-4);
}

export function makeCanvas(w: number, h: number): LayerCanvas {
  const c = document.createElement('canvas') as LayerCanvas;
  c.width = w;
  c.height = h;
  return c;
}

export function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}

export function cloneNode(n: SceneNode): SceneNode {
  const c = Object.assign({}, n);
  if (n.shape) c.shape = Object.assign({}, n.shape);
  if (n.textSpec) c.textSpec = Object.assign({}, n.textSpec);
  if (n.kids) c.kids = n.kids.map(cloneNode);
  return c;
}

export function cloneMetaList(m: LayerMeta[]): LayerMeta[] {
  return m.map((x) => Object.assign({}, x));
}

export function objsOf(c: LayerCanvas): SceneNode[] {
  return c._objs || (c._objs = []);
}

export function snapObjs(c: LayerCanvas): SceneNode[] {
  return (c._objs || []).map(cloneNode);
}

function cloneNodeDeep(n: SceneNode): SceneNode {
  const c = cloneNode(n);
  c.bmp = cloneCanvas(n.bmp);
  if (n.kids) c.kids = n.kids.map(cloneNodeDeep);
  return c;
}

export function snapObjsDeep(c: LayerCanvas): SceneNode[] {
  return (c._objs || []).map(cloneNodeDeep);
}

export function cloneLayer(src: LayerCanvas, w: number, h: number): LayerCanvas {
  const c = makeCanvas(w, h);
  c.getContext('2d')!.drawImage(src, 0, 0);
  if (src._objs && src._objs.length) c._objs = src._objs.map(cloneNode);
  return c;
}

export function cloneFrame(src: FrameData, w: number, h: number): FrameData {
  const f: FrameData = {
    layers: src.layers.map((l) => cloneLayer(l, w, h)),
    meta: cloneMetaList(src.meta),
    hold: src.hold || 1,
    fx: cloneFx(src.fx),
  };
  if (src.cam) f.cam = Object.assign({}, src.cam);
  return f;
}

export function paintNode(g: CanvasRenderingContext2D, n: SceneNode, layerAlpha: number): void {
  g.save();
  g.globalAlpha = (n.alpha == null ? 1 : n.alpha) * layerAlpha;
  g.translate(n.cx, n.cy);
  g.rotate(n.rot || 0);
  g.scale(n.sx, n.sy);
  g.imageSmoothingQuality = 'high';
  g.drawImage(n.bmp, -n.w / 2, -n.h / 2);
  g.restore();
}

export function nodeBounds(n: SceneNode): { x0: number; y0: number; x1: number; y1: number } {
  const c = Math.cos(n.rot || 0);
  const s = Math.sin(n.rot || 0);
  const hw = (n.w * Math.abs(n.sx)) / 2;
  const hh = (n.h * Math.abs(n.sy)) / 2;
  const rx = Math.abs(hw * c) + Math.abs(hh * s);
  const ry = Math.abs(hw * s) + Math.abs(hh * c);
  return { x0: n.cx - rx, y0: n.cy - ry, x1: n.cx + rx, y1: n.cy + ry };
}

export function composeChild(g: { cx: number; cy: number; sx: number; sy: number; rot: number; bx?: number; by?: number; alpha?: number }, k: SceneNode): SceneNode {
  const c = Math.cos(g.rot || 0);
  const s = Math.sin(g.rot || 0);
  const dx = (k.cx - (g.bx || 0)) * g.sx;
  const dy = (k.cy - (g.by || 0)) * g.sy;
  const m = cloneNode(k);
  m.cx = g.cx + dx * c - dy * s;
  m.cy = g.cy + dx * s + dy * c;
  m.rot = (k.rot || 0) + (g.rot || 0);
  m.sx = k.sx * g.sx;
  m.sy = k.sy * g.sy;
  m.alpha = (k.alpha == null ? 1 : k.alpha) * (g.alpha == null ? 1 : g.alpha);
  return m;
}

export function makeGroupNode(nodes: SceneNode[], temp: boolean, wLimit: number, hLimit: number): SceneNode {
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  nodes.forEach((n) => {
    const b = nodeBounds(n);
    x0 = Math.min(x0, b.x0);
    y0 = Math.min(y0, b.y0);
    x1 = Math.max(x1, b.x1);
    y1 = Math.max(y1, b.y1);
  });
  x0 = Math.floor(Math.max(x0, -wLimit));
  y0 = Math.floor(Math.max(y0, -hLimit));
  x1 = Math.ceil(Math.min(x1, 2 * wLimit));
  y1 = Math.ceil(Math.min(y1, 2 * hLimit));
  const w = Math.max(2, x1 - x0);
  const h = Math.max(2, y1 - y0);
  const bmp = document.createElement('canvas');
  bmp.width = w;
  bmp.height = h;
  const g = bmp.getContext('2d')!;
  g.translate(-x0, -y0);
  nodes.forEach((n) => paintNode(g, n, 1));
  return {
    id: nextOid(),
    name: temp ? `${nodes.length} objects` : 'Group',
    bmp,
    w,
    h,
    cx: x0 + w / 2,
    cy: y0 + h / 2,
    sx: 1,
    sy: 1,
    rot: 0,
    alpha: 1,
    kids: nodes,
    bx: x0 + w / 2,
    by: y0 + h / 2,
    temp: !!temp,
  };
}

export function hitNode(n: SceneNode, p: Point, tol: number): boolean {
  const c = Math.cos(n.rot || 0);
  const s = Math.sin(n.rot || 0);
  const dx = p.x - n.cx;
  const dy = p.y - n.cy;
  const u = (dx * c + dy * s) / n.sx + n.w / 2;
  const v = (-dx * s + dy * c) / n.sy + n.h / 2;
  const tx = tol / Math.abs(n.sx);
  const ty = tol / Math.abs(n.sy);
  if (u < -tx || v < -ty || u > n.w + tx || v > n.h + ty) return false;
  const r = Math.max(1, Math.ceil(Math.max(tx, ty)));
  const x0 = Math.max(0, Math.floor(u - r));
  const y0 = Math.max(0, Math.floor(v - r));
  const x1 = Math.min(n.w, Math.ceil(u + r));
  const y1 = Math.min(n.h, Math.ceil(v + r));
  if (x1 <= x0 || y1 <= y0) return false;
  const d = n.bmp.getContext('2d')!.getImageData(x0, y0, x1 - x0, y1 - y0).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 24) return true;
  return false;
}

export function pointInPoly(pt: Point, poly: Point[]): boolean {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) {
      ins = !ins;
    }
  }
  return ins;
}

export function nodeIntersectsPoly(n: SceneNode, poly: Point[]): boolean {
  if (pointInPoly({ x: n.cx, y: n.cy }, poly)) return true;
  const b = nodeBounds(n);
  const corners: Point[] = [
    { x: b.x0, y: b.y0 },
    { x: b.x1, y: b.y0 },
    { x: b.x1, y: b.y1 },
    { x: b.x0, y: b.y1 },
  ];
  for (const c of corners) if (pointInPoly(c, poly)) return true;
  for (const p of poly) {
    if (p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1) return true;
  }
  return false;
}

export function recolorCanvas(bmp: HTMLCanvasElement, hex: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d')!;
  g.drawImage(bmp, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = hex;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

const OFFS: [number, number][] = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2;
  return [Math.cos(a), Math.sin(a)];
});

export function adjustThickness(bmp: HTMLCanvasElement, dir: 1 | -1): HTMLCanvasElement {
  const w = bmp.width;
  const h = bmp.height;
  const pad = dir > 0 ? 2 : 0;
  const c = document.createElement('canvas');
  c.width = w + pad * 2;
  c.height = h + pad * 2;
  const g = c.getContext('2d')!;
  if (dir > 0) {
    OFFS.forEach((o) => g.drawImage(bmp, pad + o[0] * 1.5, pad + o[1] * 1.5));
    g.drawImage(bmp, pad, pad);
  } else {
    g.drawImage(bmp, 0, 0);
    OFFS.forEach((o) => {
      const t = document.createElement('canvas');
      t.width = w;
      t.height = h;
      t.getContext('2d')!.drawImage(bmp, o[0] * 1.5, o[1] * 1.5);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(t, 0, 0);
      g.globalCompositeOperation = 'source-over';
    });
  }
  return c;
}

export function trimBitmap(c: HTMLCanvasElement): { c: HTMLCanvasElement; x0: number; y0: number } | null {
  const w = c.width;
  const h = c.height;
  const d = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const o = document.createElement('canvas');
  o.width = x1 - x0 + 1;
  o.height = y1 - y0 + 1;
  o.getContext('2d')!.drawImage(c, -x0, -y0);
  return { c: o, x0, y0 };
}

export function scaleNode(n: SceneNode, kx: number, ky: number, dx: number, dy: number): void {
  n.cx = n.cx * kx + dx;
  n.cy = n.cy * ky + dy;
  n.sx *= kx;
  n.sy *= ky;
  n.kids = null;
}
