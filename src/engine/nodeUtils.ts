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
import {
  cloneShadowSpec,
  computeCastShadowBounds,
  computeConvexHull,
  computeGroundContactFromHull,
  type ShadowPt,
} from './shadowUtils';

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
  c._d = 0;
  c._png = '';
  c._blank = true;
  return c;
}

export function disposeCanvas(c?: HTMLCanvasElement | null): void {
  if (!c) return;
  const typed = c as LayerCanvas & { _url?: string; _shared?: boolean };
  if (typed._shared) return;
  c.width = 0;
  c.height = 0;
  delete typed._png;
  delete typed._url;
  delete typed._objs;
  delete typed._blank;
}

function disposeNodeCaches(n: SceneNode): void {
  if (n._outCache && n._outCache.bmp) {
    disposeCanvas(n._outCache.bmp);
  }
  n._outCache = null;
  if (n._shadowCache && n._shadowCache.bmp) {
    disposeCanvas(n._shadowCache.bmp);
  }
  n._shadowCache = null;
  if (n.kids && n.kids.length) {
    n.kids.forEach(disposeNodeCaches);
  }
}

export function disposeLayer(L?: LayerCanvas | null): void {
  if (!L) return;
  if (L._objs && L._objs.length) {
    L._objs.forEach(disposeNodeCaches);
    L._objs = undefined;
  }
  disposeCanvas(L);
}

export function disposeFrame(f?: FrameData | null): void {
  if (!f || !f.layers) return;
  f.layers.forEach((L) => disposeLayer(L));
}

export function canvasHasPixels(c: HTMLCanvasElement): boolean {
  const lc = c as LayerCanvas;
  if (!c.width || !c.height) return false;
  if (lc._blank && !lc._d) return false;
  if (lc._png === '' && !lc._d) return false;
  const g = c.getContext('2d');
  if (!g) return false;
  const d = g.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] !== 0) return true;
  }
  return false;
}

export function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}

export function cloneShapeSpec(sh: SceneNode['shape']): SceneNode['shape'] {
  if (!sh) return null;
  return {
    ...sh,
    a: { ...sh.a },
    b: { ...sh.b },
    curveAnchors: sh.curveAnchors ? sh.curveAnchors.map((pt) => ({ ...pt })) : undefined,
    bsplineNodes: sh.bsplineNodes ? sh.bsplineNodes.map((pt) => ({ ...pt })) : undefined,
  };
}

export function cloneNode(n: SceneNode): SceneNode {
  const c = Object.assign({}, n);
  c._outCache = null;
  c._shadowCache = null;
  if (n.shape) c.shape = cloneShapeSpec(n.shape);
  if (n.textSpec) c.textSpec = Object.assign({}, n.textSpec);
  if (n.outline) c.outline = Object.assign({}, n.outline);
  if (n.shadow) c.shadow = cloneShadowSpec(n.shadow);
  c.locked = !!n.locked;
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
  const srcEmptyRaster = (src._blank && !src._d) || (src._png === '' && !src._d);
  if (!srcEmptyRaster && src.width > 0 && src.height > 0) {
    c.getContext('2d')!.drawImage(src, 0, 0);
    c._blank = false;
    if (src._png != null && !src._d) {
      c._png = src._png;
      c._d = 0;
    } else {
      c._d = 1;
      delete c._png;
    }
  }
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
  if (src.groupId) f.groupId = src.groupId;
  return f;
}

