import type { CharacterLook, CharacterPose } from '../types/studio';
import { clamp, shadeHex } from '../utils/color';

const r = Math.PI / 180;
const OL = '#20242e';

/**
 * Character Studio renderer (v2).
 *
 * The previous characters were built around a ~3.4-head-tall chibi figure:
 * an oversized head, huge oval eyes, tube limbs and a block torso. This
 * renderer uses a stylized adult proportion system (~5 heads tall), tapered
 * limbs with real joints, shaped clothing, layered hair and smaller,
 * placed facial features. The public API (drawChar / renderChar / poses /
 * walk cycle / script compiler) is unchanged so templates, AI commands and
 * saved characters keep working; legacy hairstyle names are normalized.
 */

export const CHAR_DEF: CharacterLook = {
  skin: '#e8b48c',
  hair: '#3b2a20',
  shirt: '#2563eb',
  pants: '#2e3a4e',
  shoes: '#f8fafc',
  frame: '#1f2430',
  accent: '#f59e0b',
  eyeColor: '#3b2f2f',
  outfit: 'tee',
  accessory: 'none',
  facialHair: 'none',
  h: 1,
  bw: 1,
  belly: 0.92,
  hs: 0.94,
  al: 1,
  at: 1,
  ll: 1,
  lt: 1,
  chin: 0.92,
  nose: 0.95,
  glasses: 0,
  hairstyle: 'sweep',
};

export const CHAR_PRESETS: { name: string; look: Partial<CharacterLook> }[] = [
  { name: 'Alex', look: { ...CHAR_DEF } },
  {
    name: 'Maya',
    look: {
      skin: '#c98a5e', hair: '#211a24', shirt: '#e8472f', pants: '#26324a', shoes: '#ffffff',
      accent: '#fde68a', eyeColor: '#2b2118', outfit: 'hoodie', hairstyle: 'bob',
      bw: 0.94, belly: 0.86, hs: 0.96, at: 0.92, lt: 0.95, chin: 0.84, nose: 0.88, glasses: 0,
    },
  },
  {
    name: 'Leo',
    look: {
      skin: '#7c4a2d', hair: '#17141c', shirt: '#0f766e', pants: '#334155', shoes: '#f59e0b',
      accent: '#ffffff', eyeColor: '#241a12', outfit: 'jacket', hairstyle: 'crop',
      bw: 1.1, belly: 0.94, hs: 0.95, at: 1.08, lt: 1.06, chin: 1, nose: 1, glasses: 1, frame: '#111827',
    },
  },
  {
    name: 'Sam',
    look: {
      skin: '#f2c9a4', hair: '#b45309', shirt: '#7c3aed', pants: '#1e293b', shoes: '#111827',
      accent: '#facc15', eyeColor: '#38618c', outfit: 'sweater', hairstyle: 'curly',
      bw: 0.98, belly: 0.9, hs: 0.99, at: 0.96, lt: 0.98, chin: 0.88, nose: 0.92, glasses: 0,
    },
  },
  {
    name: 'Nia',
    look: {
      skin: '#5f3a26', hair: '#120f16', shirt: '#f59e0b', pants: '#7c2d12', shoes: '#ffffff',
      accent: '#0f766e', eyeColor: '#1f150e', outfit: 'tee', hairstyle: 'bun', accessory: 'scarf',
      bw: 0.96, belly: 0.88, hs: 0.96, at: 0.94, lt: 1, chin: 0.86, nose: 0.94, glasses: 0,
    },
  },
  {
    name: 'Kenji',
    look: {
      skin: '#eec39b', hair: '#1c1c22', shirt: '#f8fafc', pants: '#475569', shoes: '#dc2626',
      accent: '#2563eb', eyeColor: '#2a211c', outfit: 'jacket', hairstyle: 'sweep',
      bw: 0.95, belly: 0.86, hs: 0.97, at: 0.94, lt: 0.96, chin: 0.9, nose: 0.9, glasses: 1, frame: '#334155',
    },
  },
  {
    name: 'Rosa',
    look: {
      skin: '#d99a6c', hair: '#4a1f16', shirt: '#db2777', pants: '#312e81', shoes: '#f8fafc',
      accent: '#fde68a', eyeColor: '#3a2415', outfit: 'sweater', hairstyle: 'long',
      bw: 0.97, belly: 0.9, hs: 0.98, at: 0.93, lt: 0.97, chin: 0.85, nose: 0.9, glasses: 0,
    },
  },
  {
    name: 'Omar',
    look: {
      skin: '#a96b42', hair: '#241a14', shirt: '#334155', pants: '#111827', shoes: '#e2e8f0',
      accent: '#38bdf8', eyeColor: '#2b1d12', outfit: 'hoodie', hairstyle: 'buzz', facialHair: 'beard',
      bw: 1.08, belly: 0.98, hs: 0.95, at: 1.06, lt: 1.04, chin: 1.02, nose: 1, glasses: 0,
    },
  },
];

export const CHAR_HAIRSTYLES = [
  { id: 'sweep', label: 'Sweep' },
  { id: 'crop', label: 'Crop' },
  { id: 'bob', label: 'Bob' },
  { id: 'long', label: 'Long' },
  { id: 'bun', label: 'Bun' },
  { id: 'curly', label: 'Curly' },
  { id: 'buzz', label: 'Buzz' },
  { id: 'none', label: 'Bald' },
] as const;

export const CHAR_OUTFITS = [
  { id: 'tee', label: 'Tee' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'jacket', label: 'Jacket' },
  { id: 'sweater', label: 'Sweater' },
] as const;

export const CHAR_ACCESSORIES = [
  { id: 'none', label: 'None' },
  { id: 'cap', label: 'Cap' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'scarf', label: 'Scarf' },
] as const;

