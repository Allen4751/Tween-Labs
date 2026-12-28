import type { BgFitMode } from '../types/studio';
import { NIGHT_ROOM_BG } from './nightRoomAsset';

export type BackgroundTemplateId =
  | 'none'
  | 'cozy-room'
  | 'night-room'
  | 'study-desk'
  | 'sunny-park'
  | 'city-street'
  | 'theater-stage'
  | 'sunset-beach'
  | 'storyboard-grid';

export interface BackgroundTemplateDef {
  id: BackgroundTemplateId;
  name: string;
  category: 'blank' | 'indoor' | 'outdoor' | 'guide';
  description: string;
  imageSrc?: string;
}

export const BACKGROUND_TEMPLATES: BackgroundTemplateDef[] = [
  {
    id: 'none',
    name: 'Blank',
    category: 'blank',
    description: 'Uses selected canvas background',
  },
  {
    id: 'cozy-room',
    name: 'Living Room',
    category: 'indoor',
    description: 'Armchair, lamp, window & plant',
  },
  {
    id: 'night-room',
    name: 'Night Room',
    category: 'indoor',
    description: 'Warm indoor night room scene',
    imageSrc: NIGHT_ROOM_BG,
  },
  {
    id: 'study-desk',
    name: 'Study Desk',
    category: 'indoor',
    description: 'Desk, chair, lamp & bookshelf',
  },
  {
    id: 'sunny-park',
    name: 'Sunny Park',
    category: 'outdoor',
    description: 'Hills, trees, clouds & bench',
  },
  {
    id: 'city-street',
    name: 'City Street',
    category: 'outdoor',
    description: 'Sidewalk, skyline & street lamp',
  },
  {
    id: 'theater-stage',
    name: 'Stage',
    category: 'indoor',
    description: 'Curtains, wood deck & spotlight',
  },
  {
    id: 'sunset-beach',
    name: 'Sunset Beach',
    category: 'outdoor',
    description: 'Warm horizon, ocean & palm',
  },
  {
    id: 'storyboard-grid',
    name: 'Perspective Grid',
    category: 'guide',
    description: 'Horizon, thirds & studio grid',
  },
];