export function buildOutlinedBitmap(bmp: HTMLCanvasElement, color: string, width: number): HTMLCanvasElement {
  const w = clamp(Math.round(width), 1, 24);
  const pad = w + 2;
  const c = document.createElement('canvas');
  c.width = bmp.width + pad * 2;
  c.height = bmp.height + pad * 2;
  const g = c.getContext('2d')!;
  const sil = recolorCanvas(bmp, color);
  const stepR = 1.4;
  for (let r = stepR; r < w; r += stepR) {
    const n = Math.max(12, Math.ceil(r * 5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      g.drawImage(sil, pad + Math.cos(a) * r, pad + Math.sin(a) * r);
    }
  }
  const nOuter = Math.max(20, Math.ceil(w * 6));
  for (let i = 0; i < nOuter; i++) {
    const a = (i / nOuter) * Math.PI * 2;
    g.drawImage(sil, pad + Math.cos(a) * w, pad + Math.sin(a) * w);
  }
  g.drawImage(bmp, pad, pad);
  disposeCanvas(sil);
  return c;
}

export function getNodeRenderBitmap(
  n: Pick<SceneNode, 'bmp' | 'w' | 'h' | 'outline' | '_outCache'>,
): { bmp: HTMLCanvasElement; w: number; h: number; pad: number } {
  if (!n.outline || n.outline.width <= 0) {
    return { bmp: n.bmp, w: n.w, h: n.h, pad: 0 };
  }
  const w = clamp(Math.round(n.outline.width), 1, 24);
  const pad = w + 2;
  const key = `${n.outline.color}|${w}|${n.w}x${n.h}`;
  if (!n._outCache || n._outCache.key !== key) {
    if (n._outCache && n._outCache.bmp) disposeCanvas(n._outCache.bmp);
    n._outCache = { key, bmp: buildOutlinedBitmap(n.bmp, n.outline.color, w) };
  }
  return {
    bmp: n._outCache.bmp,
    w: n._outCache.bmp.width,
    h: n._outCache.bmp.height,
    pad,
  };
}

const SHADOW_BLEED = 2;
const hullCache = new WeakMap<HTMLCanvasElement, ShadowPt[]>();

function getBitmapLocalHull(bmp: HTMLCanvasElement): ShadowPt[] {
  const cached = hullCache.get(bmp);
  if (cached) return cached;
  const w = bmp.width;
  const h = bmp.height;
  if (w <= 0 || h <= 0) {
    const empty: ShadowPt[] = [];
    hullCache.set(bmp, empty);
    return empty;
  }
  const ctx = bmp.getContext('2d');
  if (!ctx) {
    const box: ShadowPt[] = [
      { x: -w / 2, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2, y: h / 2 },
      { x: -w / 2, y: h / 2 },
    ];
    hullCache.set(bmp, box);
    return box;
  }
  const data = ctx.getImageData(0, 0, w, h).data;
  const pts: ShadowPt[] = [];
  const rowStep = h > 512 ? Math.max(2, Math.ceil(h / 256)) : 1;
  const cx = w * 0.5;
  const cy = h * 0.5;

  let firstRow = -1;
  let lastRow = -1;
  const scanRow = (y: number) => {
    let lx = -1;
    let rx = -1;
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[rowOff + x * 4 + 3] > 16) {
        lx = x;
        break;
      }
    }
    if (lx < 0) return false;
    for (let x = w - 1; x >= lx; x--) {
      if (data[rowOff + x * 4 + 3] > 16) {
        rx = x;
        break;
      }
    }
    // Use outer pixel corners [lx, lx+1] x [y, y+1] so the shadow contact seam has 0px gap
    pts.push({ x: lx - cx, y: y - cy });
    pts.push({ x: rx + 1 - cx, y: y - cy });
    pts.push({ x: lx - cx, y: y + 1 - cy });
    pts.push({ x: rx + 1 - cx, y: y + 1 - cy });
    return true;
  };

  for (let y = 0; y < h; y += rowStep) {
    if (scanRow(y)) {
      if (firstRow < 0) firstRow = y;
      lastRow = y;
    }
  }
  // Ensure the exact lowest visible row is always included even when rowStep > 1
  if (rowStep > 1) {
    const startBottom = lastRow >= 0 ? lastRow + 1 : 0;
    for (let y = h - 1; y >= startBottom; y--) {
      if (scanRow(y)) {
        lastRow = y;
        break;
      }
    }
    if (firstRow > 0) {
      for (let y = 0; y < firstRow; y++) {
        if (scanRow(y)) {
          firstRow = y;
          break;
        }
      }
    }
  }

  const hull = pts.length >= 3
    ? computeConvexHull(pts)
    : [
        { x: -cx, y: -cy },
        { x: cx, y: -cy },
        { x: cx, y: cy },
        { x: -cx, y: cy },
      ];
  hullCache.set(bmp, hull);
  return hull;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [15, 23, 42];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function buildShadowSilhouette(bmp: HTMLCanvasElement, hex: string, solid: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = bmp.width + SHADOW_BLEED * 2;
  c.height = bmp.height + SHADOW_BLEED * 2;
  const g = c.getContext('2d')!;
  g.drawImage(bmp, SHADOW_BLEED, SHADOW_BLEED);

  if (!solid) {
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = hex;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // Solidify alpha for crisp sharp shadows while keeping anti-aliased edge transitions
  // and preserving genuinely transparent holes (alpha <= 8).
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const [cr, cg, cb] = parseHexRgb(hex);
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a <= 8) {
      d[i + 3] = 0;
      continue;
    }
    d[i] = cr;
    d[i + 1] = cg;
    d[i + 2] = cb;
    d[i + 3] = a >= 88 ? 255 : Math.round(((a - 8) / 80) * 255);
  }
  g.putImageData(img, 0, 0);
  return c;
}