export const CHAR_SKIN_TONES = [
  '#f6d7b8', '#eec39b', '#e8b48c', '#d99a6c', '#c98a5e',
  '#a96b42', '#7c4a2d', '#5f3a26', '#42291b',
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

const HEX_RE = /^#[0-9a-f]{6}$/i;
const safeColor = (value: unknown, fallback: string) =>
  typeof value === 'string' && HEX_RE.test(value) ? value : fallback;

export function normalizeCharacterLook(input?: Partial<CharacterLook> | null): CharacterLook {
  const look: CharacterLook = { ...CHAR_DEF, ...(input || {}) };
  look.skin = safeColor(look.skin, CHAR_DEF.skin);
  look.hair = safeColor(look.hair, CHAR_DEF.hair);
  look.shirt = safeColor(look.shirt, CHAR_DEF.shirt);
  look.pants = safeColor(look.pants, CHAR_DEF.pants);
  look.shoes = safeColor(look.shoes, CHAR_DEF.shoes);
  look.frame = safeColor(look.frame, CHAR_DEF.frame);
  look.accent = safeColor(look.accent, CHAR_DEF.accent!);
  look.eyeColor = safeColor(look.eyeColor, CHAR_DEF.eyeColor!);
  if (look.hairstyle === 'tuft') look.hairstyle = 'sweep';
  if (look.hairstyle === 'short') look.hairstyle = 'crop';
  if (!CHAR_HAIRSTYLES.some((h) => h.id === look.hairstyle)) look.hairstyle = 'sweep';
  if (!CHAR_OUTFITS.some((o) => o.id === look.outfit)) look.outfit = 'tee';
  if (!CHAR_ACCESSORIES.some((a) => a.id === look.accessory)) look.accessory = 'none';
  if (!['none', 'beard', 'mustache', 'goatee'].includes(look.facialHair || '')) look.facialHair = 'none';
  look.h = clamp(Number(look.h) || 1, 0.82, 1.18);
  look.bw = clamp(Number(look.bw) || 1, 0.78, 1.3);
  look.belly = clamp(Number(look.belly) || 0.92, 0.72, 1.35);
  look.hs = clamp(Number(look.hs) || 0.97, 0.8, 1.18);
  look.al = clamp(Number(look.al) || 1, 0.82, 1.18);
  look.at = clamp(Number(look.at) || 1, 0.75, 1.3);
  look.ll = clamp(Number(look.ll) || 1, 0.82, 1.18);
  look.lt = clamp(Number(look.lt) || 1, 0.75, 1.3);
  look.chin = clamp(Number(look.chin) || 0.92, 0.7, 1.2);
  look.nose = clamp(Number(look.nose) || 0.95, 0.7, 1.25);
  look.glasses = look.glasses ? 1 : 0;
  return look;
}

export const cloneLook = (): CharacterLook => ({ ...CHAR_DEF });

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

function fillStroke(g: CanvasRenderingContext2D, fill: string, lw = 2.4) {
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = OL;
  g.lineWidth = lw;
  g.lineJoin = 'round';
  g.stroke();
}

/** Tapered limb segment with a soft cel shadow, not a plain tube. */
function taperLimb(
  g: CanvasRenderingContext2D,
  p1: number[],
  p2: number[],
  r1: number,
  r2: number,
  fill: string,
  shadowCol: string,
  lw = 2.4,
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
  g.save();
  path();
  g.clip();
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  g.strokeStyle = shadowCol;
  g.lineWidth = Math.max(r1, r2) * 0.62;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(p1[0] - nx * r1 * 0.86, p1[1] - ny * r1 * 0.86);
  g.lineTo(p2[0] - nx * r2 * 0.86, p2[1] - ny * r2 * 0.86);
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
) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(dir * scale, scale);
  // Palm flowing into four fingers; thumb sits on the near side.
  g.beginPath();
  g.moveTo(-5, -4);
  g.quadraticCurveTo(1, -6, 5, -5);
  g.quadraticCurveTo(10, -4, 10, -1);
  g.quadraticCurveTo(11, 2, 8, 3);
  g.quadraticCurveTo(10, 6, 6, 7);
  g.quadraticCurveTo(3, 9, -1, 8);
  g.quadraticCurveTo(-6, 7, -6, 1);
  g.closePath();
  fillStroke(g, skin, 2.1 / Math.max(0.5, scale));
  g.strokeStyle = shadeHex(skin, 0.78);
  g.lineWidth = 1.25 / Math.max(0.5, scale);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(5, -4.5); g.lineTo(6, 0);
  g.moveTo(2, -5); g.lineTo(2.5, 0.5);
  g.moveTo(6, 3); g.lineTo(2, 4.5);
  g.stroke();
  g.beginPath();
  g.ellipse(1, -6, 4.6, 2.2, -0.5, 0, Math.PI * 2);
  fillStroke(g, skin, 2 / Math.max(0.5, scale));
  g.restore();
}

export const CHARACTER_DIMS = {
  thigh: 69,
  shin: 67,
  torso: 100,
  upperArm: 56,
  forearm: 52,
  armThickness: 14.5,
  legThickness: 21,
};

const dims = (P: CharacterLook) => ({
  th: CHARACTER_DIMS.thigh * P.ll,
  sh: CHARACTER_DIMS.shin * P.ll,
  tl: CHARACTER_DIMS.torso * P.h,
  ua: CHARACTER_DIMS.upperArm * P.al,
  fa: CHARACTER_DIMS.forearm * P.al,
  lt: CHARACTER_DIMS.armThickness * P.at,
  gt: CHARACTER_DIMS.legThickness * P.lt,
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
  if (kind === 'blink' || kind === 'closed') {
    g.strokeStyle = OL;
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - rx * 0.9, cy);
    g.quadraticCurveTo(cx, cy + ry * 0.5, cx + rx * 0.9, cy);
    g.stroke();
    return;
  }
  if (kind === 'happy') {
    g.strokeStyle = OL;
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, cy + ry * 0.45, rx * 0.78, Math.PI * 1.12, Math.PI * 1.88);
    g.stroke();
    return;
  }
  const lookX = clamp(po.lx + dirBias * 0.25, -1, 1) * rx * 0.32;
  const lookY = clamp(po.ly + (kind === 'down' ? 0.55 : 0), -1, 1) * ry * 0.3;
  // Almond eye shape.
  const almond = () => {
    g.beginPath();
    g.moveTo(cx - rx, cy + ry * 0.08);
    g.quadraticCurveTo(cx - rx * 0.25, cy - ry, cx + rx * 0.55, cy - ry * 0.82);
    g.quadraticCurveTo(cx + rx, cy - ry * 0.35, cx + rx, cy + ry * 0.08);
    g.quadraticCurveTo(cx + rx * 0.3, cy + ry * 0.78, cx - rx * 0.45, cy + ry * 0.68);
    g.quadraticCurveTo(cx - rx * 0.9, cy + ry * 0.45, cx - rx, cy + ry * 0.08);
    g.closePath();
  };
  g.save();
  almond();
  g.fillStyle = '#ffffff';
  g.fill();
  g.clip();
  const irisR = Math.min(rx, ry) * (kind === 'surprised' ? 0.52 : 0.72);
  dot(g, cx + lookX, cy + lookY, irisR, P.eyeColor || '#3b2f2f');
  dot(g, cx + lookX, cy + lookY, irisR * 0.48, '#14161d');
  dot(g, cx + lookX - irisR * 0.32, cy + lookY - irisR * 0.36, Math.max(1.1, irisR * 0.24), '#ffffff');
  if (kind === 'half' || kind === 'down') {
    const lidY = cy - ry * (kind === 'half' ? 0.05 : 0.28);
    g.fillStyle = P.skin;
    g.fillRect(cx - rx - 1, cy - ry - 1, rx * 2 + 2, lidY - cy + ry + 1);
    g.strokeStyle = OL;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - rx, lidY);
    g.quadraticCurveTo(cx, lidY + ry * 0.22, cx + rx, lidY);
    g.stroke();
  }
  g.restore();
  almond();
  g.strokeStyle = OL;
  g.lineWidth = 1.7;
  g.stroke();
  // Upper lash line, heavier than the lower rim.
  g.lineCap = 'round';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(cx - rx, cy + ry * 0.08);
  g.quadraticCurveTo(cx - rx * 0.25, cy - ry, cx + rx * 0.55, cy - ry * 0.82);
  g.quadraticCurveTo(cx + rx, cy - ry * 0.35, cx + rx, cy + ry * 0.08);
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
  eyeOpen(g, cx, cy, rad * 0.92, rad * (kind === 'surprised' ? 0.92 : 0.78), po, P, kind, dirBias);
  if (P.glasses) {
    const gw = rad * 1.22;
    const gh = rad * 1.02;
    g.save();
    rr(g, cx - gw, cy - gh, gw * 2, gh * 2, rad * 0.42);
    g.fillStyle = 'rgba(219,234,254,0.13)';
    g.fill();
    g.clip();
    g.fillStyle = 'rgba(255,255,255,0.24)';
    g.beginPath();
    g.moveTo(cx - gw * 0.55, cy - gh - 2);
    g.lineTo(cx - gw * 0.05, cy - gh - 2);
    g.lineTo(cx - gw * 0.8, cy + gh + 2);
    g.lineTo(cx - gw * 1.05, cy + gh + 2);
    g.closePath();
    g.fill();
    g.restore();
    rr(g, cx - gw, cy - gh, gw * 2, gh * 2, rad * 0.42);
    g.strokeStyle = P.frame;
    g.lineWidth = 2.3;
    g.stroke();
  }
}

