import type { CharacterLook, CharacterPose, SavedAsset, SpeechBubbleSpec } from '../types/studio';
import { IDB } from '../utils/storage';

const ASSET_PREFIX = 'asset:';

export async function listSavedAssets(): Promise<SavedAsset[]> {
  const all = await IDB.list<SavedAsset>(ASSET_PREFIX);
  return all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function saveObjectAssetToIDB(name: string, bmp: HTMLCanvasElement): Promise<SavedAsset> {
  const id = 'a_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const asset: SavedAsset = {
    id,
    kind: 'object',
    name: (name || 'Object').trim() || 'Object',
    thumbUrl: bmp.toDataURL('image/png'),
    w: bmp.width,
    h: bmp.height,
    createdAt: Date.now(),
  };
  await IDB.putK(ASSET_PREFIX + id, asset);
  return asset;
}

export async function saveCharacterAssetToIDB(
  name: string,
  look: CharacterLook,
  pose: CharacterPose,
  thumbUrl: string,
): Promise<SavedAsset> {
  const id = 'a_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const asset: SavedAsset = {
    id,
    kind: 'character',
    name: (name || 'Character').trim() || 'Character',
    thumbUrl,
    w: 240,
    h: 280,
    look: Object.assign({}, look),
    pose: Object.assign({}, pose),
    createdAt: Date.now(),
  };
  await IDB.putK(ASSET_PREFIX + id, asset);
  return asset;
}

export async function deleteSavedAsset(id: string): Promise<void> {
  await IDB.delK(ASSET_PREFIX + id);
}

export function renderSpeechBubbleToCanvas(spec: SpeechBubbleSpec): HTMLCanvasElement {
  const fontSize = Math.max(14, Math.min(64, spec.fontSize || 22));
  const probe = document.createElement('canvas').getContext('2d')!;
  const font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  probe.font = font;

  const rawLines = (spec.text || 'Hello!').split(/\r?\n/);
  const maxWrapW = Math.max(180, Math.min(440, fontSize * 12));
  const lines: string[] = [];
  rawLines.forEach((raw) => {
    const words = raw.split(/\s+/);
    let cur = '';
    words.forEach((w) => {
      const test = cur ? `${cur} ${w}` : w;
      if (probe.measureText(test).width <= maxWrapW || !cur) {
        cur = test;
      } else {
        lines.push(cur);
        cur = w;
      }
    });
    if (cur) lines.push(cur);
  });
  if (!lines.length) lines.push('Hello!');

  const lineH = Math.round(fontSize * 1.28);
  const textW = Math.max(60, ...lines.map((l) => probe.measureText(l).width));
  const padX = Math.round(fontSize * 1.15);
  const padY = Math.round(fontSize * 0.85);
  const bw = Math.round(textW + padX * 2);
  const bh = Math.round(lines.length * lineH + padY * 2);
  const tailH = spec.style === 'caption' ? 8 : Math.round(Math.max(24, fontSize * 1.25));
  const margin = 16;

  const isTopTail = spec.tail === 'top-left' || spec.tail === 'top-right';
  const isRightTail = spec.tail === 'bottom-right' || spec.tail === 'top-right';
  const bx = margin;
  const by = isTopTail ? margin + tailH : margin;

  const c = document.createElement('canvas');
  c.width = bw + margin * 2;
  c.height = bh + tailH + margin * 2;
  const g = c.getContext('2d')!;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  const r = Math.min(24, bh * 0.36);

  if (spec.style === 'shout') {
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const spikes = 16;
    g.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i * Math.PI) / spikes;
      const radScale = i % 2 === 0 ? 1.14 : 0.84;
      const px = cx + Math.cos(ang) * (bw * 0.52) * radScale;
      const py = cy + Math.sin(ang) * (bh * 0.56) * radScale;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fillStyle = spec.fillColor;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = spec.strokeColor;
    g.stroke();
  } else if (spec.style === 'thought') {
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const lobes = 10;
    g.fillStyle = spec.fillColor;
    g.strokeStyle = spec.strokeColor;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(bx + 4, by + 4, bw - 8, bh - 8, r);
    g.fill();
    for (let i = 0; i < lobes; i++) {
      const t = (i / lobes) * Math.PI * 2;
      const lx = cx + Math.cos(t) * (bw * 0.43);
      const ly = cy + Math.sin(t) * (bh * 0.41);
      g.beginPath();
      g.arc(lx, ly, Math.min(28, bh * 0.34), 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.roundRect(bx + 2, by + 2, bw - 4, bh - 4, r);
    g.fill();

    // Thought dots
    const tx0 = isRightTail ? bx + bw * 0.72 : bx + bw * 0.28;
    const dirY = isTopTail ? -1 : 1;
    const dirX = isRightTail ? 1 : -1;
    const baseEdgeY = isTopTail ? by : by + bh;
    [
      [tx0 + dirX * 6, baseEdgeY + dirY * 12, 7],
      [tx0 + dirX * 16, baseEdgeY + dirY * 26, 4.5],
    ].forEach(([dx, dy, rad]) => {
      g.beginPath();
      g.arc(dx, dy, rad, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 3;
      g.stroke();
    });
  } else {
    g.beginPath();
    if (spec.style === 'caption') {
      g.roundRect(bx, by, bw, bh, 10);
    } else {
      const txBase = isRightTail ? bx + bw * 0.72 : bx + bw * 0.28;
      const txTip = isRightTail ? bx + bw * 0.84 : bx + bw * 0.16;
      const spread = Math.min(20, bw * 0.14);
      g.moveTo(bx + r, by);
      if (isTopTail) {
        g.lineTo(txBase - spread, by);
        g.lineTo(txTip, by - tailH);
        g.lineTo(txBase + spread, by);
      }
      g.lineTo(bx + bw - r, by);
      g.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
      g.lineTo(bx + bw, by + bh - r);
      g.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
      if (!isTopTail) {
        g.lineTo(txBase + spread, by + bh);
        g.lineTo(txTip, by + bh + tailH);
        g.lineTo(txBase - spread, by + bh);
      }
      g.lineTo(bx + r, by + bh);
      g.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
      g.lineTo(bx, by + r);
      g.quadraticCurveTo(bx, by, bx + r, by);
    }
    g.closePath();
    g.fillStyle = spec.fillColor;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = spec.strokeColor;
    g.stroke();
  }

  g.fillStyle = spec.textColor;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const startY = by + padY + lineH / 2;
  lines.forEach((line, idx) => {
    g.fillText(line, bx + bw / 2, startY + idx * lineH);
  });

  return c;
}