export interface FitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function computeImageFitRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fit: BgFitMode = 'cover',
): FitRect {
  const sw = Math.max(1, srcW);
  const sh = Math.max(1, srcH);
  const dw = Math.max(1, dstW);
  const dh = Math.max(1, dstH);
  if (fit === 'stretch') {
    return { x: 0, y: 0, w: dw, h: dh };
  }
  const scale = fit === 'contain' ? Math.min(dw / sw, dh / sh) : Math.max(dw / sw, dh / sh);
  const w = sw * scale;
  const h = sh * scale;
  return { x: (dw - w) / 2, y: (dh - h) / 2, w, h };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawCozyRoom(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const unit = Math.min(w, h) / 540;
  const floorY = h * 0.72;

  // Back wall
  const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
  wallGrad.addColorStop(0, '#f3e9d8');
  wallGrad.addColorStop(1, '#e6d6be');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, floorY);

  // Subtle wallpaper stripes
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  const stripeW = Math.max(18, 36 * unit);
  for (let x = 0; x < w; x += stripeW * 2) {
    ctx.fillRect(x, 0, stripeW, floorY);
  }

  // Baseboard
  const baseH = Math.max(8, 18 * unit);
  ctx.fillStyle = '#faf5ec';
  ctx.fillRect(0, floorY - baseH, w, baseH);
  ctx.fillStyle = '#c8b496';
  ctx.fillRect(0, floorY - baseH, w, Math.max(2, 3 * unit));

  // Hardwood floor
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, '#b58456');
  floorGrad.addColorStop(1, '#8b5e38');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  // Floorboards perspective lines
  ctx.strokeStyle = 'rgba(72, 42, 18, 0.25)';
  ctx.lineWidth = Math.max(1, 1.5 * unit);
  const plankCount = 10;
  for (let i = 0; i <= plankCount; i++) {
    const t = i / plankCount - 0.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + t * w * 1.15, floorY);
    ctx.lineTo(w * 0.5 + t * w * 1.95, h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, floorY + (h - floorY) * 0.35);
  ctx.lineTo(w, floorY + (h - floorY) * 0.35);
  ctx.moveTo(0, floorY + (h - floorY) * 0.7);
  ctx.lineTo(w, floorY + (h - floorY) * 0.7);
  ctx.stroke();

  // Area rug
  ctx.fillStyle = '#c95c48';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, floorY + (h - floorY) * 0.44, Math.min(w * 0.34, 280 * unit), (h - floorY) * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2dfd0';
  ctx.lineWidth = Math.max(2, 4 * unit);
  ctx.beginPath();
  ctx.ellipse(w * 0.5, floorY + (h - floorY) * 0.44, Math.min(w * 0.3, 250 * unit), (h - floorY) * 0.21, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Window (left-center)
  const winW = Math.min(w * 0.26, 195 * unit);
  const winH = Math.min(floorY * 0.56, 210 * unit);
  const winX = Math.max(w * 0.08, w * 0.14);
  const winY = Math.max(24 * unit, floorY * 0.16);

  // Soft daylight beam on wall & floor
  ctx.save();
  ctx.fillStyle = 'rgba(255, 248, 214, 0.22)';
  ctx.beginPath();
  ctx.moveTo(winX, winY + winH);
  ctx.lineTo(winX + winW, winY + winH);
  ctx.lineTo(winX + winW + 140 * unit, h);
  ctx.lineTo(winX + 40 * unit, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Sky inside window
  const skyGrad = ctx.createLinearGradient(winX, winY, winX, winY + winH);
  skyGrad.addColorStop(0, '#8cc8f2');
  skyGrad.addColorStop(1, '#d9f0ff');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(winX, winY, winW, winH);
  // Soft cloud
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.arc(winX + winW * 0.34, winY + winH * 0.34, 16 * unit, 0, Math.PI * 2);
  ctx.arc(winX + winW * 0.46, winY + winH * 0.3, 20 * unit, 0, Math.PI * 2);
  ctx.arc(winX + winW * 0.59, winY + winH * 0.36, 14 * unit, 0, Math.PI * 2);
  ctx.fill();
  // Distant bush silhouette
  ctx.fillStyle = '#7bb47a';
  ctx.beginPath();
  ctx.arc(winX + winW * 0.22, winY + winH, 32 * unit, Math.PI, 0);
  ctx.arc(winX + winW * 0.65, winY + winH, 38 * unit, Math.PI, 0);
  ctx.arc(winX + winW * 0.9, winY + winH, 26 * unit, Math.PI, 0);
  ctx.fill();
  // Window frame & mullions
  ctx.strokeStyle = '#faf5ec';
  ctx.lineWidth = Math.max(4, 9 * unit);
  ctx.strokeRect(winX, winY, winW, winH);
  ctx.lineWidth = Math.max(3, 5 * unit);
  ctx.beginPath();
  ctx.moveTo(winX + winW / 2, winY);
  ctx.lineTo(winX + winW / 2, winY + winH);
  ctx.moveTo(winX, winY + winH / 2);
  ctx.lineTo(winX + winW, winY + winH / 2);
  ctx.stroke();
  ctx.fillStyle = '#efe5d4';
  ctx.fillRect(winX - 10 * unit, winY + winH, winW + 20 * unit, 10 * unit);

  // Framed wall art (right of center)
  const artW = 104 * unit;
  const artH = 128 * unit;
  const artX = w * 0.66;
  const artY = floorY * 0.22;
  if (artX + artW < w - 16 * unit) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(artX + 5 * unit, artY + 6 * unit, artW, artH);
    ctx.fillStyle = '#5c4028';
    ctx.fillRect(artX, artY, artW, artH);
    ctx.fillStyle = '#f8f2e7';
    ctx.fillRect(artX + 8 * unit, artY + 8 * unit, artW - 16 * unit, artH - 16 * unit);
    ctx.fillStyle = '#e88b5a';
    ctx.beginPath();
    ctx.arc(artX + artW * 0.5, artY + artH * 0.42, 22 * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4f6d6b';
    ctx.beginPath();
    ctx.moveTo(artX + 16 * unit, artY + artH - 18 * unit);
    ctx.lineTo(artX + artW * 0.48, artY + artH * 0.56);
    ctx.lineTo(artX + artW - 16 * unit, artY + artH - 18 * unit);
    ctx.closePath();
    ctx.fill();
  }

  // Floor lamp (right side)
  const lampX = w * 0.82;
  const lampBaseY = floorY + 26 * unit;
  ctx.fillStyle = 'rgba(40, 22, 8, 0.22)';
  ctx.beginPath();
  ctx.ellipse(lampX, lampBaseY + 3 * unit, 32 * unit, 8 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b332c';
  ctx.fillRect(lampX - 3 * unit, floorY - 190 * unit, 6 * unit, 215 * unit);
  ctx.beginPath();
  ctx.ellipse(lampX, lampBaseY, 26 * unit, 6 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  // Warm lamp glow
  const glow = ctx.createRadialGradient(lampX, floorY - 165 * unit, 8 * unit, lampX, floorY - 165 * unit, 110 * unit);
  glow.addColorStop(0, 'rgba(255, 226, 150, 0.45)');
  glow.addColorStop(1, 'rgba(255, 226, 150, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lampX, floorY - 165 * unit, 110 * unit, 0, Math.PI * 2);
  ctx.fill();
  // Shade
  ctx.fillStyle = '#f5dfb2';
  ctx.beginPath();
  ctx.moveTo(lampX - 24 * unit, floorY - 216 * unit);
  ctx.lineTo(lampX + 24 * unit, floorY - 216 * unit);
  ctx.lineTo(lampX + 42 * unit, floorY - 160 * unit);
  ctx.lineTo(lampX - 42 * unit, floorY - 160 * unit);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d4b47c';
  ctx.lineWidth = Math.max(1.5, 2.5 * unit);
  ctx.stroke();

  // Potted plant (left side)
  const plantX = w * 0.14;
  const plantY = floorY + 24 * unit;
  ctx.fillStyle = 'rgba(40, 22, 8, 0.2)';
  ctx.beginPath();
  ctx.ellipse(plantX, plantY + 4 * unit, 28 * unit, 7 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  // Leaves
  ctx.fillStyle = '#4e8a55';
  const leaves = [
    [-22, -62, -0.55, 13, 30],
    [18, -68, 0.5, 12, 32],
    [0, -82, 0, 12, 34],
    [-12, -52, -0.85, 10, 24],
    [24, -48, 0.9, 10, 24],
  ];
  leaves.forEach(([ox, oy, ang, rx, ry]) => {
    ctx.save();
    ctx.translate(plantX + ox * unit, plantY + oy * unit);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * unit, ry * unit, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  // Pot
  ctx.fillStyle = '#c46c49';
  ctx.beginPath();
  ctx.moveTo(plantX - 24 * unit, plantY - 40 * unit);
  ctx.lineTo(plantX + 24 * unit, plantY - 40 * unit);
  ctx.lineTo(plantX + 18 * unit, plantY + 2 * unit);
  ctx.lineTo(plantX - 18 * unit, plantY + 2 * unit);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a85536';
  ctx.fillRect(plantX - 27 * unit, plantY - 44 * unit, 54 * unit, 9 * unit);

  // Cozy armchair (center)
  const cx = w * 0.48;
  const chairY = floorY + 28 * unit;
  // Shadow
  ctx.fillStyle = 'rgba(40, 22, 8, 0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, chairY + 6 * unit, 90 * unit, 14 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wooden legs
  ctx.fillStyle = '#5e3d22';
  ctx.fillRect(cx - 64 * unit, chairY - 26 * unit, 11 * unit, 32 * unit);
  ctx.fillRect(cx + 53 * unit, chairY - 26 * unit, 11 * unit, 32 * unit);
  // Chair back
  ctx.fillStyle = '#3f6d73';
  roundRectPath(ctx, cx - 64 * unit, chairY - 146 * unit, 128 * unit, 102 * unit, 22 * unit);
  ctx.fill();
  // Back cushion highlight
  ctx.fillStyle = '#4c8087';
  roundRectPath(ctx, cx - 50 * unit, chairY - 134 * unit, 100 * unit, 76 * unit, 18 * unit);
  ctx.fill();
  // Seat cushion
  ctx.fillStyle = '#558b92';
  roundRectPath(ctx, cx - 58 * unit, chairY - 62 * unit, 116 * unit, 34 * unit, 10 * unit);
  ctx.fill();
  // Armrests
  ctx.fillStyle = '#365e63';
  roundRectPath(ctx, cx - 78 * unit, chairY - 82 * unit, 26 * unit, 62 * unit, 12 * unit);
  ctx.fill();
  roundRectPath(ctx, cx + 52 * unit, chairY - 82 * unit, 26 * unit, 62 * unit, 12 * unit);
  ctx.fill();
  // Throw pillow
  ctx.save();
  ctx.translate(cx - 26 * unit, chairY - 76 * unit);
  ctx.rotate(-0.22);
  ctx.fillStyle = '#e5a44d';
  roundRectPath(ctx, -20 * unit, -22 * unit, 40 * unit, 40 * unit, 8 * unit);
  ctx.fill();
  ctx.restore();
  // Small side table next to chair
  const stX = cx + 116 * unit;
  ctx.fillStyle = 'rgba(40, 22, 8, 0.2)';
  ctx.beginPath();
  ctx.ellipse(stX, chairY + 2 * unit, 34 * unit, 8 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6c4729';
  ctx.fillRect(stX - 24 * unit, chairY - 56 * unit, 7 * unit, 58 * unit);
  ctx.fillRect(stX + 17 * unit, chairY - 56 * unit, 7 * unit, 58 * unit);
  ctx.fillStyle = '#8b5e38';
  roundRectPath(ctx, stX - 36 * unit, chairY - 62 * unit, 72 * unit, 10 * unit, 4 * unit);
  ctx.fill();
  // Mug on side table
  ctx.fillStyle = '#faf5ec';
  ctx.fillRect(stX - 8 * unit, chairY - 82 * unit, 18 * unit, 20 * unit);
  ctx.strokeStyle = '#faf5ec';
  ctx.lineWidth = Math.max(2, 3 * unit);
  ctx.beginPath();
  ctx.arc(stX + 10 * unit, chairY - 72 * unit, 6 * unit, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
}

function drawStudyDesk(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const unit = Math.min(w, h) / 540;
  const floorY = h * 0.74;

  // Cool minimalist studio wall
  const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
  wallGrad.addColorStop(0, '#dfe5ec');
  wallGrad.addColorStop(1, '#cfd7e2');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, floorY);

  // Baseboard
  ctx.fillStyle = '#f4f6f9';
  ctx.fillRect(0, floorY - 14 * unit, w, 14 * unit);

  // Floor
  ctx.fillStyle = '#a89f94';
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = Math.max(1, 1.5 * unit);
  for (let i = 0; i <= 8; i++) {
    const x = (i / 8) * w;
    ctx.beginPath();
    ctx.moveTo(x, floorY);
    ctx.lineTo(w * 0.5 + (x - w * 0.5) * 1.4, h);
    ctx.stroke();
  }

  // Bookshelf on left wall
  const shelfX = w * 0.12;
  const shelfY = floorY * 0.24;
  const shelfW = 138 * unit;
  const shelfH = 18 * unit;
  ctx.fillStyle = '#7d5a3b';
  ctx.fillRect(shelfX, shelfY + 56 * unit, shelfW, 10 * unit);
  ctx.fillRect(shelfX, shelfY + 132 * unit, shelfW, 10 * unit);
  // Books
  const bookColors = ['#c95c48', '#3e6d73', '#e0a44d', '#546888', '#6a8e64', '#9e5c6b'];
  let bx = shelfX + 12 * unit;
  bookColors.forEach((c, i) => {
    const bw = (12 + (i % 3) * 4) * unit;
    const bh = (38 + ((i * 7) % 16)) * unit;
    ctx.fillStyle = c;
    ctx.fillRect(bx, shelfY + 56 * unit - bh, bw, bh);
    bx += bw + 3 * unit;
  });
  bx = shelfX + 18 * unit;
  for (let i = 0; i < 4; i++) {
    const bw = (16 + (i % 2) * 5) * unit;
    const bh = (36 + (i % 3) * 10) * unit;
    ctx.fillStyle = bookColors[(i + 2) % bookColors.length];
    ctx.fillRect(bx, shelfY + 132 * unit - bh, bw, bh);
    bx += bw + 4 * unit;
  }

  // Corkboard center-right
  const boardW = 130 * unit;
  const boardH = 88 * unit;
  const boardX = w * 0.52;
  const boardY = floorY * 0.18;
  ctx.fillStyle = '#6c4d32';
  ctx.fillRect(boardX, boardY, boardW, boardH);
  ctx.fillStyle = '#c9a273';
  ctx.fillRect(boardX + 7 * unit, boardY + 7 * unit, boardW - 14 * unit, boardH - 14 * unit);
  ctx.fillStyle = '#fef6c7';
  ctx.fillRect(boardX + 18 * unit, boardY + 16 * unit, 34 * unit, 34 * unit);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(boardX + 66 * unit, boardY + 22 * unit, 44 * unit, 42 * unit);
  ctx.fillStyle = '#e8472f';
  ctx.beginPath();
  ctx.arc(boardX + 35 * unit, boardY + 20 * unit, 3 * unit, 0, Math.PI * 2);
  ctx.arc(boardX + 88 * unit, boardY + 26 * unit, 3 * unit, 0, Math.PI * 2);
  ctx.fill();

  // Desk (center)
  const deskW = Math.min(w * 0.62, 420 * unit);
  const deskX = (w - deskW) / 2;
  const deskTopY = floorY - 82 * unit;
  const deskBottomY = floorY + 22 * unit;
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(deskX - 10 * unit, deskBottomY - 4 * unit, deskW + 20 * unit, 12 * unit);
  // Legs
  ctx.fillStyle = '#39414d';
  ctx.fillRect(deskX + 16 * unit, deskTopY + 14 * unit, 14 * unit, deskBottomY - deskTopY - 14 * unit);
  ctx.fillRect(deskX + deskW - 30 * unit, deskTopY + 14 * unit, 14 * unit, deskBottomY - deskTopY - 14 * unit);
  // Drawer unit
  ctx.fillStyle = '#8b6342';
  ctx.fillRect(deskX + deskW - 110 * unit, deskTopY + 14 * unit, 88 * unit, 76 * unit);
  ctx.fillStyle = '#755236';
  ctx.fillRect(deskX + deskW - 102 * unit, deskTopY + 24 * unit, 72 * unit, 26 * unit);
  ctx.fillRect(deskX + deskW - 102 * unit, deskTopY + 56 * unit, 72 * unit, 26 * unit);
  ctx.fillStyle = '#d6c1a2';
  ctx.fillRect(deskX + deskW - 76 * unit, deskTopY + 35 * unit, 20 * unit, 4 * unit);
  ctx.fillRect(deskX + deskW - 76 * unit, deskTopY + 67 * unit, 20 * unit, 4 * unit);
  // Desk top
  ctx.fillStyle = '#b4875d';
  roundRectPath(ctx, deskX, deskTopY, deskW, 16 * unit, 4 * unit);
  ctx.fill();

  // Monitor on desk
  const monW = 136 * unit;
  const monH = 84 * unit;
  const monX = w * 0.5 - monW * 0.5;
  const monY = deskTopY - monH - 22 * unit;
  ctx.fillStyle = '#252a32';
  ctx.fillRect(monX + monW * 0.42, monY + monH, monW * 0.16, 22 * unit);
  ctx.fillRect(monX + monW * 0.3, deskTopY - 6 * unit, monW * 0.4, 6 * unit);
  roundRectPath(ctx, monX, monY, monW, monH, 6 * unit);
  ctx.fill();
  ctx.fillStyle = '#38465e';
  ctx.fillRect(monX + 6 * unit, monY + 6 * unit, monW - 12 * unit, monH - 14 * unit);
  // Screen accent glow
  ctx.fillStyle = '#536e96';
  ctx.fillRect(monX + 14 * unit, monY + 14 * unit, monW * 0.45, 8 * unit);
  ctx.fillStyle = '#e8472f';
  ctx.fillRect(monX + 14 * unit, monY + 30 * unit, monW * 0.3, 6 * unit);

  // Desk lamp
  const dlX = deskX + 48 * unit;
  ctx.fillStyle = '#2e3440';
  ctx.fillRect(dlX - 18 * unit, deskTopY - 8 * unit, 36 * unit, 8 * unit);
  ctx.strokeStyle = '#2e3440';
  ctx.lineWidth = Math.max(3, 5 * unit);
  ctx.beginPath();
  ctx.moveTo(dlX, deskTopY - 8 * unit);
  ctx.lineTo(dlX - 14 * unit, deskTopY - 60 * unit);
  ctx.lineTo(dlX + 24 * unit, deskTopY - 94 * unit);
  ctx.stroke();
  ctx.fillStyle = '#e8472f';
  ctx.beginPath();
  ctx.arc(dlX + 30 * unit, deskTopY - 86 * unit, 18 * unit, Math.PI * 0.85, Math.PI * 1.95);
  ctx.fill();

  // Rolling studio chair (slightly offset so seat reads clearly)
  const chX = w * 0.43;
  const chY = deskBottomY + 18 * unit;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(chX, chY + 2 * unit, 44 * unit, 9 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2b303a';
  ctx.lineWidth = Math.max(3, 5 * unit);
  ctx.beginPath();
  ctx.moveTo(chX, chY - 40 * unit);
  ctx.lineTo(chX, chY - 4 * unit);
  ctx.moveTo(chX - 32 * unit, chY);
  ctx.lineTo(chX, chY - 10 * unit);
  ctx.lineTo(chX + 32 * unit, chY);
  ctx.stroke();
  ctx.fillStyle = '#334155';
  roundRectPath(ctx, chX - 38 * unit, chY - 46 * unit, 76 * unit, 18 * unit, 8 * unit);
  ctx.fill();
  roundRectPath(ctx, chX - 32 * unit, chY - 110 * unit, 64 * unit, 62 * unit, 14 * unit);
  ctx.fill();
  void shelfH;
}

function drawSunnyPark(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const unit = Math.min(w, h) / 540;
  const horizonY = h * 0.6;

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#5aa9e6');
  sky.addColorStop(1, '#cdeaff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 20 * unit);

  // Sun
  const sunX = w * 0.8;
  const sunY = h * 0.19;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 12 * unit, sunX, sunY, 110 * unit);
  sunGlow.addColorStop(0, 'rgba(255, 244, 179, 0.85)');
  sunGlow.addColorStop(1, 'rgba(255, 244, 179, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 110 * unit, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3a8';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 36 * unit, 0, Math.PI * 2);
  ctx.fill();

  // Clouds
  const drawCloud = (cx: number, cy: number, s: number) => {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(cx - 24 * s, cy, 18 * s, 0, Math.PI * 2);
    ctx.arc(cx, cy - 10 * s, 26 * s, 0, Math.PI * 2);
    ctx.arc(cx + 26 * s, cy - 2 * s, 20 * s, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCloud(w * 0.22, h * 0.2, 1.05 * unit);
  drawCloud(w * 0.54, h * 0.14, 0.82 * unit);

  // Far hills
  ctx.fillStyle = '#7bbf7d';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.quadraticCurveTo(w * 0.24, horizonY - 90 * unit, w * 0.55, horizonY - 12 * unit);
  ctx.quadraticCurveTo(w * 0.82, horizonY - 76 * unit, w, horizonY - 14 * unit);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Near meadow
  const grass = ctx.createLinearGradient(0, horizonY, 0, h);
  grass.addColorStop(0, '#6cb057');
  grass.addColorStop(1, '#4c8e3f');
  ctx.fillStyle = grass;
  ctx.fillRect(0, horizonY + 8 * unit, w, h - horizonY);

  // Winding path
  ctx.fillStyle = '#e5cfa3';
  ctx.beginPath();
  ctx.moveTo(w * 0.44, horizonY + 8 * unit);
  ctx.quadraticCurveTo(w * 0.36, h * 0.78, w * 0.18, h);
  ctx.lineTo(w * 0.82, h);
  ctx.quadraticCurveTo(w * 0.58, h * 0.78, w * 0.54, horizonY + 8 * unit);
  ctx.closePath();
  ctx.fill();

  // Trees
  const drawTree = (tx: number, ty: number, scale: number) => {
    const s = scale * unit;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(tx, ty + 4 * s, 44 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6c492d';
    ctx.fillRect(tx - 10 * s, ty - 76 * s, 20 * s, 80 * s);
    ctx.fillStyle = '#3d7d3f';
    ctx.beginPath();
    ctx.arc(tx - 24 * s, ty - 86 * s, 32 * s, 0, Math.PI * 2);
    ctx.arc(tx + 24 * s, ty - 86 * s, 32 * s, 0, Math.PI * 2);
    ctx.arc(tx, ty - 116 * s, 40 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#58a151';
    ctx.beginPath();
    ctx.arc(tx - 10 * s, ty - 122 * s, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  };
  drawTree(w * 0.15, horizonY + 52 * unit, 1.05);
  drawTree(w * 0.87, horizonY + 46 * unit, 0.92);

  // Park bench (center-left)
  const bx = w * 0.58;
  const by = horizonY + 76 * unit;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(bx, by + 4 * unit, 68 * unit, 8 * unit, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2d3748';
  ctx.fillRect(bx - 52 * unit, by - 46 * unit, 7 * unit, 48 * unit);
  ctx.fillRect(bx + 45 * unit, by - 46 * unit, 7 * unit, 48 * unit);
  ctx.fillStyle = '#9c663d';
  ctx.fillRect(bx - 60 * unit, by - 46 * unit, 120 * unit, 11 * unit);
  ctx.fillRect(bx - 60 * unit, by - 31 * unit, 120 * unit, 11 * unit);
  ctx.fillRect(bx - 62 * unit, by - 16 * unit, 124 * unit, 8 * unit);
}

function drawCityStreet(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const unit = Math.min(w, h) / 540;
  const sidewalkY = h * 0.72;
  const roadY = h * 0.83;

  // Evening twilight sky
  const sky = ctx.createLinearGradient(0, 0, 0, sidewalkY);
  sky.addColorStop(0, '#2a375e');
  sky.addColorStop(0.65, '#4e5d8f');
  sky.addColorStop(1, '#d88c77');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, sidewalkY);

  // Background skyline silhouette
  const bldgs = [
    [0.0, 0.14, 0.48, '#2b3248'],
    [0.12, 0.16, 0.62, '#343c56'],
    [0.26, 0.14, 0.4, '#242b3d'],
    [0.38, 0.18, 0.56, '#39425e'],
    [0.54, 0.14, 0.68, '#282f44'],
    [0.66, 0.16, 0.46, '#363f5b'],
    [0.8, 0.13, 0.58, '#252c40'],
    [0.9, 0.12, 0.44, '#323a53'],
  ] as const;
  bldgs.forEach(([xf, wf, hf, col], idx) => {
    const bx = xf * w;
    const bw = wf * w;
    const bh = hf * sidewalkY;
    const by = sidewalkY - bh;
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw, bh);
    // Warm lit windows
    ctx.fillStyle = 'rgba(255, 228, 152, 0.72)';
    const cols = Math.max(2, Math.floor(bw / (22 * unit)));
    const rows = Math.max(3, Math.floor(bh / (28 * unit)));
    const ww = 7 * unit;
    const wh = 10 * unit;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r * 7 + c * 3 + idx * 5) % 3 !== 0) {
          ctx.fillRect(bx + 10 * unit + c * ((bw - 20 * unit) / cols), by + 14 * unit + r * 24 * unit, ww, wh);
        }
      }
    }
  });

  // Sidewalk
  ctx.fillStyle = '#9aa1ab';
  ctx.fillRect(0, sidewalkY, w, roadY - sidewalkY);
  ctx.fillStyle = '#737982';
  ctx.fillRect(0, roadY - 7 * unit, w, 7 * unit);

  // Sidewalk joints
  ctx.strokeStyle = 'rgba(40,44,52,0.25)';
  ctx.lineWidth = Math.max(1, 1.5 * unit);
  for (let i = 0; i <= 10; i++) {
    const sx = (i / 10) * w;
    ctx.beginPath();
    ctx.moveTo(sx, sidewalkY);
    ctx.lineTo(sx - 18 * unit, roadY);
    ctx.stroke();
  }

  // Asphalt road
  ctx.fillStyle = '#31353e';
  ctx.fillRect(0, roadY, w, h - roadY);
  // Dashed lane stripe
  ctx.fillStyle = '#e7c65d';
  const stripeW = 48 * unit;
  const gap = 36 * unit;
  const midRoadY = roadY + (h - roadY) * 0.48;
  for (let x = 12 * unit; x < w; x += stripeW + gap) {
    ctx.fillRect(x, midRoadY, stripeW, Math.max(4, 7 * unit));
  }

  // Street lamps
  [0.24, 0.78].forEach((xf) => {
    const lx = xf * w;
    const ly = sidewalkY + 14 * unit;
    const topY = sidewalkY - 190 * unit;
    const glow = ctx.createRadialGradient(lx + 16 * unit, topY + 6 * unit, 6 * unit, lx + 16 * unit, topY + 6 * unit, 96 * unit);
    glow.addColorStop(0, 'rgba(255, 224, 140, 0.55)');
    glow.addColorStop(1, 'rgba(255, 224, 140, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx + 16 * unit, topY + 6 * unit, 96 * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f232c';
    ctx.fillRect(lx - 4 * unit, topY, 8 * unit, ly - topY);
    ctx.fillRect(lx - 4 * unit, topY, 26 * unit, 6 * unit);
    ctx.fillStyle = '#fff0b3';
    ctx.beginPath();
    ctx.arc(lx + 18 * unit, topY + 9 * unit, 7 * unit, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawTheaterStage(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const unit = Math.min(w, h) / 540;
  const deckY = h * 0.72;

  // Dark stage backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, deckY);
  bg.addColorStop(0, '#101219');
  bg.addColorStop(1, '#252938');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, deckY);

  // Wooden stage floor
  const wood = ctx.createLinearGradient(0, deckY, 0, h);
  wood.addColorStop(0, '#8f5d38');
  wood.addColorStop(1, '#58371f');
  ctx.fillStyle = wood;
  ctx.fillRect(0, deckY, w, h - deckY);

  ctx.strokeStyle = 'rgba(30,15,5,0.32)';
  ctx.lineWidth = Math.max(1, 1.5 * unit);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12 - 0.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + t * w * 1.1, deckY);
    ctx.lineTo(w * 0.5 + t * w * 1.8, h);
    ctx.stroke();
  }

  // Spotlight cone & floor pool
  ctx.save();
  const cone = ctx.createLinearGradient(w * 0.5, 0, w * 0.5, deckY + 60 * unit);
  cone.addColorStop(0, 'rgba(255, 240, 195, 0.34)');
  cone.addColorStop(1, 'rgba(255, 240, 195, 0.05)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(w * 0.44, 0);
  ctx.lineTo(w * 0.56, 0);
  ctx.lineTo(w * 0.74, deckY + 80 * unit);
  ctx.lineTo(w * 0.26, deckY + 80 * unit);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 236, 179, 0.28)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, deckY + (h - deckY) * 0.38, Math.min(w * 0.28, 250 * unit), (h - deckY) * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Velvet curtains left & right
  const curtW = Math.min(w * 0.19, 175 * unit);
  const drawCurtain = (side: 'left' | 'right') => {
    const folds = 4;
    const fw = curtW / folds;
    for (let i = 0; i < folds; i++) {
      const x = side === 'left' ? i * fw : w - (i + 1) * fw;
      ctx.fillStyle = i % 2 === 0 ? '#7c1a24' : '#9c2430';
      ctx.fillRect(x, 0, fw + 1, deckY + 18 * unit);
    }
    ctx.fillStyle = '#5a1118';
    ctx.fillRect(side === 'left' ? curtW - 8 * unit : w - curtW, 0, 8 * unit, deckY + 18 * unit);
  };
  drawCurtain('left');
  drawCurtain('right');

  // Top valance
  ctx.fillStyle = '#8b1e28';
  ctx.fillRect(0, 0, w, 34 * unit);
  ctx.fillStyle = '#d4aa4c';
  ctx.fillRect(0, 32 * unit, w, 4 * unit);
}

function drawSunsetBeach(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const unit = Math.min(w, h) / 540;
  const horizonY = h * 0.54;
  const shoreY = h * 0.74;

  // Sunset sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#3e4e88');
  sky.addColorStop(0.45, '#d66d68');
  sky.addColorStop(0.85, '#f6a868');
  sky.addColorStop(1, '#ffe099');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY);

  // Sun
  const sx = w * 0.52;
  ctx.fillStyle = '#fff5c2';
  ctx.beginPath();
  ctx.arc(sx, horizonY - 22 * unit, 52 * unit, 0, Math.PI * 2);
  ctx.fill();

  // Ocean
  const sea = ctx.createLinearGradient(0, horizonY, 0, shoreY);
  sea.addColorStop(0, '#e38767');
  sea.addColorStop(0.3, '#3c6e91');
  sea.addColorStop(1, '#2a5678');
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizonY, w, shoreY - horizonY);

  // Sun shimmer on water
  ctx.fillStyle = 'rgba(255, 238, 178, 0.6)';
  for (let i = 0; i < 8; i++) {
    const ry = horizonY + 8 * unit + i * ((shoreY - horizonY) / 9);
    const rw = (96 - i * 6) * unit;
    ctx.fillRect(sx - rw / 2, ry, rw, 4 * unit);
  }

  // Foam line
  ctx.fillStyle = 'rgba(255, 248, 240, 0.78)';
  ctx.beginPath();
  ctx.moveTo(0, shoreY);
  ctx.quadraticCurveTo(w * 0.25, shoreY - 10 * unit, w * 0.5, shoreY + 4 * unit);
  ctx.quadraticCurveTo(w * 0.75, shoreY + 14 * unit, w, shoreY - 2 * unit);
  ctx.lineTo(w, shoreY + 12 * unit);
  ctx.lineTo(0, shoreY + 12 * unit);
  ctx.closePath();
  ctx.fill();

  // Sand
  const sand = ctx.createLinearGradient(0, shoreY, 0, h);
  sand.addColorStop(0, '#e5b982');
  sand.addColorStop(1, '#c9935c');
  ctx.fillStyle = sand;
  ctx.fillRect(0, shoreY + 6 * unit, w, h - shoreY);

  // Palm silhouette on right edge
  const px = w * 0.9;
  const py = h * 0.94;
  ctx.strokeStyle = '#2c2224';
  ctx.lineWidth = Math.max(8, 18 * unit);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.quadraticCurveTo(px - 36 * unit, h * 0.56, px - 68 * unit, h * 0.28);
  ctx.stroke();
  const topX = px - 68 * unit;
  const topY = h * 0.28;
  ctx.lineWidth = Math.max(5, 11 * unit);
  [
    [-90, -20],
    [-80, 32],
    [-34, -56],
    [32, -46],
    [68, 2],
    [40, 44],
  ].forEach(([dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + dx * 0.5 * unit, topY + dy * 0.3 * unit - 18 * unit, topX + dx * unit, topY + dy * unit);
    ctx.stroke();
  });
}

function drawStoryboardGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const unit = Math.min(w, h) / 540;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h);

  // Fine grid
  const step = Math.max(24, Math.round(48 * unit));
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
  ctx.lineWidth = 1;
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }

  // Subtle perspective rays from center horizon
  const vpX = w * 0.5;
  const vpY = h * 0.55;
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.2)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 12; i++) {
    const tx = (i / 12) * w;
    ctx.beginPath();
    ctx.moveTo(vpX, vpY);
    ctx.lineTo(tx, h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, vpY + 0.5);
  ctx.lineTo(w, vpY + 0.5);
  ctx.strokeStyle = 'rgba(232, 71, 47, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Rule of thirds dashed guides
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.34)';
  ctx.lineWidth = 1;
  [w / 3, (w * 2) / 3].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  });
  [h / 3, (h * 2) / 3].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  });
  ctx.restore();

  // Vanishing point crosshair
  ctx.strokeStyle = 'rgba(232, 71, 47, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(vpX, vpY, 6 * unit, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawBackgroundTemplate(
  ctx: CanvasRenderingContext2D,
  id: BackgroundTemplateId,
  w: number,
  h: number,
  nightRoomImg?: HTMLImageElement | null,
): void {
  if (id === 'none') return;
  if (id === 'night-room') {
    if (nightRoomImg) {
      const rect = computeImageFitRect(
        nightRoomImg.naturalWidth || nightRoomImg.width,
        nightRoomImg.naturalHeight || nightRoomImg.height,
        w,
        h,
        'cover',
      );
      ctx.drawImage(nightRoomImg, rect.x, rect.y, rect.w, rect.h);
    }
    return;
  }
  switch (id) {
    case 'cozy-room':
      drawCozyRoom(ctx, w, h);
      break;
    case 'study-desk':
      drawStudyDesk(ctx, w, h);
      break;
    case 'sunny-park':
      drawSunnyPark(ctx, w, h);
      break;
    case 'city-street':
      drawCityStreet(ctx, w, h);
      break;
    case 'theater-stage':
      drawTheaterStage(ctx, w, h);
      break;
    case 'sunset-beach':
      drawSunsetBeach(ctx, w, h);
      break;
    case 'storyboard-grid':
      drawStoryboardGrid(ctx, w, h);
      break;
  }
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load background image'));
    img.src = src;
  });
}

const thumbCache = new Map<string, string>();

export function getBackgroundTemplateThumbUrl(
  id: BackgroundTemplateId,
  thumbW = 240,
  thumbH = 135,
): string | null {
  if (id === 'none') return null;
  if (id === 'night-room') return NIGHT_ROOM_BG;
  const key = `${id}:${thumbW}x${thumbH}`;
  const cached = thumbCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = thumbW;
  c.height = thumbH;
  const g = c.getContext('2d');
  if (!g) return null;
  drawBackgroundTemplate(g, id, thumbW, thumbH);
  const url = c.toDataURL('image/png');
  c.width = 0;
  c.height = 0;
  thumbCache.set(key, url);
  return url;
}

export async function renderBackgroundTemplateToCanvas(
  id: BackgroundTemplateId,
  w: number,
  h: number,
): Promise<HTMLCanvasElement | null> {
  if (id === 'none') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) {
    c.width = 0;
    c.height = 0;
    return null;
  }
  if (id === 'night-room') {
    const img = await loadImageElement(NIGHT_ROOM_BG);
    drawBackgroundTemplate(g, id, w, h, img);
  } else {
    drawBackgroundTemplate(g, id, w, h);
  }
  return c;
}