function charMouth(g: CanvasRenderingContext2D, kind: string, x0: number, x1: number, y: number, lipShadow: string) {
  const mx = (x0 + x1) / 2;
  const w = Math.abs(x1 - x0);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = OL;
  g.lineWidth = 2.1;
  const open = (rx: number, ry: number, teeth: boolean) => {
    g.save();
    g.beginPath();
    g.ellipse(mx, y + ry * 0.4, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = '#4c1620';
    g.fill();
    g.clip();
    if (teeth) {
      g.fillStyle = '#ffffff';
      rr(g, mx - rx * 0.82, y - ry * 0.55, rx * 1.64, ry * 0.82, 2.5);
      g.fill();
    }
    g.fillStyle = '#d95d6c';
    g.beginPath();
    g.ellipse(mx, y + ry * 1.08, rx * 0.62, ry * 0.45, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.restore();
    g.beginPath();
    g.ellipse(mx, y + ry * 0.4, rx, ry, 0, 0, Math.PI * 2);
    g.strokeStyle = OL;
    g.lineWidth = 2;
    g.stroke();
  };
  if (kind === 'closed') {
    g.beginPath(); g.moveTo(x0, y + 1); g.quadraticCurveTo(mx, y + 2.2, x1, y); g.stroke();
  } else if (kind === 'smile') {
    g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(mx, y + w * 0.34, x1, y - 1); g.stroke();
    g.strokeStyle = lipShadow; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(mx - w * 0.14, y + w * 0.24); g.lineTo(mx + w * 0.14, y + w * 0.24); g.stroke();
  } else if (kind === 'grin') {
    g.beginPath();
    g.moveTo(x0, y - 1);
    g.quadraticCurveTo(mx, y + w * 0.68, x1, y - 2);
    g.quadraticCurveTo(mx, y + 1.5, x0, y - 1);
    g.closePath();
    fillStroke(g, '#ffffff', 2);
    g.strokeStyle = 'rgba(100,116,139,0.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0 + 1, y + 3.5); g.lineTo(x1 - 1, y + 3.5); g.stroke();
  } else if (kind === 'open') open(w * 0.34, w * 0.27, true);
  else if (kind === 'talk') open(w * 0.28, w * 0.15, false);
  else if (kind === 'o') {
    g.beginPath(); g.ellipse(mx, y + w * 0.13, w * 0.15, w * 0.2, 0, 0, Math.PI * 2);
    fillStroke(g, '#4c1620', 2);
  } else if (kind === 'frown') {
    g.beginPath(); g.moveTo(x0, y + w * 0.16); g.quadraticCurveTo(mx, y - w * 0.15, x1, y + w * 0.16); g.stroke();
  } else if (kind === 'smirk') {
    g.beginPath(); g.moveTo(x0, y + 2); g.quadraticCurveTo(mx + 1.5, y + 3, x1, y - w * 0.15); g.stroke();
  } else {
    g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(mx, y + w * 0.3, x1, y - 1); g.stroke();
  }
}

function hairBack(g: CanvasRenderingContext2D, P: CharacterLook, view: 'front' | 'side') {
  if (P.hairstyle !== 'long' && P.hairstyle !== 'bob') return;
  const sh = shadeHex(P.hair, 0.74);
  g.save();
  g.lineJoin = 'round';
  if (view === 'front') {
    const bottom = P.hairstyle === 'long' ? 62 : 34;
    g.beginPath();
    g.moveTo(-31, -16);
    g.quadraticCurveTo(-34, 18, -29, bottom);
    g.quadraticCurveTo(-16, bottom - 7, -13, 22);
    g.lineTo(13, 22);
    g.quadraticCurveTo(16, bottom - 7, 29, bottom);
    g.quadraticCurveTo(34, 18, 31, -16);
    g.quadraticCurveTo(0, -38, -31, -16);
    g.closePath();
  } else {
    const bottom = P.hairstyle === 'long' ? 64 : 36;
    g.beginPath();
    g.moveTo(-27, -18);
    g.quadraticCurveTo(-34, 16, -28, bottom);
    g.quadraticCurveTo(-14, bottom - 6, -12, 20);
    g.quadraticCurveTo(-16, -8, -8, -26);
    g.quadraticCurveTo(-20, -30, -27, -18);
    g.closePath();
  }
  fillStroke(g, P.hair, 2.4);
  g.save();
  g.clip();
  g.fillStyle = sh;
  g.fillRect(-36, -34, 13, 110);
  g.restore();
  g.restore();
}

function hairTop(g: CanvasRenderingContext2D, P: CharacterLook, view: 'front' | 'side') {
  if (P.hairstyle === 'none') return;
  const hi = shadeHex(P.hair, 1.34);
  const sh = shadeHex(P.hair, 0.72);
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const front = view === 'front';
  const style = P.hairstyle;

  if (style === 'buzz') {
    g.beginPath();
    if (front) {
      g.moveTo(-29, -8);
      g.quadraticCurveTo(-28, -32, 0, -35);
      g.quadraticCurveTo(28, -32, 29, -8);
      g.quadraticCurveTo(14, -20, 0, -20);
      g.quadraticCurveTo(-16, -20, -29, -8);
    } else {
      g.moveTo(-25, -6);
      g.quadraticCurveTo(-24, -30, 2, -34);
      g.quadraticCurveTo(24, -31, 27, -14);
      g.quadraticCurveTo(10, -22, -6, -20);
      g.quadraticCurveTo(-19, -18, -25, -6);
    }
    g.closePath();
    fillStroke(g, P.hair, 2.1);
    g.restore();
    return;
  }

  if (style === 'curly') {
    const curls: [number, number, number][] = front
      ? [[-24, -18, 11], [-15, -28, 12], [-3, -33, 13], [10, -32, 12], [21, -26, 11], [27, -15, 9], [-29, -8, 8]]
      : [[-21, -16, 10], [-12, -27, 12], [1, -32, 13], [14, -29, 11], [24, -20, 9], [-26, -6, 8]];
    for (const [x, y, rad] of curls) dot(g, x, y, rad, P.hair, 2.1);
    g.strokeStyle = hi;
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(front ? -4 : 0, -31, 9, Math.PI * 1.05, Math.PI * 1.65);
    g.stroke();
    g.restore();
    return;
  }

  if (style === 'bun') {
    dot(g, front ? 0 : -17, front ? -39 : -34, 10.5, P.hair, 2.3);
    g.strokeStyle = hi;
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(front ? 0 : -17, front ? -39 : -34, 6, Math.PI * 1.05, Math.PI * 1.6);
    g.stroke();
  }

  g.beginPath();
  if (front) {
    if (style === 'bob' || style === 'long' || style === 'bun') {
      g.moveTo(-30, 2);
      g.quadraticCurveTo(-32, -28, -12, -36);
      g.quadraticCurveTo(8, -40, 24, -31);
      g.quadraticCurveTo(32, -22, 30, 2);
      g.quadraticCurveTo(24, -14, 12, -19);
      g.quadraticCurveTo(-4, -24, -18, -17);
      g.quadraticCurveTo(-27, -12, -30, 2);
    } else if (style === 'crop') {
      g.moveTo(-29, -4);
      g.quadraticCurveTo(-30, -30, -8, -36);
      g.quadraticCurveTo(16, -38, 28, -24);
      g.quadraticCurveTo(30, -16, 27, -10);
      g.quadraticCurveTo(12, -20, -4, -19);
      g.quadraticCurveTo(-20, -18, -29, -4);
    } else {
      // Sweep: volume on top, diagonal fringe, tapered sides.
      g.moveTo(-29, -2);
      g.quadraticCurveTo(-31, -30, -10, -38);
      g.quadraticCurveTo(14, -43, 27, -29);
      g.quadraticCurveTo(31, -20, 28, -12);
      g.quadraticCurveTo(16, -22, 2, -20);
      g.quadraticCurveTo(-14, -25, -22, -14);
      g.quadraticCurveTo(-27, -8, -29, -2);
    }
  } else if (style === 'bob' || style === 'long' || style === 'bun') {
    g.moveTo(-26, 4);
    g.quadraticCurveTo(-29, -26, -8, -35);
    g.quadraticCurveTo(14, -38, 26, -25);
    g.quadraticCurveTo(20, -17, 6, -20);
    g.quadraticCurveTo(-9, -22, -15, -10);
    g.lineTo(-16, 4);
    g.lineTo(-22, 4);
    g.quadraticCurveTo(-23, -2, -26, 4);
  } else if (style === 'crop') {
    g.moveTo(-25, 0);
    g.quadraticCurveTo(-27, -27, -6, -34);
    g.quadraticCurveTo(15, -36, 26, -23);
    g.quadraticCurveTo(16, -18, 2, -20);
    g.quadraticCurveTo(-12, -20, -17, -8);
    g.lineTo(-18, 2);
    g.lineTo(-23, 2);
    g.quadraticCurveTo(-24, -2, -25, 0);
  } else {
    g.moveTo(-25, 2);
    g.quadraticCurveTo(-28, -27, -7, -37);
    g.quadraticCurveTo(15, -42, 28, -27);
    g.quadraticCurveTo(30, -19, 25, -14);
    g.quadraticCurveTo(12, -21, -2, -19);
    g.quadraticCurveTo(-13, -16, -17, -4);
    g.lineTo(-18, 3);
    g.lineTo(-23, 3);
    g.quadraticCurveTo(-24, 0, -25, 2);
  }
  g.closePath();
  fillStroke(g, P.hair, 2.4);
  g.save();
  g.clip();
  g.fillStyle = sh;
  g.fillRect(-34, -44, 13, 52);
  g.strokeStyle = hi;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-14, -31);
  g.quadraticCurveTo(3, -36, 19, -28);
  g.stroke();
  g.restore();
  g.restore();
}

function accessoryHead(g: CanvasRenderingContext2D, P: CharacterLook, view: 'front' | 'side') {
  if (P.accessory === 'cap') {
    const accent = P.accent || '#f59e0b';
    g.save();
    g.lineJoin = 'round';
    g.beginPath();
    if (view === 'front') {
      g.moveTo(-30, -17);
      g.quadraticCurveTo(-24, -39, 0, -40);
      g.quadraticCurveTo(24, -39, 30, -17);
      g.closePath();
      fillStroke(g, accent, 2.4);
      g.beginPath();
      g.ellipse(0, -16, 34, 6, 0, 0, Math.PI * 2);
      fillStroke(g, shadeHex(accent, 0.82), 2.3);
    } else {
      g.moveTo(-26, -16);
      g.quadraticCurveTo(-20, -38, 3, -39);
      g.quadraticCurveTo(24, -37, 27, -19);
      g.closePath();
      fillStroke(g, accent, 2.4);
      g.beginPath();
      g.moveTo(18, -19);
      g.quadraticCurveTo(38, -18, 43, -12);
      g.quadraticCurveTo(31, -9, 19, -11);
      g.closePath();
      fillStroke(g, shadeHex(accent, 0.82), 2.3);
    }
    dot(g, view === 'front' ? 0 : 2, -39, 3.2, shadeHex(accent, 0.75), 1.6);
    g.restore();
  } else if (P.accessory === 'headphones') {
    const accent = P.accent || '#f59e0b';
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = '#232733';
    g.lineWidth = 5;
    g.beginPath();
    if (view === 'front') g.arc(0, -6, 31, Math.PI * 1.08, Math.PI * 1.92);
    else g.arc(-1, -7, 29, Math.PI * 1.02, Math.PI * 1.78);
    g.stroke();
    const cups = view === 'front' ? [-30, 30] : [-10];
    for (const x of cups) {
      rr(g, x - 7, -8, 14, 24, 6);
      fillStroke(g, '#232733', 2.2);
      rr(g, x - 3.5, -3, 7, 14, 3.5);
      g.fillStyle = accent;
      g.fill();
    }
    g.restore();
  }
}

function facialHair(g: CanvasRenderingContext2D, P: CharacterLook, view: 'front' | 'side', mouthY: number) {
  if (!P.facialHair || P.facialHair === 'none') return;
  const col = shadeHex(P.hair, 0.9);
  g.save();
  g.lineJoin = 'round';
  if (P.facialHair === 'beard') {
    g.beginPath();
    if (view === 'front') {
      g.moveTo(-24, 2);
      g.quadraticCurveTo(-25, 24, -12, 34);
      g.quadraticCurveTo(0, 39, 12, 34);
      g.quadraticCurveTo(25, 24, 24, 2);
      g.quadraticCurveTo(16, 15, 8, 18);
      g.quadraticCurveTo(0, 20, -8, 18);
      g.quadraticCurveTo(-16, 15, -24, 2);
    } else {
      g.moveTo(-15, 6);
      g.quadraticCurveTo(-12, 27, 4, 34);
      g.quadraticCurveTo(22, 34, 27, 22);
      g.quadraticCurveTo(24, 15, 14, 16);
      g.quadraticCurveTo(0, 19, -8, 14);
      g.quadraticCurveTo(-13, 10, -15, 6);
    }
    g.closePath();
    fillStroke(g, col, 2.1);
  } else if (P.facialHair === 'goatee') {
    g.beginPath();
    if (view === 'front') {
      g.moveTo(-9, mouthY + 4);
      g.quadraticCurveTo(-8, 34, 0, 37);
      g.quadraticCurveTo(8, 34, 9, mouthY + 4);
      g.quadraticCurveTo(0, mouthY + 8, -9, mouthY + 4);
    } else {
      g.moveTo(12, mouthY + 4);
      g.quadraticCurveTo(13, 32, 22, 33);
      g.quadraticCurveTo(28, 29, 27, mouthY + 3);
      g.quadraticCurveTo(19, mouthY + 7, 12, mouthY + 4);
    }
    g.closePath();
    fillStroke(g, col, 2);
  }
  if (P.facialHair === 'mustache' || P.facialHair === 'beard' || P.facialHair === 'goatee') {
    g.beginPath();
    if (view === 'front') {
      g.moveTo(-11, mouthY - 2);
      g.quadraticCurveTo(-4, mouthY - 6, 0, mouthY - 2);
      g.quadraticCurveTo(4, mouthY - 6, 11, mouthY - 2);
      g.quadraticCurveTo(5, mouthY + 2, 0, mouthY + 1);
      g.quadraticCurveTo(-5, mouthY + 2, -11, mouthY - 2);
    } else {
      g.moveTo(13, mouthY - 2);
      g.quadraticCurveTo(21, mouthY - 6, 29, mouthY - 1);
      g.quadraticCurveTo(21, mouthY + 3, 13, mouthY - 2);
    }
    g.closePath();
    fillStroke(g, col, 1.8);
  }
  g.restore();
}

function headSide(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const skinSh = shadeHex(P.skin, 0.84);
  const browCol = shadeHex(P.hair, 0.72);
  hairBack(g, P, 'side');
  const noseTipX = 29 + 5 * P.nose;
  const jawY = 27 + P.chin * 5;
  g.beginPath();
  g.moveTo(-23, 12);
  g.quadraticCurveTo(-28, -12, -16, -27);
  g.quadraticCurveTo(2, -35, 18, -27);
  g.quadraticCurveTo(26, -19, 25, -8);
  g.quadraticCurveTo(27, -2, noseTipX, 3);
  g.quadraticCurveTo(noseTipX - 2, 7, 25, 8);
  g.quadraticCurveTo(26, 13, 24, 17);
  g.quadraticCurveTo(23, jawY, 10, jawY + 1);
  g.quadraticCurveTo(-7, jawY, -18, 20);
  g.closePath();
  fillStroke(g, P.skin, 2.5);
  g.save();
  g.clip();
  g.fillStyle = skinSh;
  g.beginPath();
  g.ellipse(-22, 8, 9, 27, -0.15, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(232,85,72,0.13)';
  g.beginPath();
  g.ellipse(11, 9, 7, 4.5, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Ear
  g.beginPath();
  g.ellipse(-8, 4, 5, 7.5, -0.08, 0, Math.PI * 2);
  fillStroke(g, P.skin, 2.1);
  g.strokeStyle = skinSh;
  g.lineWidth = 1.7;
  g.beginPath();
  g.arc(-8, 4, 2.7, Math.PI * 0.35, Math.PI * 1.55);
  g.stroke();

  hairTop(g, P, 'side');
  accessoryHead(g, P, 'side');
  if (P.glasses) {
    g.strokeStyle = P.frame;
    g.lineWidth = 2.1;
    g.beginPath();
    g.moveTo(5, -6);
    g.lineTo(-9, -3);
    g.stroke();
  }
  lens(g, P, 15, -6, 8, po, 1);
  g.strokeStyle = browCol;
  g.lineWidth = 3.1;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(6, -17 + po.brow * 3.5);
  g.quadraticCurveTo(15, -19 + po.brow * 0.4, 23, -17 - po.brow * 4);
  g.stroke();
  facialHair(g, P, 'side', 17);
  charMouth(g, po.mouth, 13, 25, 17, skinSh);
}

function headFront(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const skinSh = shadeHex(P.skin, 0.84);
  const browCol = shadeHex(P.hair, 0.72);
  const jawY = 28 + P.chin * 5;
  hairBack(g, P, 'front');
  for (const ex of [-28, 28]) {
    g.beginPath();
    g.ellipse(ex, 3, 4.8, 7.5, ex < 0 ? -0.08 : 0.08, 0, Math.PI * 2);
    fillStroke(g, skinSh, 2.1);
  }
  g.beginPath();
  g.moveTo(-28, -5);
  g.quadraticCurveTo(-29, -27, -14, -34);
  g.quadraticCurveTo(0, -37, 14, -34);
  g.quadraticCurveTo(29, -27, 28, -5);
  g.quadraticCurveTo(27, 14, 17, jawY - 5);
  g.quadraticCurveTo(7, jawY + 1, 0, jawY + 1);
  g.quadraticCurveTo(-7, jawY + 1, -17, jawY - 5);
  g.quadraticCurveTo(-27, 14, -28, -5);
  g.closePath();
  fillStroke(g, P.skin, 2.5);
  g.save();
  g.clip();
  g.fillStyle = skinSh;
  g.beginPath();
  g.ellipse(-26, 7, 8, 28, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(232,85,72,0.12)';
  for (const bx of [-16, 16]) {
    g.beginPath();
    g.ellipse(bx, 9, 6, 3.8, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  hairTop(g, P, 'front');
  accessoryHead(g, P, 'front');
  if (P.glasses) {
    g.strokeStyle = P.frame;
    g.lineWidth = 2.1;
    g.beginPath();
    g.moveTo(-3, -6);
    g.lineTo(3, -6);
    g.stroke();
  }
  lens(g, P, -12.5, -5, 8.2, po, 0);
  lens(g, P, 12.5, -5, 8.2, po, 0);
  g.strokeStyle = browCol;
  g.lineWidth = 3.1;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-21, -17 - po.brow * 3.5);
  g.quadraticCurveTo(-12, -19, -4, -17 + po.brow * 4);
  g.stroke();
  g.beginPath();
  g.moveTo(4, -17 + po.brow * 4);
  g.quadraticCurveTo(12, -19, 21, -17 - po.brow * 3.5);
  g.stroke();
  // Nose: bridge shadow + tip, kept subtle.
  g.strokeStyle = skinSh;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-1.2, 7 * P.nose);
  g.quadraticCurveTo(0.5, 10 * P.nose, 3.4 * P.nose, 8.5 * P.nose);
  g.stroke();
  facialHair(g, P, 'front', 19);
  charMouth(g, po.mouth, -10, 10, 19, skinSh);
}

function shoeSide(g: CanvasRenderingContext2D, P: CharacterLook, a: number[], ang: number, dir: number) {
  g.save();
  g.translate(a[0], a[1]);
  g.scale(dir, 1);
  g.rotate(ang);
  const upperSh = shadeHex(P.shoes, 0.8);
  g.beginPath();
  g.moveTo(-8, -5);
  g.quadraticCurveTo(2, -7, 8, -3);
  g.quadraticCurveTo(18, 0, 26, 3);
  g.quadraticCurveTo(31, 5, 30, 9);
  g.lineTo(-9, 9);
  g.quadraticCurveTo(-11, 2, -8, -5);
  g.closePath();
  fillStroke(g, P.shoes, 2.4);
  g.save();
  g.clip();
  g.fillStyle = upperSh;
  g.fillRect(-12, -7, 10, 17);
  g.fillStyle = P.accent || '#f59e0b';
  g.beginPath();
  g.moveTo(2, 8);
  g.quadraticCurveTo(12, -1, 22, 3);
  g.lineTo(22, 7);
  g.quadraticCurveTo(12, 5, 4, 10);
  g.closePath();
  g.fill();
  g.restore();
  rr(g, -10, 7.5, 41, 5, 2.4);
  fillStroke(g, '#f8fafc', 2.1);
  g.strokeStyle = shadeHex(P.shoes, 0.65);
  g.lineWidth = 1.7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(8, -2); g.lineTo(11, 0);
  g.moveTo(13, 0); g.lineTo(16, 2);
  g.stroke();
  g.restore();
}

function shoeFront(g: CanvasRenderingContext2D, P: CharacterLook, an: number[]) {
  g.save();
  g.translate(an[0], an[1] + 2);
  g.beginPath();
  g.moveTo(-13, -3);
  g.quadraticCurveTo(0, -9, 13, -3);
  g.quadraticCurveTo(16, 3, 13, 8);
  g.lineTo(-13, 8);
  g.quadraticCurveTo(-16, 3, -13, -3);
  g.closePath();
  fillStroke(g, P.shoes, 2.3);
  g.strokeStyle = P.accent || '#f59e0b';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(-8, 2);
  g.quadraticCurveTo(0, 5, 8, 2);
  g.stroke();
  rr(g, -14, 6, 28, 4.8, 2.2);
  fillStroke(g, '#f8fafc', 2);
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

function sleeveFraction(P: CharacterLook): number {
  return P.outfit === 'tee' ? 0.48 : 1.72; // >1 means sleeve continues down forearm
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
  const hipY = -(Math.max(A.a[1], B.a[1]) + 11) - po.air;
  const hip = [0, hipY];
  const tr = po.t * r;
  const up = [Math.sin(tr) * dir, -Math.cos(tr)];
  const fw = [Math.cos(tr) * dir, Math.sin(tr)];
  const T = (u: number, v: number) => [hip[0] + up[0] * u + fw[0] * v, hip[1] + up[1] * u + fw[1] * v];
  const tw = 21 * P.bw;
  const belly = Math.max(0, P.belly - 0.9) * 18;
  const S0 = T(d.tl - 13, 0);
  const arm = (a: number, e: number) => {
    const el = [S0[0] + V(a)[0] * d.ua, S0[1] + V(a)[1] * d.ua];
    const w = [el[0] + V(a + e)[0] * d.fa, el[1] + V(a + e)[1] * d.fa];
    return { el, w };
  };
  const aA = arm(po.aA[0], po.aA[1]);
  const aB = arm(po.aB[0], po.aB[1]);
  g.scale(po.tv, 1);

  const drawArm = (ar: { el: number[]; w: number[] }, far: boolean, angDeg: number) => {
    const sk = far ? shadeHex(P.skin, 0.82) : P.skin;
    const sl = far ? shadeHex(P.shirt, 0.78) : P.shirt;
    taperLimb(g, S0, ar.el, d.lt * 0.46, d.lt * 0.4, sk, shadeHex(sk, 0.8), 2.3);
    taperLimb(g, ar.el, ar.w, d.lt * 0.42, d.lt * 0.32, sk, shadeHex(sk, 0.8), 2.3);
    const frac = sleeveFraction(P);
    if (frac <= 1) {
      const end = [S0[0] + (ar.el[0] - S0[0]) * frac, S0[1] + (ar.el[1] - S0[1]) * frac];
      taperLimb(g, S0, end, d.lt * 0.6, d.lt * 0.52, sl, shadeHex(sl, 0.78), 2.3);
    } else {
      taperLimb(g, S0, ar.el, d.lt * 0.56, d.lt * 0.46, sl, shadeHex(sl, 0.78), 2.3);
      const cuffEnd = [ar.el[0] + (ar.w[0] - ar.el[0]) * 0.82, ar.el[1] + (ar.w[1] - ar.el[1]) * 0.82];
      taperLimb(g, ar.el, cuffEnd, d.lt * 0.45, d.lt * 0.36, sl, shadeHex(sl, 0.78), 2.3);
    }
    const hd = V(angDeg);
    const hp = [ar.w[0] + hd[0] * 4, ar.w[1] + hd[1] * 4];
    const handRot = Math.atan2(ar.w[1] - ar.el[1], (ar.w[0] - ar.el[0]) * dir);
    drawHandShape(g, hp[0], hp[1], dir * handRot, (d.lt / 14.5) * 1.02, sk, dir);
    return hp;
  };

  const drawLeg = (L: { k: number[]; a: number[]; sa: number }, far: boolean) => {
    const c = far ? shadeHex(P.pants, 0.78) : P.pants;
    const hipPt = [hip[0], hip[1] + 3];
    const kneePt = [hip[0] + L.k[0], hip[1] + L.k[1]];
    const anklePt = [hip[0] + L.a[0], hip[1] + L.a[1]];
    taperLimb(g, hipPt, kneePt, d.gt * 0.56, d.gt * 0.42, c, shadeHex(c, 0.76), 2.4);
    taperLimb(g, kneePt, anklePt, d.gt * 0.42, d.gt * 0.31, c, shadeHex(c, 0.76), 2.4);
    // Trouser cuff
    const cuff = [kneePt[0] + (anklePt[0] - kneePt[0]) * 0.86, kneePt[1] + (anklePt[1] - kneePt[1]) * 0.86];
    taperLimb(g, cuff, anklePt, d.gt * 0.34, d.gt * 0.33, shadeHex(c, 0.88), shadeHex(c, 0.7), 2.1);
    shoeSide(g, far ? { ...P, shoes: shadeHex(P.shoes, 0.82) } : P, anklePt, clamp(-L.sa * r * 0.4, -0.55, 0.75), dir);
  };

  drawArm(aB, true, po.aB[0] + po.aB[1]);
  drawLeg(B, true);
  drawLeg(A, false);

  // Pelvis
  const pelvis = [
    T(-8, -tw * 0.92), T(15, -tw * 0.98), T(24, -tw * 0.82),
    T(24, tw * 0.82 + belly * 0.2), T(10, tw * 0.98 + belly * 0.3), T(-8, tw * 0.92),
  ];
  g.beginPath();
  pelvis.forEach((pt, i) => (i === 0 ? g.moveTo(pt[0], pt[1]) : g.lineTo(pt[0], pt[1])));
  g.closePath();
  fillStroke(g, P.pants, 2.5);
  // Pocket curve
  g.strokeStyle = shadeHex(P.pants, 0.65);
  g.lineWidth = 2;
  g.beginPath();
  const pk1 = T(20, tw * 0.55);
  const pk2 = T(8, tw * 0.78);
  g.moveTo(pk1[0], pk1[1]);
  g.quadraticCurveTo(pk2[0], pk2[1], pk2[0], pk2[1] + 8);
  g.stroke();

  // Hood behind neck
  if (P.outfit === 'hoodie') {
    const hoodC = T(d.tl - 8, -tw * 0.95);
    g.beginPath();
    g.ellipse(hoodC[0], hoodC[1], 13, 17, tr * dir, 0, Math.PI * 2);
    fillStroke(g, shadeHex(P.shirt, 0.86), 2.3);
  }

  // Torso: shoulders, chest, waist and hem as separate landmarks.
  const backBot = T(14, -tw * 0.98);
  const backMid = T(d.tl * 0.52, -tw * 1.02);
  const shBack = T(d.tl - 4, -tw * 0.78);
  const neckTop = T(d.tl + 2, -1);
  const shFront = T(d.tl - 4, tw * 0.72);
  const chest = T(d.tl * 0.58, tw * 0.98 + belly * 0.65);
  const waist = T(d.tl * 0.3, tw * 0.86 + belly * 0.8);
  const hem = T(14, tw * 0.94 + belly * 0.45);
  const torsoPath = () => {
    g.beginPath();
    g.moveTo(backBot[0], backBot[1]);
    g.quadraticCurveTo(backMid[0], backMid[1], shBack[0], shBack[1]);
    g.quadraticCurveTo(neckTop[0], neckTop[1], shFront[0], shFront[1]);
    g.quadraticCurveTo(chest[0], chest[1], waist[0], waist[1]);
    g.quadraticCurveTo(hem[0], hem[1], backBot[0], backBot[1]);
    g.closePath();
  };
  torsoPath();
  g.fillStyle = P.shirt;
  g.fill();
  g.save();
  torsoPath();
  g.clip();
  g.fillStyle = shadeHex(P.shirt, 0.8);
  g.beginPath();
  g.moveTo(backBot[0], backBot[1]);
  g.lineTo(shBack[0], shBack[1]);
  const midBack = T(d.tl * 0.55, -tw * 0.28);
  const midBot = T(14, -tw * 0.22);
  g.lineTo(midBack[0], midBack[1]);
  g.lineTo(midBot[0], midBot[1]);
  g.closePath();
  g.fill();
  // Hem band
  g.strokeStyle = shadeHex(P.shirt, 0.78);
  g.lineWidth = 6;
  const hemL = T(17, -tw * 1.05);
  const hemR = T(17, tw * 1.05 + belly * 0.5);
  g.beginPath(); g.moveTo(hemL[0], hemL[1]); g.lineTo(hemR[0], hemR[1]); g.stroke();
  if (P.outfit === 'tee') {
    g.strokeStyle = P.accent || '#f59e0b';
    g.lineWidth = 5;
    const s1 = T(d.tl * 0.62, -tw * 0.9);
    const s2 = T(d.tl * 0.62, tw * 0.95 + belly * 0.5);
    g.beginPath(); g.moveTo(s1[0], s1[1]); g.lineTo(s2[0], s2[1]); g.stroke();
  }
  if (P.outfit === 'sweater') {
    g.strokeStyle = P.accent || '#f59e0b';
    g.lineWidth = 7;
    const s1 = T(d.tl * 0.68, -tw);
    const s2 = T(d.tl * 0.68, tw + belly * 0.4);
    g.beginPath(); g.moveTo(s1[0], s1[1]); g.lineTo(s2[0], s2[1]); g.stroke();
  }
  if (P.outfit === 'hoodie') {
    const pocket = [T(20, tw * 0.15), T(42, tw * 0.72 + belly * 0.4), T(42, tw * 1.02 + belly * 0.4), T(20, tw * 0.95 + belly * 0.3)];
    g.beginPath();
    pocket.forEach((pt, i) => (i === 0 ? g.moveTo(pt[0], pt[1]) : g.lineTo(pt[0], pt[1])));
    g.closePath();
    g.fillStyle = shadeHex(P.shirt, 0.9);
    g.fill();
    g.strokeStyle = shadeHex(P.shirt, 0.68);
    g.lineWidth = 2;
    g.stroke();
  }
  if (P.outfit === 'jacket') {
    g.fillStyle = P.accent || '#f59e0b';
    g.beginPath();
    const j1 = T(d.tl - 8, tw * 0.28);
    const j2 = T(d.tl * 0.45, tw * 0.78 + belly * 0.5);
    const j3 = T(16, tw * 0.72 + belly * 0.35);
    const j4 = T(16, tw * 0.1);
    g.moveTo(j1[0], j1[1]); g.lineTo(j2[0], j2[1]); g.lineTo(j3[0], j3[1]); g.lineTo(j4[0], j4[1]);
    g.closePath();
    g.fill();
  }
  g.restore();
  torsoPath();
  g.strokeStyle = OL;
  g.lineWidth = 2.5;
  g.lineJoin = 'round';
  g.stroke();

  // Collar
  const colA = T(d.tl - 3, -8);
  const colB = T(d.tl - 13, 5);
  const colC = T(d.tl - 2, 10);
  g.beginPath();
  g.moveTo(colA[0], colA[1]); g.lineTo(colB[0], colB[1]); g.lineTo(colC[0], colC[1]);
  g.closePath();
  fillStroke(g, P.outfit === 'jacket' ? shadeHex(P.shirt, 0.82) : shadeHex(P.shirt, 0.78), 2);

  // Neck
  const nkBase = T(d.tl - 5, 1);
  const nkTop = [nkBase[0] + up[0] * 13, nkBase[1] + up[1] * 13];
  taperLimb(g, nkBase, nkTop, 8, 7, P.skin, shadeHex(P.skin, 0.76), 2.2);

  const hs = P.hs;
  const ha = (po.t + po.hd) * r;
  const hv = [Math.sin(ha) * dir, -Math.cos(ha)];
  const C = [S0[0] + hv[0] * (11 + 29 * hs), S0[1] + hv[1] * (11 + 29 * hs)];
  g.save();
  g.translate(C[0], C[1]);
  g.rotate(ha * dir);
  g.scale(dir * hs, hs);
  headSide(g, P, po);
  g.restore();

  if (P.accessory === 'scarf') {
    const accent = P.accent || '#f59e0b';
    const sc1 = T(d.tl - 7, -tw * 0.72);
    const sc2 = T(d.tl + 1, tw * 0.55);
    taperLimb(g, sc1, sc2, 7.5, 7.5, accent, shadeHex(accent, 0.78), 2.2);
    const tailTop = T(d.tl - 8, tw * 0.45);
    const tailBot = T(d.tl - 38, tw * 0.72 + belly * 0.3);
    taperLimb(g, tailTop, tailBot, 6.5, 5.5, accent, shadeHex(accent, 0.78), 2.2);
  }

  const hp = drawArm(aA, false, po.aA[0] + po.aA[1]);
  if (po.prop === 'book' || po.prop === 'bookopen') bookClosed(g, hp[0] + dir * 5, hp[1] - 14, dir * 0.12);
  INFO = { wA: [hp[0] * po.tv, hp[1]], wB: [aB.w[0] * po.tv, aB.w[1]], head: [C[0] * po.tv, C[1]], hip, sho: S0 };
}

function drawFront(g: CanvasRenderingContext2D, P: CharacterLook, po: CharacterPose) {
  const d = dims(P);
  const fs = po.fs;
  const sw = 33 * P.bw;
  const hx = 14 * P.bw + 5;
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
  const hipY = -(Math.max(A.a[1], B.a[1]) + 12) - po.air;
  const hip = [0, hipY];
  const tr = po.t * r;
  const up = [Math.sin(tr), -Math.cos(tr)];
  const ac = [Math.cos(tr), Math.sin(tr)];
  const T = (u: number, x: number) => [hip[0] + up[0] * u + ac[0] * x, hip[1] + up[1] * u + ac[1] * x];
  const belly = Math.max(0, P.belly - 0.9) * 9;
  const S0 = T(d.tl - 13, 0);
  const shO = sw - 1;
  const arm = (a: number, e: number, sg: number) => {
    const sh = T(d.tl - 15, sg * shO);
    const u = [sg * Math.sin(a * r), Math.cos(a * r)];
    const el = [sh[0] + u[0] * d.ua, sh[1] + u[1] * d.ua];
    const f = (a - e) * r;
    const w = [el[0] + sg * Math.sin(f) * d.fa, el[1] + Math.cos(f) * d.fa];
    return { sh, el, w, sg };
  };
  const aA = arm(po.aA[0], po.aA[1], -1);
  const aB = arm(po.aB[0], po.aB[1], 1);

  const drawArm = (ar: { sh: number[]; el: number[]; w: number[] }) => {
    taperLimb(g, ar.sh, ar.el, d.lt * 0.46, d.lt * 0.4, P.skin, shadeHex(P.skin, 0.8), 2.3);
    taperLimb(g, ar.el, ar.w, d.lt * 0.42, d.lt * 0.32, P.skin, shadeHex(P.skin, 0.8), 2.3);
    const frac = sleeveFraction(P);
    if (frac <= 1) {
      const end = [ar.sh[0] + (ar.el[0] - ar.sh[0]) * frac, ar.sh[1] + (ar.el[1] - ar.sh[1]) * frac];
      taperLimb(g, ar.sh, end, d.lt * 0.6, d.lt * 0.52, P.shirt, shadeHex(P.shirt, 0.78), 2.3);
    } else {
      taperLimb(g, ar.sh, ar.el, d.lt * 0.56, d.lt * 0.46, P.shirt, shadeHex(P.shirt, 0.78), 2.3);
      const cuffEnd = [ar.el[0] + (ar.w[0] - ar.el[0]) * 0.82, ar.el[1] + (ar.w[1] - ar.el[1]) * 0.82];
      taperLimb(g, ar.el, cuffEnd, d.lt * 0.45, d.lt * 0.36, P.shirt, shadeHex(P.shirt, 0.78), 2.3);
    }
  };

  const drawLeg = (L: { k: number[]; a: number[]; x: number }) => {
    const h0 = [hip[0] + L.x, hip[1] + 3];
    const knee = [h0[0] + L.k[0], h0[1] + L.k[1] - 3];
    const an = [h0[0] + L.a[0], h0[1] + L.a[1] - 3];
    taperLimb(g, h0, knee, d.gt * (0.56 + fs * 0.12), d.gt * 0.42, P.pants, shadeHex(P.pants, 0.76), 2.4);
    taperLimb(g, knee, an, d.gt * 0.42, d.gt * 0.31, P.pants, shadeHex(P.pants, 0.76), 2.4);
    const cuff = [knee[0] + (an[0] - knee[0]) * 0.86, knee[1] + (an[1] - knee[1]) * 0.86];
    taperLimb(g, cuff, an, d.gt * 0.34, d.gt * 0.33, shadeHex(P.pants, 0.88), shadeHex(P.pants, 0.7), 2.1);
    shoeFront(g, P, an);
  };

  drawLeg(A);
  drawLeg(B);

  // Pelvis with fly + pockets
  const pel = [T(-6, -sw * 0.9), T(21, -sw * 0.92), T(25, 0), T(21, sw * 0.92), T(-6, sw * 0.9)];
  g.beginPath();
  pel.forEach((pt, i) => (i === 0 ? g.moveTo(pt[0], pt[1]) : g.lineTo(pt[0], pt[1])));
  g.closePath();
  fillStroke(g, P.pants, 2.5);
  g.strokeStyle = shadeHex(P.pants, 0.62);
  g.lineWidth = 2;
  for (const sg of [-1, 1]) {
    const p1 = T(19, sg * sw * 0.62);
    const p2 = T(7, sg * sw * 0.82);
    g.beginPath(); g.moveTo(p1[0], p1[1]); g.quadraticCurveTo(p2[0], p2[1], p2[0], p2[1] + 7); g.stroke();
  }
  const fly1 = T(21, 0);
  const fly2 = T(4, 0);
  g.beginPath(); g.moveTo(fly1[0], fly1[1]); g.lineTo(fly2[0], fly2[1]); g.stroke();

  drawArm(aA);
  drawArm(aB);

  if (P.outfit === 'hoodie') {
    const hoodC = T(d.tl - 9, 0);
    g.beginPath();
    g.ellipse(hoodC[0], hoodC[1], sw * 0.78, 17, tr, 0, Math.PI * 2);
    fillStroke(g, shadeHex(P.shirt, 0.84), 2.3);
  }

  const waistW = sw * (0.8 + belly * 0.012);
  const hemW = sw * 0.9 + belly * 0.35;
  const pHemL = T(16, -hemW);
  const pWaistL = T(d.tl * 0.42, -waistW);
  const pChestL = T(d.tl * 0.72, -sw * 0.96);
  const pShL = T(d.tl - 3, -sw * 0.98);
  const pNeck = T(d.tl + 3, 0);
  const pShR = T(d.tl - 3, sw * 0.98);
  const pChestR = T(d.tl * 0.72, sw * 0.96);
  const pWaistR = T(d.tl * 0.42, waistW);
  const pHemR = T(16, hemW);
  const torsoPath = () => {
    g.beginPath();
    g.moveTo(pHemL[0], pHemL[1]);
    g.quadraticCurveTo(pWaistL[0], pWaistL[1], pChestL[0], pChestL[1]);
    g.quadraticCurveTo(pShL[0], pShL[1], pNeck[0], pNeck[1]);
    g.quadraticCurveTo(pShR[0], pShR[1], pChestR[0], pChestR[1]);
    g.quadraticCurveTo(pWaistR[0], pWaistR[1], pHemR[0], pHemR[1]);
    g.quadraticCurveTo(T(11, 0)[0], T(11, 0)[1], pHemL[0], pHemL[1]);
    g.closePath();
  };
  torsoPath();
  g.fillStyle = P.shirt;
  g.fill();
  g.save();
  torsoPath();
  g.clip();
  g.fillStyle = shadeHex(P.shirt, 0.8);
  g.beginPath();
  g.moveTo(pHemL[0], pHemL[1]);
  g.lineTo(pShL[0], pShL[1]);
  const midT = T(d.tl, -sw * 0.45);
  const midB = T(14, -sw * 0.45);
  g.lineTo(midT[0], midT[1]);
  g.lineTo(midB[0], midB[1]);
  g.closePath();
  g.fill();
  // Hem band
  g.strokeStyle = shadeHex(P.shirt, 0.76);
  g.lineWidth = 7;
  const hemL = T(18, -sw * 1.05);
  const hemR = T(18, sw * 1.05);
  g.beginPath(); g.moveTo(hemL[0], hemL[1]); g.lineTo(hemR[0], hemR[1]); g.stroke();

  if (P.outfit === 'tee') {
    g.strokeStyle = P.accent || '#f59e0b';
    g.lineWidth = 6;
    const s1 = T(d.tl * 0.64, -sw);
    const s2 = T(d.tl * 0.64, sw);
    g.beginPath(); g.moveTo(s1[0], s1[1]); g.lineTo(s2[0], s2[1]); g.stroke();
    // Chest pocket
    const pk = [T(d.tl * 0.78, sw * 0.34), T(d.tl * 0.78, sw * 0.66), T(d.tl * 0.64, sw * 0.62), T(d.tl * 0.64, sw * 0.38)];
    g.beginPath();
    pk.forEach((pt, i) => (i === 0 ? g.moveTo(pt[0], pt[1]) : g.lineTo(pt[0], pt[1])));
    g.closePath();
    g.fillStyle = shadeHex(P.shirt, 0.9);
    g.fill();
    g.strokeStyle = shadeHex(P.shirt, 0.66);
    g.lineWidth = 1.8;
    g.stroke();
  }
  if (P.outfit === 'sweater') {
    g.strokeStyle = P.accent || '#f59e0b';
    g.lineWidth = 9;
    const s1 = T(d.tl * 0.7, -sw);
    const s2 = T(d.tl * 0.7, sw);
    g.beginPath(); g.moveTo(s1[0], s1[1]); g.lineTo(s2[0], s2[1]); g.stroke();
    g.strokeStyle = shadeHex(P.shirt, 0.7);
    g.lineWidth = 1.6;
    for (let i = -3; i <= 3; i++) {
      const a = T(22, i * sw * 0.24);
      const b = T(14, i * sw * 0.24);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
  }
  if (P.outfit === 'hoodie') {
    const pocket = [T(20, -sw * 0.62), T(20, sw * 0.62), T(44, sw * 0.42), T(44, -sw * 0.42)];
    g.beginPath();
    pocket.forEach((pt, i) => (i === 0 ? g.moveTo(pt[0], pt[1]) : g.lineTo(pt[0], pt[1])));
    g.closePath();
    g.fillStyle = shadeHex(P.shirt, 0.9);
    g.fill();
    g.strokeStyle = shadeHex(P.shirt, 0.66);
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = '#f8fafc';
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    for (const sg of [-1, 1]) {
      const a = T(d.tl - 16, sg * 7);
      const b = T(d.tl - 34, sg * 10);
      g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1] - 4, b[0], b[1]); g.stroke();
      dot(g, b[0], b[1], 2.2, '#f8fafc', 1.2);
    }
  }
  if (P.outfit === 'jacket') {
    // Inner top + open jacket panels
    g.fillStyle = P.accent || '#f59e0b';
    g.beginPath();
    const i1 = T(d.tl - 10, -sw * 0.34);
    const i2 = T(d.tl - 10, sw * 0.34);
    const i3 = T(16, sw * 0.28);
    const i4 = T(16, -sw * 0.28);
    g.moveTo(i1[0], i1[1]); g.lineTo(i2[0], i2[1]); g.lineTo(i3[0], i3[1]); g.lineTo(i4[0], i4[1]);
    g.closePath();
    g.fill();
    g.strokeStyle = shadeHex(P.shirt, 0.62);
    g.lineWidth = 2.2;
    for (const sg of [-1, 1]) {
      const a = T(d.tl - 12, sg * sw * 0.36);
      const b = T(17, sg * sw * 0.3);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      const pk1 = T(38, sg * sw * 0.52);
      const pk2 = T(38, sg * sw * 0.82);
      g.beginPath(); g.moveTo(pk1[0], pk1[1]); g.lineTo(pk2[0], pk2[1]); g.stroke();
    }
  }
  g.restore();
  torsoPath();
  g.strokeStyle = OL;
  g.lineWidth = 2.5;
  g.lineJoin = 'round';
  g.stroke();

  // Neckline
  const n1 = T(d.tl - 2, -12);
  const n2 = T(d.tl - 14, 0);
  const n3 = T(d.tl - 2, 12);
  g.beginPath();
  g.moveTo(n1[0], n1[1]);
  g.quadraticCurveTo(n2[0], n2[1], n3[0], n3[1]);
  g.quadraticCurveTo(n2[0], n2[1] - 7, n1[0], n1[1]);
  g.closePath();
  fillStroke(g, P.outfit === 'jacket' ? P.accent || '#f59e0b' : shadeHex(P.shirt, 0.78), 2);

  const hs = P.hs;
  const ha = (po.t + po.hd) * r;
  const hv = [Math.sin(ha), -Math.cos(ha)];
  const C = [S0[0] + hv[0] * (11 + 29 * hs), S0[1] + hv[1] * (11 + 29 * hs)];
  taperLimb(g, T(d.tl - 7, 0), [S0[0] + hv[0] * 12, S0[1] + hv[1] * 12], 8.5, 7.4, P.skin, shadeHex(P.skin, 0.74), 2.2);
  g.save();
  g.translate(C[0], C[1]);
  g.rotate(ha);
  g.scale(hs, hs);
  headFront(g, P, po);
  g.restore();

  if (P.accessory === 'scarf') {
    const accent = P.accent || '#f59e0b';
    const scL = T(d.tl - 8, -sw * 0.52);
    const scR = T(d.tl - 8, sw * 0.52);
    taperLimb(g, scL, scR, 8, 8, accent, shadeHex(accent, 0.78), 2.2);
    const tailTop = T(d.tl - 12, sw * 0.28);
    const tailBot = T(d.tl - 44, sw * 0.4);
    taperLimb(g, tailTop, tailBot, 7, 6, accent, shadeHex(accent, 0.78), 2.2);
    g.strokeStyle = shadeHex(accent, 0.7);
    g.lineWidth = 1.8;
    for (let i = -1; i <= 1; i++) {
      const a = T(d.tl - 44, sw * 0.4 + i * 4);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0], a[1] + 6); g.stroke();
    }
  }

  const drawHand = (ar: { el: number[]; w: number[] }) => {
    const ang = Math.atan2(ar.w[1] - ar.el[1], ar.w[0] - ar.el[0]);
    drawHandShape(g, ar.w[0], ar.w[1], ang, (d.lt / 14.5) * 1.02, P.skin, 1);
  };
  if (po.prop === 'bookopen') {
    const m = [(aA.w[0] + aB.w[0]) / 2, (aA.w[1] + aB.w[1]) / 2];
    bookOpenBack(g, m[0], m[1] - 12, po.pg);
    drawHandShape(g, aA.w[0] + 5, aA.w[1] - 5, -0.3, 0.85, P.skin, 1);
    drawHandShape(g, aB.w[0] - 5, aB.w[1] - 5, Math.PI + 0.3, 0.85, P.skin, 1);
  } else {
    drawHand(aA);
    drawHand(aB);
    if (po.prop === 'book') bookClosed(g, aB.w[0] + 2, aB.w[1] - 14, 0);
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
  const fullLook = normalizeCharacterLook(P);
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
    P.accent || '',
    P.eyeColor || '',
    P.outfit || '',
    P.accessory || '',
    P.facialHair || '',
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
  const fullLook = normalizeCharacterLook(P);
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
