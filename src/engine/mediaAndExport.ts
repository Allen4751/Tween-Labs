import type { AudioTrackClip, FrameData, PaperBgMode, SceneNode } from '../types/studio';
import { buildGIF, buildZip, triggerDownload } from '../utils/encoders';

export function isSmallScreen(): boolean {
  return window.innerWidth <= 900 || window.matchMedia('(pointer:coarse)').matches;
}

export function memBudget(): number {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const dm = nav.deviceMemory;
  const mb = isSmallScreen() ? (dm ? Math.min(dm * 35, 160) : 100) : dm ? Math.min(dm * 80, 500) : 320;
  return mb;
}

export function estFrameMB(w: number, h: number, nLayers: number): number {
  return (w * h * 4 * Math.max(1, nLayers)) / 1048576;
}

function addNodeBytes(n: SceneNode, seen: Set<HTMLCanvasElement>): number {
  let bytes = 0;
  if (n.bmp && n.bmp.width > 0 && n.bmp.height > 0 && !seen.has(n.bmp)) {
    seen.add(n.bmp);
    bytes += n.bmp.width * n.bmp.height * 4;
  }
  if (n._outCache && n._outCache.bmp && n._outCache.bmp.width > 0 && !seen.has(n._outCache.bmp)) {
    seen.add(n._outCache.bmp);
    bytes += n._outCache.bmp.width * n._outCache.bmp.height * 4;
  }
  if (n.kids && n.kids.length) {
    for (const k of n.kids) bytes += addNodeBytes(k, seen);
  }
  return bytes;
}

export function estimateFramesBytes(frames: FrameData[]): number {
  const seen = new Set<HTMLCanvasElement>();
  let bytes = 0;
  for (const f of frames) {
    for (const L of f.layers) {
      if (L.width > 0 && L.height > 0 && !seen.has(L)) {
        seen.add(L);
        bytes += L.width * L.height * 4;
      }
      if (L._objs && L._objs.length) {
        for (const o of L._objs) bytes += addNodeBytes(o, seen);
      }
    }
  }
  return bytes;
}

export function projectMemMB(frames: FrameData[], _w: number, _h: number, extraBytes = 0): number {
  return (estimateFramesBytes(frames) + Math.max(0, extraBytes)) / 1048576;
}

export function importCap(frames: FrameData[], w: number, h: number, extraBytes = 0) {
  const budget = memBudget();
  const used = projectMemMB(frames, w, h, extraBytes);
  const per = estFrameMB(w, h, 2);
  const room = Math.max(16, budget - used);
  const cap = Math.max(8, Math.floor(room / Math.max(0.1, per)));
  return { cap: Math.min(300, cap), per, budget, used };
}

export function fitSize(sw: number, sh: number, mw: number, mh: number): { w: number; h: number } {
  const k = Math.min(mw / Math.max(1, sw), mh / Math.max(1, sh), 1);
  return { w: Math.max(1, Math.round(sw * k)), h: Math.max(1, Math.round(sh * k)) };
}

