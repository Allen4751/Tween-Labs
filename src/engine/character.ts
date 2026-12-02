import type { CharacterLook, CharacterPose } from '../types/studio';
import { clamp, shadeHex } from '../utils/color';

const r = Math.PI / 180;
const OL = '#1a1420';

export const CHAR_DEF: CharacterLook = {
  skin: '#f4c9a0',
  hair: '#8a4b1f',
  shirt: '#3d7fd1',
  pants: '#b59a62',
  shoes: '#4a2c1a',
  frame: '#23202a',
  h: 1,
  bw: 1.3,
  belly: 1,
  hs: 1.1,
  al: 1,
  at: 1.1,
  ll: 0.95,
  lt: 1.15,
  chin: 0.9,
  nose: 1,
  glasses: 1,
  hairstyle: 'tuft',
};

export const POSE0: CharacterPose = {
  view: 'side',
  dir: 1,
  t: 2,
  hd: 0,
  aA: [2, 8],
  aB: [-6, 8],
  lA: [3, 2],
  lB: [-3, 2],
  eyes: 'open',
  mouth: 'smile',
  brow: 0,
  lx: 0,
  ly: 0,
  fs: 0,
  air: 0,
  tv: 1,
  prop: 'none',
  pg: 0,
};

export const cloneLook = (): CharacterLook => Object.assign({}, CHAR_DEF);

function smoothPoly(g: CanvasRenderingContext2D, pts: number[][]) {
  const n = pts.length;
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  g.beginPath();
  const m0 = mid(pts[n - 1], pts[0]);
  g.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    g.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  g.closePath();
}

function blob(g: CanvasRenderingContext2D, pts: number[][], fill: string, lw = 5) {
  smoothPoly(g, pts);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = lw;
  g.strokeStyle = OL;
  g.lineJoin = 'round';
  g.stroke();
}

function limb(g: CanvasRenderingContext2D, pts: number[][], th: number, col: string, ow: number) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.strokeStyle = OL;
  g.lineWidth = th + ow * 2;
  g.stroke();
  g.strokeStyle = col;
  g.lineWidth = th;
  g.stroke();
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, rad: number, fill: string, lw: number) {
  g.beginPath();
  g.arc(x, y, rad, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (lw) {
    g.lineWidth = lw;
    g.strokeStyle = OL;
    g.stroke();
  }
}

const dims = (P: CharacterLook) => ({
  th: 62 * P.ll,
  sh: 60 * P.ll,
  tl: 88 * P.h,
  ua: 50 * P.al,
  fa: 46 * P.al,
  lt: 15 * P.at,
  gt: 21 * P.lt,
});

export interface CharInfo {
  wA: number[];
  wB: number[];
  head: number[];
  hip: number[];
  sho: number[];
}

let INFO: CharInfo = { wA: [0, 0], wB: [0, 0], head: [0, 0], hip: [0, 0], sho: [0, 0] };

function eyeOpen(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rad: number,
  po: CharacterPose,
  P: CharacterLook,
  kind: string,
) {
  dot(g, cx, cy, rad, '#fff', 0);
  const px = cx + po.lx * rad * 0.35;
  const py = cy + po.ly * rad * 0.35;
  if (kind === 'open' || kind === 'half' || kind === 'down' || kind === 'look') {
    dot(g, px, py + (kind === 'down' ? rad * 0.3 : 0), rad * 0.33, '#111', 0);
    dot(g, px - 1, py - 1.5, rad * 0.1, '#fff', 0);
  }
  if (kind === 'surprised') {
    dot(g, px, py, rad * 0.17, '#111', 0);
  }
  if (kind === 'half' || kind === 'down') {
    g.fillStyle = P.skin;
    g.beginPath();
    g.rect(cx - rad, cy - rad, rad * 2, rad * (kind === 'half' ? 1.0 : 0.8));
    g.fill();
    g.strokeStyle = OL;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx - rad, cy - rad * (kind === 'half' ? 0 : 0.2));
    g.lineTo(cx + rad, cy - rad * (kind === 'half' ? 0 : 0.2));
    g.stroke();
  }
  if (kind === 'blink' || kind === 'closed') {
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = OL;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx - rad * 0.8, cy + rad * 0.1);
    g.quadraticCurveTo(cx, cy + rad * 0.5, cx + rad * 0.8, cy + rad * 0.1);
    g.stroke();
  }
  if (kind === 'happy') {
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = OL;
    g.lineWidth = 3.2;
    g.beginPath();
    g.arc(cx, cy + rad * 0.35, rad * 0.62, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
  }
}

function lens(g: CanvasRenderingContext2D, P: CharacterLook, cx: number, cy: number, rad: number, po: CharacterPose) {
  const kind = po.eyes || 'open';
  if (P.glasses) dot(g, cx, cy, rad + 2.4, P.frame, 0);
  eyeOpen(g, cx, cy, rad * (kind === 'surprised' ? 1.12 : 1), po, P, kind);
  if (P.glasses) {
    g.beginPath();
    g.arc(cx, cy, rad + 1.2, 0, Math.PI * 2);
    g.strokeStyle = P.frame;
    g.lineWidth = 3.6;
    g.stroke();
    g.beginPath();
    g.arc(cx - rad * 0.35, cy - rad * 0.4, rad * 0.28, Math.PI, Math.PI * 1.5);
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 2;
    g.stroke();
  } else {
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.strokeStyle = OL;
    g.lineWidth = 2.5;
    g.stroke();
  }
}

