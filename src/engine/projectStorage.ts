import type {
  AudioTrackClip,
  FrameData,
  FrameGroup,
  LayerCanvas,
  LayerMeta,
  PaperBgMode,
  ProjectMeta,
  SceneNode,
} from '../types/studio';
import { dataURLtoBlob, readText, triggerDownload } from '../utils/encoders';
import { IDB } from '../utils/storage';
import { canvasHasPixels, cloneFx, makeCanvas } from './nodeUtils';
import { cloneShadowSpec } from './shadowUtils';

export interface SerializedNode {
  id: string;
  name: string;
  w: number;
  h: number;
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  rot: number;
  alpha: number;
  shape?: SceneNode['shape'];
  textSpec?: SceneNode['textSpec'];
  outline?: SceneNode['outline'];
  shadow?: SceneNode['shadow'];
  locked?: boolean;
  bx?: number;
  by?: number;
  temp?: boolean;
  png: string;
  kids?: SerializedNode[] | null;
}

export interface SerializedProject {
  v: number;
  id: string;
  name: string;
  w: number;
  h: number;
  fps: number;
  fi: number;
  li: number;
  loop: boolean;
  onion: boolean;
  onionN: number;
  audStartFrame?: number;
  audStart?: number;
  audVol?: number;
  audMuted?: boolean;
  audTrim?: number;
  audName?: string;
  paperBg?: PaperBgMode;
  thumbFrameIdx?: number;
  frameGroups?: FrameGroup[];
  refs?: Record<string, string>;
  frames: {
    hold: number;
    fx: FrameData['fx'];
    cam?: FrameData['cam'];
    groupId?: string | null;
    meta: LayerMeta[];
    layers: string[];
    objs?: SerializedNode[][];
  }[];
  audio?: string | null;
  extraAudios?: { name: string; vol: number; muted?: boolean; offset: number; trim: number; trimEnd: number; data: string }[];
}

export function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Could not decode image'));
    i.src = src;
  });
}

function isOpaqueLargeBitmap(bmp: HTMLCanvasElement): boolean {
  if (bmp.width * bmp.height < 16384) return false;
  const g = bmp.getContext('2d');
  if (!g) return false;
  const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 252) return false;
  }
  return true;
}

function encodeBitmapCompact(bmp: HTMLCanvasElement & { _url?: string }): string {
  if (bmp._url) return bmp._url;
  if (isOpaqueLargeBitmap(bmp)) {
    const webp = bmp.toDataURL('image/webp', 0.9);
    if (webp.startsWith('data:image/webp')) {
      bmp._url = webp;
      return webp;
    }
    const jpeg = bmp.toDataURL('image/jpeg', 0.9);
    bmp._url = jpeg;
    return jpeg;
  }
  const png = bmp.toDataURL('image/png');
  bmp._url = png;
  return png;
}

function serNode(n: SceneNode, bmpUrlCache: Map<HTMLCanvasElement, string>): SerializedNode {
  let png = n.bmp._url || bmpUrlCache.get(n.bmp);
  if (!png) {
    png = encodeBitmapCompact(n.bmp);
    bmpUrlCache.set(n.bmp, png);
  }
  return {
    id: n.id,
    name: n.name,
    w: n.w,
    h: n.h,
    cx: n.cx,
    cy: n.cy,
    sx: n.sx,
    sy: n.sy,
    rot: n.rot,
    alpha: n.alpha,
    shape: n.shape || null,
    textSpec: n.textSpec || null,
    outline: n.outline || null,
    shadow: n.shadow ? cloneShadowSpec(n.shadow) : null,
    locked: !!n.locked,
    bx: n.bx || 0,
    by: n.by || 0,
    temp: n.temp || false,
    png,
    kids: n.kids ? n.kids.map((k) => serNode(k, bmpUrlCache)) : null,
  };
}

function resolveRefUrl(raw: string, refs?: Record<string, string>): string {
  if (!raw) return '';
  if (raw.startsWith('@r:') && refs) {
    return refs[raw.slice(3)] || '';
  }
  return raw;
}