export function encodeWavMono(ch: Float32Array, sr: number): Blob {
  const n = ch.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, t: string) => {
    for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, ch[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export async function shrinkAudioBlob(blob: Blob): Promise<Blob> {
  if (!isSmallScreen() || blob.size <= 1500000) return blob;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return blob;
  const cx = new Ctx();
  try {
    const dec = await cx.decodeAudioData(await blob.arrayBuffer());
    const sr = 22050;
    const dur = Math.min(dec.duration, 180);
    const len = Math.max(1, Math.ceil(dur * sr));
    const off = new OfflineAudioContext(1, len, sr);
    const src = off.createBufferSource();
    src.buffer = dec;
    src.connect(off.destination);
    src.start(0);
    const ren = await off.startRendering();
    const wav = encodeWavMono(ren.getChannelData(0), sr);
    return wav.size < blob.size ? wav : blob;
  } catch {
    return blob;
  } finally {
    cx.close().catch(() => {});
  }
}

export async function decodeAudioAndPeaks(blob: Blob, bins = 400): Promise<{ buf: AudioBuffer | null; peaks: Float32Array | null }> {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return { buf: null, peaks: null };
  const cx = new Ctx();
  try {
    const dec = await cx.decodeAudioData(await blob.arrayBuffer());
    const ch = dec.getChannelData(0);
    const step = Math.max(1, Math.floor(ch.length / bins));
    const pk = new Float32Array(bins);
    for (let i = 0; i < bins; i++) {
      let m = 0;
      const o = i * step;
      for (let k = 0; k < step && o + k < ch.length; k++) {
        const v = Math.abs(ch[o + k]);
        if (v > m) m = v;
      }
      pk[i] = m;
    }
    return { buf: dec, peaks: pk };
  } catch {
    return { buf: null, peaks: null };
  } finally {
    cx.close().catch(() => {});
  }
}

export function computeVisemes(
  audBuf: AudioBuffer,
  frames: FrameData[],
  fps: number,
  audStartFrame: number,
  audTrim: number,
  sens: number,
): string[] {
  const ch = audBuf.getChannelData(0);
  const sr = audBuf.sampleRate;
  const perF = Math.max(1, Math.floor(sr / fps));
  const ticks: number[] = [0];
  frames.forEach((f) => ticks.push(ticks[ticks.length - 1] + (f.hold || 1)));
  const totalT = ticks[ticks.length - 1];
  const rms = new Float32Array(totalT);
  const zc = new Float32Array(totalT);
  let mx = 1e-6;
  const t0 = audStartFrame - 1;
  for (let i = 0; i < totalT; i++) {
    const tm = (i - t0) / fps + audTrim;
    if (tm < 0) continue;
    const o = Math.floor(tm * sr);
    if (o >= ch.length) continue;
    let s = 0;
    let z = 0;
    let p = ch[o];
    const n = Math.min(perF, ch.length - o);
    for (let k = 0; k < n; k++) {
      const v = ch[o + k];
      s += v * v;
      if ((v >= 0) !== (p >= 0)) z++;
      p = v;
    }
    rms[i] = Math.sqrt(s / n);
    zc[i] = z / n;
    if (rms[i] > mx) mx = rms[i];
  }
  const out: string[] = [];
  for (let fi = 0; fi < frames.length; fi++) {
    const a = ticks[fi];
    const b = ticks[fi + 1];
    let r = 0;
    let z = 0;
    for (let t = a; t < b; t++) {
      r += rms[t];
      z += zc[t];
    }
    r /= b - a;
    z /= b - a;
    const lv = (r / mx) * sens;
    let k = 'A';
    if (lv >= 0.08) {
      if (lv < 0.22) k = z > 0.16 ? 'G' : 'B';
      else if (lv < 0.48) k = z > 0.13 ? 'G' : z < 0.06 ? 'F' : 'C';
      else k = z < 0.08 ? 'E' : 'D';
    }
    out.push(k);
  }
  return out;
}

export async function exportGifFromFrames(
  frames: FrameData[],
  renderFn: (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => void,
  w: number,
  h: number,
  fps: number,
  name: string,
  onProgress?: (cur: number, total: number) => void,
  shouldCancel?: () => boolean,
): Promise<boolean> {
  const s = Math.min(1, 560 / Math.max(w, h));
  const W2 = Math.max(2, (Math.round(w * s) + 1) & ~1);
  const H2 = Math.max(2, (Math.round(h * s) + 1) & ~1);
  const c = document.createElement('canvas');
  c.width = W2;
  c.height = H2;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const pal = new Uint8Array(768);
  for (let i = 0; i < 216; i++) {
    pal[i * 3] = Math.round(((i / 36) | 0) * 51);
    pal[i * 3 + 1] = Math.round((((i / 6) | 0) % 6) * 51);
    pal[i * 3 + 2] = Math.round((i % 6) * 51);
  }
  const grays = 39;
  for (let j = 0; j < grays; j++) {
    const v = Math.round((j * 255) / (grays - 1));
    pal[(216 + j) * 3] = v;
    pal[(216 + j) * 3 + 1] = v;
    pal[(216 + j) * 3 + 2] = v;
  }
  pal[255 * 3] = pal[255 * 3 + 1] = pal[255 * 3 + 2] = 255;

  const qCol = (r: number, gr: number, b: number) => {
    if (Math.abs(r - gr) < 12 && Math.abs(gr - b) < 12) {
      return 216 + Math.min(grays - 1, Math.round((((r + gr + b) / 3) * (grays - 1)) / 255));
    }
    return Math.round((r * 5) / 255) * 36 + Math.round((gr * 5) / 255) * 6 + Math.round((b * 5) / 255);
  };

  const imgs: Uint8Array[] = [];
  const del: number[] = [];
  for (let i = 0; i < frames.length; i++) {
    if (shouldCancel?.()) return false;
    const f = frames[i];
    renderFn(f, i, tmp, false);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W2, H2);
    g.drawImage(tmp, 0, 0, W2, H2);
    const d = g.getImageData(0, 0, W2, H2).data;
    const idx = new Uint8Array(W2 * H2);
    for (let p = 0; p < idx.length; p++) {
      idx[p] = qCol(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]);
    }
    imgs.push(idx);
    del.push(Math.max(2, Math.round(((f.hold || 1) * 100) / fps)));
    if (onProgress) onProgress(i + 1, frames.length);
    if (i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
  }
  if (shouldCancel?.()) return false;
  const gif = buildGIF(imgs, W2, H2, pal, del);
  triggerDownload(`${name || 'animation'}.gif`, new Blob([new Uint8Array(gif)], { type: 'image/gif' }));
  return true;
}

export async function exportPngZipFromFrames(
  frames: FrameData[],
  renderFn: (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => void,
  w: number,
  h: number,
  name: string,
  onProgress?: (cur: number, total: number) => void,
  shouldCancel?: () => boolean,
): Promise<boolean> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const files: { name: string; data: Uint8Array }[] = [];
  for (let i = 0; i < frames.length; i++) {
    if (shouldCancel?.()) return false;
    renderFn(frames[i], i, c, false);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
    if (blob) {
      files.push({
        name: `frame_${String(i + 1).padStart(4, '0')}.png`,
        data: new Uint8Array(await blob.arrayBuffer()),
      });
    }
    if (onProgress) onProgress(i + 1, frames.length);
  }
  if (shouldCancel?.()) return false;
  triggerDownload(`${name || 'animation'}_pngs.zip`, buildZip(files));
  return true;
}

export async function exportSpriteSheetFromFrames(
  frames: FrameData[],
  renderFn: (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => void,
  w: number,
  h: number,
  name: string,
  onProgress?: (cur: number, total: number) => void,
  shouldCancel?: () => boolean,
): Promise<{ cols: number; rows: number; tileW: number; tileH: number } | null> {
  const n = Math.max(1, frames.length);
  const cols = Math.min(8, Math.max(1, Math.ceil(Math.sqrt(n))));
  const rows = Math.ceil(n / cols);
  const maxDim = 8192;
  const scale = Math.min(1, maxDim / Math.max(1, cols * w), maxDim / Math.max(1, rows * h));
  const tileW = Math.max(16, Math.floor(w * scale));
  const tileH = Math.max(16, Math.floor(h * scale));

  const sheet = document.createElement('canvas');
  sheet.width = tileW * cols;
  sheet.height = tileH * rows;
  const sg = sheet.getContext('2d')!;

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;

  for (let i = 0; i < frames.length; i++) {
    if (shouldCancel?.()) return null;
    renderFn(frames[i], i, tmp, false);
    const cx = (i % cols) * tileW;
    const cy = Math.floor(i / cols) * tileH;
    sg.drawImage(tmp, cx, cy, tileW, tileH);
    if (onProgress) onProgress(i + 1, frames.length);
    if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
  }
  if (shouldCancel?.()) return null;
  const blob = await new Promise<Blob | null>((res) => sheet.toBlob(res, 'image/png'));
  if (!blob) return null;
  triggerDownload(`${name || 'animation'}_sheet_${cols}x${rows}_${tileW}x${tileH}.png`, blob);
  return { cols, rows, tileW, tileH };
}

export async function exportVideoFromFrames(opts: {
  fmt: 'webm' | 'mp4';
  frames: FrameData[];
  renderFn: (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => void;
  w: number;
  h: number;
  fps: number;
  name: string;
  audBlob: Blob | null;
  audVol: number;
  audStartFrame: number;
  audTrim: number;
  extraTracks: AudioTrackClip[];
  onProgress?: (cur: number, total: number) => void;
  shouldCancel?: () => boolean;
}): Promise<string | null> {
  const { fmt, frames, renderFn, w, h, fps, name, audBlob, audVol, audStartFrame, audTrim, extraTracks, onProgress, shouldCancel } = opts;
  const mp4 = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'];
  const webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const list = fmt === 'mp4' ? [...mp4, ...webm] : [...webm, ...mp4];
  const mime = list.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));
  if (!mime) return null;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const stream = c.captureStream(fps);
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };

  let ac: AudioContext | null = null;
  const cleanups: (() => void)[] = [];
  if (audBlob || extraTracks.length) {
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac = new AC();
      const dst = ac.createMediaStreamDestination();
      const addClip = async (blob: Blob, off: number, trim: number, trimEnd: number, vol: number) => {
        if (!ac) return;
        const buf = await ac.decodeAudioData(await blob.arrayBuffer());
        const src = ac.createBufferSource();
        src.buffer = buf;
        const gn = ac.createGain();
        gn.gain.value = vol;
        src.connect(gn).connect(dst);
        const start = ac.currentTime + Math.max(0, off);
        const skip = Math.max(0, trim - Math.min(0, off));
        const dur = Math.max(0.05, buf.duration - skip - (trimEnd || 0));
        if (skip < buf.duration) src.start(start, skip, dur);
        cleanups.push(() => {
          try {
            src.stop();
          } catch {
            // ignore
          }
        });
      };
      if (audBlob) await addClip(audBlob, (audStartFrame - 1) / fps, audTrim, 0, audVol);
      for (const tr of extraTracks) await addClip(tr.blob, tr.offset, tr.trim || 0, tr.trimEnd || 0, tr.vol);
      dst.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // proceed video-only if audio mix fails
    }
  }

  const chunks: BlobPart[] = [];
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const done = new Promise<Blob>((res) => {
    rec.onstop = () => res(new Blob(chunks, { type: mime.split(';')[0] }));
  });
  rec.start();
  let cancelled = false;
  for (let i = 0; i < frames.length; i++) {
    if (shouldCancel?.()) {
      cancelled = true;
      break;
    }
    renderFn(frames[i], i, c, false);
    if (track.requestFrame) track.requestFrame();
    if (onProgress) onProgress(i + 1, frames.length);
    await new Promise((r) => setTimeout(r, ((frames[i].hold || 1) * 1000) / fps));
  }
  rec.stop();
  cleanups.forEach((fn) => fn());
  if (ac) ac.close().catch(() => {});
  await done;
  if (cancelled || shouldCancel?.()) return 'cancelled';
  const out = new Blob(chunks, { type: mime.split(';')[0] });
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';
  triggerDownload(`${name || 'animation'}.${ext}`, out);
  return ext;
}

export function makeFrameThumb(
  frame: FrameData | undefined,
  renderFn: (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => void,
  w: number,
  h: number,
  paperBg: PaperBgMode = 'white',
): string {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 90;
  const g = c.getContext('2d')!;
  g.fillStyle = paperBg === 'slate' ? '#1e2430' : paperBg === 'cream' ? '#faf3e3' : '#fff';
  g.fillRect(0, 0, 160, 90);
  if (frame) {
    const t = document.createElement('canvas');
    t.width = w;
    t.height = h;
    renderFn(frame, 0, t, false);
    g.drawImage(t, 0, 0, 160, 90);
  }
  return c.toDataURL('image/png');
}
