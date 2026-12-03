import type {
  AudioTrackClip,
  FrameData,
  LayerCanvas,
  LayerMeta,
  PaperBgMode,
  ProjectMeta,
  SceneNode,
} from '../types/studio';
import { dataURLtoBlob, readText, triggerDownload } from '../utils/encoders';
import { IDB } from '../utils/storage';
import { cloneFx, makeCanvas } from './nodeUtils';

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
  audTrim?: number;
  audName?: string;
  paperBg?: PaperBgMode;
  frames: {
    hold: number;
    fx: FrameData['fx'];
    cam?: FrameData['cam'];
    meta: LayerMeta[];
    layers: string[];
    objs?: SerializedNode[][];
  }[];
  audio?: string | null;
  extraAudios?: { name: string; vol: number; offset: number; trim: number; trimEnd: number; data: string }[];
}

export function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

function serNode(n: SceneNode): SerializedNode {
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
    bx: n.bx || 0,
    by: n.by || 0,
    temp: n.temp || false,
    png: n.bmp._url || (n.bmp._url = n.bmp.toDataURL('image/png')),
    kids: n.kids ? n.kids.map(serNode) : null,
  };
}

async function deserNode(o: SerializedNode): Promise<SceneNode> {
  const c = document.createElement('canvas') as HTMLCanvasElement & { _url?: string };
  c.width = o.w;
  c.height = o.h;
  try {
    const img = await loadImg(o.png);
    c.getContext('2d')!.drawImage(img, 0, 0);
  } catch {
    // ignore broken node bitmap
  }
  c._url = o.png;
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
    bx: o.bx || 0,
    by: o.by || 0,
    temp: !!o.temp,
    kids: o.kids ? await Promise.all(o.kids.map(deserNode)) : null,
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
    audTrim: number;
    audName: string;
    paperBg: PaperBgMode;
    frames: FrameData[];
  },
  withAudio?: { audData: string | null; extraAudios?: { name: string; vol: number; offset: number; trim: number; trimEnd: number; data: string }[] },
): SerializedProject {
  const fSer = params.frames.map((f) => ({
    hold: f.hold || 1,
    fx: cloneFx(f.fx),
    cam: f.cam ? Object.assign({}, f.cam) : null,
    meta: f.meta.map((m) => Object.assign({}, m)),
    layers: f.layers.map((c) => {
      if (c._d || c._png == null) {
        c._png = c.toDataURL('image/png');
        c._d = 0;
      }
      return c._png;
    }),
    objs: f.layers.map((c) => (c._objs || []).map(serNode)),
  }));
  const out: SerializedProject = {
    v: 3,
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
    audTrim: params.audTrim,
    audName: params.audName,
    paperBg: params.paperBg,
    frames: fSer,
  };
  if (withAudio) {
    out.audio = withAudio.audData;
    if (withAudio.extraAudios) out.extraAudios = withAudio.extraAudios;
  }
  return out;
}

export async function deserializeFrames(rawFrames: SerializedProject['frames'], W: number, H: number): Promise<FrameData[]> {
  return Promise.all(
    rawFrames.map(async (f) => {
      const layers: LayerCanvas[] = await Promise.all(
        f.layers.map(async (u, j) => {
          const c = makeCanvas(W, H);
          if (u) {
            try {
              const img = await loadImg(u);
              c.getContext('2d')!.drawImage(img, 0, 0);
            } catch {
              // ignore
            }
          }
          c._png = u;
          c._d = 0;
          if (f.objs && f.objs[j] && f.objs[j].length) {
            c._objs = await Promise.all(f.objs[j].map(deserNode));
          }
          return c;
        }),
      );
      return {
        layers,
        meta: f.meta.map((m) => Object.assign({}, m)),
        hold: f.hold || 1,
        fx: f.fx ? cloneFx(f.fx) : null,
        cam: f.cam ? Object.assign({}, f.cam) : null,
      };
    }),
  );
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
  if (audBlob) await IDB.putK('aud:' + ser.id, { blob: audBlob, name: audName });
  else await IDB.delK('aud:' + ser.id);
  if (extraTracks.length) {
    await IDB.putK(
      'multiAud:' + ser.id,
      extraTracks.map((t) => ({
        name: t.name,
        blob: t.blob,
        vol: t.vol,
        offset: t.offset,
        trim: t.trim,
        trimEnd: t.trimEnd,
      })),
    );
  } else {
    await IDB.delK('multiAud:' + ser.id);
  }
  await IDB.putK('last', ser.id);
  return ok1 && ok2;
}

interface BackupExtraTrack {
  name: string;
  data: string;
  vol: number;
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
    const ma = await IDB.getK<{ name: string; blob: Blob; vol: number; offset: number; trim: number; trimEnd: number }[]>('multiAud:' + m.id);
    const multiAud: BackupExtraTrack[] = [];
    if (ma && ma.length) {
      for (const tr of ma) {
        if (!tr.blob) continue;
        multiAud.push({
          name: tr.name,
          data: await blobToDataUrl(tr.blob),
          vol: tr.vol,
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

export async function importFullBackupJson(file: File): Promise<string | null> {
  const txt = await readText(file);
  const d = JSON.parse(txt) as {
    backup?: number;
    items?: {
      meta: ProjectMeta;
      proj: SerializedProject;
      aud?: { name: string; data: string } | null;
      multiAud?: BackupExtraTrack[];
    }[];
  };
  if (!d.backup || !Array.isArray(d.items)) throw new Error('Invalid backup');
  for (const it of d.items) {
    await IDB.putK('proj:' + it.meta.id, it.proj);
    await IDB.putK('meta:' + it.meta.id, it.meta);
    if (it.aud && it.aud.data) {
      const b = dataURLtoBlob(it.aud.data);
      if (b) await IDB.putK('aud:' + it.meta.id, { blob: b, name: it.aud.name });
    }
    if (it.multiAud && it.multiAud.length) {
      const restored: { name: string; blob: Blob; vol: number; offset: number; trim: number; trimEnd: number }[] = [];
      for (const tr of it.multiAud) {
        const b = tr.data ? dataURLtoBlob(tr.data) : null;
        if (b) {
          restored.push({
            name: tr.name,
            blob: b,
            vol: tr.vol ?? 1,
            offset: tr.offset ?? 0,
            trim: tr.trim ?? 0,
            trimEnd: tr.trimEnd ?? 0,
          });
        }
      }
      if (restored.length) await IDB.putK('multiAud:' + it.meta.id, restored);
    }
  }
  return d.items.length ? d.items[0].meta.id : null;
}

export function makeUniqueProjId(): string {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
