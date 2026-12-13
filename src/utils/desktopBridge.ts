import { triggerDownload } from './encoders';

export type DesktopRuntimeMode = 'electron' | 'pwa' | 'web';

export type DesktopMenuAction =
  | 'new'
  | 'open'
  | 'save'
  | 'save-as'
  | 'export-png'
  | 'export-gif'
  | 'export-mp4'
  | 'export-zip'
  | 'undo'
  | 'redo'
  | 'play-toggle'
  | 'shortcuts'
  | 'help';

export interface TweenDesktopElectronApi {
  platform: string;
  isElectron: true;
  hasFfmpeg?: boolean;
  openProjectFile: () => Promise<{ canceled?: boolean; filePath?: string; fileName?: string; text?: string }>;
  writeProjectFile: (filePath: string, text: string) => Promise<{ ok: boolean; error?: string }>;
  saveProjectFileAs: (
    suggestedName: string,
    text: string,
  ) => Promise<{ canceled?: boolean; filePath?: string; fileName?: string; ok?: boolean; error?: string }>;
  saveExportFile: (
    suggestedName: string,
    bytes: Uint8Array,
    filters?: { name: string; extensions: string[] }[],
  ) => Promise<{ canceled?: boolean; filePath?: string; ok?: boolean; error?: string }>;
  transcodeMp4?: (
    webmBytes: Uint8Array,
    suggestedName: string,
  ) => Promise<{ canceled?: boolean; ok?: boolean; filePath?: string; error?: string }>;
  setTitle: (title: string, dirty: boolean) => void;
  getLiveSyncUrl?: () => Promise<string>;
  setLiveSyncUrl?: (url: string) => Promise<{ ok: boolean; url?: string; error?: string }>;
  reloadApp?: () => Promise<void>;
  onMenuAction: (cb: (action: DesktopMenuAction) => void) => () => void;
}

interface FsaWritable {
  write: (data: Blob | string | BufferSource) => Promise<void>;
  close: () => Promise<void>;
}

interface FsaFileHandle {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsaWritable>;
}

interface FsaPickerOptions {
  suggestedName?: string;
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: { description?: string; accept: Record<string, string[]> }[];
}

declare global {
  interface Window {
    tweenDesktop?: TweenDesktopElectronApi;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
    showOpenFilePicker?: (opts?: FsaPickerOptions) => Promise<FsaFileHandle[]>;
    showSaveFilePicker?: (opts?: FsaPickerOptions) => Promise<FsaFileHandle>;
  }
}

let linkedElectronPath: string | null = null;
let linkedFsaHandle: FsaFileHandle | null = null;
let linkedFileName: string | null = null;

function isInsideIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isElectronApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.tweenDesktop?.isElectron);
}

export function isCapacitorApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
}

export function hasNativeFfmpeg(): boolean {
  return typeof window !== 'undefined' && Boolean(window.tweenDesktop?.hasFfmpeg && window.tweenDesktop?.transcodeMp4);
}

export function detectDesktopMode(): DesktopRuntimeMode {
  if (isElectronApp()) return 'electron';
  if (isCapacitorApp()) return 'pwa';
  if (typeof window !== 'undefined') {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return 'pwa';
  }
  return 'web';
}

export function hasDirectDiskSave(): boolean {
  if (isElectronApp()) return true;
  if (typeof window === 'undefined' || isInsideIframe()) return false;
  return typeof window.showSaveFilePicker === 'function';
}

export function getLinkedDiskFileName(): string | null {
  return linkedFileName;
}

export function clearLinkedDiskFile(): void {
  linkedElectronPath = null;
  linkedFsaHandle = null;
  linkedFileName = null;
}

export function syncDesktopWindowTitle(projectName: string, saveStatus: 'saved' | 'saving' | 'unsaved'): void {
  if (typeof document === 'undefined') return;
  const dirty = saveStatus !== 'saved';
  const label = linkedFileName ? `${projectName} (${linkedFileName})` : projectName || 'Untitled';
  const title = `${dirty ? '● ' : ''}${label} — Tween Studio`;
  if (document.title !== title) document.title = title;
  window.tweenDesktop?.setTitle(title, dirty);
}

export async function openProjectFromDisk(): Promise<
  | { status: 'opened'; text: string; fileName: string }
  | { status: 'cancelled' }
  | { status: 'unsupported' }
> {
  if (window.tweenDesktop?.openProjectFile) {
    const res = await window.tweenDesktop.openProjectFile();
    if (res.canceled || !res.text) return { status: 'cancelled' };
    linkedElectronPath = res.filePath || null;
    linkedFsaHandle = null;
    linkedFileName = res.fileName || 'project.tween.json';
    return { status: 'opened', text: res.text, fileName: linkedFileName };
  }

  if (typeof window !== 'undefined' && !isInsideIframe() && typeof window.showOpenFilePicker === 'function') {
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Tween Studio Project',
            accept: { 'application/json': ['.tween.json', '.json'] },
          },
        ],
      });
      if (!handle) return { status: 'cancelled' };
      const file = await handle.getFile();
      const text = await file.text();
      linkedFsaHandle = handle;
      linkedElectronPath = null;
      linkedFileName = handle.name || file.name;
      return { status: 'opened', text, fileName: linkedFileName };
    } catch (err) {
      const name = (err as DOMException)?.name;
      if (name === 'AbortError') return { status: 'cancelled' };
      return { status: 'unsupported' };
    }
  }

  return { status: 'unsupported' };
}

