import type { CharacterLook, CharacterPose } from '../types/studio';
import { clamp, shadeHex } from '../utils/color';

const r = Math.PI / 180;
const OL = '#171923';

export const CHAR_DEF: CharacterLook = {
  skin: '#f3c49d',
  hair: '#4a2d1f',
  shirt: '#2563eb',
  pants: '#2c364d',
  shoes: '#e8472f',
  frame: '#1f2430',
  h: 1,
  bw: 1.08,
  belly: 0.95,
  hs: 1.05,
  al: 1,
  at: 1.02,
  ll: 1,
  lt: 1.04,
  chin: 0.92,
  nose: 0.95,
  glasses: 1,
  hairstyle: 'tuft',
};

export const CHAR_PRESETS: { name: string; look: Partial<CharacterLook> }[] = [
  {
    name: 'Alex',
    look: { ...CHAR_DEF },
  },
  {
    name: 'Maya',
    look: {
      skin: '#e7ae84',
      hair: '#1e1b2e',
      shirt: '#e8472f',
      pants: '#1e293b',
      shoes: '#f8fafc',
      frame: '#334155',
      bw: 0.96,
      belly: 0.85,
      hs: 1.04,
      at: 0.92,
      lt: 0.96,
      chin: 0.86,
      nose: 0.88,
      glasses: 0,
      hairstyle: 'short',
    },
  },
  {
    name: 'Leo',
    look: {
      skin: '#8d5534',
      hair: '#18141c',
      shirt: '#0f766e',
      pants: '#3b4252',
      shoes: '#f59e0b',
      frame: '#0f172a',
      bw: 1.16,
      belly: 0.95,
      hs: 1.02,
      at: 1.08,
      lt: 1.08,
      chin: 0.98,
      nose: 1.0,
      glasses: 1,
      hairstyle: 'short',
    },
  },
  {
    name: 'Sam',
    look: {
      skin: '#f8d5b8',
      hair: '#c25928',
      shirt: '#7c3aed',
      pants: '#334155',
      shoes: '#1e293b',
      frame: '#78350f',
      bw: 1.04,
      belly: 0.95,
      hs: 1.08,
      at: 0.96,
      lt: 1.0,
      chin: 0.9,
      nose: 0.94,
      glasses: 0,
      hairstyle: 'tuft',
    },
  },
];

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

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  const cr = Math.min(rad, Math.abs(w) / 2, Math.abs(h) / 2);
  g.beginPath();
  g.moveTo(x + cr, y);
  g.arcTo(x + w, y, x + w, y + h, cr);
  g.arcTo(x + w, y + h, x, y + h, cr);
  g.arcTo(x, y + h, x, y, cr);
  g.arcTo(x, y, x + w, y, cr);
  g.closePath();
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, rad: number, fill: string, lw = 0) {
  g.beginPath();
  g.arc(x, y, rad, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (lw > 0) {
    g.lineWidth = lw;
    g.strokeStyle = OL;
    g.stroke();
  }
}

/**
 * Draws an anatomically tapered vector limb segment with rounded caps,
 * subtle inner cel-shading along one edge, and crisp studio linework.
 */
function taperLimb(
  g: CanvasRenderingContext2D,
  p1: number[],
  p2: number[],
  r1: number,
  r2: number,
  fill: string,
  shadowCol: string,
  lw = 2.8,
) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy);
  if (len < 0.5) {
    dot(g, p1[0], p1[1], (r1 + r2) * 0.5, fill, lw);
    return;
  }
  const ang = Math.atan2(dy, dx);
  const path = () => {
    g.beginPath();
    g.arc(p1[0], p1[1], r1, ang + Math.PI / 2, ang - Math.PI / 2, false);
    g.arc(p2[0], p2[1], r2, ang - Math.PI / 2, ang + Math.PI / 2, false);
    g.closePath();
  };
  path();
  g.fillStyle = fill;
  g.fill();

  // Cel shadow along underside / back edge
  g.save();
  path();
  g.clip();
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  g.strokeStyle = shadowCol;
  g.lineWidth = Math.max(r1, r2) * 0.72;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(p1[0] - nx * r1 * 0.78, p1[1] - ny * r1 * 0.78);
  g.lineTo(p2[0] - nx * r2 * 0.78, p2[1] - ny * r2 * 0.78);
  g.stroke();
  g.restore();

  path();
  g.strokeStyle = OL;
  g.lineWidth = lw;
  g.lineJoin = 'round';
  g.stroke();
}