function charMouth(g: CanvasRenderingContext2D, kind: string, x0: number, x1: number, y: number) {
  const mx = (x0 + x1) / 2;
  const w = Math.abs(x1 - x0);
  g.lineCap = 'round';
  g.strokeStyle = OL;
  g.lineWidth = 3.4;
  g.fillStyle = '#4a1a1a';
  const open = (rx: number, ry: number, teeth: boolean) => {
    g.beginPath();
    g.ellipse(mx, y + ry * 0.6, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (teeth) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.ellipse(mx, y + ry * 0.1, rx * 0.8, ry * 0.38, 0, Math.PI, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#e0626f';
    g.beginPath();
    g.ellipse(mx, y + ry * 1.05, rx * 0.55, ry * 0.35, 0, Math.PI, Math.PI * 2);
    g.fill();
  };
  if (kind === 'closed') {
    g.beginPath();
    g.moveTo(x0, y + 2);
    g.lineTo(x1, y);
    g.stroke();
  } else if (kind === 'smile') {
    g.beginPath();
    g.moveTo(x0, y);
    g.quadraticCurveTo(mx, y + w * 0.5, x1, y - 1);
    g.stroke();
  } else if (kind === 'grin') {
    g.beginPath();
    g.moveTo(x0, y - 2);
    g.quadraticCurveTo(mx, y + w * 0.9, x1, y - 3);
    g.closePath();
    g.fillStyle = '#fff';
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(x0 + 3, y + 1);
    g.lineTo(x1 - 3, y);
    g.lineWidth = 1.5;
    g.stroke();
  } else if (kind === 'open') open(w * 0.38, w * 0.3, true);
  else if (kind === 'talk') open(w * 0.3, w * 0.16, false);
  else if (kind === 'o') {
    g.beginPath();
    g.ellipse(mx, y + w * 0.14, w * 0.16, w * 0.2, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  } else if (kind === 'frown') {
    g.beginPath();
    g.moveTo(x0, y + w * 0.2);
    g.quadraticCurveTo(mx, y - w * 0.15, x1, y + w * 0.2);
    g.stroke();
  } else if (kind === 'smirk') {
    g.beginPath();
    g.moveTo(x0, y + 3);
    g.quadraticCurveTo(mx, y + 4, x1, y - w * 0.18);
    g.stroke();
  }
}

function hairTop(g: CanvasRenderingContext2D, P: CharacterLook, front: boolean) {
  if (P.hairstyle === 'none') return;
  g.strokeStyle = OL;
  g.fillStyle = P.hair;
  if (P.hairstyle === 'short') {
    const pts = front
      ? [[-46, -8], [-42, -34], [-16, -50], [16, -50], [42, -34], [46, -8], [34, -26], [0, -34], [-34, -26]]
      : [[-43, -4], [-38, -32], [-10, -48], [24, -42], [30, -30], [4, -30], [-26, -12]];
    blob(g, pts, P.hair, 4);
    return;
  }
  g.lineCap = 'round';
  [
    [-12, -42, -20, -62],
    [2, -44, 6, -68],
    [16, -40, 28, -60],
  ].forEach((s) => {
    g.beginPath();
    g.moveTo(s[0], s[1]);
    g.quadraticCurveTo(s[0] + (s[2] - s[0]) * 0.2, s[1] + (s[3] - s[1]) * 0.8, s[2], s[3]);
    g.strokeStyle = OL;
    g.lineWidth = 9;
    g.stroke();
    g.strokeStyle = P.hair;
    g.lineWidth = 5;
    g.stroke();
  });
}

function headSide(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const ch = P.chin;
  const nz = P.nose;
  const pts = [
    [-40, -6], [-34, -30], [-8, -42], [22, -36], [38, -16], [42, 6],
    [38, 22], [28, 34 + ch * 10], [8, 42 + ch * 12], [-14, 40 + ch * 6], [-34, 26], [-42, 10],
  ];
  blob(g, pts, P.skin, 4.5);
  dot(g, -14, 6, 8, P.skin, 3.5);
  dot(g, -14, 6, 3, shadeHex(P.skin, 0.8), 0);
  hairTop(g, P, false);
  g.beginPath();
  g.ellipse(46, 4, 9 * nz, 7 * nz, 0, 0, Math.PI * 2);
  g.fillStyle = P.skin;
  g.fill();
  g.lineWidth = 3.5;
  g.strokeStyle = OL;
  g.stroke();
  if (P.glasses) {
    g.beginPath();
    g.moveTo(6, -10);
    g.lineTo(-14, -9);
    g.strokeStyle = P.frame;
    g.lineWidth = 3;
    g.stroke();
  }
  lens(g, P, 22, -8, 14, po);
  g.strokeStyle = P.hair === '#000000' ? '#000' : shadeHex(P.hair, 0.7);
  g.lineWidth = 4.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(8, -27 + po.brow * 5);
  g.lineTo(32, -27 - po.brow * 6);
  g.stroke();
  charMouth(g, po.mouth, 22, 41, 22);
}

function headFront(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const ch = P.chin;
  const nz = P.nose;
  const pts = [
    [-46, -4], [-40, -30], [-14, -44], [14, -44], [40, -30], [46, -4],
    [42, 22], [30, 40 + ch * 10], [0, 48 + ch * 14], [-30, 40 + ch * 10], [-42, 22],
  ];
  dot(g, -47, 6, 8, P.skin, 3.5);
  dot(g, 47, 6, 8, P.skin, 3.5);
  blob(g, pts, P.skin, 4.5);
  hairTop(g, P, true);
  if (P.glasses) {
    g.strokeStyle = P.frame;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(-3, -8);
    g.lineTo(3, -8);
    g.stroke();
  }
  lens(g, P, -18, -8, 15, po);
  lens(g, P, 18, -8, 15, po);
  g.strokeStyle = shadeHex(P.hair, 0.7);
  g.lineWidth = 4.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-32, -28 - po.brow * 5);
  g.lineTo(-8, -28 + po.brow * 6);
  g.stroke();
  g.beginPath();
  g.moveTo(8, -28 + po.brow * 6);
  g.lineTo(32, -28 - po.brow * 5);
  g.stroke();
  g.beginPath();
  g.ellipse(0, 12, 8 * nz, 6 * nz, 0, 0, Math.PI * 2);
  g.fillStyle = P.skin;
  g.fill();
  g.lineWidth = 3.2;
  g.strokeStyle = OL;
  g.stroke();
  charMouth(g, po.mouth, -17, 17, 31);
}

function shoeSide(g: CanvasRenderingContext2D, P: CharacterLook, a: number[], ang: number, dir: number) {
  const pts = [[-9, -5], [-10, 8], [0, 13], [22, 11], [34, 4], [26, -7]].map((p) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return [a[0] + dir * (p[0] * c - p[1] * s), a[1] + (p[0] * s + p[1] * c)];
  });
  blob(g, pts, P.shoes, 4);
}

export function bookClosed(g: CanvasRenderingContext2D, x: number, y: number, ang: number) {
  g.save();
  g.translate(x, y);
  g.rotate(ang || 0);
  g.fillStyle = '#b8352f';
  g.strokeStyle = OL;
  g.lineWidth = 3.5;
  g.lineJoin = 'round';
  g.beginPath();
  g.rect(-16, -24, 32, 48);
  g.fill();
  g.stroke();
  g.fillStyle = '#f4e8c8';
  g.beginPath();
  g.rect(-13, -22, 3, 44);
  g.fill();
  g.fillStyle = '#e0b04a';
  g.fillRect(-6, -14, 18, 5);
  g.fillRect(-6, -5, 18, 3);
  g.restore();
}

export function bookOpenBack(g: CanvasRenderingContext2D, x: number, y: number, pg: number) {
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.lineWidth = 3.5;
  g.strokeStyle = OL;
  if (pg === 1) {
    g.fillStyle = '#fffaf0';
    g.beginPath();
    g.moveTo(0, -30);
    g.quadraticCurveTo(22, -52, 44, -24);
    g.lineTo(42, -6);
    g.quadraticCurveTo(22, -24, 0, -6);
    g.closePath();
    g.fill();
    g.stroke();
  }
  if (pg === 2) {
    g.fillStyle = '#fffaf0';
    g.beginPath();
    g.moveTo(0, -30);
    g.lineTo(-40, -26);
    g.lineTo(-40, -8);
    g.lineTo(0, -6);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.fillStyle = '#f4e8c8';
  g.beginPath();
  g.rect(-42, -31, 84, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#b8352f';
  g.beginPath();
  g.rect(-44, -27, 88, 58);
  g.fill();
  g.stroke();
  g.strokeStyle = '#8a2420';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, -26);
  g.lineTo(0, 30);
  g.stroke();
  g.fillStyle = '#e0b04a';
  g.fillRect(-30, -10, 22, 5);
  g.fillRect(-30, 0, 14, 3);
  g.restore();
}

function drawSide(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const d = dims(P);
  const dir = po.dir < 0 ? -1 : 1;
  const V = (a: number) => [Math.sin(a * r) * dir, Math.cos(a * r)];
  const lg = (L: [number, number]) => {
    const k = V(L[0]);
    const a = V(L[0] - L[1]);
    const kn = [k[0] * d.th, k[1] * d.th];
    return { k: kn, a: [kn[0] + a[0] * d.sh, kn[1] + a[1] * d.sh], sa: L[0] - L[1] };
  };
  const A = lg(po.lA);
  const B = lg(po.lB);
  const hipY = -(Math.max(A.a[1], B.a[1]) + 12) - po.air;
  const hip = [0, hipY];
  const tr = po.t * r;
  const up = [Math.sin(tr) * dir, -Math.cos(tr)];
  const fw = [Math.cos(tr) * dir, Math.sin(tr)];
  const T = (u: number, v: number) => [hip[0] + up[0] * u + fw[0] * v, hip[1] + up[1] * u + fw[1] * v];
  const tw = 26 * P.bw;
  const bl = P.belly * 28;
  const S0 = T(d.tl - 12, 0);
  const arm = (a: number, e: number) => {
    const el = [S0[0] + V(a)[0] * d.ua, S0[1] + V(a)[1] * d.ua];
    const w = [el[0] + V(a + e)[0] * d.fa, el[1] + V(a + e)[1] * d.fa];
    return { el, w };
  };
  const aA = arm(po.aA[0], po.aA[1]);
  const aB = arm(po.aB[0], po.aB[1]);
  g.scale(po.tv, 1);
  const drawArm = (ar: { el: number[]; w: number[] }, far: boolean, a: number) => {
    const sk = far ? shadeHex(P.skin, 0.86) : P.skin;
    const sl = far ? shadeHex(P.shirt, 0.8) : P.shirt;
    limb(g, [S0, ar.el, ar.w], d.lt, sk, 4);
    const m = [S0[0] + (ar.el[0] - S0[0]) * 0.8, S0[1] + (ar.el[1] - S0[1]) * 0.8];
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(S0[0], S0[1]);
    g.lineTo(m[0], m[1]);
    g.strokeStyle = sl;
    g.lineWidth = d.lt + 1;
    g.stroke();
    const hd = V(a);
    const hp = [ar.w[0] + hd[0] * 5, ar.w[1] + hd[1] * 5];
    dot(g, hp[0], hp[1], d.lt * 0.62 + 3, sk, 3.5);
    return hp;
  };
  const drawLeg = (L: { k: number[]; a: number[]; sa: number }, far: boolean) => {
    const c = far ? shadeHex(P.pants, 0.82) : P.pants;
    limb(g, [[hip[0], hip[1] + 4], [hip[0] + L.k[0], hip[1] + L.k[1]], [hip[0] + L.a[0], hip[1] + L.a[1]]], d.gt, c, 4.5);
    shoeSide(
      g,
      far ? Object.assign({}, P, { shoes: shadeHex(P.shoes, 0.8) }) : P,
      [hip[0] + L.a[0], hip[1] + L.a[1]],
      clamp(-L.sa * r * 0.45, -0.6, 0.8),
      dir,
    );
  };
  drawArm(aB, true, po.aB[0] + po.aB[1]);
  drawLeg(B, true);
  drawLeg(A, false);
  blob(
    g,
    [
      [-14, -tw],
      [10, -tw * 1.08],
      [32, -tw * 0.92],
      [34, tw * 0.95 + bl * 0.3],
      [10, tw * 1.18 + bl * 0.5],
      [-14, tw * 0.98],
    ].map((p) => T(p[0], p[1])),
    P.pants,
    4.5,
  );
  const tp = [
    [22, -tw * 0.95],
    [d.tl * 0.5, -tw * 1.05],
    [d.tl - 6, -tw * 0.8],
    [d.tl + 2, -tw * 0.1],
    [d.tl - 4, tw * 0.6],
    [d.tl * 0.55, tw + bl],
    [d.tl * 0.3, tw * 1.15 + bl * 1.1],
    [20, tw + bl * 0.6],
  ].map((p) => T(p[0], p[1]));
  blob(g, tp, P.shirt, 4.5);
  g.strokeStyle = shadeHex(P.shirt, 0.75);
  g.lineWidth = 3;
  g.lineCap = 'round';
  const c1 = T(24, -tw * 0.9);
  const c2 = T(24, tw + bl * 0.55);
  g.beginPath();
  g.moveTo(c1[0], c1[1]);
  g.lineTo(c2[0], c2[1]);
  g.stroke();
  const nk = T(d.tl - 4, 2);
  limb(g, [S0, [nk[0] + up[0] * 10, nk[1] + up[1] * 10]], 18, P.skin, 3.5);
  const hs = P.hs;
  const ha = (po.t + po.hd) * r;
  const hv = [Math.sin(ha) * dir, -Math.cos(ha)];
  const C = [S0[0] + hv[0] * (14 + 38 * hs), S0[1] + hv[1] * (14 + 38 * hs)];
  g.save();
  g.translate(C[0], C[1]);
  g.rotate(ha * dir);
  g.scale(dir * hs, hs);
  headSide(g, P, po);
  g.restore();
  const hp = drawArm(aA, false, po.aA[0] + po.aA[1]);
  if (po.prop === 'book' || po.prop === 'bookopen') bookClosed(g, hp[0] + dir * 6, hp[1] - 16, dir * 0.15);
  INFO = { wA: [hp[0] * po.tv, hp[1]], wB: [aB.w[0] * po.tv, aB.w[1]], head: [C[0] * po.tv, C[1]], hip, sho: S0 };
}

function drawFront(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const d = dims(P);
  const fs = po.fs;
  const sw = 34 * P.bw;
  const hx = 14 * P.bw + 6;
  const lg = (L: [number, number], sg: number) => {
    const h = L[0] * r;
    const tl = d.th * (1 - 0.62 * fs);
    const k = [sg * Math.sin(h) * tl, Math.cos(h) * tl];
    const h2 = (L[0] - L[1]) * r;
    const a = [k[0] + sg * Math.sin(h2) * d.sh, k[1] + Math.cos(h2) * d.sh];
    return { k, a, x: sg * hx };
  };
  const A = lg(po.lA, -1);
  const B = lg(po.lB, 1);
  const hipY = -(Math.max(A.a[1], B.a[1]) + 13) - po.air;
  const hip = [0, hipY];
  const tr = po.t * r;
  const up = [Math.sin(tr), -Math.cos(tr)];
  const ac = [Math.cos(tr), Math.sin(tr)];
  const T = (u: number, x: number) => [hip[0] + up[0] * u + ac[0] * x, hip[1] + up[1] * u + ac[1] * x];
  const bl = P.belly * 8;
  const S0 = T(d.tl - 12, 0);
  const shO = sw + 3;
  const arm = (a: number, e: number, sg: number) => {
    const sh = T(d.tl - 14, sg * shO);
    const u = [sg * Math.sin(a * r), Math.cos(a * r)];
    const el = [sh[0] + u[0] * d.ua, sh[1] + u[1] * d.ua];
    const f = (a - e) * r;
    const w = [el[0] + sg * Math.sin(f) * d.fa, el[1] + Math.cos(f) * d.fa];
    return { sh, el, w };
  };
  const aA = arm(po.aA[0], po.aA[1], -1);
  const aB = arm(po.aB[0], po.aB[1], 1);
  const drawArm = (ar: { sh: number[]; el: number[]; w: number[] }) => {
    limb(g, [ar.sh, ar.el, ar.w], d.lt, P.skin, 4);
    const m = [ar.sh[0] + (ar.el[0] - ar.sh[0]) * 0.7, ar.sh[1] + (ar.el[1] - ar.sh[1]) * 0.7];
    g.beginPath();
    g.moveTo(ar.sh[0], ar.sh[1]);
    g.lineTo(m[0], m[1]);
    g.lineCap = 'round';
    g.strokeStyle = P.shirt;
    g.lineWidth = d.lt + 1;
    g.stroke();
  };
  const drawLeg = (L: { k: number[]; a: number[]; x: number }) => {
    const h0 = [hip[0] + L.x, hip[1] + 4];
    limb(
      g,
      [h0, [h0[0] + L.k[0], h0[1] + L.k[1] - 4], [h0[0] + L.a[0], h0[1] + L.a[1] - 4]],
      d.gt * (1 + fs * 0.25),
      P.pants,
      4.5,
    );
    const an = [h0[0] + L.a[0], h0[1] + L.a[1] - 4];
    blob(
      g,
      [[-15, -6], [-17, 6], [-8, 13], [8, 13], [17, 6], [15, -6]].map((p) => [an[0] + p[0], an[1] + p[1] + 3]),
      P.shoes,
      4,
    );
  };
  drawLeg(A);
  drawLeg(B);
  blob(
    g,
    [[-10, -sw * 0.95], [26, -sw * 1.06], [32, 0], [26, sw * 1.06], [-10, sw * 0.95]].map((p) => T(p[0], p[1])),
    P.pants,
    4.5,
  );
  drawArm(aA);
  drawArm(aB);
  blob(
    g,
    [
      [20, -sw * 1.05],
      [d.tl * 0.5, -sw * 1.12 - bl],
      [d.tl - 4, -sw * 1.0],
      [d.tl + 4, 0],
      [d.tl - 4, sw * 1.0],
      [d.tl * 0.5, sw * 1.12 + bl],
      [20, sw * 1.05],
      [16, 0],
    ].map((p) => T(p[0], p[1])),
    P.shirt,
    4.5,
  );
  g.strokeStyle = shadeHex(P.shirt, 0.75);
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  const s1 = T(d.tl - 2, -14);
  const s2 = T(d.tl - 16, 0);
  const s3 = T(d.tl - 2, 14);
  g.moveTo(s1[0], s1[1]);
  g.lineTo(s2[0], s2[1]);
  g.lineTo(s3[0], s3[1]);
  g.stroke();
  const hsz = P.hs;
  const ha = (po.t + po.hd) * r;
  const hv = [Math.sin(ha), -Math.cos(ha)];
  const C = [S0[0] + hv[0] * (14 + 38 * hsz), S0[1] + hv[1] * (14 + 38 * hsz)];
  limb(g, [T(d.tl - 6, 0), [S0[0] + hv[0] * 14, S0[1] + hv[1] * 14]], 20, P.skin, 3.5);
  g.save();
  g.translate(C[0], C[1]);
  g.rotate(ha);
  g.scale(hsz, hsz);
  headFront(g, P, po);
  g.restore();
  const drawHand = (ar: { w: number[] }) => dot(g, ar.w[0], ar.w[1], d.lt * 0.62 + 3, P.skin, 3.5);
  if (po.prop === 'bookopen') {
    const m = [(aA.w[0] + aB.w[0]) / 2, (aA.w[1] + aB.w[1]) / 2];
    bookOpenBack(g, m[0], m[1] - 14, po.pg);
    dot(g, aA.w[0] + 6, aA.w[1] - 6, 9, P.skin, 3);
    dot(g, aB.w[0] - 6, aB.w[1] - 6, 9, P.skin, 3);
  } else {
    drawHand(aA);
    drawHand(aB);
    if (po.prop === 'book') bookClosed(g, aB.w[0] + 2, aB.w[1] - 16, 0);
  }
  INFO = { wA: aA.w, wB: aB.w, head: C, hip, sho: S0 };
}

export function drawChar(
  g: CanvasRenderingContext2D,
  P: Partial<CharacterLook>,
  po: Partial<CharacterPose>,
  ox: number,
  oy: number,
  sc: number,
): CharInfo {
  const fullPose = Object.assign({}, POSE0, po);
  const fullLook = Object.assign(cloneLook(), P);
  g.save();
  g.translate(ox, oy);
  g.scale(sc, sc);
  g.lineJoin = 'round';
  if (fullPose.view === 'front') drawFront(g, fullLook, fullPose);
  else drawSide(g, fullLook, fullPose);
  g.restore();
  return INFO;
}

export function charInfo(P: Partial<CharacterLook>, po: Partial<CharacterPose>): CharInfo {
  const c = document.createElement('canvas');
  c.width = c.height = 4;
  drawChar(c.getContext('2d')!, P, po, 0, 0, 1);
  return INFO;
}

export function renderChar(P: Partial<CharacterLook>, po: Partial<CharacterPose>, sc: number) {
  const w = Math.ceil(560 * sc);
  const h = Math.ceil(470 * sc);
  const ox = w / 2;
  const oy = Math.ceil(410 * sc);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const inf = drawChar(g, P, po, ox, oy, sc);
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    const o = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (d[o + x * 4 + 3] > 6) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { bmp: c, w, h, ax: ox, ay: oy, info: inf };
  x0 = Math.max(0, x0 - 2);
  y0 = Math.max(0, y0 - 2);
  x1 = Math.min(w - 1, x1 + 2);
  y1 = Math.min(h - 1, y1 + 2);
  const o = document.createElement('canvas');
  o.width = x1 - x0 + 1;
  o.height = y1 - y0 + 1;
  o.getContext('2d')!.drawImage(c, -x0, -y0);
  return { bmp: o, w: o.width, h: o.height, ax: ox - x0, ay: oy - y0, info: inf };
}

export function charWalkPose(
  ph: number,
  run = false,
  base: Partial<CharacterPose> = {},
): Partial<CharacterPose> {
  const s = Math.sin(ph);
  const c = Math.cos(ph);
  const A = run ? 44 : 27;
  const K = run ? 80 : 50;
  const E = run ? 88 : 20;
  const AS = run ? 48 : 25;
  const k = (v: number) => 5 + K * Math.pow(Math.max(0, v), 1.4);
  return Object.assign({}, base, {
    view: 'side' as const,
    t: (run ? 14 : 3) + Math.abs(s) * -1.2,
    hd: 1.5 * c,
    lA: [A * s, k(c)] as [number, number],
    lB: [-A * s, k(-c)] as [number, number],
    aA: [-AS * s, E + (run ? 0 : 6) * Math.max(0, s)] as [number, number],
    aB: [AS * s, E + (run ? 0 : 6) * Math.max(0, -s)] as [number, number],
    air: run ? Math.max(0, -Math.abs(c) + 0.4) * 14 : 0,
  });
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function lerpPose(a: Partial<CharacterPose>, b: Partial<CharacterPose>, t: number): CharacterPose {
  const A = Object.assign({}, POSE0, a);
  const B = Object.assign({}, POSE0, b);
  const o: Record<string, unknown> = {};
  (Object.keys(A) as (keyof CharacterPose)[]).forEach((k) => {
    const x = A[k];
    const y = B[k];
    if (Array.isArray(x) && Array.isArray(y)) o[k] = x.map((v, i) => lerp(v, y[i], t));
    else if (typeof x === 'number' && typeof y === 'number') o[k] = lerp(x, y, t);
    else o[k] = t < 0.5 ? x : y;
  });
  const res = o as unknown as CharacterPose;
  if (A.view !== B.view) res.tv = 1;
  return res;
}

export const CHAR_EASE: Record<string, (t: number) => number> = {
  linear: (t) => t,
  inout: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
};

export function propCanvas(kind: string, o: { on?: boolean; pg?: number } = {}): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 150;
  const g = c.getContext('2d')!;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.translate(75, 75);
  const note = (x: number, y: number, col: string) => {
    g.fillStyle = col;
    g.strokeStyle = OL;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(x, y, 10, 7.5, -0.4, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(x + 8, y - 2);
    g.lineTo(x + 9, y - 40);
    g.quadraticCurveTo(x + 26, y - 34, x + 24, y - 18);
    g.lineWidth = 5;
    g.strokeStyle = OL;
    g.stroke();
    g.lineWidth = 2.6;
    g.strokeStyle = col;
    g.stroke();
  };
  if (kind === 'notes') {
    note(-28, 22, '#ffd54a');
    note(14, 0, '#ff8fb1');
    note(34, 40, '#8ee0ff');
  } else if (kind === 'waves') {
    g.strokeStyle = '#ffd54a';
    g.lineWidth = 6;
    for (let i = 1; i <= 3; i++) {
      g.globalAlpha = 1 - (i - 1) * 0.25;
      g.beginPath();
      g.arc(-40, 0, i * 24, -0.9, 0.9);
      g.stroke();
    }
  } else if (kind === 'book') {
    bookClosed(g, 0, 0, 0);
  } else if (kind === 'bookopen') {
    bookOpenBack(g, 0, 10, o.pg || 0);
  } else if (kind === 'mug') {
    g.fillStyle = '#e8e8ee';
    g.strokeStyle = OL;
    g.lineWidth = 4;
    g.beginPath();
    g.rect(-26, -14, 44, 48);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(20, 10, 15, -1.5, 1.5);
    g.stroke();
    g.strokeStyle = '#d9d9e3';
    g.lineWidth = 3;
    for (const x of [-12, 2]) {
      g.beginPath();
      g.moveTo(x, -26);
      g.quadraticCurveTo(x + 8, -38, x, -50);
      g.stroke();
    }
  } else if (kind === 'zzz') {
    g.fillStyle = '#bcd0ff';
    g.strokeStyle = OL;
    g.lineWidth = 3;
    g.font = '900 40px sans-serif';
    g.textAlign = 'center';
    [
      ['Z', -30, 30, 0.8],
      ['Z', 0, -4, 1],
      ['Z', 32, -38, 1.2],
    ].forEach((a) => {
      g.save();
      g.translate(a[1] as number, a[2] as number);
      g.scale(a[3] as number, a[3] as number);
      g.strokeText(a[0] as string, 0, 0);
      g.fillText(a[0] as string, 0, 0);
      g.restore();
    });
  } else if (kind === 'exclaim') {
    g.fillStyle = '#ff4d4d';
    g.strokeStyle = OL;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-10, -50);
    g.lineTo(10, -50);
    g.lineTo(5, 10);
    g.lineTo(-5, 10);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0, 30, 9, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  } else if (kind === 'question') {
    g.fillStyle = '#ffd54a';
    g.strokeStyle = OL;
    g.lineWidth = 4;
    g.font = '900 100px sans-serif';
    g.textAlign = 'center';
    g.strokeText('?', 0, 34);
    g.fillText('?', 0, 34);
  } else if (kind === 'heart') {
    g.fillStyle = '#ff4d79';
    g.strokeStyle = OL;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, 36);
    g.bezierCurveTo(-60, -6, -30, -52, 0, -18);
    g.bezierCurveTo(30, -52, 60, -6, 0, 36);
    g.fill();
    g.stroke();
  } else if (kind === 'sweat') {
    g.fillStyle = '#8ee0ff';
    g.strokeStyle = OL;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -40);
    g.bezierCurveTo(30, 0, 26, 34, 0, 34);
    g.bezierCurveTo(-26, 34, -30, 0, 0, -40);
    g.fill();
    g.stroke();
  } else if (kind === 'bubble') {
    g.fillStyle = '#fff';
    g.strokeStyle = OL;
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(0, -6, 62, 44, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-24, 32);
    g.lineTo(-40, 56);
    g.lineTo(-4, 38);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(0, -6, 60, 42, 0, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'radio') {
    g.fillStyle = '#7a4a24';
    g.strokeStyle = OL;
    g.lineWidth = 4;
    g.beginPath();
    g.rect(-56, -30, 112, 66);
    g.fill();
    g.stroke();
    g.fillStyle = '#c9a15b';
    g.fillRect(-48, -20, 52, 46);
    g.strokeStyle = OL;
    g.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(-48, -14 + i * 8);
      g.lineTo(4, -14 + i * 8);
      g.stroke();
    }
    dot(g, 30, 0, 17, o.on ? '#ffd54a' : '#5a4a3a', 3.5);
    g.beginPath();
    g.moveTo(30, -30);
    g.lineTo(60, -62);
    g.lineWidth = 3.5;
    g.stroke();
  }
  return c;
}