async function deserNode(
  o: SerializedNode,
  refs?: Record<string, string>,
  sharedNodeBmp?: Map<string, Promise<HTMLCanvasElement & { _url?: string; _shared?: boolean }>>,
  onBroken?: () => void,
): Promise<SceneNode> {
  const isRef = !!refs && o.png.startsWith('@r:');
  const url = resolveRefUrl(o.png, refs);
  let c: HTMLCanvasElement & { _url?: string; _shared?: boolean };

  if (isRef && sharedNodeBmp && url) {
    let p = sharedNodeBmp.get(o.png);
    if (!p) {
      p = (async () => {
        const sc = document.createElement('canvas') as HTMLCanvasElement & { _url?: string; _shared?: boolean };
        sc.width = Math.max(1, o.w || 1);
        sc.height = Math.max(1, o.h || 1);
        sc._shared = true;
        sc._url = url;
        try {
          const img = await loadImg(url);
          sc.getContext('2d')!.drawImage(img, 0, 0);
        } catch {
          onBroken?.();
        }
        return sc;
      })();
      sharedNodeBmp.set(o.png, p);
    }
    c = await p;
  } else {
    c = document.createElement('canvas') as HTMLCanvasElement & { _url?: string; _shared?: boolean };
    c.width = Math.max(1, o.w || 1);
    c.height = Math.max(1, o.h || 1);
    if (url) {
      try {
        const img = await loadImg(url);
        c.getContext('2d')!.drawImage(img, 0, 0);
      } catch {
        onBroken?.();
      }
      c._url = url;
    }
  }

  return {
    id: o.id,
    name: o.name,
    bmp: c,
    w: o.w,
    h: o.h,
    cx: o.cx,
    cy: o.cy,
    sx: o.sx,
    sy: o.sy,
    rot: o.rot,
    alpha: o.alpha == null ? 1 : o.alpha,
    shape: o.shape || null,
    textSpec: o.textSpec || null,
    outline: o.outline || null,
    shadow: o.shadow ? cloneShadowSpec(o.shadow) : null,
    locked: !!o.locked,
    bx: o.bx || 0,
    by: o.by || 0,
    temp: !!o.temp,
    kids: o.kids ? await Promise.all(o.kids.map((k) => deserNode(k, refs, sharedNodeBmp, onBroken))) : null,
  };
}

export function serializeProject(
  params: {
    projId: string;
    projName: string;
    W: number;
    H: number;
    fps: number;
    fi: number;
    li: number;
    loop: boolean;
    onion: boolean;
    onionN: number;
    audStartFrame: number;
    audVol: number;
    audMuted?: boolean;
    audTrim: number;
    audName: string;
    paperBg: PaperBgMode;
    thumbFrameIdx?: number;
    frameGroups?: FrameGroup[];
    frames: FrameData[];
  },
  withAudio?: { audData: string | null; extraAudios?: { name: string; vol: number; muted?: boolean; offset: number; trim: number; trimEnd: number; data: string }[] },
): SerializedProject {
  const bmpUrlCache = new Map<HTMLCanvasElement, string>();
  const urlCounts = new Map<string, number>();
  const countUrl = (u: string) => {
    if (!u || u.length < 128) return;
    urlCounts.set(u, (urlCounts.get(u) || 0) + 1);
  };
  const countNode = (n: SerializedNode) => {
    countUrl(n.png);
    if (n.kids) n.kids.forEach(countNode);
  };

  const fSer = params.frames.map((f) => {
    const layers = f.layers.map((c) => {
      if (!canvasHasPixels(c)) {
        c._png = '';
        c._d = 0;
        c._blank = true;
        return '';
      }
      c._blank = false;
      if (c._d || !c._png) {
        c._png = encodeBitmapCompact(c);
        c._d = 0;
      }
      countUrl(c._png);
      return c._png;
    });
    const objs = f.layers.map((c) =>
      (c._objs || []).map((node) => {
        const sn = serNode(node, bmpUrlCache);
        countNode(sn);
        return sn;
      }),
    );
    return {
      hold: f.hold || 1,
      fx: cloneFx(f.fx),
      cam: f.cam ? Object.assign({}, f.cam) : null,
      groupId: f.groupId || null,
      meta: f.meta.map((m) => Object.assign({}, m)),
      layers,
      objs,
    };
  });

  const refs: Record<string, string> = {};
  const urlToRef = new Map<string, string>();
  let refIdx = 0;
  urlCounts.forEach((cnt, url) => {
    if (cnt > 1) {
      const key = 'r' + refIdx++;
      refs[key] = url;
      urlToRef.set(url, '@r:' + key);
    }
  });

  if (urlToRef.size > 0) {
    const internNode = (n: SerializedNode) => {
      const r = urlToRef.get(n.png);
      if (r) n.png = r;
      if (n.kids) n.kids.forEach(internNode);
    };
    fSer.forEach((f) => {
      for (let i = 0; i < f.layers.length; i++) {
        const r = urlToRef.get(f.layers[i]);
        if (r) f.layers[i] = r;
      }
      if (f.objs) f.objs.forEach((arr) => arr.forEach(internNode));
    });
  }

  const out: SerializedProject = {
    v: 4,
    id: params.projId,
    name: params.projName,
    w: params.W,
    h: params.H,
    fps: params.fps,
    fi: params.fi,
    li: params.li,
    loop: params.loop,
    onion: params.onion,
    onionN: params.onionN,
    audStartFrame: params.audStartFrame,
    audVol: params.audVol,
    audMuted: !!params.audMuted,
    audTrim: params.audTrim,
    audName: params.audName,
    paperBg: params.paperBg,
    thumbFrameIdx: params.thumbFrameIdx ?? 0,
    frameGroups: params.frameGroups && params.frameGroups.length ? params.frameGroups.map((g) => ({ ...g })) : undefined,
    frames: fSer,
  };
  if (urlToRef.size > 0) out.refs = refs;
  if (withAudio) {
    out.audio = withAudio.audData;
    if (withAudio.extraAudios) out.extraAudios = withAudio.extraAudios;
  }
  return out;
}

