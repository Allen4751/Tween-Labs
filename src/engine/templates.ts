import type { FrameData, LayerCanvas } from '../types/studio';
import { CHAR_DEF, POSE0, charWalkPose, drawChar } from './character';

export const INK = '#1b1f2a';
export const FAR = '#6b7385';
export const SKIN = '#f4cfa6';
export const GY = 470;

export const MOUTHS: Record<
  string,
  { w: number; t: number; b: number; line?: number; teeth?: number; tongue?: number; round?: number; name: string }
> = {
  A: { w: 0.5, t: 0, b: 0, line: 1, name: 'Rest' },
  B: { w: 0.5, t: 0.07, b: 0.12, name: 'Small' },
  C: { w: 0.7, t: 0.13, b: 0.3, teeth: 1, name: 'Eh' },
  D: { w: 0.78, t: 0.2, b: 0.55, teeth: 1, tongue: 1, name: 'Ah' },
  E: { w: 0.46, t: 0.2, b: 0.26, round: 1, name: 'Oh' },
  F: { w: 0.28, t: 0.13, b: 0.15, round: 1, name: 'Oo' },
  G: { w: 0.95, t: 0.09, b: 0.2, teeth: 1, name: 'Ee' },
};

export function drawMouth(
  g: CanvasRenderingContext2D,
  k: string,
  cx: number,
  cy: number,
  s: number,
  col: string,
): void {
  const m = MOUTHS[k] || MOUTHS.A;
  const w = (m.w * s) / 2;
  const t = m.t * s;
  const b = m.b * s;
  g.save();
  g.translate(cx, cy);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = col;
  g.lineWidth = Math.max(2, s * 0.045);
  g.beginPath();
  if (m.line) {
    g.moveTo(-w, 0);
    g.quadraticCurveTo(0, s * 0.06, w, 0);
    g.stroke();
    g.restore();
    return;
  }
  const path = () => {
    g.beginPath();
    if (m.round) {
      g.ellipse(0, (b - t) / 2, w, (t + b) / 2, 0, 0, Math.PI * 2);
    } else {
      g.moveTo(-w, 0);
      g.bezierCurveTo(-w * 0.55, -t * 1.35, w * 0.55, -t * 1.35, w, 0);
      g.bezierCurveTo(w * 0.6, b * 1.3, -w * 0.6, b * 1.3, -w, 0);
      g.closePath();
    }
  };
  path();
  g.fillStyle = '#4a1717';
  g.fill();
  g.save();
  g.clip();
  if (m.tongue) {
    g.fillStyle = '#e0707c';
    g.beginPath();
    g.ellipse(0, b * 0.95, w * 0.55, b * 0.4, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (m.teeth) {
    g.fillStyle = '#fff';
    g.fillRect(-w, -t * 1.4, w * 2, t * 1.4 + Math.max(2, s * 0.05));
  }
  g.restore();
  path();
  g.stroke();
  g.restore();
}

const sPt = (x: number, y: number, a: number, L: number, f: number) => ({
  x: x + f * Math.sin(a) * L,
  y: y + Math.cos(a) * L,
});

function limb(g: CanvasRenderingContext2D, pts: { x: number; y: number }[], col: string, w: number) {
  g.strokeStyle = col;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.stroke();
}

export interface StickParams {
  x: number;
  gy: number;
  f?: number;
  lean?: number;
  hd?: number;
  hy?: number;
  legLen?: number;
  armLen?: number;
  torsoLen?: number;
  headSize?: number;
  th: [number, number];
  sh: [number, number];
  ua?: [number, number];
  fa?: [number, number];
}

export function stick(g: CanvasRenderingContext2D, o: StickParams) {
  const f = o.f || 1;
  const lean = o.lean || 0;
  const T = o.legLen || 58;
  const TO = o.torsoLen || 72;
  const UA = o.armLen || 42;
  const FA = o.armLen || 40;
  const HR = o.headSize || 20;
  const th = o.th;
  const sh = o.sh;
  const ua = o.ua || [0, 0];
  const fa = o.fa || [0.15, 0.15];
  let hy = o.hy;
  if (hy == null) {
    let d = 0;
    for (let k = 0; k < 2; k++) d = Math.max(d, Math.cos(th[k]) * T + Math.cos(sh[k]) * T);
    hy = o.gy - d;
  }
  const hip = { x: o.x, y: hy };
  const sn = Math.sin(lean);
  const cs = Math.cos(lean);
  const neck = { x: hip.x + f * sn * TO, y: hip.y - cs * TO };
  const sho = { x: hip.x + f * sn * (TO - 8), y: hip.y - cs * (TO - 8) };
  const hd = lean + (o.hd || 0);
  const head = { x: neck.x + f * Math.sin(hd) * HR * 1.1, y: neck.y - Math.cos(hd) * HR * 1.1 };
  const leg = (k: 0 | 1) => {
    const kn = sPt(hip.x, hip.y, th[k], T, f);
    return [hip, kn, sPt(kn.x, kn.y, sh[k], T, f)];
  };
  const arm = (k: 0 | 1) => {
    const el = sPt(sho.x, sho.y, ua[k], UA, f);
    return [sho, el, sPt(el.x, el.y, fa[k], FA, f)];
  };
  limb(g, leg(1), FAR, 7);
  limb(g, arm(1), FAR, 7);
  limb(g, [hip, neck], INK, 8);
  g.fillStyle = '#fff';
  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.beginPath();
  g.arc(head.x, head.y, HR, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(head.x + f * HR * 0.45, head.y - HR * 0.15, Math.max(2, HR * 0.15), 0, Math.PI * 2);
  g.fill();
  limb(g, leg(0), INK, 7);
  limb(g, arm(0), INK, 7);
  return { hip, head };
}

function stickFront(g: CanvasRenderingContext2D, o: { x: number; gy: number; arm?: number }) {
  const x = o.x;
  const hy = o.gy - 116;
  const neck = { x, y: hy - 72 };
  const sho = { x, y: hy - 64 };
  const a = o.arm || 0;
  limb(g, [{ x: x - 8, y: hy }, { x: x - 22, y: o.gy }], INK, 7);
  limb(g, [{ x: x + 8, y: hy }, { x: x + 22, y: o.gy }], INK, 7);
  limb(g, [{ x, y: hy }, neck], INK, 8);
  limb(g, [sho, { x: x - 26 - a * 8, y: sho.y + 46 }, { x: x - 30 - a * 14, y: sho.y + 84 - a * 10 }], INK, 7);
  limb(g, [sho, { x: x + 26 + a * 8, y: sho.y + 46 }, { x: x + 30 + a * 14, y: sho.y + 84 - a * 10 }], INK, 7);
  g.fillStyle = '#fff';
  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.beginPath();
  g.arc(x, neck.y - 22, 20, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  [-7, 7].forEach((d) => {
    g.beginPath();
    g.arc(x + d, neck.y - 24, 3, 0, Math.PI * 2);
    g.fill();
  });
}

function stickWalkPose(ph: number): {
  th: [number, number];
  sh: [number, number];
  ua: [number, number];
  fa: [number, number];
  lean: number;
} {
  const A = 0.5;
  const t0 = A * Math.sin(ph);
  const t1 = A * Math.sin(ph + Math.PI);
  const c = Math.cos(ph);
  const s = Math.sin(ph);
  return {
    th: [t0, t1],
    sh: [t0 - 0.9 * Math.max(0, c), t1 - 0.9 * Math.max(0, -c)],
    ua: [-0.55 * s, 0.55 * s],
    fa: [-0.55 * s + 0.5, 0.55 * s + 0.5],
    lean: 0.06,
  };
}

function ground(g: CanvasRenderingContext2D, gy: number, off?: number) {
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(30, gy + 3);
  g.lineTo(930, gy + 3);
  g.stroke();
  if (off != null) {
    g.lineWidth = 3;
    g.strokeStyle = FAR;
    for (let x = -110 + off; x < 980; x += 110) {
      g.beginPath();
      g.moveTo(x, gy + 22);
      g.lineTo(x + 40, gy + 22);
      g.stroke();
    }
  }
}

function chair(g: CanvasRenderingContext2D, gy: number) {
  g.strokeStyle = '#8a5a2b';
  g.lineCap = 'round';
  g.lineWidth = 9;
  const sy = gy - 58 + 6;
  g.beginPath();
  g.moveTo(552, sy);
  g.lineTo(664, sy);
  g.stroke();
  g.beginPath();
  g.moveTo(662, sy);
  g.lineTo(662, sy - 130);
  g.stroke();
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(560, sy);
  g.lineTo(556, gy);
  g.moveTo(656, sy);
  g.lineTo(660, gy);
  g.stroke();
}

function shadow(g: CanvasRenderingContext2D, x: number, gy: number, k: number) {
  g.fillStyle = 'rgba(0,0,0,.12)';
  g.beginPath();
  g.ellipse(x, gy + 8, 46 * k, 7 * k, 0, 0, Math.PI * 2);
  g.fill();
}

const ease = (t: number) => t * t * (3 - 2 * t);

function sitFrame(i: number, gs: CanvasRenderingContext2D[]) {
  const sc = gs[0];
  const ch = gs[1];
  ground(sc, GY);
  chair(sc, GY);
  if (i < 12) {
    stick(ch, Object.assign(stickWalkPose((i / 6) * Math.PI * 2), { x: 120 + i * 38, gy: GY, f: 1 }));
    return;
  }
  if (i < 14) {
    stickFront(ch, { x: 540, gy: GY, arm: i - 12 });
    return;
  }
  if (i < 22) {
    const t = (i - 13) / 8;
    const e = ease(t);
    const st: StickParams = {
      th: [(Math.PI / 2) * e, (Math.PI / 2) * e],
      sh: [0, 0],
      ua: [0.5 * e + 0.2 * Math.sin(Math.PI * e), 0.5 * e],
      fa: [0.9 * e + 0.2 * Math.sin(Math.PI * e), 0.9 * e],
      lean: 0.35 * Math.sin(Math.PI * e),
      x: 540 + 70 * e,
      gy: GY,
      f: -1,
    };
    if (t === 1) st.hy = GY - 58;
    stick(ch, st);
    return;
  }
  const k = i - 22;
  stick(ch, {
    th: [Math.PI / 2, Math.PI / 2],
    sh: [0, 0],
    ua: [2.3, 0.5],
    fa: [2.3 + 0.7 * Math.sin(k * Math.PI), 0.9],
    lean: 0,
    hd: 0.1 * (k % 2 ? 1 : -1),
    x: 610,
    gy: GY,
    hy: GY - 58,
    f: -1,
  });
}

function jumpFrame(i: number, gs: CanvasRenderingContext2D[]) {
  const sc = gs[0];
  const ch = gs[1];
  const x = 480;
  let o: Omit<StickParams, 'x' | 'gy' | 'f'>;
  let h = 0;
  if (i < 3) {
    const c = [0.2, 0.55, 0.9][i];
    o = { th: [c, c], sh: [-0.3 * c, -0.3 * c], ua: [-c, -c], fa: [-c + 0.3, -c + 0.3], lean: c * 0.5 };
  } else if (i === 3) {
    o = { th: [0.1, 0.1], sh: [0, 0], ua: [2.6, 2.6], fa: [2.7, 2.7], lean: 0 };
  } else if (i < 8) {
    const u = (i - 3) / 5;
    h = 150 * 4 * u * (1 - u);
    o = {
      th: [0.5, 0.3],
      sh: [-0.4, -0.9],
      ua: [2.4 - u * 1.2, 2.4 - u * 1.2],
      fa: [2.5 - u * 1.2, 2.5 - u * 1.2],
      lean: 0.05,
      hy: GY - 110 - h,
    };
  } else {
    const c = [0.8, 0.9, 0.4, 0][i - 8];
    o = {
      th: [c, c],
      sh: [-0.3 * c, -0.3 * c],
      ua: [1.2 - (i - 8) * 0.35, 1.2 - (i - 8) * 0.35],
      fa: [1.3 - (i - 8) * 0.3, 1.3 - (i - 8) * 0.3],
      lean: c * 0.4,
    };
  }
  ground(sc, GY);
  shadow(sc, x, GY, 1 - h / 260);
  stick(ch, Object.assign(o, { x, gy: GY, f: 1 }));
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function capsOf(g: CanvasRenderingContext2D, list: number[][]) {
  g.lineCap = 'round';
  g.strokeStyle = INK;
  list.forEach((c) => {
    g.lineWidth = c[4] + 7;
    g.beginPath();
    g.moveTo(c[0], c[1]);
    g.lineTo(c[2], c[3]);
    g.stroke();
  });
  g.strokeStyle = SKIN;
  list.forEach((c) => {
    g.lineWidth = c[4];
    g.beginPath();
    g.moveTo(c[0], c[1]);
    g.lineTo(c[2], c[3]);
    g.stroke();
  });
}

function hand(g: CanvasRenderingContext2D, type: string, cx: number, cy: number, s: number, rot: number) {
  g.save();
  g.translate(cx, cy);
  g.rotate(rot || 0);
  g.scale(s, s);
  g.lineJoin = 'round';
  const fist = type === 'fist' || type === 'point' || type === 'thumb' || type === 'peace';
  const up: number[][] = [];
  if (type === 'open') {
    [
      [-24, 54],
      [-8, 66],
      [8, 60],
      [24, 48],
    ].forEach((a) => up.push([a[0], -6, a[0], -10 - a[1], 13]));
    up.push([-30, 30, -60, -8, 15]);
  }
  if (type === 'ok') {
    [
      [2, 58],
      [18, 52],
      [34, 42],
    ].forEach((a) => up.push([a[0], -6, a[0], -10 - a[1], 13]));
  }
  if (type === 'point') up.push([-20, -6, -20, -84, 13]);
  if (type === 'thumb') up.push([-22, -6, -22, -70, 16]);
  if (type === 'peace') {
    up.push([-16, -6, -30, -80, 13]);
    up.push([6, -6, 20, -80, 13]);
  }
  capsOf(g, up);
  g.fillStyle = SKIN;
  g.strokeStyle = INK;
  g.lineWidth = 7;
  if (fist) rr(g, -36, -20, 72, 68, 22);
  else rr(g, -36, -12, 72, 66, 22);
  g.fill();
  g.stroke();
  capsOf(
    g,
    up.map((c) => [c[0], c[1] + (fist ? 4 : 6), c[2], c[3], c[4]]),
  );
  g.strokeStyle = INK;
  g.lineWidth = 4;
  if (fist) {
    [-12, 6, 24].forEach((x) => {
      g.beginPath();
      g.moveTo(x, -18);
      g.lineTo(x, 2);
      g.stroke();
    });
    if (type !== 'thumb') capsOf(g, [[-30, 26, 12, 22, 16]]);
  }
  if (type === 'ok') {
    g.beginPath();
    g.arc(-20, -30, 22, 0, Math.PI * 2);
    g.strokeStyle = INK;
    g.lineWidth = 17;
    g.stroke();
    g.strokeStyle = SKIN;
    g.lineWidth = 10;
    g.stroke();
    capsOf(g, [[-30, 34, -14, 0, 15]]);
  }
  g.restore();
}

const HANDS = ['open', 'fist', 'point', 'thumb', 'peace', 'ok'];

interface EyeOpts {
  mode?: string;
  big?: number;
  px?: number;
  py?: number;
  lid?: number;
  skin?: string;
}

function eye(g: CanvasRenderingContext2D, cx: number, cy: number, o: EyeOpts = {}) {
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 6;
  if (o.mode === 'happy') {
    g.beginPath();
    g.arc(cx, cy + 10, 30, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
  } else if (o.mode === 'closed') {
    g.beginPath();
    g.arc(cx, cy - 12, 30, Math.PI * 0.12, Math.PI * 0.88);
    g.stroke();
  } else {
    const rx = o.big ? 40 : 34;
    const ry = o.big ? 34 : 26;
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = INK;
    g.beginPath();
    g.arc(cx + (o.px || 0) * 14, cy + (o.py || 0) * 10, o.big ? 8 : 11, 0, Math.PI * 2);
    g.fill();
    if (o.lid) {
      g.save();
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = o.skin || SKIN;
      g.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 * o.lid + 2);
      g.restore();
      g.beginPath();
      g.moveTo(cx - rx, cy - ry + ry * 2 * o.lid);
      g.lineTo(cx + rx, cy - ry + ry * 2 * o.lid);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

function head(g: CanvasRenderingContext2D, cx: number, cy: number) {
  g.fillStyle = SKIN;
  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.beginPath();
  g.ellipse(cx, cy, 150, 172, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

function brow(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  g.strokeStyle = INK;
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function mouthArc(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  fill?: boolean,
) {
  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx, cy, r, a0, a1);
  if (fill) {
    g.fillStyle = '#7a2630';
    g.fill();
  }
  g.stroke();
}

const FACES = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'wink'];

function face(g: CanvasRenderingContext2D, k: string) {
  const cx = 480;
  const cy = 270;
  head(g, cx, cy);
  const L = [410, 230];
  const R = [550, 230];
  if (k === 'neutral') {
    eye(g, L[0], L[1]);
    eye(g, R[0], R[1]);
    brow(g, L[0] - 30, L[1] - 50, L[0] + 30, L[1] - 52);
    brow(g, R[0] - 30, R[1] - 52, R[0] + 30, R[1] - 50);
    g.strokeStyle = INK;
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(440, 360);
    g.lineTo(520, 360);
    g.stroke();
  }
  if (k === 'happy') {
    eye(g, L[0], L[1], { mode: 'happy' });
    eye(g, R[0], R[1], { mode: 'happy' });
    brow(g, L[0] - 30, L[1] - 54, L[0] + 30, L[1] - 62);
    brow(g, R[0] - 30, R[1] - 62, R[0] + 30, R[1] - 54);
    mouthArc(g, cx, 330, 62, 0.12 * Math.PI, 0.88 * Math.PI, true);
  }
  if (k === 'sad') {
    eye(g, L[0], L[1], { py: 1, lid: 0.25 });
    eye(g, R[0], R[1], { py: 1, lid: 0.25 });
    brow(g, L[0] - 30, L[1] - 34, L[0] + 30, L[1] - 58);
    brow(g, R[0] - 30, R[1] - 58, R[0] + 30, R[1] - 34);
    mouthArc(g, cx, 400, 58, 1.15 * Math.PI, 1.85 * Math.PI);
  }
  if (k === 'angry') {
    eye(g, L[0], L[1], { lid: 0.3 });
    eye(g, R[0], R[1], { lid: 0.3 });
    brow(g, L[0] - 34, L[1] - 62, L[0] + 30, L[1] - 34);
    brow(g, R[0] - 30, R[1] - 34, R[0] + 34, R[1] - 62);
    mouthArc(g, cx, 392, 52, 1.15 * Math.PI, 1.85 * Math.PI);
  }
  if (k === 'surprised') {
    eye(g, L[0], L[1], { big: 1 });
    eye(g, R[0], R[1], { big: 1 });
    brow(g, L[0] - 30, L[1] - 70, L[0] + 30, L[1] - 74);
    brow(g, R[0] - 30, R[1] - 74, R[0] + 30, R[1] - 70);
    g.fillStyle = '#7a2630';
    g.strokeStyle = INK;
    g.lineWidth = 7;
    g.beginPath();
    g.ellipse(cx, 370, 30, 40, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  if (k === 'wink') {
    eye(g, L[0], L[1]);
    eye(g, R[0], R[1], { mode: 'closed' });
    brow(g, L[0] - 30, L[1] - 56, L[0] + 30, L[1] - 62);
    brow(g, R[0] - 30, R[1] - 50, R[0] + 30, R[1] - 52);
    mouthArc(g, cx, 335, 58, 0.12 * Math.PI, 0.88 * Math.PI, true);
  }
  if (k === 'lip') {
    eye(g, L[0], L[1]);
    eye(g, R[0], R[1]);
    brow(g, L[0] - 30, L[1] - 52, L[0] + 30, L[1] - 56);
    brow(g, R[0] - 30, R[1] - 56, R[0] + 30, R[1] - 52);
  }
}

const EYE_FRAMES: EyeOpts[] = [
  {},
  { px: -1 },
  { px: 1 },
  { py: -1 },
  { py: 1 },
  { lid: 0.5 },
  { mode: 'closed' },
  { mode: 'happy' },
];
const LOOK_FRAMES: EyeOpts[] = [
  {},
  {},
  {},
  { lid: 0.5 },
  { mode: 'closed' },
  { lid: 0.5 },
  {},
  { px: -1 },
  { px: -1 },
  { px: -1 },
  {},
  { px: 1 },
  { px: 1 },
  { px: 1 },
  {},
  {},
];

function eyesOnly(g: CanvasRenderingContext2D, o: EyeOpts) {
  g.fillStyle = SKIN;
  g.strokeStyle = INK;
  g.lineWidth = 0;
  eye(g, 380, 270, Object.assign({ skin: SKIN }, o));
  eye(g, 580, 270, Object.assign({ skin: SKIN }, o));
}

// ---------- Rich Scene, Building, Vehicle & Full-Character Helpers ----------
function drawCloud(g: CanvasRenderingContext2D, x: number, y: number, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.strokeStyle = 'rgba(148,163,184,0.4)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(-32, 8, 22, 0, Math.PI * 2);
  g.arc(0, -4, 30, 0, Math.PI * 2);
  g.arc(36, 8, 24, 0, Math.PI * 2);
  g.arc(4, 16, 26, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawSkyBackdrop(g: CanvasRenderingContext2D, shiftX = 0, topCol = '#8ec5fc', botCol = '#e0f2fe', withSun = true) {
  const grad = g.createLinearGradient(0, 0, 0, 540);
  grad.addColorStop(0, topCol);
  grad.addColorStop(1, botCol);
  g.fillStyle = grad;
  g.fillRect(0, 0, 960, 540);
  if (withSun) {
    g.fillStyle = '#fde047';
    g.beginPath();
    g.arc(820, 92, 42, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(253,224,71,0.22)';
    g.beginPath();
    g.arc(820, 92, 62, 0, Math.PI * 2);
    g.fill();
  }
  drawCloud(g, ((160 + shiftX) % 1120) - 80, 96, 1.05);
  drawCloud(g, ((520 + shiftX * 0.7) % 1120) - 80, 74, 0.85);
  drawCloud(g, ((790 + shiftX * 0.5) % 1120) - 80, 148, 0.72);
}

function drawTree(g: CanvasRenderingContext2D, x: number, gy: number, s = 1, sway = 0) {
  g.save();
  g.translate(x, gy);
  g.scale(s, s);
  g.fillStyle = '#7c4a2d';
  g.strokeStyle = INK;
  g.lineWidth = 4;
  rr(g, -13, -110, 26, 112, 6);
  g.fill();
  g.stroke();
  g.translate(sway, 0);
  g.fillStyle = '#2e9e66';
  g.beginPath();
  g.arc(-28, -120, 38, 0, Math.PI * 2);
  g.arc(28, -120, 38, 0, Math.PI * 2);
  g.arc(0, -158, 46, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(-28, -120, 38, Math.PI * 0.45, Math.PI * 1.45);
  g.arc(0, -158, 46, Math.PI * 1.1, Math.PI * 1.9);
  g.arc(28, -120, 38, -Math.PI * 0.45, Math.PI * 0.55);
  g.stroke();
  g.fillStyle = '#4ade80';
  g.beginPath();
  g.arc(-10, -162, 18, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawHouse(g: CanvasRenderingContext2D, cx: number, gy: number, smokeTick = 0) {
  g.save();
  g.translate(cx, gy);
  // Chimney + gentle smoke puffs
  g.fillStyle = '#9f3d33';
  g.strokeStyle = INK;
  g.lineWidth = 4.5;
  rr(g, 82, -268, 36, 76, 4);
  g.fill();
  g.stroke();
  for (let k = 0; k < 3; k++) {
    const u = ((smokeTick / 8 + k * 0.33) % 1);
    g.fillStyle = `rgba(255,255,255,${0.75 * (1 - u)})`;
    g.beginPath();
    g.arc(100 + u * 26, -282 - u * 55, 10 + u * 14, 0, Math.PI * 2);
    g.fill();
  }
  // Main house wall
  g.fillStyle = '#fef3c7';
  rr(g, -150, -182, 300, 182, 6);
  g.fill();
  g.stroke();
  // Pitched roof
  g.fillStyle = '#e8472f';
  g.beginPath();
  g.moveTo(-176, -176);
  g.lineTo(0, -286);
  g.lineTo(176, -176);
  g.closePath();
  g.fill();
  g.stroke();
  // Front door + porch step
  g.fillStyle = '#8b5a2b';
  rr(g, -30, -104, 60, 104, 6);
  g.fill();
  g.stroke();
  g.fillStyle = '#fbbf24';
  g.beginPath();
  g.arc(18, -50, 5, 0, Math.PI * 2);
  g.fill();
  // Windows (left & right + attic)
  const drawWin = (wx: number, wy: number, ww: number, wh: number) => {
    g.fillStyle = '#bae6fd';
    rr(g, wx, wy, ww, wh, 5);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(wx + ww / 2, wy);
    g.lineTo(wx + ww / 2, wy + wh);
    g.moveTo(wx, wy + wh / 2);
    g.lineTo(wx + ww, wy + wh / 2);
    g.stroke();
  };
  drawWin(-122, -138, 64, 58);
  drawWin(58, -138, 64, 58);
  g.fillStyle = '#bae6fd';
  g.beginPath();
  g.arc(0, -216, 22, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // Shrubs
  g.fillStyle = '#2e9e66';
  [-130, -96, 98, 132].forEach((bx, idx) => {
    g.beginPath();
    g.arc(bx, -14, idx % 2 ? 22 : 18, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  });
  g.restore();
}

function drawRoad(g: CanvasRenderingContext2D, yTop: number, h: number, dashOff = 0) {
  g.fillStyle = '#334155';
  g.fillRect(0, yTop, 960, h);
  g.fillStyle = '#94a3b8';
  g.fillRect(0, yTop, 960, 10);
  g.fillStyle = '#facc15';
  for (let x = -120 + (dashOff % 120); x < 1020; x += 120) {
    rr(g, x, yTop + h * 0.5 - 4, 62, 8, 4);
    g.fill();
  }
}

function drawCar(g: CanvasRenderingContext2D, cx: number, gy: number, wheelRot: number, bounce = 0, bodyCol = '#e8472f', exTick = 0) {
  g.save();
  g.translate(cx, gy + bounce);
  // Exhaust puff behind left tailpipe
  const pu = (exTick % 8) / 8;
  g.fillStyle = `rgba(226,232,240,${0.7 * (1 - pu)})`;
  g.beginPath();
  g.arc(-165 - pu * 45, -34 - pu * 14, 9 + pu * 10, 0, Math.PI * 2);
  g.fill();
  // Shadow
  g.fillStyle = 'rgba(0,0,0,0.22)';
  g.beginPath();
  g.ellipse(0, 6 - bounce, 160, 12, 0, 0, Math.PI * 2);
  g.fill();
  // Cabin top
  g.fillStyle = bodyCol;
  g.strokeStyle = INK;
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(-104, -76);
  g.quadraticCurveTo(-76, -138, -28, -138);
  g.lineTo(44, -138);
  g.quadraticCurveTo(88, -136, 112, -76);
  g.closePath();
  g.fill();
  g.stroke();
  // Windows
  g.fillStyle = '#bae6fd';
  g.beginPath();
  g.moveTo(-88, -80);
  g.lineTo(-64, -124);
  g.lineTo(-6, -124);
  g.lineTo(-6, -80);
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(8, -80);
  g.lineTo(8, -124);
  g.lineTo(52, -124);
  g.lineTo(94, -80);
  g.closePath();
  g.fill();
  g.stroke();
  // Lower chassis
  g.fillStyle = bodyCol;
  rr(g, -154, -82, 308, 56, 18);
  g.fill();
  g.stroke();
  // Headlight & Taillight
  g.fillStyle = '#fef08a';
  rr(g, 134, -72, 22, 18, 6);
  g.fill();
  g.stroke();
  g.fillStyle = '#fca5a5';
  rr(g, -156, -72, 14, 18, 4);
  g.fill();
  g.stroke();
  // Door handle
  g.fillStyle = '#cbd5e1';
  rr(g, -4, -64, 24, 7, 3);
  g.fill();
  g.stroke();
  // Rotating wheels
  [-92, 92].forEach((wx) => {
    g.save();
    g.translate(wx, -26);
    g.fillStyle = '#1e293b';
    g.beginPath();
    g.arc(0, 0, 32, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#e2e8f0';
    g.beginPath();
    g.arc(0, 0, 17, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.rotate(wheelRot);
    g.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos((k * Math.PI) / 2) * 14, Math.sin((k * Math.PI) / 2) * 14);
      g.stroke();
    }
    g.restore();
  });
  g.restore();
}

function drawBus(g: CanvasRenderingContext2D, cx: number, gy: number, wheelRot: number, bounce = 0) {
  g.save();
  g.translate(cx, gy + bounce);
  g.fillStyle = 'rgba(0,0,0,0.22)';
  g.beginPath();
  g.ellipse(0, 6 - bounce, 210, 13, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f59e0b';
  g.strokeStyle = INK;
  g.lineWidth = 4.5;
  rr(g, -200, -170, 400, 142, 22);
  g.fill();
  g.stroke();
  // Orange stripe
  g.fillStyle = '#d97706';
  g.fillRect(-198, -74, 396, 18);
  // Windshield & passenger windows
  g.fillStyle = '#bae6fd';
  for (let i = 0; i < 4; i++) {
    rr(g, -176 + i * 74, -148, 60, 56, 8);
    g.fill();
    g.stroke();
  }
  rr(g, 124, -148, 64, 72, 10);
  g.fill();
  g.stroke();
  // Headlight
  g.fillStyle = '#fef08a';
  rr(g, 184, -64, 18, 20, 5);
  g.fill();
  g.stroke();
  [-120, 120].forEach((wx) => {
    g.save();
    g.translate(wx, -28);
    g.fillStyle = '#1e293b';
    g.beginPath();
    g.arc(0, 0, 34, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#e2e8f0';
    g.beginPath();
    g.arc(0, 0, 17, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.rotate(wheelRot);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-14, 0);
    g.lineTo(14, 0);
    g.moveTo(0, -14);
    g.lineTo(0, 14);
    g.stroke();
    g.restore();
  });
  g.restore();
}

function drawCityBuildings(g: CanvasRenderingContext2D) {
  const bld = [
    { x: 40, w: 145, h: 250, col: '#64748b', win: '#fef08a' },
    { x: 195, w: 170, h: 310, col: '#e2e8f0', win: '#7dd3fc' },
    { x: 375, w: 155, h: 225, col: '#fca5a5', win: '#fef9c3' },
    { x: 540, w: 185, h: 340, col: '#93c5fd', win: '#e0f2fe' },
    { x: 735, w: 180, h: 270, col: '#fcd34d', win: '#fffbeb' },
  ];
  const baseY = 415;
  bld.forEach((b) => {
    g.fillStyle = b.col;
    g.strokeStyle = INK;
    g.lineWidth = 4;
    rr(g, b.x, baseY - b.h, b.w, b.h, 6);
    g.fill();
    g.stroke();
    const cols = Math.floor((b.w - 28) / 34);
    const rows = Math.floor((b.h - 54) / 42);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        g.fillStyle = b.win;
        rr(g, b.x + 18 + c * 34, baseY - b.h + 22 + r * 40, 22, 26, 3);
        g.fill();
        g.stroke();
      }
    }
    // Storefront / door
    g.fillStyle = '#334155';
    rr(g, b.x + b.w / 2 - 20, baseY - 46, 40, 46, 4);
    g.fill();
    g.stroke();
  });
}

function drawLivingRoom(bg: CanvasRenderingContext2D, fg: CanvasRenderingContext2D) {
  // Back wall + baseboard + floor
  bg.fillStyle = '#f5ebe0';
  bg.fillRect(0, 0, 960, 390);
  bg.fillStyle = '#d6ccc2';
  bg.fillRect(0, 376, 960, 14);
  bg.fillStyle = '#c89f78';
  bg.fillRect(0, 390, 960, 150);
  bg.strokeStyle = 'rgba(120,72,36,0.28)';
  bg.lineWidth = 2;
  for (let y = 420; y < 540; y += 34) {
    bg.beginPath();
    bg.moveTo(0, y);
    bg.lineTo(960, y);
    bg.stroke();
  }
  // Window
  bg.fillStyle = '#bae6fd';
  bg.strokeStyle = INK;
  bg.lineWidth = 4.5;
  rr(bg, 110, 78, 220, 178, 8);
  bg.fill();
  bg.stroke();
  bg.beginPath();
  bg.moveTo(220, 78);
  bg.lineTo(220, 256);
  bg.moveTo(110, 167);
  bg.lineTo(330, 167);
  bg.stroke();
  // Framed wall picture
  bg.fillStyle = '#fef3c7';
  rr(bg, 450, 92, 130, 95, 6);
  bg.fill();
  bg.stroke();
  bg.fillStyle = '#2e9e66';
  bg.beginPath();
  bg.moveTo(468, 174);
  bg.lineTo(506, 126);
  bg.lineTo(542, 162);
  bg.lineTo(564, 174);
  bg.closePath();
  bg.fill();
  // Rug
  fg.fillStyle = '#93c5fd';
  fg.strokeStyle = INK;
  fg.lineWidth = 4;
  fg.beginPath();
  fg.ellipse(480, 472, 260, 42, 0, 0, Math.PI * 2);
  fg.fill();
  fg.stroke();
  // Sofa
  fg.fillStyle = '#e8472f';
  rr(fg, 290, 272, 340, 128, 24);
  fg.fill();
  fg.stroke();
  fg.fillStyle = '#ff6a4d';
  rr(fg, 326, 332, 130, 56, 12);
  fg.fill();
  fg.stroke();
  rr(fg, 464, 332, 130, 56, 12);
  fg.fill();
  fg.stroke();
  rr(fg, 276, 314, 48, 92, 16);
  fg.fill();
  fg.stroke();
  rr(fg, 596, 314, 48, 92, 16);
  fg.fill();
  fg.stroke();
  // Floor lamp
  fg.strokeStyle = INK;
  fg.lineWidth = 8;
  fg.beginPath();
  fg.moveTo(760, 418);
  fg.lineTo(760, 168);
  fg.stroke();
  fg.fillStyle = '#fde047';
  fg.lineWidth = 4.5;
  fg.beginPath();
  fg.moveTo(712, 176);
  gCone(fg, 760, 114, 712, 176, 808, 176);
  fg.fill();
  fg.stroke();
  // Coffee table
  fg.fillStyle = '#9a6b43';
  rr(fg, 376, 420, 180, 22, 8);
  fg.fill();
  fg.stroke();
  fg.fillRect(396, 442, 14, 34);
  fg.fillRect(522, 442, 14, 34);
}

function gCone(g: CanvasRenderingContext2D, tx: number, ty: number, lx: number, ly: number, rx: number, ry: number) {
  g.moveTo(lx, ly);
  g.lineTo(tx - 24, ty);
  g.lineTo(tx + 24, ty);
  g.lineTo(rx, ry);
  g.closePath();
}

function drawOfficeScene(bg: CanvasRenderingContext2D, fg: CanvasRenderingContext2D) {
  bg.fillStyle = '#e2e8f0';
  bg.fillRect(0, 0, 960, 405);
  bg.fillStyle = '#b48a60';
  bg.fillRect(0, 405, 960, 135);
  // Whiteboard
  bg.fillStyle = '#ffffff';
  bg.strokeStyle = '#475569';
  bg.lineWidth = 8;
  rr(bg, 220, 68, 460, 200, 10);
  bg.fill();
  bg.stroke();
  // Clock
  bg.fillStyle = '#fff';
  bg.strokeStyle = INK;
  bg.lineWidth = 4;
  bg.beginPath();
  bg.arc(800, 120, 42, 0, Math.PI * 2);
  bg.fill();
  bg.stroke();
  bg.beginPath();
  bg.moveTo(800, 120);
  bg.lineTo(800, 96);
  bg.moveTo(800, 120);
  bg.lineTo(820, 126);
  bg.stroke();
  // Desk & Monitor
  fg.fillStyle = '#7c5338';
  fg.strokeStyle = INK;
  fg.lineWidth = 4.5;
  rr(fg, 250, 360, 440, 26, 6);
  fg.fill();
  fg.stroke();
  fg.fillRect(280, 386, 22, 110);
  fg.fillRect(638, 386, 22, 110);
  fg.fillStyle = '#1e293b';
  rr(fg, 400, 252, 150, 92, 8);
  fg.fill();
  fg.stroke();
  fg.fillStyle = '#38bdf8';
  rr(fg, 410, 262, 130, 72, 4);
  fg.fill();
  fg.fillStyle = '#64748b';
  fg.fillRect(465, 344, 20, 16);
}

export type TemplateCategory = 'Characters' | 'Buildings & Scenes' | 'Vehicles' | 'Stick & Faces';

export interface AnimTemplate {
  id: string;
  category: TemplateCategory;
  title: string;
  desc: string;
  layers: string[];
  n: number;
  fps: number;
  hold?: number;
  pv: number;
  lip?: number;
  subjectLayer?: number;
  draw: (i: number, gs: CanvasRenderingContext2D[]) => void;
}

export const TEMPLATES: AnimTemplate[] = [
  // -------- FULL RICO-STYLE CHARACTER ANIMATIONS --------
  {
    id: 'rico-walk',
    category: 'Characters',
    title: 'Full Character: Walk Cycle',
    desc: 'Rico-style cartoon character walking smoothly across a scrolling sidewalk — ready to talk or animate.',
    layers: ['Sidewalk', 'Character'],
    n: 12,
    fps: 12,
    pv: 2,
    subjectLayer: 1,
    draw: (i, gs) => {
      const off = -((i / 12) * 160) % 160;
      gs[0].fillStyle = '#cbd5e1';
      gs[0].fillRect(0, 456, 960, 84);
      gs[0].strokeStyle = INK;
      gs[0].lineWidth = 4;
      gs[0].beginPath();
      gs[0].moveTo(0, 456);
      gs[0].lineTo(960, 456);
      gs[0].stroke();
      for (let x = off; x < 1040; x += 160) {
        gs[0].beginPath();
        gs[0].moveTo(x, 456);
        gs[0].lineTo(x - 28, 540);
        gs[0].stroke();
      }
      const ph = (i / 12) * Math.PI * 2;
      const po = charWalkPose(ph, false, { dir: 1, eyes: i === 5 ? 'blink' : 'open', mouth: 'smile' });
      drawChar(gs[1], CHAR_DEF, po, 480, 464, 0.96);
    },
  },
  {
    id: 'rico-talk',
    category: 'Characters',
    title: 'Full Character: Idle & Lip-Sync Ready',
    desc: 'Front-facing Rico-style character gently breathing & blinking, with an extra Mouth layer for Lip Sync.',
    layers: ['Backdrop', 'Character', 'Mouth'],
    n: 12,
    fps: 12,
    pv: 0,
    lip: 1,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], 0, '#dbeafe', '#f8fafc', false);
      gs[0].fillStyle = '#e2e8f0';
      gs[0].fillRect(0, 430, 960, 110);
      const bob = Math.sin((i / 12) * Math.PI * 2) * 2;
      drawChar(
        gs[1],
        CHAR_DEF,
        Object.assign({}, POSE0, {
          view: 'front',
          t: bob * 0.4,
          eyes: i === 6 ? 'blink' : 'open',
          mouth: 'closed',
        }),
        480,
        460,
        1.05,
      );
    },
  },
  {
    id: 'rico-wave',
    category: 'Characters',
    title: 'Full Character: Wave Hello',
    desc: 'Friendly character smiling, blinking, and waving enthusiastically — 14-frame loop.',
    layers: ['Ground', 'Character'],
    n: 14,
    fps: 12,
    pv: 4,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], 464);
      const waveAng = 148 + Math.sin((i / 14) * Math.PI * 4) * 22;
      drawChar(
        gs[1],
        CHAR_DEF,
        Object.assign({}, POSE0, {
          view: 'front',
          aA: [waveAng, 28],
          aB: [-12, 16],
          eyes: i === 7 ? 'happy' : 'open',
          mouth: 'grin',
          hd: Math.sin((i / 14) * Math.PI * 2) * 4,
        }),
        480,
        464,
        1.0,
      );
    },
  },
  {
    id: 'rico-run',
    category: 'Characters',
    title: 'Full Character: Sprint Cycle',
    desc: 'High-energy 10-frame running loop with forward lean and speed dust.',
    layers: ['Road & Dust', 'Character'],
    n: 10,
    fps: 14,
    pv: 2,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], 464, -((i / 10) * 110) % 110);
      const ph = (i / 10) * Math.PI * 2;
      const du = (i % 5) / 5;
      gs[0].fillStyle = `rgba(148,163,184,${0.55 * (1 - du)})`;
      gs[0].beginPath();
      gs[0].arc(410 - du * 70, 456 - du * 16, 12 + du * 12, 0, Math.PI * 2);
      gs[0].fill();
      drawChar(gs[1], CHAR_DEF, charWalkPose(ph, true, { dir: 1, eyes: 'open', mouth: 'open' }), 480, 464, 0.96);
    },
  },
  {
    id: 'rico-duo',
    category: 'Characters',
    title: 'Two Characters: Dialogue Scene',
    desc: 'Two distinct characters facing each other, blinking & gesturing — instant story or explainer setup.',
    layers: ['Background', 'Character A', 'Character B'],
    n: 12,
    fps: 12,
    pv: 3,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], i * 4, '#e0f2fe', '#fef9c3', false);
      gs[0].fillStyle = '#cbd5e1';
      gs[0].fillRect(0, 435, 960, 105);
      const bob = Math.sin((i / 12) * Math.PI * 2);
      drawChar(
        gs[1],
        CHAR_DEF,
        Object.assign({}, POSE0, {
          dir: 1,
          aA: [28 + bob * 18, 42],
          eyes: i === 4 ? 'blink' : 'open',
          mouth: i % 4 < 2 ? 'talk' : 'smile',
        }),
        300,
        464,
        0.92,
      );
      drawChar(
        gs[2],
        Object.assign({}, CHAR_DEF, { shirt: '#e8472f', hair: '#1e293b', pants: '#334155', glasses: 0, hairstyle: 'short' }),
        Object.assign({}, POSE0, {
          dir: -1,
          aA: [16 - bob * 12, 24],
          eyes: i === 9 ? 'blink' : 'open',
          mouth: i % 4 >= 2 ? 'smile' : 'closed',
        }),
        660,
        464,
        0.92,
      );
    },
  },

  // -------- BUILDINGS & COMPLETE SCENES --------
  {
    id: 'scene-house',
    category: 'Buildings & Scenes',
    title: 'Suburban House & Yard',
    desc: 'Charming illustrated house with chimney smoke, windows, lawn, tree & drifting clouds on separate layers.',
    layers: ['Sky & Clouds', 'House & Yard'],
    n: 8,
    fps: 8,
    pv: 2,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], i * 18, '#7dd3fc', '#e0f2fe', true);
      gs[0].fillStyle = '#4ade80';
      gs[0].fillRect(0, 420, 960, 120);
      drawRoad(gs[0], 472, 68, 0);
      drawTree(gs[1], 145, 432, 1.05, Math.sin((i / 8) * Math.PI * 2) * 2);
      drawHouse(gs[1], 530, 436, i);
      drawTree(gs[1], 835, 434, 0.85, Math.cos((i / 8) * Math.PI * 2) * 2);
    },
  },
  {
    id: 'scene-city',
    category: 'Buildings & Scenes',
    title: 'City Street & Buildings',
    desc: 'Sky, multi-building city block & paved street with crosswalk — separate layers ideal for Parallax Camera pans.',
    layers: ['Sky & Clouds', 'City Buildings', 'Street'],
    n: 8,
    fps: 10,
    pv: 0,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], i * 20, '#93c5fd', '#f1f5f9', true);
      drawCityBuildings(gs[1]);
      gs[2].fillStyle = '#cbd5e1';
      gs[2].fillRect(0, 415, 960, 26);
      drawRoad(gs[2], 441, 99, 0);
    },
  },
  {
    id: 'scene-livingroom',
    category: 'Buildings & Scenes',
    title: 'Cozy Living Room Interior',
    desc: 'Ready-to-use living room with window, sofa, coffee table, rug & lamp on separate Background/Furniture layers.',
    layers: ['Room Wall', 'Furniture'],
    n: 1,
    fps: 12,
    hold: 12,
    pv: 0,
    subjectLayer: 1,
    draw: (_i, gs) => drawLivingRoom(gs[0], gs[1]),
  },
  {
    id: 'scene-office',
    category: 'Buildings & Scenes',
    title: 'Office / Classroom Desk',
    desc: 'Clean interior with whiteboard, wall clock, wooden desk & computer monitor.',
    layers: ['Room Wall', 'Desk & Monitor'],
    n: 1,
    fps: 12,
    hold: 12,
    pv: 0,
    subjectLayer: 1,
    draw: (_i, gs) => drawOfficeScene(gs[0], gs[1]),
  },
  {
    id: 'scene-park',
    category: 'Buildings & Scenes',
    title: 'Sunny Park & Trees',
    desc: 'Rolling hills, gentle breeze in trees, drifting clouds & park bench — 12-frame loop.',
    layers: ['Sky & Hills', 'Trees & Bench'],
    n: 12,
    fps: 8,
    pv: 3,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], i * 16, '#60a5fa', '#dbeafe', true);
      gs[0].fillStyle = '#86efac';
      gs[0].beginPath();
      gs[0].moveTo(0, 360);
      gs[0].quadraticCurveTo(260, 290, 560, 355);
      gs[0].quadraticCurveTo(790, 400, 960, 330);
      gs[0].lineTo(960, 540);
      gs[0].lineTo(0, 540);
      gs[0].closePath();
      gs[0].fill();
      gs[0].fillStyle = '#4ade80';
      gs[0].fillRect(0, 415, 960, 125);
      gs[0].fillStyle = '#fde68a';
      gs[0].fillRect(0, 452, 960, 58);
      const sw = Math.sin((i / 12) * Math.PI * 2) * 3;
      drawTree(gs[1], 180, 446, 1.15, sw);
      drawTree(gs[1], 780, 444, 1.0, -sw);
      // Park bench
      gs[1].fillStyle = '#9a6b43';
      gs[1].strokeStyle = INK;
      gs[1].lineWidth = 4;
      rr(gs[1], 390, 392, 180, 24, 5);
      gs[1].fill();
      gs[1].stroke();
      rr(gs[1], 382, 422, 196, 18, 5);
      gs[1].fill();
      gs[1].stroke();
      gs[1].fillStyle = '#334155';
      gs[1].fillRect(404, 416, 12, 40);
      gs[1].fillRect(544, 416, 12, 40);
    },
  },

  // -------- VEHICLES & MOTION LOOPS --------
  {
    id: 'veh-car',
    category: 'Vehicles',
    title: 'Driving Sedan Car',
    desc: 'Cartoon red car with rotating wheels, exhaust puffs & moving road — or drop the Car onto any scene as an Object.',
    layers: ['Road', 'Sedan Car'],
    n: 8,
    fps: 12,
    pv: 2,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawRoad(gs[0], 396, 144, -(i / 8) * 120);
      drawCar(gs[1], 480, 462, (i / 8) * Math.PI * 2, Math.sin((i / 8) * Math.PI * 4) * 2.5, '#e8472f', i);
    },
  },
  {
    id: 'veh-bus',
    category: 'Vehicles',
    title: 'City Bus Passing',
    desc: 'Amber city bus rolling smoothly along a street — drop into city scenes or animate across frames.',
    layers: ['Road', 'City Bus'],
    n: 8,
    fps: 12,
    pv: 2,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawRoad(gs[0], 396, 144, -(i / 8) * 120);
      drawBus(gs[1], 480, 464, (i / 8) * Math.PI * 2, Math.sin((i / 8) * Math.PI * 4) * 2);
    },
  },
  {
    id: 'veh-plane',
    category: 'Vehicles',
    title: 'Propeller Airplane in Sky',
    desc: 'Looping cartoon airplane with spinning propeller and passing clouds.',
    layers: ['Sky & Clouds', 'Airplane'],
    n: 12,
    fps: 12,
    pv: 3,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], -(i / 12) * 320 + 600, '#38bdf8', '#e0f2fe', false);
      const g = gs[1];
      const bob = Math.sin((i / 12) * Math.PI * 2) * 10;
      g.save();
      g.translate(480, 270 + bob);
      g.fillStyle = '#e8472f';
      g.strokeStyle = INK;
      g.lineWidth = 4.5;
      // Tail fin
      g.beginPath();
      g.moveTo(-125, -14);
      g.lineTo(-158, -74);
      g.lineTo(-105, -74);
      g.lineTo(-78, -14);
      g.closePath();
      g.fill();
      g.stroke();
      // Fuselage
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(0, 0, 145, 44, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // Wing
      g.fillStyle = '#2d6cdf';
      rr(g, -42, 6, 86, 20, 8);
      g.fill();
      g.stroke();
      // Porthole windows
      g.fillStyle = '#bae6fd';
      [-50, -14, 22, 58].forEach((wx) => {
        g.beginPath();
        g.arc(wx, -6, 11, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      });
      // Propeller
      const ph = Math.abs(Math.cos((i / 12) * Math.PI * 6));
      g.fillStyle = '#1e293b';
      g.beginPath();
      g.ellipse(152, 0, 7, 14 + ph * 34, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    },
  },
  {
    id: 'veh-rocket',
    category: 'Vehicles',
    title: 'Space Rocket Flight',
    desc: 'Rocket blasting through twinkling stars with flickering thruster flame.',
    layers: ['Space & Stars', 'Rocket'],
    n: 12,
    fps: 12,
    pv: 4,
    subjectLayer: 1,
    draw: (i, gs) => {
      const bg = gs[0];
      bg.fillStyle = '#0f172a';
      bg.fillRect(0, 0, 960, 540);
      for (let s = 0; s < 24; s++) {
        const sx = (s * 173 + 60) % 960;
        const sy = ((s * 97 + i * 28) % 540);
        bg.fillStyle = s % 3 === 0 ? '#fde047' : '#ffffff';
        bg.beginPath();
        bg.arc(sx, sy, (s % 2) + 1.5, 0, Math.PI * 2);
        bg.fill();
      }
      const g = gs[1];
      const bob = Math.sin((i / 12) * Math.PI * 2) * 8;
      g.save();
      g.translate(480, 270 + bob);
      // Thruster flame
      const fl = 52 + (i % 3) * 18;
      g.fillStyle = '#f97316';
      g.beginPath();
      g.moveTo(-26, 94);
      g.quadraticCurveTo(0, 94 + fl, 26, 94);
      g.closePath();
      g.fill();
      g.fillStyle = '#fde047';
      g.beginPath();
      g.moveTo(-14, 94);
      g.quadraticCurveTo(0, 82 + fl * 0.65, 14, 94);
      g.closePath();
      g.fill();
      // Side fins
      g.fillStyle = '#e8472f';
      g.strokeStyle = INK;
      g.lineWidth = 4.5;
      g.beginPath();
      g.moveTo(-42, 48);
      g.lineTo(-78, 108);
      g.lineTo(-34, 92);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(42, 48);
      g.lineTo(78, 108);
      g.lineTo(34, 92);
      g.closePath();
      g.fill();
      g.stroke();
      // Rocket body
      g.fillStyle = '#f8fafc';
      g.beginPath();
      g.ellipse(0, 0, 48, 112, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // Nose tip
      g.fillStyle = '#e8472f';
      g.beginPath();
      g.arc(0, -56, 38, Math.PI * 1.15, Math.PI * 1.85);
      g.closePath();
      g.fill();
      g.stroke();
      // Porthole window
      g.fillStyle = '#38bdf8';
      g.beginPath();
      g.arc(0, -10, 22, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    },
  },

  // -------- ORIGINAL STICK FIGURES, HANDS, FACES & LIP SYNC --------
  {
    id: 'walk',
    category: 'Stick & Faces',
    title: 'Stick figure walk cycle',
    desc: 'A looping 8-frame side-view walk. The ground scrolls so you can drop it on any scene.',
    layers: ['Ground', 'Character'],
    n: 8,
    fps: 12,
    pv: 2,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], GY, -((222 * i) / 8) % 110);
      stick(gs[1], Object.assign(stickWalkPose((i / 8) * Math.PI * 2), { x: 480, gy: GY, f: 1 }));
    },
  },
  {
    id: 'sit',
    category: 'Stick & Faces',
    title: 'Walk to a chair and sit',
    desc: 'A stick figure walks in, turns around, sits on a chair and waves. Character and scene are on separate layers.',
    layers: ['Scene', 'Character'],
    n: 26,
    fps: 12,
    pv: 23,
    subjectLayer: 1,
    draw: sitFrame,
  },
  {
    id: 'wave',
    category: 'Stick & Faces',
    title: 'Stick figure waves hello',
    desc: '12-frame waving loop.',
    layers: ['Ground', 'Character'],
    n: 12,
    fps: 12,
    pv: 3,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], GY);
      stick(gs[1], {
        th: [0.05, -0.05],
        sh: [0.05, -0.05],
        ua: [2.3, 0.1],
        fa: [2.3 + 0.7 * Math.sin((i / 12) * Math.PI * 4), 0.25],
        lean: 0.02,
        x: 480,
        gy: GY,
        f: 1,
      });
    },
  },
  {
    id: 'jump',
    category: 'Stick & Faces',
    title: 'Stick figure jump',
    desc: 'Crouch, leap, land: 12 frames with a shadow.',
    layers: ['Ground', 'Character'],
    n: 12,
    fps: 12,
    pv: 5,
    subjectLayer: 1,
    draw: jumpFrame,
  },
  {
    id: 'hands',
    category: 'Stick & Faces',
    title: 'Hand poses',
    desc: 'Open palm, fist, pointing, thumbs up, peace and OK: one pose per frame, held for a few ticks.',
    layers: ['Hand'],
    n: 6,
    fps: 12,
    hold: 6,
    pv: 0,
    subjectLayer: 0,
    draw: (i, gs) => hand(gs[0], HANDS[i], 480, 320, 2.1, 0),
  },
  {
    id: 'handwave',
    category: 'Stick & Faces',
    title: 'Waving hand',
    desc: 'An open hand swinging from the wrist, 12 frames.',
    layers: ['Hand'],
    n: 12,
    fps: 12,
    pv: 0,
    subjectLayer: 0,
    draw: (i, gs) => {
      const r = Math.sin((i / 12) * Math.PI * 2) * 0.35;
      const g = gs[0];
      g.strokeStyle = INK;
      g.lineWidth = 40;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(480, 540);
      g.lineTo(480, 470);
      g.stroke();
      g.save();
      g.translate(480, 470);
      g.rotate(r);
      g.translate(-480, -470);
      hand(g, 'open', 480, 372, 2, 0);
      g.restore();
    },
  },
  {
    id: 'mouths',
    category: 'Stick & Faces',
    title: 'Lip shapes (mouth set)',
    desc: 'The 7 mouth shapes used by Lip sync: rest, small, eh, ah, oh, oo, ee.',
    layers: ['Mouth'],
    n: 7,
    fps: 12,
    hold: 6,
    pv: 3,
    subjectLayer: 0,
    draw: (i, gs) => drawMouth(gs[0], 'ABCDEFG'[i], 480, 290, 400, INK),
  },
  {
    id: 'faces',
    category: 'Stick & Faces',
    title: 'Face expressions',
    desc: 'Neutral, happy, sad, angry, surprised and wink.',
    layers: ['Face'],
    n: 6,
    fps: 12,
    hold: 6,
    pv: 1,
    subjectLayer: 0,
    draw: (i, gs) => face(gs[0], FACES[i]),
  },
  {
    id: 'eyes',
    category: 'Stick & Faces',
    title: 'Eye shapes',
    desc: 'Open, looking left, right, up, down, half closed, closed and happy.',
    layers: ['Eyes'],
    n: 8,
    fps: 12,
    hold: 6,
    pv: 1,
    subjectLayer: 0,
    draw: (i, gs) => eyesOnly(gs[0], EYE_FRAMES[i]),
  },
  {
    id: 'blink',
    category: 'Stick & Faces',
    title: 'Blink and look around',
    desc: 'A 16-frame idle eye animation: blinks, glances left and right.',
    layers: ['Eyes'],
    n: 16,
    fps: 12,
    pv: 7,
    subjectLayer: 0,
    draw: (i, gs) => eyesOnly(gs[0], LOOK_FRAMES[i]),
  },
  {
    id: 'liphead',
    category: 'Stick & Faces',
    title: 'Face ready for lip sync',
    desc: 'A head with eyes and brows plus an empty Mouth layer. Insert it, then run Lip sync to fill the mouth from audio.',
    layers: ['Face', 'Mouth'],
    n: 1,
    fps: 12,
    pv: 0,
    lip: 1,
    subjectLayer: 0,
    draw: (_i, gs) => face(gs[0], 'lip'),
  },
];