export const CHAR_PROPS: Record<string, string> = {
  notes: 'Music notes',
  waves: 'Sound waves',
  book: 'Book (closed)',
  bookopen: 'Book (open)',
  mug: 'Mug',
  radio: 'Radio (off)',
  radioon: 'Radio (on)',
  zzz: 'Zzz',
  exclaim: '!',
  question: '?',
  heart: 'Heart',
  sweat: 'Sweat drop',
  bubble: 'Speech bubble',
};

const W0 = (p: number) => charWalkPose(p);

export const CHAR_POSES: Record<string, Partial<CharacterPose>> = {
  'Stand (side)': {},
  'Stand (front)': { view: 'front', t: 0, aA: [8, 6], aB: [8, 6], lA: [4, 0], lB: [4, 0] },
  'Walk – contact': W0(Math.PI / 2),
  'Walk – down': W0(Math.PI * 0.75),
  'Walk – pass': W0(Math.PI),
  'Walk – up': W0(Math.PI * 1.25),
  Run: charWalkPose(Math.PI * 0.6, true),
  'Reach forward': { t: 6, aA: [75, 8], aB: [-10, 12], lA: [6, 2], lB: [-6, 2] },
  Point: { t: 3, aA: [88, 0], aB: [-6, 14], mouth: 'open', brow: -0.3 },
  'Wave (front)': { view: 'front', t: 0, aA: [10, 8], aB: [140, 60], mouth: 'grin', eyes: 'happy' },
  Talk: { view: 'front', t: 0, aA: [28, 60], aB: [22, 70], mouth: 'open', brow: -0.4 },
  Think: { t: 4, aA: [22, 128], aB: [-6, 14], eyes: 'look', ly: -1, mouth: 'closed', brow: 0.4 },
  Surprised: { view: 'front', t: -3, aA: [40, 20], aB: [40, 20], eyes: 'surprised', mouth: 'o', brow: -1, lA: [8, 0], lB: [8, 0] },
  Laugh: { view: 'front', t: -6, hd: -8, aA: [20, 50], aB: [24, 60], eyes: 'happy', mouth: 'grin', lA: [8, 0], lB: [8, 0] },
  Sad: { t: 12, hd: 18, aA: [0, 6], aB: [0, 6], eyes: 'down', mouth: 'frown', brow: -0.8 },
  Angry: { view: 'front', t: 4, aA: [22, 90], aB: [22, 90], eyes: 'half', mouth: 'frown', brow: 1, lA: [8, 0], lB: [8, 0] },
  Shrug: { view: 'front', t: 0, aA: [22, 110], aB: [22, 110], mouth: 'smirk', eyes: 'half', lA: [4, 0], lB: [4, 0] },
  'Sit (side)': { t: -4, aA: [30, 70], aB: [24, 60], lA: [88, 88], lB: [84, 84] },
  'Sit (front)': { view: 'front', t: 0, aA: [26, 40], aB: [26, 40], lA: [10, 0], lB: [10, 0], fs: 0.85 },
  'Reach shelf (front)': { view: 'front', t: -2, aA: [26, 40], aB: [132, 8], lA: [10, 0], lB: [10, 0], fs: 0.85, eyes: 'look', lx: 1, ly: -0.6 },
  'Read (front)': { view: 'front', t: 2, hd: 4, aA: [34, 118], aB: [34, 118], lA: [10, 0], lB: [10, 0], fs: 0.85, eyes: 'down', mouth: 'closed', prop: 'bookopen' },
  Jump: { t: 0, aA: [80, 20], aB: [70, 20], lA: [30, 60], lB: [-10, 50], air: 46, mouth: 'open', eyes: 'happy' },
};