function drawHandShape(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  scale: number,
  skin: string,
  dir: number,
  isOpen = false,
) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(dir * scale, scale);
  const sh = shadeHex(skin, 0.84);

  // Palm & fingers silhouette
  g.beginPath();
  g.moveTo(-4, -5);
  g.quadraticCurveTo(6, -6, 9, 0);
  g.quadraticCurveTo(10, 7, 4, 10);
  g.quadraticCurveTo(-2, 11, -5, 6);
  g.closePath();
  g.fillStyle = skin;
  g.fill();
  g.strokeStyle = OL;
  g.lineWidth = 2.4 / scale;
  g.lineJoin = 'round';
  g.stroke();

  // Subtle finger curl / palm shadow
  g.strokeStyle = sh;
  g.lineWidth = 1.6 / scale;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(2, 4);
  g.lineTo(6.5, 4.5);
  g.moveTo(1.5, 7);
  g.lineTo(5, 7.2);
  g.stroke();

  // Thumb
  g.beginPath();
  g.ellipse(4.5, -4.5, isOpen ? 4.4 : 3.8, 2.3, -0.45, 0, Math.PI * 2);
  g.fillStyle = skin;
  g.fill();
  g.strokeStyle = OL;
  g.lineWidth = 2.2 / scale;
  g.stroke();

  g.restore();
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
  rx: number,
  ry: number,
  po: CharacterPose,
  P: CharacterLook,
  kind: string,
  dirBias = 0,
) {
  const pupilShiftX = (po.lx + dirBias * 0.14) * rx * 0.34;
  const pupilShiftY = po.ly * ry * 0.34 + (kind === 'down' ? ry * 0.25 : 0);

  if (kind === 'blink' || kind === 'closed') {
    g.strokeStyle = OL;
    g.lineWidth = 2.8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - rx * 0.85, cy + ry * 0.08);
    g.quadraticCurveTo(cx, cy + ry * 0.55, cx + rx * 0.85, cy + ry * 0.08);
    g.stroke();
    return;
  }

  if (kind === 'happy') {
    g.strokeStyle = OL;
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, cy + ry * 0.32, rx * 0.72, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
    return;
  }

  // Sclera
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  g.clip();

  // Subtle top sclera shadow from upper eyelid
  g.fillStyle = 'rgba(148, 163, 184, 0.22)';
  g.fillRect(cx - rx - 2, cy - ry - 1, rx * 2 + 4, ry * 0.45);

  const px = cx + pupilShiftX;
  const py = cy + pupilShiftY;
  const irisR = kind === 'surprised' ? Math.min(rx, ry) * 0.36 : Math.min(rx, ry) * 0.56;

  // Iris outer + inner gradient look
  dot(g, px, py, irisR, '#2e4566');
  dot(g, px, py + irisR * 0.12, irisR * 0.74, '#466a94');
  // Pupil
  dot(g, px, py, irisR * 0.52, '#111521');
  // Crisp dual specular catchlights
  dot(g, px - irisR * 0.36, py - irisR * 0.38, Math.max(1.6, irisR * 0.28), '#ffffff');
  dot(g, px + irisR * 0.28, py + irisR * 0.26, Math.max(1, irisR * 0.14), 'rgba(255,255,255,0.85)');

  // Half / Down eyelid
  if (kind === 'half' || kind === 'down') {
    const lidY = cy - ry + ry * (kind === 'half' ? 1.0 : 0.85);
    g.fillStyle = P.skin;
    g.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, lidY - (cy - ry) + 2);
    g.fillStyle = shadeHex(P.skin, 0.88);
    g.fillRect(cx - rx - 2, lidY - 2.5, rx * 2 + 4, 2.5);
    g.strokeStyle = OL;
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(cx - rx, lidY);
    g.lineTo(cx + rx, lidY);
    g.stroke();
  }
  g.restore();

  // Crisp upper lash line + subtle lower rim
  g.strokeStyle = OL;
  g.lineWidth = 1.8;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.stroke();

  g.lineCap = 'round';
  g.lineWidth = 3.1;
  g.beginPath();
  g.ellipse(cx, cy, rx + 0.6, ry, 0, Math.PI * 1.06, Math.PI * 1.94);
  g.stroke();
}

function lens(
  g: CanvasRenderingContext2D,
  P: CharacterLook,
  cx: number,
  cy: number,
  rad: number,
  po: CharacterPose,
  dirBias = 0,
) {
  const kind = po.eyes || 'open';
  const rx = rad * (kind === 'surprised' ? 0.94 : 0.88);
  const ry = rad * (kind === 'surprised' ? 1.04 : 0.94);
  eyeOpen(g, cx, cy, rx, ry, po, P, kind, dirBias);

  if (P.glasses) {
    const gw = rad * 1.18;
    const gh = rad * 1.08;
    // Soft translucent glass tint & diagonal reflection
    g.save();
    rr(g, cx - gw, cy - gh, gw * 2, gh * 2, rad * 0.48);
    g.fillStyle = 'rgba(219, 234, 254, 0.14)';
    g.fill();
    g.clip();
    g.fillStyle = 'rgba(255, 255, 255, 0.28)';
    g.beginPath();
    g.moveTo(cx - gw * 0.6, cy - gh - 2);
    g.lineTo(cx - gw * 0.1, cy - gh - 2);
    g.lineTo(cx - gw * 0.85, cy + gh + 2);
    g.lineTo(cx - gw * 1.1, cy + gh + 2);
    g.closePath();
    g.fill();
    g.restore();

    // Sleek frame rim
    rr(g, cx - gw, cy - gh, gw * 2, gh * 2, rad * 0.48);
    g.strokeStyle = P.frame;
    g.lineWidth = 2.7;
    g.stroke();
  }
}