export async function saveProjectToDisk(
  jsonText: string,
  suggestedBaseName: string,
  forceSaveAs = false,
): Promise<{ status: 'saved' | 'cancelled'; fileName?: string; direct?: boolean; error?: string }> {
  const safeBase = (suggestedBaseName || 'animation').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'animation';
  const suggestedName = safeBase.endsWith('.json') ? safeBase : `${safeBase}.tween.json`;

  if (window.tweenDesktop) {
    if (!forceSaveAs && linkedElectronPath) {
      const wr = await window.tweenDesktop.writeProjectFile(linkedElectronPath, jsonText);
      if (wr.ok) {
        return { status: 'saved', fileName: linkedFileName || suggestedName, direct: true };
      }
      if (wr.error) return { status: 'cancelled', error: wr.error };
    }
    const res = await window.tweenDesktop.saveProjectFileAs(suggestedName, jsonText);
    if (res.canceled) return { status: 'cancelled' };
    if (!res.ok) return { status: 'cancelled', error: res.error || 'Could not save file' };
    linkedElectronPath = res.filePath || linkedElectronPath;
    linkedFsaHandle = null;
    linkedFileName = res.fileName || suggestedName;
    return { status: 'saved', fileName: linkedFileName, direct: true };
  }

  if (typeof window !== 'undefined' && !isInsideIframe() && typeof window.showSaveFilePicker === 'function') {
    try {
      if (!forceSaveAs && linkedFsaHandle) {
        try {
          const wr = await linkedFsaHandle.createWritable();
          await wr.write(jsonText);
          await wr.close();
          return { status: 'saved', fileName: linkedFileName || suggestedName, direct: true };
        } catch (err) {
          const errName = (err as DOMException)?.name;
          if (errName === 'AbortError') return { status: 'cancelled' };
          // Fall through to Save As picker if permission expired or file moved
        }
      }
      const handle = await window.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: 'Tween Studio Project',
            accept: { 'application/json': ['.tween.json', '.json'] },
          },
        ],
      });
      const wr = await handle.createWritable();
      await wr.write(jsonText);
      await wr.close();
      linkedFsaHandle = handle;
      linkedElectronPath = null;
      linkedFileName = handle.name || suggestedName;
      return { status: 'saved', fileName: linkedFileName, direct: true };
    } catch (err) {
      const name = (err as DOMException)?.name;
      if (name === 'AbortError') return { status: 'cancelled' };
      // SecurityError / blocked picker falls through to standard file download
    }
  }

  triggerDownload(suggestedName, jsonText);
  return { status: 'saved', fileName: suggestedName, direct: false };
}

export async function saveExportBlob(
  suggestedName: string,
  blob: Blob,
  description = 'Exported File',
  ext?: string,
): Promise<'saved' | 'cancelled'> {
  const dotExt = ext ? (ext.startsWith('.') ? ext : `.${ext}`) : `.${suggestedName.split('.').pop() || 'bin'}`;
  const cleanExt = dotExt.slice(1);

  if (window.tweenDesktop?.saveExportFile) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const res = await window.tweenDesktop.saveExportFile(suggestedName, bytes, [
      { name: description, extensions: [cleanExt] },
    ]);
    if (res.canceled || !res.ok) return 'cancelled';
    return 'saved';
  }

  if (typeof window !== 'undefined' && !isInsideIframe() && typeof window.showSaveFilePicker === 'function') {
    try {
      const mime = blob.type || 'application/octet-stream';
      const handle = await window.showSaveFilePicker({
        suggestedName,
        types: [{ description, accept: { [mime]: [dotExt] } }],
      });
      const wr = await handle.createWritable();
      await wr.write(blob);
      await wr.close();
      return 'saved';
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
      // Fall through to browser download on SecurityError or unsupported MIME
    }
  }

  if (isCapacitorApp() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], suggestedName, { type: blob.type || 'application/octet-stream' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: suggestedName });
        return 'saved';
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
      // Fall through to standard blob download
    }
  }

  triggerDownload(suggestedName, blob);
  return 'saved';
}

export async function transcodeVideoWithNativeFfmpeg(
  webmBlob: Blob,
  suggestedMp4Name: string,
): Promise<'saved' | 'cancelled' | 'unavailable' | { error: string }> {
  if (!window.tweenDesktop?.transcodeMp4) return 'unavailable';
  const bytes = new Uint8Array(await webmBlob.arrayBuffer());
  const res = await window.tweenDesktop.transcodeMp4(bytes, suggestedMp4Name);
  if (res.canceled) return 'cancelled';
  if (!res.ok) return { error: res.error || 'FFmpeg MP4 conversion failed' };
  return 'saved';
}

export function subscribeDesktopMenuActions(handler: (action: DesktopMenuAction) => void): () => void {
  if (!window.tweenDesktop?.onMenuAction) return () => {};
  return window.tweenDesktop.onMenuAction(handler);
}