export const CHAR_EYES = ['open', 'blink', 'happy', 'half', 'down', 'surprised', 'look', 'closed'];
export const CHAR_MOUTHS = ['smile', 'closed', 'grin', 'open', 'talk', 'o', 'frown', 'smirk'];

/* ---------- Script-to-Animation compiler ---------- */

export const SCRIPT_SPEC = `Animation script format (JSON). Top level: {"fps":12,"background":"nightroom","actions":[ ... ]}
The setting is a night living room 960x540: a door on the LEFT, a table with a radio in the middle, an armchair and a bookshelf on the RIGHT.
Named places for "to": door, table (= radio), chair, left, center, right, or a number 0-960 (x position).
Every action is {"do": ...} and may have "sec" (duration in seconds). Actions:
 {"do":"enter","to":"table"}                      character appears at the door and walks to a place
 {"do":"walk","to":"chair","run":false}            walk (or run) to a place; sits/turns automatically if needed
 {"do":"say","text":"Hello!","sec":2,"emotion":"happy","gesture":"hands"}   talk with mouth movement. emotion: happy|sad|angry|surprised|thinking|neutral. gesture: none|hands|point|shrug|nod
 {"do":"wait","sec":1}                             stand still
 {"do":"turn","to":"front"}                        front | left | right
 {"do":"radio","state":"on"}                       walks to the radio and switches it on or off
 {"do":"sit"}   {"do":"stand"}                     sit in the armchair / stand up
 {"do":"pickbook"}                                  sits, reaches to the shelf and takes a book
 {"do":"read","sec":6,"pages":2}                    reads the book (takes it first if needed)
 {"do":"pose","name":"Surprised","sec":1.5}         any pose from the Character panel (e.g. "Wave (front)", "Think", "Laugh", "Shrug", "Point", "Jump")
 {"do":"mood","eyes":"happy","mouth":"grin","brow":0}   change the default face. eyes: open|blink|happy|half|down|surprised|look|closed. mouth: smile|closed|grin|open|talk|o|frown|smirk
 {"do":"emote","kind":"exclaim","sec":1}           icon above the head: exclaim|question|heart|sweat|zzz|notes|bubble
 {"do":"prop","kind":"mug","at":[480,300],"sec":2}  show a prop (notes|waves|book|bookopen|mug|radio|radioon|zzz|exclaim|question|heart|sweat|bubble); with "sec" it hides again after that long
 {"do":"hideprop","kind":"mug"}
 {"do":"exit"}                                      walks out through the door`;