function getNodeShadowBitmap(
  n: Pick<SceneNode, 'bmp' | 'w' | 'h' | 'outline' | 'shadow' | '_shadowCache'>,
  rb: { bmp: HTMLCanvasElement; w: number; h: number },
  solid: boolean,
): { bmp: HTMLCanvasElement; pad: number } {
  const sh = n.shadow!;
  const outKey = n.outline && n.outline.width > 0 ? `${n.outline.color}:${n.outline.width}` : '';
  const key = `${sh.color}|${solid ? 1 : 0}|${rb.w}x${rb.h}|${outKey}`;
  if (!n._shadowCache || n._shadowCache.key !== key || n._shadowCache.src !== rb.bmp) {
    if (n._shadowCache && n._shadowCache.bmp) disposeCanvas(n._shadowCache.bmp);
    n._shadowCache = {
      key,
      src: rb.bmp,
      pad: SHADOW_BLEED,
      bmp: buildShadowSilhouette(rb.bmp, sh.color, solid),
    };
  }
  return { bmp: n._shadowCache.bmp, pad: n._shadowCache.pad ?? SHADOW_BLEED };
}

export function clearNodeShadowCache(n: Pick<SceneNode, '_shadowCache'>): void {
  if (n._shadowCache && n._shadowCache.bmp) disposeCanvas(n._shadowCache.bmp);
  n._shadowCache = null;
}

function drawBlurredCanvas(
  g: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  dx: number,
  dy: number,
  blur: number,
): void {
  if (blur > 0) {
    if (typeof g.filter === 'string') {
      g.filter = `blur(${blur}px)`;
      g.drawImage(src, dx, dy);
      g.filter = 'none';
      return;
    }
    // Graceful fallback when CanvasRenderingContext2D.filter is unavailable
    const rings = Math.min(3, Math.ceil(blur / 8));
    const baseAlpha = g.globalAlpha;
    for (let r = rings; r >= 1; r--) {
      const dist = (blur * r) / (rings * 2);
      const count = 8;
      g.globalAlpha = baseAlpha * (0.22 / rings);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        g.drawImage(src, dx + Math.cos(a) * dist, dy + Math.sin(a) * dist);
      }
    }
    g.globalAlpha = baseAlpha * 0.45;
    g.drawImage(src, dx, dy);
    g.globalAlpha = baseAlpha;
    return;
  }
  g.drawImage(src, dx, dy);
}

