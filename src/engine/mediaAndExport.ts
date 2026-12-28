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
  if (n._shadowCache && n._shadowCache.bmp && n._shadowCache.bmp.width > 0 && !seen.has(n._shadowCache.bmp)) {
    seen.add(n._shadowCache.bmp);
    bytes += n._shadowCache.bmp.width * n._shadowCache.bmp.height * 4;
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

export function analyzeAudioEnvelope(dec: AudioBuffer, samplesPerSec = 240): Float32Array {
  const dur = dec.duration || 0;
  const sr = dec.sampleRate || 44100;
  const totalBins = Math.max(1, Math.ceil(dur * samplesPerSec));
  const env = new Float32Array(totalBins);
  const numCh = Math.max(1, dec.numberOfChannels);
  const channels: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) channels.push(dec.getChannelData(c));
  const chLen = channels[0]?.length || 0;
  if (!chLen) return env;
  const samplesPerBin = Math.max(1, sr / samplesPerSec);
  for (let i = 0; i < totalBins; i++) {
    const start = Math.floor(i * samplesPerBin);
    const end = Math.min(chLen, Math.max(start + 1, Math.floor((i + 1) * samplesPerBin)));
    let peak = 0;
    // Stride large bins cleanly for O(1)-bounded fast scanning while capturing loud peaks
    const stride = Math.max(1, Math.floor((end - start) / 48));
    for (let c = 0; c < numCh; c++) {
      const ch = channels[c];
      for (let k = start; k < end; k += stride) {
        const v = Math.abs(ch[k]);
        if (v > peak) peak = v;
      }
    }
    env[i] = Math.min(1, peak);
  }
  return env;
}

export async function decodeAudioAndPeaks(
  blob: Blob,
  bins = 400,
  envelopeRate = 240,
): Promise<{ buf: AudioBuffer | null; peaks: Float32Array | null; envelope: Float32Array | null; envelopeRate: number }> {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return { buf: null, peaks: null, envelope: null, envelopeRate };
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
    const envelope = analyzeAudioEnvelope(dec, envelopeRate);
    return { buf: dec, peaks: pk, envelope, envelopeRate };
  } catch {
    return { buf: null, peaks: null, envelope: null, envelopeRate };
  } finally {
    cx.close().catch(() => {});
  }
}

export async function decodeBlobEnvelope(
  blob: Blob,
  envelopeRate = 240,
): Promise<{ duration: number; envelope: Float32Array | null; envelopeRate: number }> {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return { duration: 0, envelope: null, envelopeRate };
  const cx = new Ctx();
  try {
    const dec = await cx.decodeAudioData(await blob.arrayBuffer());
    return {
      duration: dec.duration || 0,
      envelope: analyzeAudioEnvelope(dec, envelopeRate),
      envelopeRate,
    };
  } catch {
    return { duration: 0, envelope: null, envelopeRate };
  } finally {
    cx.close().catch(() => {});
  }
}

function sampleEnvelopePeak(
  env: Float32Array,
  rate: number,
  duration: number,
  t0Sec: number,
  t1Sec: number,
): number {
  const lo = Math.max(0, t0Sec);
  const hi = Math.min(duration, t1Sec);
  if (hi <= lo || env.length === 0) return 0;
  const i0 = Math.max(0, Math.min(env.length - 1, Math.floor(lo * rate)));
  const i1 = Math.max(i0, Math.min(env.length - 1, Math.floor(hi * rate)));
  let peak = 0;
  for (let i = i0; i <= i1; i++) {
    if (env[i] > peak) peak = env[i];
  }
  return peak;
}