export const SCRIPT_EXAMPLE = {
  fps: 12,
  background: 'nightroom',
  actions: [
    { do: 'wait', sec: 1 },
    { do: 'enter', to: 'table' },
    { do: 'say', text: 'Finally, some peace and quiet.', emotion: 'happy', gesture: 'hands' },
    { do: 'radio', state: 'on' },
    { do: 'walk', to: 'chair' },
    { do: 'pickbook' },
    { do: 'read', sec: 6, pages: 2 },
  ],
};

export const SCRIPT_PRESETS = [
  {
    name: 'Evening Radio & Book',
    script: SCRIPT_EXAMPLE,
  },
  {
    name: 'Late Night Mystery',
    script: {
      fps: 12,
      background: 'nightroom',
      actions: [
        { do: 'enter', to: 'center' },
        { do: 'turn', to: 'front' },
        { do: 'emote', kind: 'question', sec: 1 },
        { do: 'say', text: 'Did I leave the radio playing?', emotion: 'thinking', gesture: 'shrug' },
        { do: 'walk', to: 'table' },
        { do: 'radio', state: 'on' },
        { do: 'pose', name: 'Surprised', sec: 1 },
        { do: 'say', text: 'Oh! That is my favorite song!', emotion: 'happy', gesture: 'hands' },
      ],
    },
  },
  {
    name: 'Morning Coffee Rush',
    script: {
      fps: 12,
      background: 'nightroom',
      actions: [
        { do: 'enter', to: 'table', run: true },
        { do: 'prop', kind: 'mug', at: [530, 325], sec: 1.5 },
        { do: 'say', text: 'Whoa, running late today!', emotion: 'surprised', gesture: 'point' },
        { do: 'turn', to: 'front' },
        { do: 'pose', name: 'Wave (front)', sec: 1.2 },
        { do: 'exit' },
      ],
    },
  },
];