export function stageFit(w: number, h: number) {
  const s = Math.min(w / 960, h / 540);
  return { s, tx: (w - 960 * s) / 2, ty: (h - 540 * s) / 2 };
}

export function buildTemplate(t: AnimTemplate, w: number, h: number): FrameData[] {
  const out: FrameData[] = [];
  const fit = stageFit(w, h);
  for (let i = 0; i < t.n; i++) {
    const layers: LayerCanvas[] = t.layers.map(() => {
      const c = document.createElement('canvas') as LayerCanvas;
      c.width = w;
      c.height = h;
      return c;
    });
    const f: FrameData = {
      layers,
      meta: t.layers.map((n) => ({ name: n, visible: true, opacity: 1 })),
      hold: t.hold || 1,
      fx: null,
    };
    const gs = f.layers.map((c) => {
      const g = c.getContext('2d')!;
      g.translate(fit.tx, fit.ty);
      g.scale(fit.s, fit.s);
      return g;
    });
    t.draw(i, gs);
    out.push(f);
  }
  return out;
}

export function renderTemplatePreview(t: AnimTemplate, cv: HTMLCanvasElement, w: number, h: number): void {
  const c = cv.getContext('2d');
  if (!c) return;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, cv.width, cv.height);
  const built = buildTemplate(Object.assign({}, t, { n: t.pv + 1 }), w, h);
  const f = built[built.length - 1];
  if (f) f.layers.forEach((l) => c.drawImage(l, 0, 0, cv.width, cv.height));
}