export async function deserializeFrames(
  rawFrames: SerializedProject['frames'],
  W: number,
  H: number,
  refs?: Record<string, string>,
  onWarn?: (brokenCount: number) => void,
): Promise<FrameData[]> {
  const sharedNodeBmp = new Map<string, Promise<HTMLCanvasElement & { _url?: string; _shared?: boolean }>>();
  const sharedLayerImg = new Map<string, Promise<HTMLImageElement | null>>();
  const out: FrameData[] = new Array(rawFrames.length);
  const CHUNK = 12;
  let brokenCount = 0;

  for (let start = 0; start < rawFrames.length; start += CHUNK) {
    const end = Math.min(rawFrames.length, start + CHUNK);
    await Promise.all(
      rawFrames.slice(start, end).map(async (f, offset) => {
        const layers: LayerCanvas[] = await Promise.all(
          f.layers.map(async (rawU, j) => {
            const c = makeCanvas(W, H);
            const u = resolveRefUrl(rawU, refs);
            if (u) {
              try {
                let imgP = refs && rawU.startsWith('@r:') ? sharedLayerImg.get(rawU) : undefined;
                if (!imgP) {
                  imgP = loadImg(u).catch(() => null);
                  if (refs && rawU.startsWith('@r:')) sharedLayerImg.set(rawU, imgP);
                }
                const img = await imgP;
                if (img) {
                  c.getContext('2d')!.drawImage(img, 0, 0);
                  c._blank = false;
                } else {
                  brokenCount++;
                }
              } catch {
                brokenCount++;
              }
              c._png = u;
            } else {
              c._png = '';
              c._blank = true;
            }
            c._d = 0;
            if (f.objs && f.objs[j] && f.objs[j].length) {
              c._objs = await Promise.all(
                f.objs[j].map((n) => deserNode(n, refs, sharedNodeBmp, () => brokenCount++)),
              );
            }
            return c;
          }),
        );
        out[start + offset] = {
          layers,
          meta: f.meta.map((m) => Object.assign({}, m)),
          hold: f.hold || 1,
          fx: f.fx ? cloneFx(f.fx) : null,
          cam: f.cam ? Object.assign({}, f.cam) : null,
          groupId: f.groupId || null,
        };
      }),
    );
    if (end < rawFrames.length) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  if (brokenCount > 0) onWarn?.(brokenCount);
  return out;
}

export async function saveProjectToIDB(
  ser: SerializedProject,
  thumb: string,
  audBlob: Blob | null,
  audName: string,
  extraTracks: AudioTrackClip[],
): Promise<boolean> {
  const extraBytes = extraTracks.reduce((sum, t) => sum + (t.blob ? t.blob.size : 0), 0);
  const bytes = JSON.stringify(ser).length + (audBlob ? audBlob.size : 0) + extraBytes;
  const meta: ProjectMeta = {
    id: ser.id,
    name: ser.name,
    updated: Date.now(),
    thumb,
    frames: ser.frames.length,
    bytes,
  };
  const ok1 = await IDB.putK('proj:' + ser.id, ser);
  const ok2 = await IDB.putK('meta:' + ser.id, meta);
  const okAud = audBlob
    ? await IDB.putK('aud:' + ser.id, { blob: audBlob, name: audName })
    : await IDB.delK('aud:' + ser.id);
  const okMulti = extraTracks.length
    ? await IDB.putK(
        'multiAud:' + ser.id,
        extraTracks.map((t) => ({
          name: t.name,
          blob: t.blob,
          vol: t.vol,
          muted: !!t.muted,
          offset: t.offset,
          trim: t.trim,
          trimEnd: t.trimEnd,
        })),
      )
    : await IDB.delK('multiAud:' + ser.id);
  await IDB.putK('last', ser.id);
  return ok1 && ok2 && okAud && okMulti;
}

interface BackupExtraTrack {
  name: string;
  data: string;
  vol: number;
  muted?: boolean;
  offset: number;
  trim: number;
  trimEnd: number;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.readAsDataURL(blob);
  });
}