export interface ScriptAction {
  do: string;
  to?: string | number;
  run?: boolean;
  sec?: number;
  speed?: number;
  text?: string;
  emotion?: string;
  gesture?: string;
  state?: string;
  pages?: number;
  name?: string;
  eyes?: string;
  mouth?: string;
  brow?: number;
  kind?: string;
  at?: [number, number];
  scale?: number;
}

export interface CompiledShot {
  po: CharacterPose | null;
  x: number;
  y: number;
  s: number;
  hold: number;
  ex: { k: string; x: number; y: number; s?: number; a?: number }[];
}

export interface CompileResult {
  shots: CompiledShot[];
  dialogue: { text: string; start: number; end: number }[];
  warn: string[];
  frames: number;
  secs: number;
  fps: number;
  hold: number;
  bg: string;
}

export function tolerantParseScript(t: string): { fps?: number; background?: string; actions?: ScriptAction[] } {
  const clean = String(t || '')
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  const i = clean.indexOf('{');
  const j = clean.lastIndexOf('}');
  if (i < 0 || j < i) throw new Error('No JSON object found');
  return JSON.parse(clean.slice(i, j + 1));
}

const EMO: Record<string, { eyes: string; mouth: string; brow: number; ly?: number }> = {
  happy: { eyes: 'happy', mouth: 'smile', brow: -0.2 },
  sad: { eyes: 'down', mouth: 'frown', brow: -0.8 },
  angry: { eyes: 'half', mouth: 'frown', brow: 1 },
  surprised: { eyes: 'surprised', mouth: 'o', brow: -1 },
  neutral: { eyes: 'open', mouth: 'closed', brow: 0 },
  thinking: { eyes: 'look', mouth: 'closed', brow: 0.4, ly: -1 },
};

const KNOWN_PROPS = Object.keys(CHAR_PROPS);

