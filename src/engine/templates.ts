import type { FrameData, LayerCanvas } from '../types/studio';
import { CHAR_DEF, CHAR_PRESETS, POSE0, charWalkPose, drawChar, propCanvas } from './character';
import { shadeHex } from '../utils/color';

export const INK = '#171923';
export const FAR = '#6b7385';
export const SKIN = '#f3c49d';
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
  const headPos = { x: neck.x + f * Math.sin(hd) * HR * 1.1, y: neck.y - Math.cos(hd) * HR * 1.1 };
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
  g.arc(headPos.x, headPos.y, HR, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(headPos.x + f * HR * 0.45, headPos.y - HR * 0.15, Math.max(2, HR * 0.15), 0, Math.PI * 2);
  g.fill();
  limb(g, leg(0), INK, 7);
  limb(g, arm(0), INK, 7);
  return { hip, head: headPos };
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
  g.fillStyle = 'rgba(15, 23, 42, 0.16)';
  g.beginPath();
  g.ellipse(x, gy + 6, 48 * k, 8 * k, 0, 0, Math.PI * 2);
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
  const cr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  g.beginPath();
  g.moveTo(x + cr, y);
  g.arcTo(x + w, y, x + w, y + h, cr);
  g.arcTo(x + w, y + h, x, y + h, cr);
  g.arcTo(x, y + h, x, y, cr);
  g.arcTo(x, y, x + w, y, cr);
  g.closePath();
}

function capsOf(g: CanvasRenderingContext2D, list: number[][]) {
  const skinSh = shadeHex(SKIN, 0.86);
  g.lineCap = 'round';
  g.strokeStyle = INK;
  list.forEach((c) => {
    g.lineWidth = c[4] + 6;
    g.beginPath();
    g.moveTo(c[0], c[1]);
    g.lineTo(c[2], c[3]);
    g.stroke();
  });
  list.forEach((c) => {
    g.strokeStyle = SKIN;
    g.lineWidth = c[4];
    g.beginPath();
    g.moveTo(c[0], c[1]);
    g.lineTo(c[2], c[3]);
    g.stroke();
    // Subtle shaded edge & fingertip nail
    g.strokeStyle = skinSh;
    g.lineWidth = c[4] * 0.32;
    g.beginPath();
    g.moveTo(c[0] + 2, c[1]);
    g.lineTo(c[2] + 2, c[3]);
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
  g.lineWidth = 6;
  if (fist) rr(g, -36, -20, 72, 68, 22);
  else rr(g, -36, -12, 72, 66, 22);
  g.fill();
  // Palm crease shadow
  g.strokeStyle = shadeHex(SKIN, 0.8);
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(-4, 16, 20, 0.2, 1.8);
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = 6;
  if (fist) rr(g, -36, -20, 72, 68, 22);
  else rr(g, -36, -12, 72, 66, 22);
  g.stroke();
  capsOf(
    g,
    up.map((c) => [c[0], c[1] + (fist ? 4 : 6), c[2], c[3], c[4]]),
  );
  g.strokeStyle = INK;
  g.lineWidth = 3.5;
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
    g.lineWidth = 16;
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
  g.lineWidth = 5.5;
  if (o.mode === 'happy') {
    g.beginPath();
    g.arc(cx, cy + 10, 30, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
  } else if (o.mode === 'closed') {
    g.beginPath();
    g.arc(cx, cy - 12, 30, Math.PI * 0.12, Math.PI * 0.88);
    g.stroke();
  } else {
    const rx = o.big ? 38 : 33;
    const ry = o.big ? 36 : 29;
    g.save();
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
    g.clip();
    // Upper eyelid shadow
    g.fillStyle = 'rgba(148,163,184,0.2)';
    g.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 0.45);
    // Colored iris + pupil + dual catchlights
    const ix = cx + (o.px || 0) * 14;
    const iy = cy + (o.py || 0) * 10;
    const ir = o.big ? 14 : 18;
    g.fillStyle = '#334d6e';
    g.beginPath();
    g.arc(ix, iy, ir, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#4e73a3';
    g.beginPath();
    g.arc(ix, iy + 2, ir * 0.72, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111521';
    g.beginPath();
    g.arc(ix, iy, ir * 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(ix - ir * 0.35, iy - ir * 0.35, Math.max(3, ir * 0.28), 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(ix + ir * 0.3, iy + ir * 0.3, Math.max(1.8, ir * 0.14), 0, Math.PI * 2);
    g.fill();

    if (o.lid) {
      g.fillStyle = o.skin || SKIN;
      g.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 * o.lid + 2);
      g.beginPath();
      g.moveTo(cx - rx, cy - ry + ry * 2 * o.lid);
      g.lineTo(cx + rx, cy - ry + ry * 2 * o.lid);
      g.stroke();
    }
    g.restore();

    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 6.5;
    g.beginPath();
    g.ellipse(cx, cy, rx + 1, ry, 0, Math.PI * 1.06, Math.PI * 1.94);
    g.stroke();
  }
  g.restore();
}

function head(g: CanvasRenderingContext2D, cx: number, cy: number) {
  const skSh = shadeHex(SKIN, 0.85);
  // Ears
  [-142, 142].forEach((dx) => {
    g.beginPath();
    g.ellipse(cx + dx, cy + 14, 22, 32, 0, 0, Math.PI * 2);
    g.fillStyle = skSh;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 5.5;
    g.stroke();
  });
  // Sculpted jawline head silhouette
  g.beginPath();
  g.moveTo(cx - 140, cy - 16);
  g.quadraticCurveTo(cx - 144, cy - 135, cx, cy - 155);
  g.quadraticCurveTo(cx + 144, cy - 135, cx + 140, cy - 16);
  g.quadraticCurveTo(cx + 136, cy + 84, cx + 88, cy + 136);
  g.quadraticCurveTo(cx + 32, cy + 168, cx, cy + 168);
  g.quadraticCurveTo(cx - 32, cy + 168, cx - 88, cy + 136);
  g.quadraticCurveTo(cx - 136, cy + 84, cx - 140, cy - 16);
  g.closePath();
  g.fillStyle = SKIN;
  g.fill();
  g.save();
  g.clip();
  // Cheek tint + nose shadow
  g.fillStyle = 'rgba(232,85,72,0.14)';
  [-78, 78].forEach((bx) => {
    g.beginPath();
    g.ellipse(cx + bx, cy + 36, 30, 17, 0, 0, Math.PI * 2);
    g.fill();
  });
  // Top hair crown
  g.fillStyle = '#4a2d1f';
  g.beginPath();
  g.moveTo(cx - 145, cy - 42);
  g.quadraticCurveTo(cx - 120, cy - 175, cx, cy - 175);
  g.quadraticCurveTo(cx + 125, cy - 175, cx + 145, cy - 42);
  g.quadraticCurveTo(cx + 70, cy - 102, cx + 6, cy - 82);
  g.quadraticCurveTo(cx - 60, cy - 105, cx - 145, cy - 42);
  g.closePath();
  g.fill();
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.stroke();

  // Subtle nose bridge + tip
  g.strokeStyle = skSh;
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx, cy - 12);
  g.lineTo(cx - 5, cy + 28);
  g.quadraticCurveTo(cx + 6, cy + 38, cx + 14, cy + 32);
  g.stroke();
}

function brow(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  g.strokeStyle = '#362015';
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x1, y1);
  g.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - 5, x2, y2);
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
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx, cy, r, a0, a1);
  if (fill) {
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
  }
  g.stroke();
}

const FACES = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'wink'];

