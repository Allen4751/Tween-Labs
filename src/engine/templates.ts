import type { FrameData, LayerCanvas } from '../types/studio';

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

export interface AnimTemplate {
  id: string;
  title: string;
  desc: string;
  layers: string[];
  n: number;
  fps: number;
  hold?: number;
  pv: number;
  lip?: number;
  draw: (i: number, gs: CanvasRenderingContext2D[]) => void;
}

export const TEMPLATES: AnimTemplate[] = [
  {
    id: 'walk',
    title: 'Stick figure walk cycle',
    desc: 'A looping 8-frame side-view walk. The ground scrolls so you can drop it on any scene.',
    layers: ['Ground', 'Character'],
    n: 8,
    fps: 12,
    pv: 2,
    draw: (i, gs) => {
      ground(gs[0], GY, -((222 * i) / 8) % 110);
      stick(gs[1], Object.assign(stickWalkPose((i / 8) * Math.PI * 2), { x: 480, gy: GY, f: 1 }));
    },
  },
  {
    id: 'sit',
    title: 'Walk to a chair and sit',
    desc: 'A stick figure walks in, turns around, sits on a chair and waves. Character and scene are on separate layers.',
    layers: ['Scene', 'Character'],
    n: 26,
    fps: 12,
    pv: 23,
    draw: sitFrame,
  },
  {
    id: 'wave',
    title: 'Stick figure waves hello',
    desc: '12-frame waving loop.',
    layers: ['Ground', 'Character'],
    n: 12,
    fps: 12,
    pv: 3,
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
    title: 'Stick figure jump',
    desc: 'Crouch, leap, land: 12 frames with a shadow.',
    layers: ['Ground', 'Character'],
    n: 12,
    fps: 12,
    pv: 5,
    draw: jumpFrame,
  },
  {
    id: 'hands',
    title: 'Hand poses',
    desc: 'Open palm, fist, pointing, thumbs up, peace and OK: one pose per frame, held for a few ticks.',
    layers: ['Hand'],
    n: 6,
    fps: 12,
    hold: 6,
    pv: 0,
    draw: (i, gs) => hand(gs[0], HANDS[i], 480, 320, 2.1, 0),
  },
  {
    id: 'handwave',
    title: 'Waving hand',
    desc: 'An open hand swinging from the wrist, 12 frames.',
    layers: ['Hand'],
    n: 12,
    fps: 12,
    pv: 0,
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
    title: 'Lip shapes (mouth set)',
    desc: 'The 7 mouth shapes used by Lip sync: rest, small, eh, ah, oh, oo, ee.',
    layers: ['Mouth'],
    n: 7,
    fps: 12,
    hold: 6,
    pv: 3,
    draw: (i, gs) => drawMouth(gs[0], 'ABCDEFG'[i], 480, 290, 400, INK),
  },
  {
    id: 'faces',
    title: 'Face expressions',
    desc: 'Neutral, happy, sad, angry, surprised and wink.',
    layers: ['Face'],
    n: 6,
    fps: 12,
    hold: 6,
    pv: 1,
    draw: (i, gs) => face(gs[0], FACES[i]),
  },
  {
    id: 'eyes',
    title: 'Eye shapes',
    desc: 'Open, looking left, right, up, down, half closed, closed and happy.',
    layers: ['Eyes'],
    n: 8,
    fps: 12,
    hold: 6,
    pv: 1,
    draw: (i, gs) => eyesOnly(gs[0], EYE_FRAMES[i]),
  },
  {
    id: 'blink',
    title: 'Blink and look around',
    desc: 'A 16-frame idle eye animation: blinks, glances left and right.',
    layers: ['Eyes'],
    n: 16,
    fps: 12,
    pv: 7,
    draw: (i, gs) => eyesOnly(gs[0], LOOK_FRAMES[i]),
  },
  {
    id: 'liphead',
    title: 'Face ready for lip sync',
    desc: 'A head with eyes and brows plus an empty Mouth layer. Insert it, then run Lip sync to fill the mouth from audio.',
    layers: ['Face', 'Mouth'],
    n: 1,
    fps: 12,
    pv: 0,
    lip: 1,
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