export function compileScript(
  script: { fps?: number; background?: string; actions?: ScriptAction[] },
  P: CharacterLook,
  o: { hold?: number; startX?: number } = {},
): CompileResult {
  const fps = clamp(+(script.fps || 12), 6, 30);
  const hold = o.hold || 2;
  const warn: string[] = [];
  const shots: CompiledShot[] = [];
  const dialogue: { text: string; start: number; end: number }[] = [];
  const SC = 0.74;
  const FY = 446;
  const FYS = 468;
  const XC = 830;
  const X0 = 125;
  const Y0 = 408;
  const ez = CHAR_EASE.inout;
  const sOf = (y: number) => SC * Math.min(1, 0.93 + (0.07 * (y - Y0)) / (FY - Y0));
  const ST = Object.assign({}, POSE0, { dir: 1 });
  const nearest = (f: (s: number) => number, lo: number, hi: number, t: number) => {
    let b = lo;
    let bd = 1e9;
    for (let s = lo; s <= hi; s++) {
      const d = Math.abs(f(s) - t);
      if (d < bd) {
        bd = d;
        b = s;
      }
    }
    return b;
  };
  const RR0 = Object.assign({}, ST, { t: 6, aA: [75, 8] as [number, number], aB: [-10, 12] as [number, number], lA: [6, 2] as [number, number], lB: [-6, 2] as [number, number], eyes: 'look', lx: 1 });
  const sA = nearest((s) => FY + charInfo(P, Object.assign({}, RR0, { aA: [s, 8] })).wA[1] * SC, 35, 125, 290);
  const RR = Object.assign({}, RR0, { aA: [sA, 8] as [number, number] });
  const XS = Math.round(603 - charInfo(P, RR).wA[0] * SC);
  const FS = Object.assign({}, POSE0, CHAR_POSES['Stand (front)']);
  const SIT = Object.assign({}, POSE0, CHAR_POSES['Sit (front)'], { mouth: 'smile' });
  const RS0 = Object.assign({}, POSE0, CHAR_POSES['Reach shelf (front)']);
  const sB = nearest((s) => FYS + charInfo(P, Object.assign({}, RS0, { aB: [s, 8] })).wB[1] * SC, 95, 172, 285);
  const RS = Object.assign({}, RS0, { aB: [sB, 8] as [number, number], prop: 'none' });
  const wB = charInfo(P, RS).wB;
  const bookPos = [XC + (wB[0] + 2) * SC, FYS + (wB[1] - 16) * SC];
  const READ = Object.assign({}, POSE0, CHAR_POSES['Read (front)']);
  const HB = Object.assign({}, READ, { aA: [26, 40] as [number, number], prop: 'book', pg: 0, eyes: 'look', ly: 0.4, lx: 0, hd: 0 });
  const PLACES: Record<string, number> = {
    door: X0,
    table: XS,
    radio: XS,
    chair: XC,
    left: 200,
    center: 480,
    right: 700,
    shelf: XC,
  };
  const S: {
    vis: boolean;
    x: number;
    y: number;
    view: 'side' | 'front';
    dir: number;
    post: 'stand' | 'sit' | 'sitbook' | 'read';
    po: CharacterPose | null;
    book: string;
    radio: boolean;
    phase: number;
    mood: { eyes: string; mouth: string; brow: number; lx?: number; ly?: number };
    emote: string | null;
  } = {
    vis: false,
    x: X0,
    y: Y0,
    view: 'side',
    dir: 1,
    post: 'stand',
    po: null,
    book: 'shelf',
    radio: false,
    phase: 0,
    mood: { eyes: 'open', mouth: 'smile', brow: 0 },
    emote: null,
  };
  const props: { k: string; x: number; y: number; s: number; float: boolean }[] = [];
  let frameCount = 0;
  const nD = (sec: number) => Math.max(1, Math.round((sec * fps) / hold));
  const faceState = () => ({
    eyes: S.mood.eyes,
    mouth: S.mood.mouth,
    brow: S.mood.brow,
    lx: S.mood.lx || 0,
    ly: S.mood.ly || 0,
  });

  function extras() {
    const ex: { k: string; x: number; y: number; s?: number; a?: number }[] = [];
    const n = shots.length;
    if (S.radio) {
      ex.push(
        { k: 'notes', x: 612 + Math.sin(n * 0.6) * 9, y: 236 - ((n * 3) % 28), a: 0.95 },
        { k: 'waves', x: 626, y: 292, a: 0.5 + 0.4 * Math.sin(n) },
      );
    }
    if (S.book === 'shelf') ex.push({ k: 'book', x: bookPos[0], y: bookPos[1], s: SC });
    props.forEach((p) => ex.push({ k: p.k, x: p.x, y: p.y + (p.float ? Math.sin(n * 0.5) * 3 : 0), s: p.s, a: 1 }));
    if (S.emote && S.po && S.vis) {
      const hd = charInfo(P, S.po).head;
      const s = sOf(S.y);
      ex.push({
        k: S.emote,
        x: S.x + hd[0] * s + 34 * s,
        y: S.y + hd[1] * s - 62 * s + Math.sin(n * 0.9) * 3,
        s: 0.55,
        a: 1,
      });
    }
    return ex;
  }

  function emit(po: CharacterPose | null) {
    if (!S.vis) po = null;
    S.po = po || S.po;
    shots.push({
      po: po ? Object.assign({}, po) : null,
      x: S.x,
      y: S.y,
      s: sOf(S.y),
      hold,
      ex: extras(),
    });
    frameCount += hold;
  }

  const basePose = (): CharacterPose => {
    if (S.post === 'sit') return Object.assign({}, SIT, faceState());
    if (S.post === 'sitbook') return Object.assign({}, HB, { mouth: S.mood.mouth });
    if (S.post === 'read') return Object.assign({}, READ, { mouth: S.mood.mouth });
    return S.view === 'front'
      ? Object.assign({}, FS, faceState())
      : Object.assign({}, POSE0, { dir: S.dir }, faceState());
  };

  const lpose = (a: Partial<CharacterPose>, b: Partial<CharacterPose>, t: number) =>
    lerpPose(a, b, ez(clamp(t, 0, 1)));

  function tween(a: Partial<CharacterPose>, b: Partial<CharacterPose>, sec: number) {
    const n = nD(sec);
    for (let i = 1; i <= n; i++) emit(lpose(a, b, i / n));
  }

  function idle(po: CharacterPose, i: number) {
    const q = Object.assign({}, po);
    q.t = (q.t || 0) + 0.8 * Math.sin(i * 0.5);
    q.hd = (q.hd || 0) + 0.7 * Math.sin(i * 0.35);
    const bl = Math.round((3.3 * fps) / hold);
    if (i % bl === bl - 1 && !['closed', 'down', 'happy', 'surprised'].includes(q.eyes)) q.eyes = 'blink';
    return q;
  }

  function holdBase(sec: number) {
    const n = nD(sec);
    const b = basePose();
    for (let i = 0; i < n; i++) emit(idle(b, i));
  }

  function ensureVis() {
    if (!S.vis) {
      S.vis = true;
      S.x = o.startX || X0;
      S.y = S.x < 200 ? Y0 : FY;
    }
  }

  function flip(dir: number) {
    if (S.dir === dir) return;
    emit(Object.assign({}, basePose(), { tv: 0.5 }));
    S.dir = dir;
  }

  function turn(to: string) {
    ensureVis();
    if (S.post !== 'stand') {
      warn.push('Cannot turn while sitting; ignored "turn".');
      return;
    }
    if (to === 'front') {
      if (S.view === 'front') return;
      emit(Object.assign({}, basePose(), { tv: 0.6 }));
      S.view = 'front';
      emit(basePose());
      emit(basePose());
    } else {
      const d = to === 'left' ? -1 : 1;
      if (S.view === 'front') {
        S.dir = d;
        emit(
          Object.assign({}, FS, faceState(), {
            view: 'side' as const,
            dir: d,
            t: 2,
            aA: [2, 8] as [number, number],
            aB: [-6, 8] as [number, number],
            lA: [3, 2] as [number, number],
            lB: [-3, 2] as [number, number],
            tv: 0.6,
          }),
        );
        S.view = 'side';
      } else flip(d);
    }
  }

  function standUp() {
    if (S.post === 'stand') return;
    S.book = S.post === 'sit' ? S.book : 'none';
    const a = basePose();
    S.post = 'stand';
    S.view = 'front';
    const b = basePose();
    const y0 = S.y;
    const n = 7;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      S.y = lerp(y0, FY, ez(t));
      emit(lpose(a, b, t));
    }
    S.y = FY;
  }

  function walk(tx: number, w: { run?: boolean; speed?: number; sec?: number; y?: number }) {
    ensureVis();
    if (S.post !== 'stand') standUp();
    if (S.view === 'front') turn(S.x <= tx ? 'right' : 'left');
    const dx = tx - S.x;
    if (Math.abs(dx) < 3) return;
    const dir = dx > 0 ? 1 : -1;
    flip(dir);
    const run = !!w.run;
    const speed = w.speed || (run ? 230 : 95);
    const n = Math.max(2, nD(w.sec || Math.abs(dx) / speed));
    const x0 = S.x;
    const y0 = S.y;
    const y1 = w.y || FY;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      S.x = lerp(x0, tx, t);
      S.y = lerp(y0, y1, Math.min(1, t * 1.5));
      S.phase += (Math.abs((tx - x0) / n) / (run ? 170 : 130)) * Math.PI * 2;
      emit(Object.assign({}, POSE0, charWalkPose(S.phase + Math.PI / 2, run, Object.assign({}, faceState(), { dir: S.dir }))));
    }
    emit(lpose(S.po || basePose(), basePose(), 0.6));
  }

  function sit() {
    ensureVis();
    if (S.post !== 'stand') return;
    if (Math.abs(S.x - XC) > 6) walk(XC, {});
    if (S.view === 'side') turn('front');
    const a = basePose();
    S.post = 'sit';
    const b = basePose();
    const n = 7;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      S.y = lerp(FY, FYS, ez(t));
      emit(lpose(a, b, t));
    }
    S.y = FYS;
    emit(basePose());
    emit(basePose());
  }

  function radio(state: string) {
    ensureVis();
    if (S.post !== 'stand') standUp();
    if (Math.abs(S.x - XS) > 6) walk(XS, {});
    if (S.view === 'front') turn('right');
    flip(1);
    const b = basePose();
    const rr = Object.assign({}, RR, faceState(), { eyes: 'look', lx: 1 });
    tween(b, rr, 0.35);
    const press = Object.assign({}, rr, { aA: [sA + 4, 22] as [number, number] });
    emit(press);
    emit(press);
    emit(press);
    S.radio = state === 'off' ? false : state === 'on' ? true : !S.radio;
    emit(rr);
    emit(rr);
    tween(rr, basePose(), 0.3);
  }

  function pickbook() {
    ensureVis();
    if (S.post === 'sitbook' || S.post === 'read') return;
    if (S.post === 'stand') sit();
    const a = basePose();
    tween(a, Object.assign({}, RS, faceState(), { eyes: 'look', lx: 1, ly: -0.6 }), 0.8);
    S.book = 'hand';
    const g = Object.assign({}, RS, { prop: 'book' });
    emit(g);
    emit(g);
    emit(g);
    const n = 5;
    for (let i = 1; i <= n; i++) emit(Object.assign({}, lpose(RS, HB, i / n), { prop: 'book' }));
    S.post = 'sitbook';
  }

  function read(sec: number, pages?: number) {
    if (S.post === 'stand') sit();
    if (S.post === 'sit') pickbook();
    if (S.post === 'sitbook') {
      const n = 4;
      for (let i = 1; i <= n; i++)
        emit(Object.assign({}, lpose(HB, READ, i / n), { prop: i < 3 ? 'book' : 'bookopen', pg: 0 }));
      S.post = 'read';
    }
    const n = nD(sec);
    const np = pages == null ? Math.floor(sec / 3) : pages;
    const turns: number[] = [];
    for (let k = 1; k <= np; k++) turns.push(Math.round((k * n) / (np + 1)));
    let pgLeft = 0;
    for (let i = 0; i < n; i++) {
      if (turns.includes(i)) pgLeft = 2;
      const b = idle(basePose(), i);
      b.pg = pgLeft >= 2 ? 1 : pgLeft === 1 ? 2 : 0;
      if (pgLeft > 0) pgLeft--;
      emit(b);
    }
  }

  function mouthFor(text: string, i: number, n: number) {
    const ch = (text[Math.floor((i / n) * text.length)] || ' ').toLowerCase();
    if (/[\s.,!?;:]/.test(ch)) return 'closed';
    if ('aeiou'.includes(ch)) return i % 3 === 0 ? 'open' : 'talk';
    return i % 2 ? 'talk' : 'o';
  }

  function say(a: ScriptAction) {
    ensureVis();
    const text = String(a.text || '').trim();
    if (!text) {
      warn.push('"say" without text skipped');
      return;
    }
    const words = text.split(/\s+/).length;
    const sec = a.sec || Math.max(1, words / 2.6);
    const n = nD(sec);
    const start = frameCount;
    const em = a.emotion ? EMO[a.emotion] : null;
    const gest = a.gesture || 'nod';
    const b = basePose();
    if (em) Object.assign(b, { eyes: em.eyes, brow: em.brow, ly: em.ly || 0 });
    const st = b.mouth;
    for (let i = 0; i < n; i++) {
      const p = idle(b, i);
      p.mouth = i >= n - 1 ? (em ? em.mouth : st) : mouthFor(text, i, n);
      const w = Math.sin(i * 0.8);
      if (gest === 'nod') p.hd = (p.hd || 0) + 2.5 * w;
      else if (gest === 'hands' && S.post !== 'read') {
        if (p.view === 'front') {
          p.aA = [16 + 10 * w, 70 + 14 * w];
          p.aB = [16 - 10 * w, 70 - 14 * w];
        } else {
          p.aA = [40 + 14 * w, 50 + 10 * w];
        }
      } else if (gest === 'point' && p.view !== 'front' && S.post === 'stand') {
        p.aA = [88, 0];
      } else if (gest === 'shrug' && p.view === 'front' && S.post === 'stand') {
        p.aA = [22, 110];
        p.aB = [22, 110];
      }
      emit(p);
    }
    if (S.post === 'stand' || S.post === 'sit') emit(lpose(S.po || basePose(), basePose(), 0.7));
    dialogue.push({ text, start, end: frameCount });
  }

  function namedPose(name?: string) {
    const key = String(name || '').toLowerCase();
    const k =
      Object.keys(CHAR_POSES).find((n) => n.toLowerCase() === key) ||
      Object.keys(CHAR_POSES).find((n) => n.toLowerCase().includes(key));
    if (k) return CHAR_POSES[k];
    try {
      const cu = JSON.parse(localStorage.getItem('tw-poses') || '[]') as { n: string; p: CharacterPose }[];
      const c = cu.find((x) => x.n.toLowerCase() === key);
      return c ? c.p : null;
    } catch {
      return null;
    }
  }

  function doPose(a: ScriptAction) {
    ensureVis();
    const def = namedPose(a.name);
    if (!def) {
      warn.push('Unknown pose "' + a.name + '"');
      return;
    }
    const tgt = Object.assign({}, POSE0, def);
    if (tgt.view !== 'front') tgt.dir = S.dir;
    const from = basePose();
    tween(from, tgt, 0.35);
    const n = nD(a.sec || 1.2);
    for (let i = 0; i < n; i++) emit(idle(tgt, i));
    tween(tgt, basePose(), 0.3);
  }

  function doProp(a: ScriptAction) {
    const k = a.kind || '';
    if (!KNOWN_PROPS.includes(k) && k !== 'radioon') {
      warn.push('Unknown prop "' + k + '"');
      return;
    }
    props.push({
      k,
      x: (a.at && a.at[0]) || 480,
      y: (a.at && a.at[1]) || 300,
      s: a.scale || 1,
      float: ['notes', 'zzz', 'heart'].includes(k),
    });
    if (a.sec) {
      if (S.vis) holdBase(a.sec);
      else for (let i = 0; i < nD(a.sec); i++) emit(null);
      props.pop();
    }
  }

  const pos = (v: string | number | undefined) => {
    if (typeof v === 'number') return clamp(v, 0, 960);
    const k = String(v || '').toLowerCase();
    if (k in PLACES) return PLACES[k];
    const n = parseFloat(k);
    return Number.isNaN(n) ? null : clamp(n, 0, 960);
  };

  const acts = Array.isArray(script.actions) ? script.actions : [];
  if (!acts.length) warn.push('The script has no actions.');
  acts.forEach((a, idx) => {
    try {
      switch (a.do) {
        case 'wait':
          if (S.vis) holdBase(a.sec || 1);
          else for (let i = 0; i < nD(a.sec || 1); i++) emit(null);
          break;
        case 'enter': {
          S.vis = true;
          S.x = X0;
          S.y = Y0;
          S.dir = 1;
          S.view = 'side';
          S.post = 'stand';
          const dst = pos(a.to == null ? 'table' : a.to);
          walk(dst == null ? XS : dst, a);
          break;
        }
        case 'walk': {
          const x = pos(a.to);
          if (x == null) {
            warn.push('Action ' + (idx + 1) + ': unknown place "' + a.to + '"');
            break;
          }
          walk(x, a);
          break;
        }
        case 'say':
          say(a);
          break;
        case 'turn':
          turn(String(a.to || 'front'));
          break;
        case 'radio':
          radio(a.state || 'toggle');
          break;
        case 'sit':
          sit();
          break;
        case 'stand':
          standUp();
          if (S.post === 'stand' && S.view === 'front') emit(basePose());
          break;
        case 'pickbook':
          pickbook();
          break;
        case 'read':
          read(a.sec || 5, a.pages);
          break;
        case 'pose':
          doPose(a);
          break;
        case 'mood':
          if (a.eyes) S.mood.eyes = a.eyes;
          if (a.mouth) S.mood.mouth = a.mouth;
          if (a.brow != null) S.mood.brow = a.brow;
          break;
        case 'emote':
          if (!a.kind || !['exclaim', 'question', 'heart', 'sweat', 'zzz', 'notes', 'bubble'].includes(a.kind)) {
            warn.push('Unknown emote "' + a.kind + '"');
            break;
          }
          ensureVis();
          S.emote = a.kind;
          holdBase(a.sec || 1);
          S.emote = null;
          break;
        case 'prop':
          doProp(a);
          break;
        case 'hideprop': {
          const i = props.findIndex((p) => p.k === a.kind);
          if (i >= 0) props.splice(i, 1);
          else warn.push('No visible prop "' + a.kind + '" to hide');
          break;
        }
        case 'exit':
          walk(X0, { y: Y0 });
          S.vis = false;
          emit(null);
          break;
        default:
          warn.push('Action ' + (idx + 1) + ': unknown action "' + a.do + '" skipped');
      }
    } catch (e) {
      warn.push('Action ' + (idx + 1) + ' (' + a.do + ') failed: ' + (e as Error).message);
    }
  });
  if (S.vis) holdBase(1);
  else emit(null);
  return {
    shots,
    dialogue,
    warn,
    frames: frameCount,
    secs: frameCount / fps,
    fps,
    hold,
    bg: script.background || 'nightroom',
  };
}