function face(g: CanvasRenderingContext2D, k: string) {
  const cx = 480;
  const cy = 270;
  head(g, cx, cy);
  const L = [415, 232];
  const R = [545, 232];
  if (k === 'neutral') {
    eye(g, L[0], L[1]);
    eye(g, R[0], R[1]);
    brow(g, L[0] - 30, L[1] - 50, L[0] + 30, L[1] - 52);
    brow(g, R[0] - 30, R[1] - 52, R[0] + 30, R[1] - 50);
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(442, 360);
    g.quadraticCurveTo(480, 368, 518, 360);
    g.stroke();
  }
  if (k === 'happy') {
    eye(g, L[0], L[1], { mode: 'happy' });
    eye(g, R[0], R[1], { mode: 'happy' });
    brow(g, L[0] - 30, L[1] - 54, L[0] + 30, L[1] - 62);
    brow(g, R[0] - 30, R[1] - 62, R[0] + 30, R[1] - 54);
    mouthArc(g, cx, 336, 56, 0.1 * Math.PI, 0.9 * Math.PI, true);
  }
  if (k === 'sad') {
    eye(g, L[0], L[1], { py: 1, lid: 0.25 });
    eye(g, R[0], R[1], { py: 1, lid: 0.25 });
    brow(g, L[0] - 30, L[1] - 34, L[0] + 30, L[1] - 58);
    brow(g, R[0] - 30, R[1] - 58, R[0] + 30, R[1] - 34);
    mouthArc(g, cx, 400, 56, 1.15 * Math.PI, 1.85 * Math.PI);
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
    g.fillStyle = '#5c1924';
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(cx, 370, 28, 36, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  if (k === 'wink') {
    eye(g, L[0], L[1]);
    eye(g, R[0], R[1], { mode: 'closed' });
    brow(g, L[0] - 30, L[1] - 56, L[0] + 30, L[1] - 62);
    brow(g, R[0] - 30, R[1] - 50, R[0] + 30, R[1] - 52);
    mouthArc(g, cx, 336, 54, 0.12 * Math.PI, 0.88 * Math.PI, true);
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

// ---------- Rich Scene, Building, Vehicle & FX Helpers ----------
function drawCloud(g: CanvasRenderingContext2D, x: number, y: number, s = 1, tint = 'rgba(255,255,255,0.92)') {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = tint;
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
  g.lineWidth = 3.5;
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
  g.lineWidth = 3.5;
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
  g.fillStyle = '#9f3d33';
  g.strokeStyle = INK;
  g.lineWidth = 4;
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
  g.fillStyle = '#fef3c7';
  rr(g, -150, -182, 300, 182, 6);
  g.fill();
  g.stroke();
  g.fillStyle = '#e8472f';
  g.beginPath();
  g.moveTo(-176, -176);
  g.lineTo(0, -286);
  g.lineTo(176, -176);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#8b5a2b';
  rr(g, -30, -104, 60, 104, 6);
  g.fill();
  g.stroke();
  g.fillStyle = '#fbbf24';
  g.beginPath();
  g.arc(18, -50, 5, 0, Math.PI * 2);
  g.fill();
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
  const pu = (exTick % 8) / 8;
  g.fillStyle = `rgba(226,232,240,${0.7 * (1 - pu)})`;
  g.beginPath();
  g.arc(-165 - pu * 45, -34 - pu * 14, 9 + pu * 10, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.22)';
  g.beginPath();
  g.ellipse(0, 6 - bounce, 160, 12, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = bodyCol;
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-104, -76);
  g.quadraticCurveTo(-76, -138, -28, -138);
  g.lineTo(44, -138);
  g.quadraticCurveTo(88, -136, 112, -76);
  g.closePath();
  g.fill();
  g.stroke();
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
  g.fillStyle = bodyCol;
  rr(g, -154, -82, 308, 56, 18);
  g.fill();
  g.stroke();
  g.fillStyle = '#fef08a';
  rr(g, 134, -72, 22, 18, 6);
  g.fill();
  g.stroke();
  g.fillStyle = '#fca5a5';
  rr(g, -156, -72, 14, 18, 4);
  g.fill();
  g.stroke();
  g.fillStyle = '#cbd5e1';
  rr(g, -4, -64, 24, 7, 3);
  g.fill();
  g.stroke();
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
  g.lineWidth = 4;
  rr(g, -200, -170, 400, 142, 22);
  g.fill();
  g.stroke();
  g.fillStyle = '#d97706';
  g.fillRect(-198, -74, 396, 18);
  g.fillStyle = '#bae6fd';
  for (let i = 0; i < 4; i++) {
    rr(g, -176 + i * 74, -148, 60, 56, 8);
    g.fill();
    g.stroke();
  }
  rr(g, 124, -148, 64, 72, 10);
  g.fill();
  g.stroke();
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
    g.lineWidth = 3.5;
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
    g.fillStyle = '#334155';
    rr(g, b.x + b.w / 2 - 20, baseY - 46, 40, 46, 4);
    g.fill();
    g.stroke();
  });
}

function drawLivingRoom(bg: CanvasRenderingContext2D, fg: CanvasRenderingContext2D) {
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
  bg.fillStyle = '#bae6fd';
  bg.strokeStyle = INK;
  bg.lineWidth = 4;
  rr(bg, 110, 78, 220, 178, 8);
  bg.fill();
  bg.stroke();
  bg.beginPath();
  bg.moveTo(220, 78);
  bg.lineTo(220, 256);
  bg.moveTo(110, 167);
  bg.lineTo(330, 167);
  bg.stroke();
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
  fg.fillStyle = '#93c5fd';
  fg.strokeStyle = INK;
  fg.lineWidth = 3.5;
  fg.beginPath();
  fg.ellipse(480, 472, 260, 42, 0, 0, Math.PI * 2);
  fg.fill();
  fg.stroke();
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
  fg.strokeStyle = INK;
  fg.lineWidth = 7;
  fg.beginPath();
  fg.moveTo(760, 418);
  fg.lineTo(760, 168);
  fg.stroke();
  fg.fillStyle = '#fde047';
  fg.lineWidth = 4;
  fg.beginPath();
  fg.moveTo(712, 176);
  gCone(fg, 760, 114, 712, 176, 808, 176);
  fg.fill();
  fg.stroke();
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
  bg.fillStyle = '#ffffff';
  bg.strokeStyle = '#475569';
  bg.lineWidth = 7;
  rr(bg, 220, 68, 460, 200, 10);
  bg.fill();
  bg.stroke();
  bg.fillStyle = '#fff';
  bg.strokeStyle = INK;
  bg.lineWidth = 3.5;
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
  fg.fillStyle = '#7c5338';
  fg.strokeStyle = INK;
  fg.lineWidth = 4;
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

export type TemplateCategory =
  | 'Characters'
  | 'Buildings & Scenes'
  | 'Vehicles'
  | 'FX & Motion'
  | 'Stick & Faces';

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

const ALEX = CHAR_PRESETS[0].look;
const MAYA = CHAR_PRESETS[1].look;
const LEO = CHAR_PRESETS[2].look;
const SAM = CHAR_PRESETS[3].look;

export const TEMPLATES: AnimTemplate[] = [
  // -------- STUDIO-GRADE CHARACTER ANIMATIONS --------
  {
    id: 'rico-walk',
    category: 'Characters',
    title: 'Hero Character: Walk Cycle',
    desc: 'Studio cel-shaded character Alex walking smoothly across a parallax sidewalk with contact shadows.',
    layers: ['Sidewalk', 'Character'],
    n: 12,
    fps: 12,
    pv: 2,
    subjectLayer: 1,
    draw: (i, gs) => {
      const off = -((i / 12) * 160) % 160;
      gs[0].fillStyle = '#e2e8f0';
      gs[0].fillRect(0, 456, 960, 84);
      gs[0].strokeStyle = INK;
      gs[0].lineWidth = 3.5;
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
      shadow(gs[0], 480, 462, 1.05);
      const ph = (i / 12) * Math.PI * 2;
      const po = charWalkPose(ph, false, { dir: 1, eyes: i === 5 ? 'blink' : 'open', mouth: 'smile' });
      drawChar(gs[1], ALEX, po, 480, 464, 0.98);
    },
  },
  {
    id: 'rico-talk',
    category: 'Characters',
    title: 'Character Host: Idle & Lip-Sync Ready',
    desc: 'Front-facing cel-shaded character gently breathing & blinking, with an extra Mouth layer for Lip Sync.',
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
      shadow(gs[0], 480, 458, 1.1);
      const bob = Math.sin((i / 12) * Math.PI * 2) * 2;
      drawChar(
        gs[1],
        ALEX,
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
    title: 'Maya: Friendly Wave Hello',
    desc: 'Stylized character Maya smiling, blinking, and waving warmly — 14-frame loop.',
    layers: ['Ground', 'Character'],
    n: 14,
    fps: 12,
    pv: 4,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], 464);
      shadow(gs[0], 480, 464, 1.05);
      const waveAng = 148 + Math.sin((i / 14) * Math.PI * 4) * 22;
      drawChar(
        gs[1],
        MAYA,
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
    title: 'Hero Character: Athletic Sprint',
    desc: 'High-energy 10-frame running loop with forward lean, speed streaks & ground dust.',
    layers: ['Road & Dust', 'Character'],
    n: 10,
    fps: 14,
    pv: 2,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], 464, -((i / 10) * 110) % 110);
      shadow(gs[0], 480, 464, 0.95);
      const ph = (i / 10) * Math.PI * 2;
      const du = (i % 5) / 5;
      gs[0].fillStyle = `rgba(148,163,184,${0.55 * (1 - du)})`;
      gs[0].beginPath();
      gs[0].arc(410 - du * 70, 456 - du * 16, 12 + du * 12, 0, Math.PI * 2);
      gs[0].fill();
      drawChar(gs[1], SAM, charWalkPose(ph, true, { dir: 1, eyes: 'open', mouth: 'open' }), 480, 464, 0.96);
    },
  },
  {
    id: 'rico-duo',
    category: 'Characters',
    title: 'Two Characters: Studio Dialogue',
    desc: 'Alex & Maya facing each other, blinking & gesturing — instant story or explainer setup.',
    layers: ['Background', 'Character A', 'Character B'],
    n: 12,
    fps: 12,
    pv: 3,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], i * 4, '#e0f2fe', '#fef9c3', false);
      gs[0].fillStyle = '#cbd5e1';
      gs[0].fillRect(0, 435, 960, 105);
      shadow(gs[0], 300, 464, 0.95);
      shadow(gs[0], 660, 464, 0.95);
      const bob = Math.sin((i / 12) * Math.PI * 2);
      drawChar(
        gs[1],
        ALEX,
        Object.assign({}, POSE0, {
          dir: 1,
          aA: [28 + bob * 18, 42],
          eyes: i === 4 ? 'blink' : 'open',
          mouth: i % 4 < 2 ? 'talk' : 'smile',
        }),
        300,
        464,
        0.94,
      );
      drawChar(
        gs[2],
        MAYA,
        Object.assign({}, POSE0, {
          dir: -1,
          aA: [16 - bob * 12, 24],
          eyes: i === 9 ? 'blink' : 'open',
          mouth: i % 4 >= 2 ? 'smile' : 'closed',
        }),
        660,
        464,
        0.94,
      );
    },
  },
  {
    id: 'char-parkour-jump',
    category: 'Characters',
    title: 'Character: Dynamic Parkour Leap',
    desc: '14-frame crouch anticipation, athletic mid-air tuck, motion lines, and smooth cushioned landing.',
    layers: ['Ground', 'Character'],
    n: 14,
    fps: 14,
    pv: 6,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], 464);
      let air = 0;
      let t = 4;
      let aA: [number, number] = [12, 18];
      let aB: [number, number] = [-10, 16];
      let lA: [number, number] = [6, 4];
      let lB: [number, number] = [-6, 4];
      let mouth = 'smile';
      if (i < 4) {
        const u = i / 3;
        t = 18 * u;
        aA = [-30 * u, 40 * u];
        aB = [-28 * u, 36 * u];
        lA = [38 * u, 72 * u];
        lB = [30 * u, 68 * u];
      } else if (i < 10) {
        const u = (i - 4) / 5;
        air = Math.sin(u * Math.PI) * 118;
        t = 12 - u * 16;
        aA = [115 - u * 50, 26];
        aB = [80 - u * 60, 28];
        lA = [54 - u * 35, 86];
        lB = [-20, 74];
        mouth = 'open';
        if (air > 45) {
          gs[1].strokeStyle = 'rgba(148,163,184,0.6)';
          gs[1].lineWidth = 3;
          gs[1].lineCap = 'round';
          [420, 445, 520].forEach((sx, k) => {
            gs[1].beginPath();
            gs[1].moveTo(sx, 360 + k * 14);
            gs[1].lineTo(sx, 410 + k * 14);
            gs[1].stroke();
          });
        }
      } else {
        const u = 1 - (i - 10) / 3;
        t = 18 * u;
        aA = [45 * u, 32 * u];
        aB = [-20 * u, 24 * u];
        lA = [34 * u, 66 * u];
        lB = [24 * u, 60 * u];
      }
      shadow(gs[0], 480, 464, 1 - air / 260);
      drawChar(gs[1], LEO, { dir: 1, t, aA, aB, lA, lB, air, mouth, eyes: air > 40 ? 'happy' : 'open' }, 480, 464, 0.95);
    },
  },
  {
    id: 'char-dance-groove',
    category: 'Characters',
    title: 'Maya: Rhythm & Spotlight Dance',
    desc: '16-frame rhythmic hip/arm groove loop under a warm stage spotlight with floating music notes.',
    layers: ['Stage', 'Character', 'Notes'],
    n: 16,
    fps: 12,
    pv: 4,
    subjectLayer: 1,
    draw: (i, gs) => {
      const bg = gs[0];
      bg.fillStyle = '#0f172a';
      bg.fillRect(0, 0, 960, 540);
      const cone = bg.createLinearGradient(480, 0, 480, 500);
      cone.addColorStop(0, 'rgba(253, 224, 71, 0.34)');
      cone.addColorStop(1, 'rgba(253, 224, 71, 0.04)');
      bg.fillStyle = cone;
      bg.beginPath();
      bg.moveTo(410, 0);
      bg.lineTo(550, 0);
      bg.lineTo(740, 490);
      bg.lineTo(220, 490);
      bg.closePath();
      bg.fill();
      bg.fillStyle = '#1e293b';
      bg.fillRect(0, 456, 960, 84);
      bg.fillStyle = 'rgba(253, 224, 71, 0.2)';
      bg.beginPath();
      bg.ellipse(480, 466, 120, 18, 0, 0, Math.PI * 2);
      bg.fill();

      const ph = (i / 16) * Math.PI * 4;
      const bounce = Math.abs(Math.sin(ph)) * 12;
      const sway = Math.sin((i / 16) * Math.PI * 2) * 14;
      drawChar(
        gs[1],
        MAYA,
        {
          view: 'front',
          t: Math.sin((i / 16) * Math.PI * 2) * 8,
          hd: Math.cos((i / 16) * Math.PI * 2) * 7,
          aA: [58 + Math.sin(ph) * 42, 72 + Math.cos(ph) * 24],
          aB: [58 - Math.sin(ph) * 42, 72 - Math.cos(ph) * 24],
          lA: [14, 18 * Math.abs(Math.sin(ph))],
          lB: [14, 18 * Math.abs(Math.cos(ph))],
          eyes: 'happy',
          mouth: 'grin',
        },
        480 + sway,
        464 - bounce * 0.25,
        0.96,
      );
      const pc = propCanvas('notes');
      gs[2].save();
      gs[2].globalAlpha = 0.9;
      gs[2].drawImage(pc, 575 + Math.sin(ph) * 10, 145 - ((i * 5) % 35), 96, 96);
      gs[2].restore();
    },
  },
  {
    id: 'char-eureka',
    category: 'Characters',
    title: 'Leo: Thinking to Eureka Moment',
    desc: '16-frame comedic reaction: ponders thoughtfully with "?", then lights up with an inspired "!"',
    layers: ['Backdrop', 'Character', 'Emote'],
    n: 16,
    fps: 12,
    pv: 11,
    subjectLayer: 1,
    draw: (i, gs) => {
      gs[0].fillStyle = '#f1f5f9';
      gs[0].fillRect(0, 0, 960, 456);
      gs[0].fillStyle = '#cbd5e1';
      gs[0].fillRect(0, 456, 960, 84);
      shadow(gs[0], 480, 462, 1.0);
      if (i < 8) {
        drawChar(
          gs[1],
          LEO,
          { dir: 1, t: 4, hd: 4, aA: [24, 126], aB: [-8, 14], eyes: 'look', ly: -1, mouth: 'closed', brow: 0.4 },
          480,
          464,
          0.98,
        );
        const pc = propCanvas('question');
        gs[2].drawImage(pc, 530, 130 + Math.sin(i * 0.8) * 4, 84, 84);
      } else {
        const pop = Math.max(0, 1 - (i - 8) * 0.25) * 18;
        drawChar(
          gs[1],
          LEO,
          { view: 'front', t: -2, hd: -6, aA: [18, 12], aB: [138, 18], eyes: 'surprised', mouth: 'grin', brow: -0.7, air: pop },
          480,
          464,
          0.98,
        );
        const pc = propCanvas('exclaim');
        gs[2].drawImage(pc, 545, 118 - pop * 0.4, 84, 84);
      }
    },
  },
  {
    id: 'char-high-kick',
    category: 'Characters',
    title: 'Action Character: Martial High Kick',
    desc: '12-frame guard stance -> dynamic snap kick with crisp speed swoosh -> balanced recovery.',
    layers: ['Ground', 'Character'],
    n: 12,
    fps: 14,
    pv: 5,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], 464);
      shadow(gs[0], 480, 464, 1.0);
      let t = 6;
      let aA: [number, number] = [56, 86];
      let aB: [number, number] = [38, 92];
      let lA: [number, number] = [20, 26];
      let lB: [number, number] = [-16, 14];
      let mouth = 'closed';
      if (i >= 3 && i <= 7) {
        const p = i === 5 ? 1 : i === 4 || i === 6 ? 0.78 : 0.42;
        t = -22 * p;
        lA = [96 * p, 6];
        lB = [-12, 10];
        aA = [-34 * p, 64];
        aB = [62, 82];
        mouth = p > 0.7 ? 'open' : 'closed';
        if (p > 0.7) {
          gs[1].strokeStyle = '#38bdf8';
          gs[1].lineWidth = 6;
          gs[1].lineCap = 'round';
          gs[1].beginPath();
          gs[1].arc(485, 340, 128, -0.75, 0.35);
          gs[1].stroke();
        }
      }
      drawChar(gs[1], MAYA, { dir: 1, t, aA, aB, lA, lB, mouth, brow: 0.8 }, 480, 464, 0.96);
    },
  },

  // -------- BUILDINGS & COMPLETE SCENES --------
  {
    id: 'scene-house',
    category: 'Buildings & Scenes',
    title: 'Suburban House & Yard',
    desc: 'Illustrated house with chimney smoke, windows, lawn, trees & drifting clouds on separate layers.',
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
    desc: 'Sky, multi-building city block & paved street — separate layers ideal for Parallax Camera pans.',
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
    desc: 'Living room with window, sofa, coffee table, rug & lamp on separate Background/Furniture layers.',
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
      gs[1].fillStyle = '#9a6b43';
      gs[1].strokeStyle = INK;
      gs[1].lineWidth = 3.5;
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
  {
    id: 'scene-windmill',
    category: 'Buildings & Scenes',
    title: 'Sunset Meadow & Windmill',
    desc: 'Warm golden-hour sky, turning wooden windmill blades & rolling green hills.',
    layers: ['Sunset Sky & Hills', 'Windmill'],
    n: 12,
    fps: 10,
    pv: 3,
    subjectLayer: 1,
    draw: (i, gs) => {
      const bg = gs[0];
      const grad = bg.createLinearGradient(0, 0, 0, 420);
      grad.addColorStop(0, '#f97316');
      grad.addColorStop(0.55, '#fbbf24');
      grad.addColorStop(1, '#fef3c7');
      bg.fillStyle = grad;
      bg.fillRect(0, 0, 960, 540);
      bg.fillStyle = '#fffbeb';
      bg.beginPath();
      bg.arc(210, 235, 58, 0, Math.PI * 2);
      bg.fill();
      drawCloud(bg, ((120 + i * 12) % 1120) - 80, 108, 0.9, 'rgba(255,247,237,0.75)');
      bg.fillStyle = '#65a30d';
      bg.beginPath();
      bg.moveTo(0, 390);
      bg.quadraticCurveTo(320, 315, 650, 375);
      bg.quadraticCurveTo(830, 405, 960, 355);
      bg.lineTo(960, 540);
      bg.lineTo(0, 540);
      bg.closePath();
      bg.fill();
      bg.fillStyle = '#4d7c0f';
      bg.fillRect(0, 430, 960, 110);

      const g = gs[1];
      g.strokeStyle = INK;
      g.lineWidth = 4;
      // Tower
      g.fillStyle = '#fef3c7';
      g.beginPath();
      g.moveTo(575, 438);
      g.lineTo(615, 195);
      g.lineTo(685, 195);
      g.lineTo(725, 438);
      g.closePath();
      g.fill();
      g.stroke();
      // Roof
      g.fillStyle = '#b91c1c';
      g.beginPath();
      g.moveTo(605, 198);
      g.lineTo(650, 138);
      g.lineTo(695, 198);
      g.closePath();
      g.fill();
      g.stroke();
      // Door
      g.fillStyle = '#78350f';
      rr(g, 632, 368, 36, 70, 6);
      g.fill();
      g.stroke();
      // Rotating blades
      g.save();
      g.translate(650, 198);
      g.rotate((i / 12) * Math.PI * 2);
      for (let b = 0; b < 4; b++) {
        g.save();
        g.rotate((b * Math.PI) / 2);
        g.fillStyle = '#78350f';
        g.fillRect(-4, 0, 8, 128);
        g.fillStyle = '#f8fafc';
        rr(g, 4, 24, 24, 96, 3);
        g.fill();
        g.stroke();
        g.restore();
      }
      g.fillStyle = '#b91c1c';
      g.beginPath();
      g.arc(0, 0, 11, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    },
  },
  {
    id: 'scene-cafe',
    category: 'Buildings & Scenes',
    title: 'Evening Street Café',
    desc: 'Warm glowing corner café at dusk with striped awning, streetlamp glow & rising coffee steam.',
    layers: ['Night Sky', 'Café Front'],
    n: 12,
    fps: 10,
    pv: 4,
    subjectLayer: 1,
    draw: (i, gs) => {
      const bg = gs[0];
      const grad = bg.createLinearGradient(0, 0, 0, 440);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#1e293b');
      bg.fillStyle = grad;
      bg.fillRect(0, 0, 960, 540);
      for (let s = 0; s < 20; s++) {
        bg.fillStyle = s % 2 ? '#fde047' : '#e2e8f0';
        bg.beginPath();
        bg.arc((s * 149 + 40) % 940, (s * 67 + 24) % 210, (s % 2) + 1.2, 0, Math.PI * 2);
        bg.fill();
      }
      bg.fillStyle = '#334155';
      bg.fillRect(0, 446, 960, 94);

      const g = gs[1];
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      // Building
      g.fillStyle = '#d6b48c';
      rr(g, 240, 120, 480, 326, 6);
      g.fill();
      g.stroke();
      // Warm lit window + door
      g.fillStyle = '#fde68a';
      rr(g, 275, 250, 220, 148, 8);
      g.fill();
      g.stroke();
      g.fillStyle = '#78350f';
      rr(g, 535, 252, 110, 194, 6);
      g.fill();
      g.stroke();
      // Striped awning
      for (let k = 0; k < 8; k++) {
        g.fillStyle = k % 2 ? '#f8fafc' : '#e8472f';
        rr(g, 232 + k * 62, 198, 62, 50, 6);
        g.fill();
        g.stroke();
      }
      // Outdoor cup & steam
      g.fillStyle = '#f8fafc';
      rr(g, 160, 418, 28, 28, 4);
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.65)';
      g.lineWidth = 3;
      const st = ((i / 12) * Math.PI * 2);
      g.beginPath();
      g.moveTo(174, 408);
      g.quadraticCurveTo(174 + Math.sin(st) * 8, 384, 174 - Math.sin(st) * 6, 360);
      g.stroke();
      // Streetlamp glow
      g.fillStyle = 'rgba(253, 224, 71, 0.2)';
      g.beginPath();
      g.arc(820, 170, 68, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(820, 446);
      g.lineTo(820, 170);
      g.stroke();
      g.fillStyle = '#fef08a';
      g.beginPath();
      g.arc(820, 170, 18, 0, Math.PI * 2);
      g.fill();
    },
  },
  {
    id: 'scene-spaceship',
    category: 'Buildings & Scenes',
    title: 'Sci-Fi Starship Bridge',
    desc: 'Futuristic cockpit frame looking out onto a glowing ringed planet and drifting stars.',
    layers: ['Deep Space', 'Cockpit Frame'],
    n: 12,
    fps: 12,
    pv: 4,
    subjectLayer: 1,
    draw: (i, gs) => {
      const bg = gs[0];
      bg.fillStyle = '#070b19';
      bg.fillRect(0, 0, 960, 540);
      for (let s = 0; s < 28; s++) {
        const sx = ((s * 137 - i * 16) % 960 + 960) % 960;
        const sy = (s * 83 + 25) % 420;
        bg.fillStyle = s % 4 === 0 ? '#7dd3fc' : '#ffffff';
        bg.beginPath();
        bg.arc(sx, sy, (s % 2) + 1.2, 0, Math.PI * 2);
        bg.fill();
      }
      // Ringed planet
      bg.fillStyle = '#f97316';
      bg.beginPath();
      bg.arc(620, 190, 74, 0, Math.PI * 2);
      bg.fill();
      bg.strokeStyle = '#fde68a';
      bg.lineWidth = 9;
      bg.beginPath();
      bg.ellipse(620, 195, 134, 24, -0.22, -0.2, Math.PI + 0.2);
      bg.stroke();

      const g = gs[1];
      g.fillStyle = '#1e293b';
      g.strokeStyle = INK;
      g.lineWidth = 4;
      // Cockpit beams & console
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(960, 0);
      g.lineTo(960, 540);
      g.lineTo(0, 540);
      g.closePath();
      g.moveTo(90, 58);
      g.lineTo(870, 58);
      g.lineTo(910, 370);
      g.lineTo(50, 370);
      g.closePath();
      g.fill('evenodd');

      g.fillStyle = '#334155';
      rr(g, 70, 388, 820, 152, 16);
      g.fill();
      g.stroke();
      // Glowing telemetry screens
      g.fillStyle = i % 4 < 2 ? '#38bdf8' : '#22d3ee';
      rr(g, 130, 412, 190, 76, 8);
      g.fill();
      rr(g, 640, 412, 190, 76, 8);
      g.fill();
      g.fillStyle = '#22c55e';
      rr(g, 370, 418, 220, 62, 8);
      g.fill();
    },
  },

  // -------- VEHICLES & MOTION LOOPS --------
  {
    id: 'veh-car',
    category: 'Vehicles',
    title: 'Driving Sedan Car',
    desc: 'Red sedan with rotating wheels, exhaust puffs & moving road — or drop onto any scene.',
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
    desc: 'Looping airplane with spinning propeller and passing clouds.',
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
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-125, -14);
      g.lineTo(-158, -74);
      g.lineTo(-105, -74);
      g.lineTo(-78, -14);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(0, 0, 145, 44, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#2d6cdf';
      rr(g, -42, 6, 86, 20, 8);
      g.fill();
      g.stroke();
      g.fillStyle = '#bae6fd';
      [-50, -14, 22, 58].forEach((wx) => {
        g.beginPath();
        g.arc(wx, -6, 11, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      });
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
      g.fillStyle = '#e8472f';
      g.strokeStyle = INK;
      g.lineWidth = 4;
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
      g.fillStyle = '#f8fafc';
      g.beginPath();
      g.ellipse(0, 0, 48, 112, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#e8472f';
      g.beginPath();
      g.arc(0, -56, 38, Math.PI * 1.15, Math.PI * 1.85);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#38bdf8';
      g.beginPath();
      g.arc(0, -10, 22, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    },
  },
  {
    id: 'veh-train',
    category: 'Vehicles',
    title: 'High-Speed Bullet Train',
    desc: 'Sleek express bullet train speeding across an elevated track with blurred speed lines.',
    layers: ['Track & Sky', 'Bullet Train'],
    n: 10,
    fps: 14,
    pv: 3,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], -(i / 10) * 180, '#60a5fa', '#e0f2fe', false);
      gs[0].fillStyle = '#64748b';
      gs[0].fillRect(0, 420, 960, 120);
      gs[0].fillStyle = '#334155';
      for (let x = -((i / 10) * 160); x < 1040; x += 160) {
        gs[0].fillRect(x, 426, 90, 10);
      }
      const g = gs[1];
      const bob = Math.sin((i / 10) * Math.PI * 4) * 1.5;
      g.save();
      g.translate(480, 420 + bob);
      g.strokeStyle = INK;
      g.lineWidth = 4;
      // Sleek aerodynamic nose & body
      g.fillStyle = '#f8fafc';
      g.beginPath();
      g.moveTo(-420, -105);
      g.lineTo(155, -105);
      g.quadraticCurveTo(285, -98, 345, -24);
      g.quadraticCurveTo(352, -4, 320, 0);
      g.lineTo(-420, 0);
      g.closePath();
      g.fill();
      g.stroke();
      // Cobalt stripe & cockpit windshield
      g.fillStyle = '#2563eb';
      g.fillRect(-418, -38, 725, 16);
      g.fillStyle = '#0f172a';
      g.beginPath();
      g.moveTo(175, -88);
      g.quadraticCurveTo(230, -86, 265, -48);
      g.lineTo(175, -48);
      g.closePath();
      g.fill();
      g.stroke();
      // Passenger windows
      g.fillStyle = '#bae6fd';
      for (let k = 0; k < 6; k++) {
        rr(g, -370 + k * 84, -84, 58, 30, 8);
        g.fill();
        g.stroke();
      }
      // Headlight beam
      g.fillStyle = 'rgba(254, 240, 138, 0.35)';
      g.beginPath();
      g.moveTo(335, -16);
      g.lineTo(480, -45);
      g.lineTo(480, 12);
      g.closePath();
      g.fill();
      g.restore();
    },
  },
  {
    id: 'veh-sailboat',
    category: 'Vehicles',
    title: 'Sailboat on Rolling Waves',
    desc: 'Wooden sailboat bobbing over layered ocean waves with billowing sail & fluttering pennant.',
    layers: ['Sky & Back Wave', 'Sailboat', 'Front Wave'],
    n: 12,
    fps: 10,
    pv: 3,
    subjectLayer: 1,
    draw: (i, gs) => {
      drawSkyBackdrop(gs[0], i * 10, '#38bdf8', '#e0f2fe', true);
      const ph = (i / 12) * Math.PI * 2;
      const drawWave = (ctx: CanvasRenderingContext2D, y0: number, col: string, amp: number, shift: number) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, 540);
        for (let x = 0; x <= 960; x += 24) {
          ctx.lineTo(x, y0 + Math.sin(x * 0.015 + ph + shift) * amp);
        }
        ctx.lineTo(960, 540);
        ctx.closePath();
        ctx.fill();
      };
      drawWave(gs[0], 385, '#0284c7', 12, 0);

      const g = gs[1];
      g.save();
      g.translate(480, 395 + Math.sin(ph) * 8);
      g.rotate(Math.cos(ph) * 0.05);
      g.strokeStyle = INK;
      g.lineWidth = 4;
      // Mast
      g.beginPath();
      g.moveTo(0, -10);
      g.lineTo(0, -235);
      g.stroke();
      // Main sail
      g.fillStyle = '#fffbeb';
      g.beginPath();
      g.moveTo(4, -222);
      g.quadraticCurveTo(118, -125, 112, -34);
      g.lineTo(4, -34);
      g.closePath();
      g.fill();
      g.stroke();
      // Jib sail
      g.fillStyle = '#fde68a';
      g.beginPath();
      g.moveTo(-6, -198);
      g.lineTo(-105, -36);
      g.lineTo(-6, -36);
      g.closePath();
      g.fill();
      g.stroke();
      // Pennant
      g.fillStyle = '#e8472f';
      g.beginPath();
      g.moveTo(0, -235);
      g.lineTo(-34, -225 + Math.sin(ph * 2) * 5);
      g.lineTo(0, -214);
      g.closePath();
      g.fill();
      // Hull
      g.fillStyle = '#9a3412';
      g.beginPath();
      g.moveTo(-135, -18);
      g.lineTo(145, -18);
      g.quadraticCurveTo(115, 36, 65, 38);
      g.lineTo(-92, 38);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();

      drawWave(gs[2], 418, '#0369a1', 14, 2.2);
    },
  },

  // -------- FX & MOTION LOOPS --------
  {
    id: 'fx-burst',
    category: 'FX & Motion',
    title: 'Cartoon Impact & Smoke Burst',
    desc: '10-frame cel-shaded explosion flash expanding into layered smoke clouds — drop over action scenes.',
    layers: ['Impact FX'],
    n: 10,
    fps: 14,
    pv: 3,
    subjectLayer: 0,
    draw: (i, gs) => {
      const g = gs[0];
      const u = i / 9;
      g.save();
      g.translate(480, 270);
      if (i < 4) {
        const s = 0.5 + u * 2.2;
        g.fillStyle = i % 2 === 0 ? '#fef08a' : '#f97316';
        g.strokeStyle = INK;
        g.lineWidth = 4;
        g.beginPath();
        for (let k = 0; k < 16; k++) {
          const ang = (k / 16) * Math.PI * 2;
          const rad = (k % 2 ? 75 : 145) * s;
          if (k === 0) g.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else g.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        g.closePath();
        g.fill();
        g.stroke();
      }
      const alpha = Math.max(0, 1 - Math.max(0, u - 0.35) * 1.45);
      g.globalAlpha = alpha;
      for (let c = 0; c < 6; c++) {
        const a = (c / 6) * Math.PI * 2 + 0.3;
        const dist = 30 + u * 135;
        const rad = 42 + Math.sin(u * Math.PI) * 38;
        g.fillStyle = c % 2 ? '#e2e8f0' : '#cbd5e1';
        g.strokeStyle = INK;
        g.lineWidth = 3.5;
        g.beginPath();
        g.arc(Math.cos(a) * dist, Math.sin(a) * dist, rad, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.restore();
    },
  },
  {
    id: 'fx-rain',
    category: 'FX & Motion',
    title: 'Rainstorm & Lightning Flash',
    desc: '12-frame atmospheric rain streaks, ground puddle ripples & dramatic thunderbolt flash.',
    layers: ['Storm Backdrop', 'Rain & Lightning'],
    n: 12,
    fps: 14,
    pv: 4,
    subjectLayer: 1,
    draw: (i, gs) => {
      const flash = i === 4 || i === 5;
      gs[0].fillStyle = flash ? '#334155' : '#0f172a';
      gs[0].fillRect(0, 0, 960, 455);
      gs[0].fillStyle = '#1e293b';
      gs[0].fillRect(0, 455, 960, 85);
      drawCloud(gs[0], 240, 82, 2.2, '#475569');
      drawCloud(gs[0], 560, 74, 2.5, '#334155');
      drawCloud(gs[0], 810, 90, 2.0, '#475569');

      const g = gs[1];
      if (flash) {
        g.fillStyle = '#fef08a';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(560, 96);
        g.lineTo(500, 225);
        g.lineTo(548, 225);
        g.lineTo(478, 395);
        g.lineTo(590, 200);
        g.lineTo(542, 200);
        g.closePath();
        g.fill();
        g.stroke();
      }
      g.strokeStyle = 'rgba(147, 197, 253, 0.72)';
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      for (let r = 0; r < 34; r++) {
        const rx = (r * 97 + i * 24) % 980;
        const ry = ((r * 67 + i * 74) % 470);
        g.beginPath();
        g.moveTo(rx, ry);
        g.lineTo(rx - 12, ry + 34);
        g.stroke();
      }
      // Puddle ripples
      g.strokeStyle = 'rgba(186, 230, 253, 0.55)';
      g.lineWidth = 2.2;
      [220, 480, 740].forEach((px, idx) => {
        const u = ((i + idx * 4) % 12) / 12;
        g.beginPath();
        g.ellipse(px, 492, 14 + u * 34, 4 + u * 9, 0, 0, Math.PI * 2);
        g.stroke();
      });
    },
  },
  {
    id: 'fx-ball-bounce',
    category: 'FX & Motion',
    title: 'Squash & Stretch Bouncing Ball',
    desc: 'Classic 12-frame animation study with volume-preserving squash, stretch & ground shadow.',
    layers: ['Ground', 'Ball'],
    n: 12,
    fps: 14,
    pv: 6,
    subjectLayer: 1,
    draw: (i, gs) => {
      ground(gs[0], 464);
      const u = i / 11;
      const arc = Math.abs(Math.sin(u * Math.PI));
      const y = 428 - arc * 270;
      const nearGround = Math.max(0, 1 - (428 - y) / 48);
      const sx = 1 + nearGround * 0.36 - (1 - nearGround) * 0.14;
      const sy = 1 / sx;
      shadow(gs[0], 480, 464, 0.45 + nearGround * 0.65);

      const g = gs[1];
      g.save();
      g.translate(480, y + (nearGround * 10));
      g.scale(sx, sy);
      g.fillStyle = '#e8472f';
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(0, 0, 40, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.beginPath();
      g.ellipse(-14, -14, 12, 7, -0.6, 0, Math.PI * 2);
      g.fill();
      g.restore();
    },
  },
  {
    id: 'fx-fireworks',
    category: 'FX & Motion',
    title: 'Night Sky Fireworks',
    desc: '14-frame celebratory firework launch blooming into glowing multicolored sparks over a skyline.',
    layers: ['Night Skyline', 'Firework Burst'],
    n: 14,
    fps: 12,
    pv: 7,
    subjectLayer: 1,
    draw: (i, gs) => {
      const bg = gs[0];
      bg.fillStyle = '#090d16';
      bg.fillRect(0, 0, 960, 540);
      bg.fillStyle = '#1e293b';
      [60, 170, 290, 420, 570, 710, 830].forEach((bx, idx) => {
        const bh = 90 + (idx % 3) * 45;
        bg.fillRect(bx, 540 - bh, 95, bh);
      });

      const g = gs[1];
      if (i < 4) {
        const y = 440 - i * 68;
        g.strokeStyle = '#fde047';
        g.lineWidth = 5;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(480, y + 40);
        g.lineTo(480, y);
        g.stroke();
      } else {
        const u = (i - 4) / 9;
        const cols = ['#fde047', '#fb7185', '#38bdf8', '#a78bfa', '#4ade80'];
        g.globalAlpha = Math.max(0, 1 - u * 0.78);
        for (let k = 0; k < 16; k++) {
          const ang = (k / 16) * Math.PI * 2;
          const r0 = u * 95;
          const r1 = 22 + u * 165;
          g.strokeStyle = cols[k % cols.length];
          g.lineWidth = 5 * (1 - u * 0.5);
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(480 + Math.cos(ang) * r0, 195 + Math.sin(ang) * r0 + u * u * 26);
          g.lineTo(480 + Math.cos(ang) * r1, 195 + Math.sin(ang) * r1 + u * u * 38);
          g.stroke();
        }
      }
    },
  },

  // -------- STICK FIGURES, HANDS, FACES & LIP SYNC --------
  {
    id: 'walk',
    category: 'Stick & Faces',
    title: 'Stick figure walk cycle',
    desc: 'Looping 8-frame side-view walk. Ground scrolls so you can drop it on any scene.',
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
    desc: 'Stick figure walks in, turns around, sits on a chair and waves.',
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
    desc: 'Open palm, fist, pointing, thumbs up, peace and OK: one pose per frame.',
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
    desc: 'Sculpted head with eyes & brows plus an empty Mouth layer for automatic audio lip sync.',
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
  built.forEach((fr) =>
    fr.layers.forEach((l) => {
      l.width = 0;
      l.height = 0;
    }),
  );
}