export function paintNodeShadow(
  g: CanvasRenderingContext2D,
  n: Pick<SceneNode, 'bmp' | 'w' | 'h' | 'cx' | 'cy' | 'sx' | 'sy' | 'rot' | 'alpha' | 'outline' | 'shadow' | '_shadowCache'>,
  layerAlpha: number,
  rb: { bmp: HTMLCanvasElement; w: number; h: number },
): void {
  const sh = n.shadow;
  if (!sh || !sh.enabled || sh.opacity <= 0) return;
  const nodeAlpha = n.alpha == null ? 1 : n.alpha;
  const alpha = clamp(nodeAlpha * layerAlpha * (sh.opacity / 100), 0, 1);
  if (alpha <= 0.001) return;

  const blur = Math.max(0, sh.blur || 0);
  const isCast = sh.kind === 'cast';
  const solid = blur === 0 || isCast;
  const { bmp: sil, pad: silPad } = getNodeShadowBitmap(n, rb, solid);
  const rot = n.rot || 0;
  const sx = n.sx || 1;
  const sy = n.sy || 1;

  g.save();
  g.globalAlpha = alpha;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';

  if (isCast) {
    const hull = getBitmapLocalHull(rb.bmp);
    const { contactX, bottomY } = computeGroundContactFromHull(hull, n.cx, n.cy, sx, sy, rot);
    const anchorRelX = contactX - n.cx;
    const anchorRelY = bottomY - n.cy;
    const rawScaleY = sh.scaleY == null ? 0.45 : sh.scaleY;
    const projY = Math.abs(rawScaleY) < 0.02 ? (rawScaleY < 0 ? -0.02 : 0.02) : rawScaleY;
    const skewX = sh.skewX || 0;
    const ox = sh.offsetX || 0;
    const oy = sh.offsetY || 0;

    const applyCastMatrix = (ctx: CanvasRenderingContext2D, shiftX: number, shiftY: number) => {
      ctx.translate(contactX + ox - shiftX, bottomY + oy - shiftY);
      ctx.transform(1, 0, skewX, projY, 0, 0);
      // Reflect across the ground plane y = 0 so feet/bottom edge stay glued to the object
      ctx.scale(1, -1);
      ctx.translate(-anchorRelX, -anchorRelY);
      ctx.rotate(rot);
      ctx.scale(sx, sy);
    };

    if (blur <= 0) {
      // Sharp cast shadow: draw directly onto target context for razor-sharp DPR-accurate edges
      applyCastMatrix(g, 0, 0);
      g.drawImage(sil, -rb.w / 2 - silPad, -rb.h / 2 - silPad);
    } else {
      // Soft cast shadow: project sharp silhouette into a tight scratch canvas, then blur uniformly in stage space
      const b = computeCastShadowBounds(hull, n.cx, n.cy, sx, sy, rot, contactX, bottomY, ox, oy, skewX, projY);
      const bPad = Math.ceil(blur * 3) + 4;
      const sx0 = Math.floor(b.x0) - bPad;
      const sy0 = Math.floor(b.y0) - bPad;
      const sw = Math.ceil(b.x1) + bPad - sx0;
      const shPx = Math.ceil(b.y1) + bPad - sy0;

      if (sw > 0 && shPx > 0 && sw <= 2400 && shPx <= 2400) {
        const scratch = document.createElement('canvas');
        scratch.width = sw;
        scratch.height = shPx;
        const sg = scratch.getContext('2d')!;
        sg.imageSmoothingEnabled = true;
        sg.imageSmoothingQuality = 'high';
        applyCastMatrix(sg, sx0, sy0);
        sg.drawImage(sil, -rb.w / 2 - silPad, -rb.h / 2 - silPad);
        drawBlurredCanvas(g, scratch, sx0, sy0, blur);
        disposeCanvas(scratch);
      } else {
        // Fallback for extremely large shadows
        applyCastMatrix(g, 0, 0);
        drawBlurredCanvas(g, sil, -rb.w / 2 - silPad, -rb.h / 2 - silPad, blur);
      }
    }
  } else {
    // Drop shadow in stage coordinates directly behind the object
    g.translate(n.cx + sh.offsetX, n.cy + sh.offsetY);
    g.rotate(rot);
    g.scale(sx, sy);
    drawBlurredCanvas(g, sil, -rb.w / 2 - silPad, -rb.h / 2 - silPad, blur);
  }
  g.restore();
}