export function buildFrameWaveformData(opts: {
  frames: FrameData[];
  fps: number;
  samplesPerFrame: number;
  mainEnvelope: Float32Array | null;
  mainEnvelopeRate: number;
  mainDuration: number;
  mainVol: number;
  mainStartFrame: number;
  mainTrim: number;
  extraTracks: AudioTrackClip[];
}): Float32Array {
  const {
    frames,
    fps,
    samplesPerFrame,
    mainEnvelope,
    mainEnvelopeRate,
    mainDuration,
    mainVol,
    mainStartFrame,
    mainTrim,
    extraTracks,
  } = opts;
  const safeFps = Math.max(1, fps);
  const out = new Float32Array(frames.length * samplesPerFrame);
  const hasMain = !!mainEnvelope && mainEnvelope.length > 0 && mainDuration > 0 && mainVol > 0.001;
  const activeExtras = extraTracks.filter(
    (tr) => tr.envelope && tr.envelope.length > 0 && (tr.duration || 0) > 0 && tr.vol > 0.001,
  );
  if (!hasMain && activeExtras.length === 0) return out;

  const mainStartSec = (mainStartFrame - 1) / safeFps;
  let tickAcc = 0;

  for (let fi = 0; fi < frames.length; fi++) {
    const hold = frames[fi]?.hold || 1;
    const animF0 = tickAcc / safeFps;
    const animF1 = (tickAcc + hold) / safeFps;
    tickAcc += hold;
    const span = animF1 - animF0;

    for (let s = 0; s < samplesPerFrame; s++) {
      const a0 = animF0 + (s / samplesPerFrame) * span;
      const a1 = animF0 + ((s + 1) / samplesPerFrame) * span;
      let amp = 0;

      if (hasMain && mainEnvelope) {
        const m0 = a0 - mainStartSec + mainTrim;
        const m1 = a1 - mainStartSec + mainTrim;
        if (m1 > 0 && m0 < mainDuration) {
          amp = Math.max(amp, sampleEnvelopePeak(mainEnvelope, mainEnvelopeRate, mainDuration, m0, m1) * mainVol);
        }
      }

      for (let ti = 0; ti < activeExtras.length; ti++) {
        const tr = activeExtras[ti];
        const dur = tr.duration || 0;
        const maxEnd = Math.max(tr.trim, dur - (tr.trimEnd || 0));
        const e0 = Math.max(tr.trim, a0 - tr.offset + tr.trim);
        const e1 = Math.min(maxEnd, a1 - tr.offset + tr.trim);
        if (e1 > e0 && tr.envelope) {
          amp = Math.max(
            amp,
            sampleEnvelopePeak(tr.envelope, tr.envelopeRate || 240, dur, e0, e1) * tr.vol,
          );
        }
      }

      out[fi * samplesPerFrame + s] = Math.min(1, amp);
    }
  }
  return out;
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
    const span = Math.max(1, b - a);
    r /= span;
    z /= span;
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

interface ColorBin {
  r: number;
  g: number;
  b: number;
  count: number;
}

export function buildAdaptiveGifPalette(hist: Uint32Array): {
  pal: Uint8Array;
  palCount: number;
  mapRgb555: (idx15: number) => number;
} {
  const bins: ColorBin[] = [];
  for (let k = 0; k < hist.length; k++) {
    const count = hist[k];
    if (!count) continue;
    const r = Math.round((((k >> 10) & 31) * 255) / 31);
    const g = Math.round((((k >> 5) & 31) * 255) / 31);
    const b = Math.round(((k & 31) * 255) / 31);
    bins.push({ r, g, b, count });
  }
  if (!bins.length) bins.push({ r: 255, g: 255, b: 255, count: 1 });

  interface ColorBox {
    bins: ColorBin[];
    totalCount: number;
    axis: 'r' | 'g' | 'b';
    range: number;
  }

  const makeBox = (list: ColorBin[]): ColorBox => {
    let rMin = 255;
    let rMax = 0;
    let gMin = 255;
    let gMax = 0;
    let bMin = 255;
    let bMax = 0;
    let totalCount = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      totalCount += c.count;
      if (c.r < rMin) rMin = c.r;
      if (c.r > rMax) rMax = c.r;
      if (c.g < gMin) gMin = c.g;
      if (c.g > gMax) gMax = c.g;
      if (c.b < bMin) bMin = c.b;
      if (c.b > bMax) bMax = c.b;
    }
    const rr = rMax - rMin;
    const gr = gMax - gMin;
    const br = bMax - bMin;
    let axis: 'r' | 'g' | 'b' = 'r';
    let range = rr;
    if (gr > range) {
      axis = 'g';
      range = gr;
    }
    if (br > range) {
      axis = 'b';
      range = br;
    }
    return { bins: list, totalCount, axis, range };
  };

  const boxes: ColorBox[] = [makeBox(bins)];
  while (boxes.length < 256) {
    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < boxes.length; i++) {
      const bx = boxes[i];
      if (bx.bins.length <= 1 || bx.range <= 0) continue;
      const score = bx.range * Math.log2(bx.totalCount + 1);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    const target = boxes[bestIdx];
    const axis = target.axis;
    target.bins.sort((a, b) => a[axis] - b[axis]);
    const half = target.totalCount / 2;
    let acc = 0;
    let split = 1;
    for (let i = 0; i < target.bins.length - 1; i++) {
      acc += target.bins[i].count;
      if (acc >= half) {
        split = Math.max(1, i + 1);
        break;
      }
    }
    const left = makeBox(target.bins.slice(0, split));
    const right = makeBox(target.bins.slice(split));
    boxes.splice(bestIdx, 1, left, right);
  }

  const pal = new Uint8Array(768);
  const palCount = Math.min(256, boxes.length);
  for (let i = 0; i < palCount; i++) {
    const list = boxes[i].bins;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sc = 0;
    for (let j = 0; j < list.length; j++) {
      const c = list[j];
      sr += c.r * c.count;
      sg += c.g * c.count;
      sb += c.b * c.count;
      sc += c.count;
    }
    const d = Math.max(1, sc);
    pal[i * 3] = Math.round(sr / d);
    pal[i * 3 + 1] = Math.round(sg / d);
    pal[i * 3 + 2] = Math.round(sb / d);
  }
  for (let i = palCount; i < 256; i++) {
    pal[i * 3] = 255;
    pal[i * 3 + 1] = 255;
    pal[i * 3 + 2] = 255;
  }

  const lut = new Int16Array(32768);
  lut.fill(-1);
  const mapRgb555 = (idx15: number): number => {
    const hit = lut[idx15];
    if (hit >= 0) return hit;
    const r = Math.round((((idx15 >> 10) & 31) * 255) / 31);
    const g = Math.round((((idx15 >> 5) & 31) * 255) / 31);
    const b = Math.round(((idx15 & 31) * 255) / 31);
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < palCount; i++) {
      const dr = r - pal[i * 3];
      const dg = g - pal[i * 3 + 1];
      const db = b - pal[i * 3 + 2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) {
        bestD = d;
        best = i;
        if (d === 0) break;
      }
    }
    lut[idx15] = best;
    return best;
  };

  return { pal, palCount, mapRgb555 };
}