export async function exportFullBackupJson(): Promise<void> {
  const metas = await IDB.list<ProjectMeta>('meta:');
  const items: {
    meta: ProjectMeta;
    proj: SerializedProject;
    aud: { name: string; data: string } | null;
    multiAud?: BackupExtraTrack[];
  }[] = [];
  for (const m of metas) {
    const pr = await IDB.getK<SerializedProject>('proj:' + m.id);
    if (!pr) continue;
    const au = await IDB.getK<{ blob: Blob; name: string }>('aud:' + m.id);
    const audData = au && au.blob ? { name: au.name, data: await blobToDataUrl(au.blob) } : null;
    const ma = await IDB.getK<{ name: string; blob: Blob; vol: number; muted?: boolean; offset: number; trim: number; trimEnd: number }[]>('multiAud:' + m.id);
    const multiAud: BackupExtraTrack[] = [];
    if (ma && ma.length) {
      for (const tr of ma) {
        if (!tr.blob) continue;
        multiAud.push({
          name: tr.name,
          data: await blobToDataUrl(tr.blob),
          vol: tr.vol,
          muted: !!tr.muted,
          offset: tr.offset,
          trim: tr.trim,
          trimEnd: tr.trimEnd,
        });
      }
    }
    items.push({ meta: m, proj: pr, aud: audData, multiAud });
  }
  triggerDownload('tween_studio_backup.json', JSON.stringify({ backup: 1, items }));
}

export interface BackupItem {
  meta: ProjectMeta;
  proj: SerializedProject;
  aud?: { name: string; data: string } | null;
  multiAud?: BackupExtraTrack[];
}

export function validateFullBackupPayload(d: unknown): BackupItem[] {
  if (!d || typeof d !== 'object') throw new Error('Invalid backup');
  const payload = d as { backup?: unknown; items?: unknown };
  if (!payload.backup || !Array.isArray(payload.items)) throw new Error('Invalid backup');
  for (let i = 0; i < payload.items.length; i++) {
    const it = payload.items[i] as Partial<BackupItem> | null | undefined;
    if (!it || typeof it !== 'object' || !it.meta || typeof it.meta.id !== 'string' || !it.meta.id.trim()) {
      throw new Error(`Invalid backup item #${i + 1}: missing project metadata ID`);
    }
    if (!it.proj || typeof it.proj !== 'object' || !Array.isArray(it.proj.frames) || !it.proj.frames.length) {
      throw new Error(`Invalid backup item #${i + 1}: missing frames`);
    }
  }
  return payload.items as BackupItem[];
}

export async function importFullBackupPayload(parsed: unknown): Promise<string | null> {
  const items = validateFullBackupPayload(parsed);
  for (const it of items) {
    const okProj = await IDB.putK('proj:' + it.meta.id, it.proj);
    const okMeta = await IDB.putK('meta:' + it.meta.id, it.meta);
    if (!okProj || !okMeta) {
      throw new Error(`Failed to write project "${it.meta.name || it.meta.id}" (storage full)`);
    }
    if (it.aud && it.aud.data) {
      const b = dataURLtoBlob(it.aud.data);
      if (b) {
        const okAud = await IDB.putK('aud:' + it.meta.id, { blob: b, name: it.aud.name });
        if (!okAud) throw new Error(`Failed to store audio for "${it.meta.name || it.meta.id}"`);
      }
    }
    if (it.multiAud && it.multiAud.length) {
      const restored: { name: string; blob: Blob; vol: number; muted?: boolean; offset: number; trim: number; trimEnd: number }[] = [];
      for (const tr of it.multiAud) {
        const b = tr.data ? dataURLtoBlob(tr.data) : null;
        if (b) {
          restored.push({
            name: tr.name,
            blob: b,
            vol: tr.vol ?? 1,
            muted: !!tr.muted,
            offset: tr.offset ?? 0,
            trim: tr.trim ?? 0,
            trimEnd: tr.trimEnd ?? 0,
          });
        }
      }
      if (restored.length) {
        const okMulti = await IDB.putK('multiAud:' + it.meta.id, restored);
        if (!okMulti) throw new Error(`Failed to store extra audio tracks for "${it.meta.name || it.meta.id}"`);
      }
    }
  }
  return items.length ? items[0].meta.id : null;
}

export async function importFullBackupJson(file: File): Promise<string | null> {
  const txt = await readText(file);
  const parsed = JSON.parse(txt) as unknown;
  return importFullBackupPayload(parsed);
}

export function makeUniqueProjId(): string {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