export function paintNode(g: CanvasRenderingContext2D, n: SceneNode, layerAlpha: number): void {
  const rb = getNodeRenderBitmap(n);
  paintNodeShadow(g, n, layerAlpha, rb);
  g.save();
  g.globalAlpha = (n.alpha == null ? 1 : n.alpha) * layerAlpha;
  g.translate(n.cx, n.cy);
  g.rotate(n.rot || 0);
  g.scale(n.sx, n.sy);
  g.imageSmoothingQuality = 'high';
  g.drawImage(rb.bmp, -rb.w / 2, -rb.h / 2);
  g.restore();
}

export function nodeBounds(n: SceneNode): { x0: number; y0: number; x1: number; y1: number } {
  const pad = n.outline && n.outline.width > 0 ? clamp(Math.round(n.outline.width), 1, 24) + 2 : 0;
  const c = Math.cos(n.rot || 0);
  const s = Math.sin(n.rot || 0);
  const hw = ((n.w + pad * 2) * Math.abs(n.sx)) / 2;
  const hh = ((n.h + pad * 2) * Math.abs(n.sy)) / 2;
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
  const rb = getNodeRenderBitmap(n);
  const c = Math.cos(n.rot || 0);
  const s = Math.sin(n.rot || 0);
  const dx = p.x - n.cx;
  const dy = p.y - n.cy;
  const u = (dx * c + dy * s) / n.sx + rb.w / 2;
  const v = (-dx * s + dy * c) / n.sy + rb.h / 2;
  const tx = tol / Math.abs(n.sx);
  const ty = tol / Math.abs(n.sy);
  if (u < -tx || v < -ty || u > rb.w + tx || v > rb.h + ty) return false;
  const r = Math.max(1, Math.ceil(Math.max(tx, ty)));
  const x0 = Math.max(0, Math.floor(u - r));
  const y0 = Math.max(0, Math.floor(v - r));
  const x1 = Math.min(rb.w, Math.ceil(u + r));
  const y1 = Math.min(rb.h, Math.ceil(v + r));
  if (x1 <= x0 || y1 <= y0) return false;
  const d = rb.bmp.getContext('2d')!.getImageData(x0, y0, x1 - x0, y1 - y0).data;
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
  if (poly.length < 3) return false;
  let px0 = Infinity;
  let py0 = Infinity;
  let px1 = -Infinity;
  let py1 = -Infinity;
  for (const pt of poly) {
    if (pt.x < px0) px0 = pt.x;
    if (pt.y < py0) py0 = pt.y;
    if (pt.x > px1) px1 = pt.x;
    if (pt.y > py1) py1 = pt.y;
  }

  const b = nodeBounds(n);
  if (px1 < b.x0 || px0 > b.x1 || py1 < b.y0 || py0 > b.y1) {
    return false;
  }

  const rb = getNodeRenderBitmap(n);
  const sx = n.sx || 1;
  const sy = n.sy || 1;
  const c = Math.cos(n.rot || 0);
  const s = Math.sin(n.rot || 0);

  // Map polygon bounding box corners into local bitmap coordinates [0..rb.w, 0..rb.h]
  const bxPts: Point[] = [
    { x: Math.max(b.x0, px0), y: Math.max(b.y0, py0) },
    { x: Math.min(b.x1, px1), y: Math.max(b.y0, py0) },
    { x: Math.min(b.x1, px1), y: Math.min(b.y1, py1) },
    { x: Math.max(b.x0, px0), y: Math.min(b.y1, py1) },
  ];
  let u0 = Infinity;
  let v0 = Infinity;
  let u1 = -Infinity;
  let v1 = -Infinity;
  for (const pt of bxPts) {
    const dx = pt.x - n.cx;
    const dy = pt.y - n.cy;
    const u = (dx * c + dy * s) / sx + rb.w / 2;
    const v = (-dx * s + dy * c) / sy + rb.h / 2;
    if (u < u0) u0 = u;
    if (v < v0) v0 = v;
    if (u > u1) u1 = u;
    if (v > v1) v1 = v;
  }

  const x0 = Math.max(0, Math.floor(u0) - 1);
  const y0 = Math.max(0, Math.floor(v0) - 1);
  const x1 = Math.min(rb.w, Math.ceil(u1) + 1);
  const y1 = Math.min(rb.h, Math.ceil(v1) + 1);
  const sw = x1 - x0;
  const sh = y1 - y0;
  if (sw <= 0 || sh <= 0) return false;

  const data = rb.bmp.getContext('2d')!.getImageData(x0, y0, sw, sh).data;
  const area = sw * sh;
  const step = area > 40000 ? Math.max(2, Math.ceil(Math.sqrt(area / 20000))) : 1;

  for (let ly = 0; ly < sh; ly += step) {
    const vOff = (y0 + ly + 0.5 - rb.h / 2) * sy;
    for (let lx = 0; lx < sw; lx += step) {
      if (data[(ly * sw + lx) * 4 + 3] <= 20) continue;
      const uOff = (x0 + lx + 0.5 - rb.w / 2) * sx;
      const wx = n.cx + uOff * c - vOff * s;
      const wy = n.cy + uOff * s + vOff * c;
      if (wx >= px0 && wx <= px1 && wy >= py0 && wy <= py1 && pointInPoly({ x: wx, y: wy }, poly)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns the tight world-space bounding box and sampled visible corners of a node's
 * non-transparent pixels so CorelDRAW-style containment selection ignores empty bitmap padding.
 */
function getNodeVisibleWorldPoints(n: SceneNode): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  samplePts: Point[];
} | null {
  const rb = getNodeRenderBitmap(n);
  if (rb.w <= 0 || rb.h <= 0) return null;
  const ctx = rb.bmp.getContext('2d');
  if (!ctx) return null;
  const data = ctx.getImageData(0, 0, rb.w, rb.h).data;
  const sx = n.sx || 1;
  const sy = n.sy || 1;
  const c = Math.cos(n.rot || 0);
  const s = Math.sin(n.rot || 0);

  const area = rb.w * rb.h;
  const step = area > 60000 ? Math.max(2, Math.ceil(Math.sqrt(area / 30000))) : 1;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;
  const samplePts: Point[] = [];
  const toWorld = (lx: number, ly: number): Point => {
    const uOff = (lx + 0.5 - rb.w / 2) * sx;
    const vOff = (ly + 0.5 - rb.h / 2) * sy;
    return {
      x: n.cx + uOff * c - vOff * s,
      y: n.cy + uOff * s + vOff * c,
    };
  };

  const scan = (stride: number): void => {
    for (let ly = 0; ly < rb.h; ly += stride) {
      let rowFirstX = -1;
      let rowLastX = -1;
      for (let lx = 0; lx < rb.w; lx += stride) {
        if (data[(ly * rb.w + lx) * 4 + 3] <= 20) continue;
        if (rowFirstX === -1) rowFirstX = lx;
        rowLastX = lx;
        const wp = toWorld(lx, ly);
        if (wp.x < minX) minX = wp.x;
        if (wp.y < minY) minY = wp.y;
        if (wp.x > maxX) maxX = wp.x;
        if (wp.y > maxY) maxY = wp.y;
        found = true;
      }
      if (rowFirstX !== -1) {
        samplePts.push(toWorld(rowFirstX, ly));
        if (rowLastX !== rowFirstX) samplePts.push(toWorld(rowLastX, ly));
      }
    }
  };

  scan(step);
  // Guarantee thin 1-2px strokes on large bitmaps aren't skipped by strided sampling
  if (!found && step > 1) scan(1);

  if (!found) return null;
  return { minX, minY, maxX, maxY, samplePts };
}

/**
 * CorelDRAW-style marquee containment: returns true ONLY when the entire visible
 * object lies inside [x0..x1, y0..y1]. Partial touch/overlap returns false.
 */
export function nodeContainedInRect(n: SceneNode, x0: number, y0: number, x1: number, y1: number): boolean {
  const b = nodeBounds(n);
  // Quick reject when node's outer box cannot possibly fit
  if (b.x1 < x0 || b.x0 > x1 || b.y1 < y0 || b.y0 > y1) return false;
  // Fast accept when entire outer box is already strictly inside rect
  if (b.x0 >= x0 && b.x1 <= x1 && b.y0 >= y0 && b.y1 <= y1) return true;
  // Otherwise inspect tight visible alpha bounds so transparent padding doesn't block exact wraps
  const vis = getNodeVisibleWorldPoints(n);
  if (!vis) return false;
  return vis.minX >= x0 && vis.maxX <= x1 && vis.minY >= y0 && vis.maxY <= y1;
}

/**
 * CorelDRAW-style lasso containment: returns true ONLY when every visible
 * boundary pixel of the object lies inside the lasso polygon.
 */
export function nodeContainedInPoly(n: SceneNode, poly: Point[]): boolean {
  if (poly.length < 3) return false;
  let px0 = Infinity;
  let py0 = Infinity;
  let px1 = -Infinity;
  let py1 = -Infinity;
  for (const pt of poly) {
    if (pt.x < px0) px0 = pt.x;
    if (pt.y < py0) py0 = pt.y;
    if (pt.x > px1) px1 = pt.x;
    if (pt.y > py1) py1 = pt.y;
  }
  const vis = getNodeVisibleWorldPoints(n);
  if (!vis) return false;
  if (vis.minX < px0 || vis.maxX > px1 || vis.minY < py0 || vis.maxY > py1) return false;
  for (const pt of vis.samplePts) {
    if (!pointInPoly(pt, poly)) return false;
  }
  return true;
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

export function adjustThickness(bmp: HTMLCanvasElement, dir: 1 | -1): HTMLCanvasElement {
  const w = bmp.width;
  const h = bmp.height;
  if (dir > 0) {
    const pad = 1;
    const nw = w + pad * 2;
    const nh = h + pad * 2;
    const src = bmp.getContext('2d')!.getImageData(0, 0, w, h).data;
    const out = new ImageData(nw, nh);
    const od = out.data;
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        const sx = x - pad;
        const sy = y - pad;
        const idx = (y * nw + x) * 4;
        if (sx >= 0 && sx < w && sy >= 0 && sy < h && src[(sy * w + sx) * 4 + 3] > 8) {
          const si = (sy * w + sx) * 4;
          od[idx] = src[si];
          od[idx + 1] = src[si + 1];
          od[idx + 2] = src[si + 2];
          od[idx + 3] = src[si + 3];
          continue;
        }
        let bestA = 0;
        let br = 0;
        let bg = 0;
        let bb = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = sx + dx;
            const ny = sy + dy;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const ni = (ny * w + nx) * 4;
            const na = src[ni + 3];
            if (na > bestA) {
              bestA = na;
              br = src[ni];
              bg = src[ni + 1];
              bb = src[ni + 2];
            }
          }
        }
        if (bestA > 8) {
          od[idx] = br;
          od[idx + 1] = bg;
          od[idx + 2] = bb;
          od[idx + 3] = bestA;
        }
      }
    }
    const c = document.createElement('canvas');
    c.width = nw;
    c.height = nh;
    c.getContext('2d')!.putImageData(out, 0, 0);
    return c;
  }

  const srcImg = bmp.getContext('2d')!.getImageData(0, 0, w, h);
  const src = srcImg.data;
  const out = new ImageData(w, h);
  const od = out.data;
  let survived = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] <= 24) continue;
      let minA = src[i + 3];
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        const na = nx >= 0 && nx < w && ny >= 0 && ny < h ? src[(ny * w + nx) * 4 + 3] : 0;
        if (na < minA) minA = na;
      }
      if (minA > 16) {
        od[i] = src[i];
        od[i + 1] = src[i + 1];
        od[i + 2] = src[i + 2];
        od[i + 3] = minA;
        survived++;
      }
    }
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  if (survived === 0) {
    c.getContext('2d')!.putImageData(srcImg, 0, 0);
    return c;
  }
  c.getContext('2d')!.putImageData(out, 0, 0);
  const tr = trimBitmap(c);
  if (tr) {
    disposeCanvas(c);
    return tr.c;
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