export function computeExportDimensions(w: number, h: number, scale = 1): { width: number; height: number } {
  const s = Math.max(0.25, Math.min(2, Number.isFinite(scale) ? scale : 1));
  const width = Math.max(2, (Math.round(w * s) + 1) & ~1);
  const height = Math.max(2, (Math.round(h * s) + 1) & ~1);
  return { width, height };
}

export function computeAudioFadeGain(
  elapsedSec: number,
  clipDurSec: number,
  fadeInSec = 0,
  fadeOutSec = 0,
): number {
  if (clipDurSec <= 0) return 0;
  const t = Math.max(0, Math.min(clipDurSec, elapsedSec));
  let gain = 1;
  if (fadeInSec > 0 && t < fadeInSec) {
    gain = Math.min(gain, t / fadeInSec);
  }
  if (fadeOutSec > 0 && t > clipDurSec - fadeOutSec) {
    gain = Math.min(gain, (clipDurSec - t) / fadeOutSec);
  }
  return Math.max(0, Math.min(1, gain));
}

export async function exportGifFromFrames(
  frames: FrameData[],
  renderFn: (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => void,
  w: number,
  h: number,
  fps: number,
  name: string,
  onProgress?: (cur: number, total: number, detail?: string) => void,
  shouldCancel?: () => boolean,
  saveFn?: (filename: string, blob: Blob) => Promise<'saved' | 'cancelled'>,
  scale = 1,
): Promise<boolean> {
  if (!frames.length || w <= 0 || h <= 0) return false;
  const targetDims = computeExportDimensions(w, h, scale);
  const maxGifSide = Math.max(560, Math.min(960, Math.max(targetDims.width, targetDims.height)));
  const s = Math.min(1, maxGifSide / Math.max(targetDims.width, targetDims.height));
  const W2 = Math.max(2, (Math.round(targetDims.width * s) + 1) & ~1);
  const H2 = Math.max(2, (Math.round(targetDims.height * s) + 1) & ~1);
  const releaseTempCanvas = (cv: HTMLCanvasElement | null | undefined) => {
    if (!cv) return;
    cv.width = 0;
    cv.height = 0;
  };

  const c = document.createElement('canvas');
  c.width = W2;
  c.height = H2;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;

  try {
    const pixelCount = W2 * H2;
    const cacheFrames = frames.length * pixelCount <= 18_000_000;
    const rgb15Frames: Uint16Array[] = [];
    const hist = new Uint32Array(32768);
    const del: number[] = [];

    for (let i = 0; i < frames.length; i++) {
      if (shouldCancel?.()) return false;
      const f = frames[i];
      renderFn(f, i, tmp, false);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W2, H2);
      g.drawImage(tmp, 0, 0, W2, H2);
      const d = g.getImageData(0, 0, W2, H2).data;
      const q15 = cacheFrames ? new Uint16Array(pixelCount) : null;
      for (let p = 0; p < pixelCount; p++) {
        const k = ((d[p * 4] >> 3) << 10) | ((d[p * 4 + 1] >> 3) << 5) | (d[p * 4 + 2] >> 3);
        hist[k]++;
        if (q15) q15[p] = k;
      }
      if (q15) rgb15Frames.push(q15);
      del.push(Math.max(2, Math.round(((f.hold || 1) * 100) / Math.max(1, fps))));
      if (onProgress) {
        const pct = Math.max(1, Math.round(((i + 1) / frames.length) * (cacheFrames ? 75 : 50)));
        onProgress(pct, 100, `Rendering ${i + 1} / ${frames.length}`);
      }
      if (i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
    }
    if (shouldCancel?.()) return false;

    const { pal, mapRgb555 } = buildAdaptiveGifPalette(hist);
    const imgs: Uint8Array[] = [];
    for (let i = 0; i < frames.length; i++) {
      if (shouldCancel?.()) return false;
      const idx = new Uint8Array(pixelCount);
      if (cacheFrames) {
        const q15 = rgb15Frames[i];
        for (let p = 0; p < pixelCount; p++) idx[p] = mapRgb555(q15[p]);
      } else {
        renderFn(frames[i], i, tmp, false);
        g.fillStyle = '#fff';
        g.fillRect(0, 0, W2, H2);
        g.drawImage(tmp, 0, 0, W2, H2);
        const d = g.getImageData(0, 0, W2, H2).data;
        for (let p = 0; p < pixelCount; p++) {
          const k = ((d[p * 4] >> 3) << 10) | ((d[p * 4 + 1] >> 3) << 5) | (d[p * 4 + 2] >> 3);
          idx[p] = mapRgb555(k);
        }
      }
      imgs.push(idx);
      if (onProgress) {
        const base = cacheFrames ? 75 : 50;
        const pct = base + Math.round(((i + 1) / frames.length) * (100 - base));
        onProgress(pct, 100, `Encoding ${i + 1} / ${frames.length}`);
      }
      if (i % 3 === 2) await new Promise((r) => setTimeout(r, 0));
    }

    if (shouldCancel?.()) return false;
    const gif = buildGIF(imgs, W2, H2, pal, del);
    if (!gif.length) return false;
    const outBlob = new Blob([new Uint8Array(gif)], { type: 'image/gif' });
    const outName = `${name || 'animation'}.gif`;
    if (saveFn) {
      return (await saveFn(outName, outBlob)) === 'saved';
    }
    triggerDownload(outName, outBlob);
    return true;
  } finally {
    releaseTempCanvas(tmp);
    releaseTempCanvas(c);
  }
}

export async function exportPngZipFromFrames(
  frames: FrameData[],
  renderFn: (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => void,
  w: number,
  h: number,
  name: string,
  onProgress?: (cur: number, total: number) => void,
  shouldCancel?: () => boolean,
  saveFn?: (filename: string, blob: Blob) => Promise<'saved' | 'cancelled'>,
  scale = 1,
): Promise<boolean> {
  if (!frames.length || w <= 0 || h <= 0) return false;
  const dims = computeExportDimensions(w, h, scale);
  const src = document.createElement('canvas');
  src.width = w;
  src.height = h;
  const c = dims.width === w && dims.height === h ? src : document.createElement('canvas');
  if (c !== src) {
    c.width = dims.width;
    c.height = dims.height;
  }
  const cg = c !== src ? c.getContext('2d')! : null;
  try {
    const files: { name: string; data: Uint8Array }[] = [];
    for (let i = 0; i < frames.length; i++) {
      if (shouldCancel?.()) return false;
      renderFn(frames[i], i, src, false);
      if (cg) {
        cg.clearRect(0, 0, c.width, c.height);
        cg.drawImage(src, 0, 0, c.width, c.height);
      }
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
      if (blob) {
        files.push({
          name: `frame_${String(i + 1).padStart(4, '0')}.png`,
          data: new Uint8Array(await blob.arrayBuffer()),
        });
      }
      if (onProgress) onProgress(i + 1, frames.length);
    }
    if (shouldCancel?.() || !files.length) return false;
    const zipBlob = buildZip(files);
    const zipName = `${name || 'animation'}_pngs.zip`;
    if (saveFn) {
      return (await saveFn(zipName, zipBlob)) === 'saved';
    }
    triggerDownload(zipName, zipBlob);
    return true;
  } finally {
    if (c !== src) {
      c.width = 0;
      c.height = 0;
    }
    src.width = 0;
    src.height = 0;
  }
}

export async function exportSpriteSheetFromFrames(
  frames: FrameData[],
  renderFn: (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => void,
  w: number,
  h: number,
  name: string,
  onProgress?: (cur: number, total: number) => void,
  shouldCancel?: () => boolean,
  saveFn?: (filename: string, blob: Blob) => Promise<'saved' | 'cancelled'>,
): Promise<{ cols: number; rows: number; tileW: number; tileH: number } | null> {
  if (!frames.length || w <= 0 || h <= 0) return null;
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

  try {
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
    const sheetName = `${name || 'animation'}_sheet_${cols}x${rows}_${tileW}x${tileH}.png`;
    if (saveFn) {
      const res = await saveFn(sheetName, blob);
      if (res !== 'saved') return null;
    } else {
      triggerDownload(sheetName, blob);
    }
    return { cols, rows, tileW, tileH };
  } finally {
    tmp.width = 0;
    tmp.height = 0;
    sheet.width = 0;
    sheet.height = 0;
  }
}

export type VideoExportResult =
  | { ext: 'mp4' | 'webm'; fellBackFromMp4: boolean }
  | 'cancelled'
  | null;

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
  audMuted?: boolean;
  audStartFrame: number;
  audTrim: number;
  extraTracks: AudioTrackClip[];
  scale?: number;
  quality?: 'draft' | 'standard' | 'high';
  includeAudio?: boolean;
  onProgress?: (cur: number, total: number) => void;
  shouldCancel?: () => boolean;
  saveVideoFn?: (
    suggestedName: string,
    blob: Blob,
    recordedExt: 'mp4' | 'webm',
  ) => Promise<{ status: 'saved' | 'cancelled'; ext: 'mp4' | 'webm' }>;
}): Promise<VideoExportResult> {
  const {
    fmt,
    frames,
    renderFn,
    w,
    h,
    fps,
    name,
    audBlob,
    audVol,
    audMuted,
    audStartFrame,
    audTrim,
    extraTracks,
    scale = 1,
    quality = 'standard',
    includeAudio = true,
    onProgress,
    shouldCancel,
    saveVideoFn,
  } = opts;
  if (!frames.length || w <= 0 || h <= 0) return null;
  const mp4 = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'];
  const webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const list = fmt === 'mp4' ? [...mp4, ...webm] : [...webm, ...mp4];
  const mime = list.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));
  if (!mime) return null;

  const dims = computeExportDimensions(w, h, scale);
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const c = dims.width === w && dims.height === h ? srcCanvas : document.createElement('canvas');
  if (c !== srcCanvas) {
    c.width = dims.width;
    c.height = dims.height;
  }
  const cg = c !== srcCanvas ? c.getContext('2d')! : null;
  let stream: MediaStream | null = null;
  let ac: AudioContext | null = null;
  let rec: MediaRecorder | null = null;
  const cleanups: (() => void)[] = [];
  let audioCleaned = false;
  const cleanupAudioAndStream = () => {
    if (audioCleaned) return;
    audioCleaned = true;
    cleanups.forEach((fn) => fn());
    cleanups.length = 0;
    if (ac) {
      const ctxToClose = ac;
      ac = null;
      ctxToClose.close().catch(() => {});
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
  };

  try {
    stream = c.captureStream(0);
    let track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
    if (!track || typeof track.requestFrame !== 'function') {
      stream.getTracks().forEach((t) => t.stop());
      stream = c.captureStream(fps);
      track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
    }

    const hasAnySolo = extraTracks.some((tr) => tr.solo);
    if (includeAudio && (audBlob || extraTracks.length)) {
      try {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ac = new AC();
        if (ac.state === 'suspended') await ac.resume().catch(() => {});
        const dst = ac.createMediaStreamDestination();
        const addClip = async (
          blob: Blob,
          off: number,
          trim: number,
          trimEnd: number,
          vol: number,
          fadeIn = 0,
          fadeOut = 0,
        ) => {
          if (!ac) return;
          const buf = await ac.decodeAudioData(await blob.arrayBuffer());
          const src = ac.createBufferSource();
          src.buffer = buf;
          const gn = ac.createGain();
          const start = ac.currentTime + Math.max(0, off);
          const skip = Math.max(0, trim - Math.min(0, off));
          const dur = Math.max(0.05, buf.duration - skip - (trimEnd || 0));
          const fi = Math.min(Math.max(0, fadeIn), dur * 0.5);
          const fo = Math.min(Math.max(0, fadeOut), dur * 0.5);
          if (fi > 0) {
            gn.gain.setValueAtTime(0.0001, start);
            gn.gain.linearRampToValueAtTime(vol, start + fi);
          } else {
            gn.gain.setValueAtTime(vol, start);
          }
          if (fo > 0) {
            const fadeOutAt = Math.max(start + fi, start + dur - fo);
            gn.gain.setValueAtTime(vol, fadeOutAt);
            gn.gain.linearRampToValueAtTime(0.0001, start + dur);
          }
          src.connect(gn).connect(dst);
          if (skip < buf.duration) src.start(start, skip, dur);
          cleanups.push(() => {
            try {
              src.stop();
            } catch {
              // ignore
            }
          });
        };
        if (!hasAnySolo && audBlob && !audMuted && audVol > 0) {
          await addClip(audBlob, (audStartFrame - 1) / Math.max(1, fps), audTrim, 0, audVol);
        }
        for (const tr of extraTracks) {
          const active = hasAnySolo ? !!tr.solo : !tr.muted;
          if (active && tr.vol > 0) {
            await addClip(tr.blob, tr.offset, tr.trim || 0, tr.trimEnd || 0, tr.vol, tr.fadeIn || 0, tr.fadeOut || 0);
          }
        }
        dst.stream.getAudioTracks().forEach((t) => stream?.addTrack(t));
      } catch {
        // proceed video-only if audio mix fails
      }
    }

    const videoBitsPerSecond = quality === 'high' ? 10_000_000 : quality === 'draft' ? 2_500_000 : 6_000_000;
    const chunks: BlobPart[] = [];
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond });
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const done = new Promise<Blob>((res) => {
      if (!rec) {
        res(new Blob(chunks, { type: mime.split(';')[0] }));
        return;
      }
      rec.onstop = () => res(new Blob(chunks, { type: mime.split(';')[0] }));
      rec.onerror = () => res(new Blob(chunks, { type: mime.split(';')[0] }));
    });
    rec.start(250);
    let cancelled = false;
    const tStart = performance.now();
    let targetMs = 0;
    for (let i = 0; i < frames.length; i++) {
      if (shouldCancel?.()) {
        cancelled = true;
        break;
      }
      renderFn(frames[i], i, srcCanvas, false);
      if (cg) {
        cg.clearRect(0, 0, c.width, c.height);
        cg.drawImage(srcCanvas, 0, 0, c.width, c.height);
      }
      if (track?.requestFrame) track.requestFrame();
      if (onProgress) onProgress(i + 1, frames.length);
      targetMs += ((frames[i].hold || 1) * 1000) / Math.max(1, fps);
      const waitMs = targetMs - (performance.now() - tStart);
      if (waitMs > 1) await new Promise((r) => setTimeout(r, waitMs));
      else await new Promise((r) => setTimeout(r, 0));
    }
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore stop failure
      }
    }
    const out = await done;
    cleanupAudioAndStream();
    if (cancelled || shouldCancel?.() || out.size === 0) return cancelled || shouldCancel?.() ? 'cancelled' : null;
    const recordedExt: 'mp4' | 'webm' = mime.includes('mp4') ? 'mp4' : 'webm';
    let finalExt: 'mp4' | 'webm' = recordedExt;
    if (saveVideoFn) {
      const saved = await saveVideoFn(`${name || 'animation'}.${recordedExt}`, out, recordedExt);
      if (saved.status === 'cancelled') return 'cancelled';
      finalExt = saved.ext;
    } else {
      triggerDownload(`${name || 'animation'}.${recordedExt}`, out);
    }
    return { ext: finalExt, fellBackFromMp4: fmt === 'mp4' && finalExt !== 'mp4' };
  } finally {
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    cleanupAudioAndStream();
    if (c !== srcCanvas) {
      c.width = 0;
      c.height = 0;
    }
    srcCanvas.width = 0;
    srcCanvas.height = 0;
  }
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
  let t: HTMLCanvasElement | null = null;
  try {
    const g = c.getContext('2d')!;
    g.fillStyle = paperBg === 'slate' ? '#1e2430' : paperBg === 'cream' ? '#faf3e3' : '#fff';
    g.fillRect(0, 0, 160, 90);
    if (frame) {
      t = document.createElement('canvas');
      t.width = w;
      t.height = h;
      renderFn(frame, 0, t, false);
      g.drawImage(t, 0, 0, 160, 90);
    }
    return c.toDataURL('image/png');
  } finally {
    if (t) {
      t.width = 0;
      t.height = 0;
    }
    c.width = 0;
    c.height = 0;
  }
}