function charMouth(g: CanvasRenderingContext2D, kind: string, x0: number, x1: number, y: number, lipShadow: string) {
  const mx = (x0 + x1) / 2;
  const w = Math.abs(x1 - x0);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = OL;
  g.lineWidth = 2.5;
  const open = (rx: number, ry: number, teeth: boolean) => {
    g.save();
    g.beginPath();
    g.ellipse(mx, y + ry * 0.45, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = '#4c1620';
    g.fill();
    g.clip();
    if (teeth) {
      g.fillStyle = '#ffffff';
      rr(g, mx - rx * 0.85, y - ry * 0.55, rx * 1.7, ry * 0.9, 3);
      g.fill();
    }
    g.fillStyle = '#e05b6b';
    g.beginPath();
    g.ellipse(mx, y + ry * 1.15, rx * 0.65, ry * 0.48, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.restore();
    g.beginPath();
    g.ellipse(mx, y + ry * 0.45, rx, ry, 0, 0, Math.PI * 2);
    g.strokeStyle = OL;
    g.lineWidth = 2.4;
    g.stroke();
  };
  if (kind === 'closed') {
    g.beginPath();
    g.moveTo(x0, y + 1.5);
    g.quadraticCurveTo(mx, y + 3, x1, y + 0.5);
    g.stroke();
  } else if (kind === 'smile') {
    g.beginPath();
    g.moveTo(x0, y);
    g.quadraticCurveTo(mx, y + w * 0.36, x1, y - 1);
    g.stroke();
    g.strokeStyle = lipShadow;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(mx - w * 0.16, y + w * 0.25);
    g.lineTo(mx + w * 0.16, y + w * 0.25);
    g.stroke();
  } else if (kind === 'grin') {
    g.save();
    g.beginPath();
    g.moveTo(x0, y - 1);
    g.quadraticCurveTo(mx, y + w * 0.72, x1, y - 2);
    g.quadraticCurveTo(mx, y + 2, x0, y - 1);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
    g.clip();
    g.strokeStyle = 'rgba(148,163,184,0.4)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x0, y + 5);
    g.lineTo(x1, y + 5);
    g.stroke();
    g.restore();
    g.beginPath();
    g.moveTo(x0, y - 1);
    g.quadraticCurveTo(mx, y + w * 0.72, x1, y - 2);
    g.quadraticCurveTo(mx, y + 2, x0, y - 1);
    g.closePath();
    g.strokeStyle = OL;
    g.lineWidth = 2.4;
    g.stroke();
  } else if (kind === 'open') open(w * 0.36, w * 0.28, true);
  else if (kind === 'talk') open(w * 0.3, w * 0.16, false);
  else if (kind === 'o') {
    g.beginPath();
    g.ellipse(mx, y + w * 0.14, w * 0.16, w * 0.21, 0, 0, Math.PI * 2);
    g.fillStyle = '#4c1620';
    g.fill();
    g.stroke();
  } else if (kind === 'frown') {
    g.beginPath();
    g.moveTo(x0, y + w * 0.18);
    g.quadraticCurveTo(mx, y - w * 0.16, x1, y + w * 0.18);
    g.stroke();
  } else if (kind === 'smirk') {
    g.beginPath();
    g.moveTo(x0, y + 2.5);
    g.quadraticCurveTo(mx + 2, y + 3.5, x1, y - w * 0.16);
    g.stroke();
  }
}

function hairSide(g: CanvasRenderingContext2D, P: CharacterLook) {
  if (P.hairstyle === 'none') return;
  const hi = shadeHex(P.hair, 1.32);
  const sh = shadeHex(P.hair, 0.72);
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  if (P.hairstyle === 'short') {
    g.beginPath();
    g.moveTo(-37, 8);
    g.quadraticCurveTo(-44, -18, -32, -36);
    g.quadraticCurveTo(-12, -49, 14, -45);
    g.quadraticCurveTo(33, -41, 37, -25);
    g.quadraticCurveTo(22, -26, 6, -30);
    g.quadraticCurveTo(-8, -28, -17, -14);
    g.lineTo(-19, 3);
    g.lineTo(-27, 4);
    g.quadraticCurveTo(-29, -4, -37, 8);
    g.closePath();
    g.fillStyle = P.hair;
    g.fill();

    // Hair shadow & highlight streak
    g.save();
    g.clip();
    g.fillStyle = sh;
    g.fillRect(-45, -16, 18, 30);
    g.strokeStyle = hi;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-18, -36);
    g.quadraticCurveTo(2, -41, 20, -34);
    g.stroke();
    g.restore();

    g.strokeStyle = OL;
    g.lineWidth = 2.8;
    g.stroke();
    g.restore();
    return;
  }

  // Swept modern quiff / pompadour silhouette ('tuft')
  g.beginPath();
  g.moveTo(-36, 10);
  g.quadraticCurveTo(-45, -16, -34, -36);
  g.quadraticCurveTo(-14, -56, 16, -54);
  g.quadraticCurveTo(37, -50, 44, -34);
  g.quadraticCurveTo(36, -24, 24, -28);
  g.quadraticCurveTo(10, -31, -8, -26);
  g.quadraticCurveTo(-16, -18, -19, 4);
  g.lineTo(-28, 4);
  g.quadraticCurveTo(-30, -4, -36, 10);
  g.closePath();
  g.fillStyle = P.hair;
  g.fill();

  g.save();
  g.clip();
  g.fillStyle = sh;
  g.beginPath();
  g.ellipse(-34, -10, 14, 28, 0.2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = hi;
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(-18, -42);
  g.quadraticCurveTo(8, -49, 30, -39);
  g.stroke();
  g.restore();

  g.strokeStyle = OL;
  g.lineWidth = 2.8;
  g.stroke();
  g.restore();
}

function hairFront(g: CanvasRenderingContext2D, P: CharacterLook) {
  if (P.hairstyle === 'none') return;
  const hi = shadeHex(P.hair, 1.32);
  const sh = shadeHex(P.hair, 0.72);
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  if (P.hairstyle === 'short') {
    g.beginPath();
    g.moveTo(-40, -2);
    g.quadraticCurveTo(-44, -30, -24, -44);
    g.quadraticCurveTo(0, -52, 24, -44);
    g.quadraticCurveTo(44, -30, 40, -2);
    g.lineTo(35, -18);
    g.quadraticCurveTo(16, -30, -4, -27);
    g.quadraticCurveTo(-22, -26, -35, -18);
    g.closePath();
    g.fillStyle = P.hair;
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = sh;
    g.fillRect(-44, -46, 18, 48);
    g.strokeStyle = hi;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-16, -38);
    g.quadraticCurveTo(2, -43, 18, -37);
    g.stroke();
    g.restore();
    g.strokeStyle = OL;
    g.lineWidth = 2.8;
    g.stroke();
    g.restore();
    return;
  }

  // Swept front quiff with natural part
  g.beginPath();
  g.moveTo(-40, -2);
  g.quadraticCurveTo(-44, -32, -22, -48);
  g.quadraticCurveTo(4, -62, 28, -48);
  g.quadraticCurveTo(45, -34, 40, -2);
  g.lineTo(35, -18);
  g.quadraticCurveTo(22, -31, 4, -26);
  g.quadraticCurveTo(-14, -34, -35, -18);
  g.closePath();
  g.fillStyle = P.hair;
  g.fill();

  g.save();
  g.clip();
  g.fillStyle = sh;
  g.fillRect(-46, -50, 17, 50);
  g.strokeStyle = hi;
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(-14, -44);
  g.quadraticCurveTo(8, -51, 24, -41);
  g.stroke();
  g.restore();

  g.strokeStyle = OL;
  g.lineWidth = 2.8;
  g.stroke();
  g.restore();
}

function headSide(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const ch = P.chin;
  const nz = P.nose;
  const skinSh = shadeHex(P.skin, 0.85);
  const browCol = P.hair === '#000000' ? '#171923' : shadeHex(P.hair, 0.72);

  // Back-of-head hair shadow under skull if hair exists
  if (P.hairstyle !== 'none') {
    g.beginPath();
    g.arc(-10, -10, 34, Math.PI * 0.75, Math.PI * 1.45);
    g.fillStyle = shadeHex(P.hair, 0.75);
    g.fill();
  }

  // Sculpted side profile silhouette with integrated forehead, nose, lips & jaw
  const noseTipX = 40 + 7 * nz;
  const jawY = 36 + ch * 7;
  g.beginPath();
  g.moveTo(-32, 16);
  g.quadraticCurveTo(-40, -14, -26, -34);
  g.quadraticCurveTo(-2, -44, 24, -35);
  g.quadraticCurveTo(35, -24, 34, -10);
  g.lineTo(noseTipX, 4);
  g.quadraticCurveTo(noseTipX - 3, 11, 36, 12);
  g.lineTo(36, 24);
  g.quadraticCurveTo(35, jawY, 16, jawY + 2);
  g.quadraticCurveTo(-8, jawY - 1, -24, 25);
  g.closePath();

  g.fillStyle = P.skin;
  g.fill();

  // Subtle face cel-shading along back jaw/temple
  g.save();
  g.clip();
  g.fillStyle = skinSh;
  g.beginPath();
  g.ellipse(-28, 12, 14, 34, -0.2, 0, Math.PI * 2);
  g.fill();
  // Soft warm cheek blush
  g.fillStyle = 'rgba(232, 85, 72, 0.14)';
  g.beginPath();
  g.ellipse(15, 11, 10, 6.5, 0, 0, Math.PI * 2);
  g.fill();
  // Nose underside subtle shadow
  g.strokeStyle = skinSh;
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(31, 11);
  g.lineTo(noseTipX - 3, 10);
  g.stroke();
  g.restore();

  g.strokeStyle = OL;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.stroke();

  // Sculpted ear with inner conch curve
  g.beginPath();
  g.ellipse(-11, 7, 7, 9.5, -0.1, 0, Math.PI * 2);
  g.fillStyle = P.skin;
  g.fill();
  g.lineWidth = 2.6;
  g.strokeStyle = OL;
  g.stroke();
  g.beginPath();
  g.arc(-11, 7, 3.6, Math.PI * 0.4, Math.PI * 1.6);
  g.strokeStyle = skinSh;
  g.lineWidth = 2.2;
  g.stroke();

  // Hair on top + sideburn
  hairSide(g, P);

  // Glasses temple arm
  if (P.glasses) {
    g.beginPath();
    g.moveTo(7, -8);
    g.lineTo(-12, -5);
    g.strokeStyle = P.frame;
    g.lineWidth = 2.6;
    g.stroke();
  }

  // Eye + Glasses lens
  lens(g, P, 21, -8, 12.5, po, 1);

  // Tapered brow
  g.strokeStyle = browCol;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(10, -24 + po.brow * 4.5);
  g.quadraticCurveTo(21, -26 + po.brow * 0.5, 31, -24 - po.brow * 5);
  g.stroke();

  // Expressive mouth
  charMouth(g, po.mouth, 18, 35, 22, skinSh);
}

function headFront(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const ch = P.chin;
  const nz = P.nose;
  const skinSh = shadeHex(P.skin, 0.85);
  const browCol = P.hair === '#000000' ? '#171923' : shadeHex(P.hair, 0.72);
  const jawY = 40 + ch * 7;

  // Ears behind face contour
  [-39, 39].forEach((ex, idx) => {
    g.beginPath();
    g.ellipse(ex, 6, 6.5, 9.5, idx === 0 ? -0.1 : 0.1, 0, Math.PI * 2);
    g.fillStyle = skinSh;
    g.fill();
    g.lineWidth = 2.6;
    g.strokeStyle = OL;
    g.stroke();
  });

  // Sculpted front face contour (cranium -> cheeks -> tapered jaw -> chin)
  g.beginPath();
  g.moveTo(-39, -6);
  g.quadraticCurveTo(-40, -34, -18, -43);
  g.quadraticCurveTo(0, -47, 18, -43);
  g.quadraticCurveTo(40, -34, 39, -6);
  g.quadraticCurveTo(38, 18, 25, jawY - 7);
  g.quadraticCurveTo(10, jawY + 2, 0, jawY + 2);
  g.quadraticCurveTo(-10, jawY + 2, -25, jawY - 7);
  g.quadraticCurveTo(-38, 18, -39, -6);
  g.closePath();

  g.fillStyle = P.skin;
  g.fill();

  g.save();
  g.clip();
  // Subtle left-side cel shade & soft cheek warmth
  g.fillStyle = skinSh;
  g.beginPath();
  g.ellipse(-36, 10, 12, 36, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(232, 85, 72, 0.14)';
  [-22, 22].forEach((bx) => {
    g.beginPath();
    g.ellipse(bx, 11, 8.5, 5, 0, 0, Math.PI * 2);
    g.fill();
  });
  g.restore();

  g.strokeStyle = OL;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.stroke();

  // Hair crown
  hairFront(g, P);

  // Glasses bridge
  if (P.glasses) {
    g.strokeStyle = P.frame;
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(-4, -8);
    g.lineTo(4, -8);
    g.stroke();
  }

  lens(g, P, -17, -7, 13, po, 0);
  lens(g, P, 17, -7, 13, po, 0);

  // Tapered brows
  g.strokeStyle = browCol;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-29, -24 - po.brow * 4.5);
  g.quadraticCurveTo(-18, -26, -7, -24 + po.brow * 5);
  g.stroke();
  g.beginPath();
  g.moveTo(7, -24 + po.brow * 5);
  g.quadraticCurveTo(18, -26, 29, -24 - po.brow * 4.5);
  g.stroke();

  // Clean stylized studio nose (subtle bridge + shadowed tip)
  g.strokeStyle = skinSh;
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(0, -1);
  g.lineTo(-1.5, 9 * nz);
  g.quadraticCurveTo(1, 13 * nz, 4.5 * nz, 11 * nz);
  g.stroke();
  g.strokeStyle = OL;
  g.lineWidth = 2.2;
  g.beginPath();
  g.arc(0.5, 10 * nz, 3.6 * nz, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();

  // Mouth
  charMouth(g, po.mouth, -15, 15, 28, skinSh);
}

function shoeSide(g: CanvasRenderingContext2D, P: CharacterLook, a: number[], ang: number, dir: number) {
  g.save();
  g.translate(a[0], a[1]);
  g.scale(dir, 1);
  g.rotate(ang);

  const upper = P.shoes;
  const upperSh = shadeHex(upper, 0.78);

  // Sneaker upper silhouette
  g.beginPath();
  g.moveTo(-9, -6);
  g.lineTo(6, -6);
  g.quadraticCurveTo(16, -2, 28, 2);
  g.quadraticCurveTo(34, 4, 33, 9);
  g.lineTo(-10, 9);
  g.quadraticCurveTo(-12, 2, -9, -6);
  g.closePath();
  g.fillStyle = upper;
  g.fill();

  g.save();
  g.clip();
  // Heel counter darker tone
  g.fillStyle = upperSh;
  g.fillRect(-13, -7, 13, 18);
  // Crisp white toe cap
  g.fillStyle = '#f8fafc';
  g.beginPath();
  g.ellipse(30, 7, 7, 5, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  g.strokeStyle = OL;
  g.lineWidth = 2.8;
  g.lineJoin = 'round';
  g.stroke();

  // White rubber sole
  rr(g, -11, 7.5, 45, 5.5, 2.5);
  g.fillStyle = '#f8fafc';
  g.fill();
  g.strokeStyle = OL;
  g.lineWidth = 2.4;
  g.stroke();

  // Lace accents
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(10, -2);
  g.lineTo(13, 0);
  g.moveTo(15, 0);
  g.lineTo(18, 2);
  g.stroke();

  g.restore();
}

export function bookClosed(g: CanvasRenderingContext2D, x: number, y: number, ang: number) {
  g.save();
  g.translate(x, y);
  g.rotate(ang || 0);
  g.fillStyle = '#b8352f';
  g.strokeStyle = OL;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  rr(g, -16, -24, 32, 48, 3);
  g.fill();
  g.stroke();
  g.fillStyle = '#f4e8c8';
  g.fillRect(-13, -22, 4, 44);
  g.fillStyle = '#e0b04a';
  g.fillRect(-5, -14, 16, 4);
  g.fillRect(-5, -6, 16, 2.5);
  g.restore();
}

export function bookOpenBack(g: CanvasRenderingContext2D, x: number, y: number, pg: number) {
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.lineWidth = 3;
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
  rr(g, -42, -31, 84, 8, 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#b8352f';
  rr(g, -44, -27, 88, 58, 4);
  g.fill();
  g.stroke();
  g.strokeStyle = '#8a2420';
  g.lineWidth = 2.6;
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
  const tw = 22 * P.bw;
  const bl = Math.max(0, P.belly - 0.9) * 20;
  const S0 = T(d.tl - 12, 0);
  const arm = (a: number, e: number) => {
    const el = [S0[0] + V(a)[0] * d.ua, S0[1] + V(a)[1] * d.ua];
    const w = [el[0] + V(a + e)[0] * d.fa, el[1] + V(a + e)[1] * d.fa];
    return { el, w };
  };
  const aA = arm(po.aA[0], po.aA[1]);
  const aB = arm(po.aB[0], po.aB[1]);
  g.scale(po.tv, 1);

  const drawArm = (ar: { el: number[]; w: number[] }, far: boolean, angDeg: number) => {
    const sk = far ? shadeHex(P.skin, 0.84) : P.skin;
    const skSh = shadeHex(sk, 0.82);
    const sl = far ? shadeHex(P.shirt, 0.8) : P.shirt;
    const slSh = shadeHex(sl, 0.8);

    // Forearm tapered from elbow to wrist
    taperLimb(g, ar.el, ar.w, d.lt * 0.48, d.lt * 0.36, sk, skSh, 2.6);
    // Upper sleeve tapered from shoulder past elbow
    const sleeveEnd = [S0[0] + (ar.el[0] - S0[0]) * 0.86, S0[1] + (ar.el[1] - S0[1]) * 0.86];
    taperLimb(g, S0, sleeveEnd, d.lt * 0.62, d.lt * 0.52, sl, slSh, 2.6);

    const hd = V(angDeg);
    const hp = [ar.w[0] + hd[0] * 5, ar.w[1] + hd[1] * 5];
    const handRot = Math.atan2(ar.w[1] - ar.el[1], (ar.w[0] - ar.el[0]) * dir);
    drawHandShape(g, hp[0], hp[1], dir * handRot, (d.lt / 15) * 0.92, sk, dir);
    return hp;
  };

  const drawLeg = (L: { k: number[]; a: number[]; sa: number }, far: boolean) => {
    const c = far ? shadeHex(P.pants, 0.8) : P.pants;
    const cSh = shadeHex(c, 0.78);
    const hipPt = [hip[0], hip[1] + 4];
    const kneePt = [hip[0] + L.k[0], hip[1] + L.k[1]];
    const anklePt = [hip[0] + L.a[0], hip[1] + L.a[1]];

    taperLimb(g, hipPt, kneePt, d.gt * 0.6, d.gt * 0.48, c, cSh, 2.8);
    taperLimb(g, kneePt, anklePt, d.gt * 0.48, d.gt * 0.38, c, cSh, 2.8);

    shoeSide(
      g,
      far ? Object.assign({}, P, { shoes: shadeHex(P.shoes, 0.8) }) : P,
      anklePt,
      clamp(-L.sa * r * 0.45, -0.6, 0.8),
      dir,
    );
  };

  drawArm(aB, true, po.aB[0] + po.aB[1]);
  drawLeg(B, true);
  drawLeg(A, false);

  // Pelvis / Trousers block
  const pelvisPoly = [
    [-10, -tw * 0.9],
    [16, -tw * 0.96],
    [26, -tw * 0.86],
    [26, tw * 0.86 + bl * 0.25],
    [12, tw * 1.02 + bl * 0.35],
    [-10, tw * 0.9],
  ].map((p) => T(p[0], p[1]));

  g.beginPath();
  pelvisPoly.forEach((pt, idx) => (idx === 0 ? g.moveTo(pt[0], pt[1]) : g.lineTo(pt[0], pt[1])));
  g.closePath();
  g.fillStyle = P.pants;
  g.fill();
  g.strokeStyle = OL;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.stroke();

  // Tailored Torso / Jacket silhouette
  const tBackBot = T(16, -tw * 0.96);
  const tBackMid = T(d.tl * 0.55, -tw * 1.02);
  const tShBack = T(d.tl - 2, -tw * 0.72);
  const tNeckTop = T(d.tl + 3, 0);
  const tShFront = T(d.tl - 2, tw * 0.64);
  const tChest = T(d.tl * 0.56, tw * 0.95 + bl * 0.75);
  const tBelly = T(16, tw * 0.92 + bl * 0.55);

  const shirtSh = shadeHex(P.shirt, 0.8);
  const shirtHi = shadeHex(P.shirt, 1.18);

  const drawTorsoPath = () => {
    g.beginPath();
    g.moveTo(tBackBot[0], tBackBot[1]);
    g.quadraticCurveTo(tBackMid[0], tBackMid[1], tShBack[0], tShBack[1]);
    g.quadraticCurveTo(tNeckTop[0], tNeckTop[1], tShFront[0], tShFront[1]);
    g.quadraticCurveTo(tChest[0], tChest[1], tBelly[0], tBelly[1]);
    g.closePath();
  };

  drawTorsoPath();
  g.fillStyle = P.shirt;
  g.fill();

  g.save();
  drawTorsoPath();
  g.clip();
  // Cel shadow down back edge
  g.fillStyle = shirtSh;
  g.beginPath();
  g.moveTo(tBackBot[0], tBackBot[1]);
  g.lineTo(tShBack[0], tShBack[1]);
  const midBack = T(d.tl * 0.55, -tw * 0.25);
  const midBot = T(16, -tw * 0.2);
  g.lineTo(midBack[0], midBack[1]);
  g.lineTo(midBot[0], midBot[1]);
  g.closePath();
  g.fill();

  // Subtle chest fold / highlight
  g.strokeStyle = shirtHi;
  g.lineWidth = 3;
  g.lineCap = 'round';
  const hi1 = T(d.tl * 0.82, tw * 0.42);
  const hi2 = T(d.tl * 0.46, tw * 0.62 + bl * 0.4);
  g.beginPath();
  g.moveTo(hi1[0], hi1[1]);
  g.lineTo(hi2[0], hi2[1]);
  g.stroke();

  // Belt strip at waist
  const bL = T(19, -tw * 1.1);
  const bR = T(19, tw * 1.1 + bl);
  g.strokeStyle = '#1b1d26';
  g.lineWidth = 7.5;
  g.beginPath();
  g.moveTo(bL[0], bL[1]);
  g.lineTo(bR[0], bR[1]);
  g.stroke();
  const buck = T(19, tw * 0.42 + bl * 0.35);
  dot(g, buck[0], buck[1], 3.2, '#cbd5e1', 1.4);
  g.restore();

  drawTorsoPath();
  g.strokeStyle = OL;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.stroke();

  // Crisp Shirt Collar
  const colL = T(d.tl - 6, -9);
  const colM = T(d.tl - 14, 7);
  const colR = T(d.tl - 2, 11);
  g.beginPath();
  g.moveTo(colL[0], colL[1]);
  g.lineTo(colM[0], colM[1]);
  g.lineTo(colR[0], colR[1]);
  g.closePath();
  g.fillStyle = '#f8fafc';
  g.fill();
  g.strokeStyle = OL;
  g.lineWidth = 2.2;
  g.stroke();

  // Sculpted neck + cast chin shadow
  const nkBase = T(d.tl - 4, 2);
  const nkTop = [nkBase[0] + up[0] * 14, nkBase[1] + up[1] * 14];
  taperLimb(g, nkBase, nkTop, 9.5, 8.2, P.skin, shadeHex(P.skin, 0.78), 2.6);

  // Head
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
  const sw = 30 * P.bw;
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
  const bl = Math.max(0, P.belly - 0.9) * 8;
  const S0 = T(d.tl - 12, 0);
  const shO = sw + 3;
  const arm = (a: number, e: number, sg: number) => {
    const sh = T(d.tl - 14, sg * shO);
    const u = [sg * Math.sin(a * r), Math.cos(a * r)];
    const el = [sh[0] + u[0] * d.ua, sh[1] + u[1] * d.ua];
    const f = (a - e) * r;
    const w = [el[0] + sg * Math.sin(f) * d.fa, el[1] + Math.cos(f) * d.fa];
    return { sh, el, w, sg };
  };
  const aA = arm(po.aA[0], po.aA[1], -1);
  const aB = arm(po.aB[0], po.aB[1], 1);

  const drawArm = (ar: { sh: number[]; el: number[]; w: number[] }) => {
    const skSh = shadeHex(P.skin, 0.84);
    const slSh = shadeHex(P.shirt, 0.8);
    taperLimb(g, ar.el, ar.w, d.lt * 0.48, d.lt * 0.36, P.skin, skSh, 2.6);
    const sleeveEnd = [ar.sh[0] + (ar.el[0] - ar.sh[0]) * 0.78, ar.sh[1] + (ar.el[1] - ar.sh[1]) * 0.78];
    taperLimb(g, ar.sh, sleeveEnd, d.lt * 0.6, d.lt * 0.5, P.shirt, slSh, 2.6);
  };

  const drawLeg = (L: { k: number[]; a: number[]; x: number }) => {
    const h0 = [hip[0] + L.x, hip[1] + 4];
    const knee = [h0[0] + L.k[0], h0[1] + L.k[1] - 4];
    const an = [h0[0] + L.a[0], h0[1] + L.a[1] - 4];
    const pantSh = shadeHex(P.pants, 0.78);

    taperLimb(g, h0, knee, d.gt * (0.62 + fs * 0.14), d.gt * 0.48, P.pants, pantSh, 2.8);
    taperLimb(g, knee, an, d.gt * 0.48, d.gt * 0.38, P.pants, pantSh, 2.8);

    // Front shoe with crisp white sole & toe dome
    g.save();
    g.translate(an[0], an[1] + 2);
    g.beginPath();
    g.moveTo(-13, -3);
    g.quadraticCurveTo(0, -8, 13, -3);
    g.quadraticCurveTo(16, 4, 13, 9);
    g.lineTo(-13, 9);
    g.quadraticCurveTo(-16, 4, -13, -3);
    g.closePath();
    g.fillStyle = P.shoes;
    g.fill();
    g.strokeStyle = OL;
    g.lineWidth = 2.6;
    g.stroke();

    rr(g, -14, 6.5, 28, 5, 2.5);
    g.fillStyle = '#f8fafc';
    g.fill();
    g.lineWidth = 2.2;
    g.stroke();

    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.beginPath();
    g.ellipse(0, 1.5, 6.5, 2.5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

  drawLeg(A);
  drawLeg(B);

  // Pelvis / Trousers block
  const pelPts = [
    [-6, -sw * 0.94],
    [22, -sw * 0.96],
    [26, 0],
    [22, sw * 0.96],
    [-6, sw * 0.94],
  ].map((p) => T(p[0], p[1]));
  g.beginPath();
  pelPts.forEach((pt, idx) => (idx === 0 ? g.moveTo(pt[0], pt[1]) : g.lineTo(pt[0], pt[1])));
  g.closePath();
  g.fillStyle = P.pants;
  g.fill();
  g.strokeStyle = OL;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.stroke();

  drawArm(aA);
  drawArm(aB);

  // Tailored Front Torso
  const shirtSh = shadeHex(P.shirt, 0.8);
  const shirtHi = shadeHex(P.shirt, 1.18);
  const pBL = T(18, -sw * 0.96);
  const pML = T(d.tl * 0.54, -sw * 1.0 - bl * 0.6);
  const pSL = T(d.tl - 2, -sw * 0.98);
  const pST = T(d.tl + 4, 0);
  const pSR = T(d.tl - 2, sw * 0.98);
  const pMR = T(d.tl * 0.54, sw * 1.0 + bl * 0.6);
  const pBR = T(18, sw * 0.96);

  const torsoPath = () => {
    g.beginPath();
    g.moveTo(pBL[0], pBL[1]);
    g.quadraticCurveTo(pML[0], pML[1], pSL[0], pSL[1]);
    g.quadraticCurveTo(pST[0], pST[1], pSR[0], pSR[1]);
    g.quadraticCurveTo(pMR[0], pMR[1], pBR[0], pBR[1]);
    g.closePath();
  };

  torsoPath();
  g.fillStyle = P.shirt;
  g.fill();

  g.save();
  torsoPath();
  g.clip();
  // Left cel shadow + subtle chest highlight
  g.fillStyle = shirtSh;
  g.beginPath();
  g.moveTo(pBL[0], pBL[1]);
  g.lineTo(pSL[0], pSL[1]);
  const midT = T(d.tl, -sw * 0.42);
  const midB = T(16, -sw * 0.42);
  g.lineTo(midT[0], midT[1]);
  g.lineTo(midB[0], midB[1]);
  g.closePath();
  g.fill();

  g.strokeStyle = shirtHi;
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  const ch1 = T(d.tl * 0.72, sw * 0.25);
  const ch2 = T(d.tl * 0.72, sw * 0.6);
  g.beginPath();
  g.moveTo(ch1[0], ch1[1]);
  g.lineTo(ch2[0], ch2[1]);
  g.stroke();

  // Waist belt & buckle
  const bL = T(20, -sw * 1.1);
  const bR = T(20, sw * 1.1);
  g.strokeStyle = '#1b1d26';
  g.lineWidth = 7.5;
  g.beginPath();
  g.moveTo(bL[0], bL[1]);
  g.lineTo(bR[0], bR[1]);
  g.stroke();
  const buck = T(20, 0);
  rr(g, buck[0] - 5, buck[1] - 4, 10, 8, 2);
  g.fillStyle = '#cbd5e1';
  g.fill();
  g.restore();

  torsoPath();
  g.strokeStyle = OL;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.stroke();

  // Front V-collar
  const s1 = T(d.tl - 1, -13);
  const s2 = T(d.tl - 15, 0);
  const s3 = T(d.tl - 1, 13);
  g.beginPath();
  g.moveTo(s1[0], s1[1]);
  g.lineTo(s2[0], s2[1]);
  g.lineTo(s3[0], s3[1]);
  g.closePath();
  g.fillStyle = '#f8fafc';
  g.fill();
  g.strokeStyle = OL;
  g.lineWidth = 2.4;
  g.stroke();

  // Neck with chin shadow
  const hsz = P.hs;
  const ha = (po.t + po.hd) * r;
  const hv = [Math.sin(ha), -Math.cos(ha)];
  const C = [S0[0] + hv[0] * (14 + 38 * hsz), S0[1] + hv[1] * (14 + 38 * hsz)];
  taperLimb(g, T(d.tl - 6, 0), [S0[0] + hv[0] * 14, S0[1] + hv[1] * 14], 10, 8.8, P.skin, shadeHex(P.skin, 0.76), 2.6);

  g.save();
  g.translate(C[0], C[1]);
  g.rotate(ha);
  g.scale(hsz, hsz);
  headFront(g, P, po);
  g.restore();

  const drawHand = (ar: { el: number[]; w: number[]; sg: number }) => {
    const ang = Math.atan2(ar.w[1] - ar.el[1], ar.w[0] - ar.el[0]);
    drawHandShape(g, ar.w[0], ar.w[1], ang, (d.lt / 15) * 0.92, P.skin, 1);
  };
  if (po.prop === 'bookopen') {
    const m = [(aA.w[0] + aB.w[0]) / 2, (aA.w[1] + aB.w[1]) / 2];
    bookOpenBack(g, m[0], m[1] - 14, po.pg);
    drawHandShape(g, aA.w[0] + 6, aA.w[1] - 6, -0.3, 0.9, P.skin, 1);
    drawHandShape(g, aB.w[0] - 6, aB.w[1] - 6, Math.PI + 0.3, 0.9, P.skin, 1);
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

let _infoCanvas: HTMLCanvasElement | null = null;
let _charScratchCanvas: HTMLCanvasElement | null = null;

export interface RenderedChar {
  bmp: HTMLCanvasElement & { _shared?: boolean };
  w: number;
  h: number;
  ax: number;
  ay: number;
  info: CharInfo;
}

function charRenderKey(P: CharacterLook, po: CharacterPose, sc: number): string {
  return [
    sc.toFixed(3),
    P.skin,
    P.hair,
    P.shirt,
    P.pants,
    P.shoes,
    P.frame,
    P.h,
    P.bw,
    P.belly,
    P.hs,
    P.al,
    P.at,
    P.ll,
    P.lt,
    P.chin,
    P.nose,
    P.glasses,
    P.hairstyle,
    po.view,
    po.dir,
    po.t.toFixed(2),
    po.hd.toFixed(2),
    po.aA[0].toFixed(1),
    po.aA[1].toFixed(1),
    po.aB[0].toFixed(1),
    po.aB[1].toFixed(1),
    po.lA[0].toFixed(1),
    po.lA[1].toFixed(1),
    po.lB[0].toFixed(1),
    po.lB[1].toFixed(1),
    po.eyes,
    po.mouth,
    po.brow.toFixed(2),
    po.lx.toFixed(2),
    po.ly.toFixed(2),
    po.fs.toFixed(2),
    po.air.toFixed(1),
    po.tv.toFixed(2),
    po.prop,
    po.pg,
  ].join('|');
}

export function charInfo(P: Partial<CharacterLook>, po: Partial<CharacterPose>): CharInfo {
  if (!_infoCanvas) {
    _infoCanvas = document.createElement('canvas');
    _infoCanvas.width = 4;
    _infoCanvas.height = 4;
  }
  const g = _infoCanvas.getContext('2d')!;
  g.clearRect(0, 0, 4, 4);
  drawChar(g, P, po, 0, 0, 1);
  return INFO;
}

export function renderChar(
  P: Partial<CharacterLook>,
  po: Partial<CharacterPose>,
  sc: number,
  shareCache?: Map<string, RenderedChar>,
): RenderedChar {
  const fullPose = Object.assign({}, POSE0, po);
  const fullLook = Object.assign(cloneLook(), P);
  const key = shareCache ? charRenderKey(fullLook, fullPose, sc) : '';
  if (shareCache) {
    const hit = shareCache.get(key);
    if (hit) return hit;
  }

  const w = Math.ceil(560 * sc);
  const h = Math.ceil(470 * sc);
  const ox = w / 2;
  const oy = Math.ceil(410 * sc);
  if (!_charScratchCanvas) _charScratchCanvas = document.createElement('canvas');
  const c = _charScratchCanvas;
  if (c.width < w || c.height < h) {
    c.width = Math.max(c.width, w);
    c.height = Math.max(c.height, h);
  }
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, w, h);
  const inf = drawChar(g, fullLook, fullPose, ox, oy, sc);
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
  const o = document.createElement('canvas') as HTMLCanvasElement & { _shared?: boolean };
  if (x1 < 0) {
    o.width = 2;
    o.height = 2;
    const emptyRes: RenderedChar = { bmp: o, w: 2, h: 2, ax: 1, ay: 1, info: inf };
    return emptyRes;
  }
  x0 = Math.max(0, x0 - 2);
  y0 = Math.max(0, y0 - 2);
  x1 = Math.min(w - 1, x1 + 2);
  y1 = Math.min(h - 1, y1 + 2);
  o.width = x1 - x0 + 1;
  o.height = y1 - y0 + 1;
  o.getContext('2d')!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  const res: RenderedChar = {
    bmp: o,
    w: o.width,
    h: o.height,
    ax: ox - x0,
    ay: oy - y0,
    info: {
      head: [...inf.head],
      wA: [...inf.wA],
      wB: [...inf.wB],
      hip: [...inf.hip],
      sho: [...inf.sho],
    },
  };
  if (shareCache) {
    o._shared = true;
    if (shareCache.size >= 64) {
      const oldestKey = shareCache.keys().next().value;
      if (oldestKey !== undefined) shareCache.delete(oldestKey);
    }
    shareCache.set(key, res);
  }
  return res;
}

export function releaseCharScratch(): void {
  if (_charScratchCanvas) {
    _charScratchCanvas.width = 0;
    _charScratchCanvas.height = 0;
    _charScratchCanvas = null;
  }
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

const _propCache = new Map<string, HTMLCanvasElement & { _shared?: boolean }>();

export function propCanvas(kind: string, o: { on?: boolean; pg?: number } = {}): HTMLCanvasElement & { _shared?: boolean } {
  const key = `${kind}|${o.on ? 1 : 0}|${o.pg ?? 0}`;
  const hit = _propCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas') as HTMLCanvasElement & { _shared?: boolean };
  c.width = c.height = 150;
  c._shared = true;
  const g = c.getContext('2d')!;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.translate(75, 75);
  const note = (x: number, y: number, col: string) => {
    g.fillStyle = col;
    g.strokeStyle = OL;
    g.lineWidth = 2.8;
    g.beginPath();
    g.ellipse(x, y, 10, 7.5, -0.4, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(x + 8, y - 2);
    g.lineTo(x + 9, y - 40);
    g.quadraticCurveTo(x + 26, y - 34, x + 24, y - 18);
    g.lineWidth = 4.6;
    g.strokeStyle = OL;
    g.stroke();
    g.lineWidth = 2.4;
    g.strokeStyle = col;
    g.stroke();
  };
  if (kind === 'notes') {
    note(-28, 22, '#ffd54a');
    note(14, 0, '#ff8fb1');
    note(34, 40, '#8ee0ff');
  } else if (kind === 'waves') {
    g.strokeStyle = '#ffd54a';
    g.lineWidth = 5;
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
    g.fillStyle = '#f1f5f9';
    g.strokeStyle = OL;
    g.lineWidth = 3.2;
    rr(g, -26, -14, 44, 48, 6);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(20, 10, 14, -1.5, 1.5);
    g.stroke();
    g.strokeStyle = '#cbd5e1';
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
    g.fillStyle = '#ef4444';
    g.strokeStyle = OL;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(-10, -50);
    g.lineTo(10, -50);
    g.lineTo(5, 10);
    g.lineTo(-5, 10);
    g.closePath();
    g.fill();
    g.stroke();
    dot(g, 0, 30, 9, '#ef4444', 3.4);
  } else if (kind === 'question') {
    g.fillStyle = '#fbbf24';
    g.strokeStyle = OL;
    g.lineWidth = 3.6;
    g.font = '900 96px sans-serif';
    g.textAlign = 'center';
    g.strokeText('?', 0, 34);
    g.fillText('?', 0, 34);
  } else if (kind === 'heart') {
    g.fillStyle = '#f43f5e';
    g.strokeStyle = OL;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(0, 36);
    g.bezierCurveTo(-60, -6, -30, -52, 0, -18);
    g.bezierCurveTo(30, -52, 60, -6, 0, 36);
    g.fill();
    g.stroke();
  } else if (kind === 'sweat') {
    g.fillStyle = '#38bdf8';
    g.strokeStyle = OL;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(0, -40);
    g.bezierCurveTo(30, 0, 26, 34, 0, 34);
    g.bezierCurveTo(-26, 34, -30, 0, 0, -40);
    g.fill();
    g.stroke();
  } else if (kind === 'bubble') {
    g.fillStyle = '#fff';
    g.strokeStyle = OL;
    g.lineWidth = 3.4;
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
    g.lineWidth = 3.4;
    rr(g, -56, -30, 112, 66, 8);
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
    dot(g, 30, 0, 17, o.on ? '#ffd54a' : '#5a4a3a', 3);
    g.beginPath();
    g.moveTo(30, -30);
    g.lineTo(60, -62);
    g.lineWidth = 3;
    g.stroke();
  }
  if (_propCache.size >= 32) {
    const firstKey = _propCache.keys().next().value;
    if (firstKey !== undefined) _propCache.delete(firstKey);
  }
  _propCache.set(key, c);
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
    const rrPose = Object.assign({}, RR, faceState(), { eyes: 'look', lx: 1 });
    tween(b, rrPose, 0.35);
    const press = Object.assign({}, rrPose, { aA: [sA + 4, 22] as [number, number] });
    emit(press);
    emit(press);
    emit(press);
    S.radio = state === 'off' ? false : state === 'on' ? true : !S.radio;
    emit(rrPose);
    emit(rrPose);
    tween(rrPose, basePose(), 0.3);
  }

  function pickbook() {
    ensureVis();
    if (S.post === 'sitbook' || S.post === 'read') return;
    if (S.post === 'stand') sit();
    const a = basePose();
    tween(a, Object.assign({}, RS, faceState(), { eyes: 'look', lx: 1, ly: -0.6 }), 0.8);
    S.book = 'hand';
    const gPose = Object.assign({}, RS, { prop: 'book' });
    emit(gPose);
    emit(gPose);
    emit(gPose);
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
