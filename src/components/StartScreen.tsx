import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  FolderOpen,
  ImagePlus,
  Loader2,
  Lock,
  Moon,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BgFitMode, PaperBgMode, ProjectMeta, ThemeMode } from '../types/studio';
import {
  BACKGROUND_TEMPLATES,
  type BackgroundTemplateId,
  computeImageFitRect,
  drawBackgroundTemplate,
  getBackgroundTemplateThumbUrl,
  loadImageElement,
} from '../engine/backgroundTemplates';
import { NIGHT_ROOM_BG } from '../engine/nightRoomAsset';
import { readURL } from '../utils/encoders';

export type StartUiMode = 'minimal' | 'classic' | 'desktop';

export interface StartProjectConfig {
  name: string;
  width: number;
  height: number;
  fps: number;
  paperBg: PaperBgMode;
  uiMode: StartUiMode;
  bgTemplateId: BackgroundTemplateId;
  bgImageDataUrl: string | null;
  bgFit: BgFitMode;
  lockBackground: boolean;
}

interface StartScreenProps {
  theme: ThemeMode;
  defaultUiMode: StartUiMode;
  savedProjects: ProjectMeta[];
  loadingProjects: boolean;
  canReturnToStudio?: boolean;
  onReturnToStudio?: () => void;
  onToggleTheme: () => void;
  onCreateProject: (config: StartProjectConfig) => Promise<void>;
  onOpenProject: (id: string) => Promise<boolean>;
  onOpenProjectFile: (file: File) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
}

const SIZE_PRESETS = [
  { label: 'Classic 16:9', w: 960, h: 540 },
  { label: 'HD 720p', w: 1280, h: 720 },
  { label: 'Full HD', w: 1920, h: 1080 },
  { label: 'Shorts 9:16', w: 540, h: 960 },
  { label: 'Reels 1080', w: 1080, h: 1920 },
  { label: 'Square 1:1', w: 720, h: 720 },
  { label: 'Standard 4:3', w: 800, h: 600 },
] as const;

const FPS_OPTIONS = [8, 12, 15, 24, 30] as const;

const BG_MODES: { id: PaperBgMode; label: string; swatchClass: string }[] = [
  { id: 'white', label: 'White', swatchClass: 'bg-white border-slate-300' },
  {
    id: 'checker',
    label: 'Transparent',
    swatchClass:
      'bg-[conic-gradient(#cbd5e1_25%,#ffffff_0_50%,#cbd5e1_0_75%,#ffffff_0)] bg-[length:10px_10px] border-slate-300',
  },
  { id: 'cream', label: 'Cream', swatchClass: 'bg-[#faf3e3] border-amber-200' },
  { id: 'slate', label: 'Dark Slate', swatchClass: 'bg-[#1e2430] border-slate-600' },
];

const UI_MODES: { id: StartUiMode; label: string; desc: string }[] = [
  { id: 'minimal', label: 'Minimal', desc: 'Open canvas with compact floating tools' },
  { id: 'classic', label: 'Classic', desc: 'Tool rail, inspector panel & timeline' },
  { id: 'desktop', label: 'Desk', desc: 'Full menu bar, rulers & color dock' },
];

const FIT_MODES: { id: BgFitMode; label: string }[] = [
  { id: 'cover', label: 'Fill' },
  { id: 'contain', label: 'Fit' },
  { id: 'stretch', label: 'Stretch' },
];

function formatAspect(w: number, h: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const rw = Math.max(1, Math.round(w));
  const rh = Math.max(1, Math.round(h));
  const d = gcd(rw, rh);
  const aw = rw / d;
  const ah = rh / d;
  if (aw > 32 || ah > 32) {
    return `${(rw / rh).toFixed(2)}:1`;
  }
  return `${aw}:${ah}`;
}

const LayoutWireframe: React.FC<{ mode: StartUiMode; active: boolean }> = ({ mode, active }) => {
  const stroke = active ? 'stroke-[#e8472f]' : 'stroke-slate-400 dark:stroke-slate-500';
  const fill = active ? 'fill-[#e8472f]/18' : 'fill-slate-200/70 dark:fill-slate-700/60';
  return (
    <svg viewBox="0 0 64 42" className="w-12 h-8 shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="62" height="40" rx="4" className={`fill-transparent ${stroke}`} strokeWidth="1.5" />
      {mode === 'minimal' && (
        <>
          <rect x="5" y="11" width="5" height="16" rx="1.5" className={fill} />
          <rect x="14" y="6" width="44" height="24" rx="2" className="fill-slate-100 dark:fill-slate-800/80" />
          <rect x="5" y="33" width="54" height="5" rx="1.5" className={fill} />
        </>
      )}
      {mode === 'classic' && (
        <>
          <rect x="4" y="4" width="56" height="4" rx="1" className={fill} />
          <rect x="4" y="10" width="7" height="20" rx="1" className={fill} />
          <rect x="47" y="10" width="13" height="20" rx="1" className={fill} />
          <rect x="13" y="10" width="32" height="20" rx="1" className="fill-slate-100 dark:fill-slate-800/80" />
          <rect x="4" y="32" width="56" height="6" rx="1" className={fill} />
        </>
      )}
      {mode === 'desktop' && (
        <>
          <rect x="4" y="4" width="56" height="6" rx="1" className={fill} />
          <rect x="4" y="12" width="6" height="19" rx="1" className={fill} />
          <rect x="54" y="12" width="6" height="19" rx="1" className={fill} />
          <rect x="44" y="12" width="8" height="19" rx="1" className={fill} />
          <rect x="12" y="12" width="30" height="19" rx="1" className="fill-slate-100 dark:fill-slate-800/80" />
          <rect x="4" y="33" width="56" height="5" rx="1" className={fill} />
        </>
      )}
    </svg>
  );
};

export const StartScreen: React.FC<StartScreenProps> = ({
  theme,
  defaultUiMode,
  savedProjects,
  loadingProjects,
  canReturnToStudio = false,
  onReturnToStudio,
  onToggleTheme,
  onCreateProject,
  onOpenProject,
  onOpenProjectFile,
  onDeleteProject,
}) => {
  const [name, setName] = useState('Untitled');
  const [width, setWidth] = useState(960);
  const [height, setHeight] = useState(540);
  const [widthDraft, setWidthDraft] = useState('960');
  const [heightDraft, setHeightDraft] = useState('540');
  const [fps, setFps] = useState(12);
  const [paperBg, setPaperBg] = useState<PaperBgMode>('white');
  const [uiMode, setUiMode] = useState<StartUiMode>(defaultUiMode);
  const [bgTemplateId, setBgTemplateId] = useState<BackgroundTemplateId>('none');
  const [customImgUrl, setCustomImgUrl] = useState<string | null>(null);
  const [customImgName, setCustomImgName] = useState<string | null>(null);
  const [bgFit, setBgFit] = useState<BgFitMode>('cover');
  const [lockBackground, setLockBackground] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [creating, setCreating] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [openingFile, setOpeningFile] = useState(false);
  const [armedDel, setArmedDel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const projFileInputRef = useRef<HTMLInputElement>(null);
  const loadedNightRef = useRef<HTMLImageElement | null>(null);
  const loadedCustomRef = useRef<HTMLImageElement | null>(null);

  const safeW = Math.min(3840, Math.max(160, Math.round(Number(width) || 960)));
  const safeH = Math.min(2160, Math.max(160, Math.round(Number(height) || 540)));
  const hasBgArt = Boolean(customImgUrl) || bgTemplateId !== 'none';

  const commitWidthDraft = () => {
    const parsed = Number(widthDraft.trim());
    const next = Number.isFinite(parsed) && parsed > 0 ? Math.min(3840, Math.max(160, Math.round(parsed))) : safeW;
    setWidth(next);
    setWidthDraft(String(next));
  };

  const commitHeightDraft = () => {
    const parsed = Number(heightDraft.trim());
    const next = Number.isFinite(parsed) && parsed > 0 ? Math.min(2160, Math.max(160, Math.round(parsed))) : safeH;
    setHeight(next);
    setHeightDraft(String(next));
  };

  const templateThumbs = useMemo(() => {
    const map: Partial<Record<BackgroundTemplateId, string | null>> = {};
    BACKGROUND_TEMPLATES.forEach((t) => {
      map[t.id] = getBackgroundTemplateThumbUrl(t.id, 240, 135);
    });
    return map;
  }, []);

  useEffect(() => {
    let active = true;
    const drawPreview = async () => {
      const c = previewCanvasRef.current;
      if (!c) return;
      const maxW = 540;
      const maxH = 320;
      const scale = Math.min(maxW / safeW, maxH / safeH);
      const pw = Math.max(80, Math.round(safeW * scale));
      const ph = Math.max(60, Math.round(safeH * scale));
      if (c.width !== pw) c.width = pw;
      if (c.height !== ph) c.height = ph;
      const g = c.getContext('2d');
      if (!g) return;
      g.clearRect(0, 0, pw, ph);

      // Draw paper base
      if (paperBg === 'white') {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, pw, ph);
      } else if (paperBg === 'cream') {
        g.fillStyle = '#faf3e3';
        g.fillRect(0, 0, pw, ph);
      } else if (paperBg === 'slate') {
        g.fillStyle = '#1e2430';
        g.fillRect(0, 0, pw, ph);
      } else {
        const sz = 12;
        for (let y = 0; y < ph; y += sz) {
          for (let x = 0; x < pw; x += sz) {
            g.fillStyle = ((Math.floor(x / sz) + Math.floor(y / sz)) & 1) === 0 ? '#e2e8f0' : '#ffffff';
            g.fillRect(x, y, sz, sz);
          }
        }
      }

      if (customImgUrl) {
        try {
          if (!loadedCustomRef.current || loadedCustomRef.current.src !== customImgUrl) {
            loadedCustomRef.current = await loadImageElement(customImgUrl);
          }
          if (!active) return;
          const img = loadedCustomRef.current;
          const rect = computeImageFitRect(
            img.naturalWidth || img.width,
            img.naturalHeight || img.height,
            pw,
            ph,
            bgFit,
          );
          g.drawImage(img, rect.x, rect.y, rect.w, rect.h);
        } catch {
          // ignore broken image preview
        }
      } else if (bgTemplateId === 'night-room') {
        try {
          if (!loadedNightRef.current) {
            loadedNightRef.current = await loadImageElement(NIGHT_ROOM_BG);
          }
          if (!active) return;
          drawBackgroundTemplate(g, 'night-room', pw, ph, loadedNightRef.current);
        } catch {
          // ignore
        }
      } else if (bgTemplateId !== 'none') {
        drawBackgroundTemplate(g, bgTemplateId, pw, ph);
      }
    };
    void drawPreview();
    return () => {
      active = false;
    };
  }, [safeW, safeH, paperBg, bgTemplateId, customImgUrl, bgFit]);

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose a PNG, JPG, WebP, or GIF image file.');
      return;
    }
    try {
      setErrorMsg(null);
      const dataUrl = await readURL(file);
      loadedCustomRef.current = null;
      setCustomImgUrl(dataUrl);
      setCustomImgName(file.name);
      setBgTemplateId('none');
    } catch {
      setErrorMsg('Could not read that image file.');
    }
  };

  const handleCreate = async () => {
    if (creating) return;
    setErrorMsg(null);
    setArmedDel(null);
    setCreating(true);
    setWidth(safeW);
    setHeight(safeH);
    setWidthDraft(String(safeW));
    setHeightDraft(String(safeH));
    try {
      await onCreateProject({
        name: name.trim() || 'Untitled',
        width: safeW,
        height: safeH,
        fps,
        paperBg,
        uiMode,
        bgTemplateId,
        bgImageDataUrl: customImgUrl,
        bgFit,
        lockBackground,
      });
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not create project.');
      setCreating(false);
    }
  };

  const handleOpenSaved = async (id: string) => {
    if (openingId || openingFile) return;
    setErrorMsg(null);
    setArmedDel(null);
    setOpeningId(id);
    try {
      const ok = await onOpenProject(id);
      if (!ok) {
        setErrorMsg('Could not open that saved project. It may be corrupted or missing.');
      }
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not open that saved project.');
    } finally {
      setOpeningId(null);
    }
  };

  const handleOpenProjectFile = async (file: File) => {
    if (openingFile || openingId) return;
    setErrorMsg(null);
    setArmedDel(null);
    setOpeningFile(true);
    try {
      await onOpenProjectFile(file);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not open project file. Make sure it is a valid Tween Studio JSON file.');
    } finally {
      setOpeningFile(false);
    }
  };

  const activeTemplateName = customImgName
    ? customImgName
    : BACKGROUND_TEMPLATES.find((t) => t.id === bgTemplateId)?.name || 'Blank';

  return (
    <div className="h-[100dvh] w-full overflow-y-auto overflow-x-hidden bg-slate-50 dark:bg-[#141519] text-slate-900 dark:text-slate-100">
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleImageFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={projFileInputRef}
        type="file"
        accept=".json,.tween.json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleOpenProjectFile(f);
          e.target.value = '';
        }}
      />

      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#181a20]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#e8472f] flex items-center justify-center shrink-0">
              <span className="text-white text-xs font-black tracking-tighter">TS</span>
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
                Tween Studio
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canReturnToStudio && onReturnToStudio && (
              <button
                type="button"
                onClick={onReturnToStudio}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-[#23262f] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Back to Studio</span>
              </button>
            )}
            <button
              type="button"
              disabled={openingFile}
              onClick={() => projFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-[#23262f] disabled:opacity-60 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              {openingFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500 dark:text-slate-400" />
              ) : (
                <FolderOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              )}
              <span>{openingFile ? 'Opening…' : 'Open File'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-[#23262f] cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-8">
        {/* Intro Heading */}
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Set up your workspace
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Choose your canvas size, background scene or image, and preferred layout before starting.
          </p>
        </div>

        {/* Main 2-column setup area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Stage Preview + Background Templates */}
          <section className="lg:col-span-7 space-y-5 min-w-0">
            {/* Live Preview */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void handleImageFile(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-xl border transition-colors bg-slate-200/60 dark:bg-[#0f1115] p-4 sm:p-6 flex flex-col items-center justify-center gap-3 min-h-[240px] sm:min-h-[320px] ${
                dragOver
                  ? 'border-[#e8472f] ring-2 ring-[#e8472f]/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="relative flex items-center justify-center w-full max-w-full">
                <canvas
                  ref={previewCanvasRef}
                  className="max-w-full max-h-[240px] sm:max-h-[300px] w-auto h-auto rounded shadow-lg border border-slate-300/80 dark:border-slate-700/80"
                />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-mono-num text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {safeW} × {safeH}
                </span>
                <span>·</span>
                <span>{formatAspect(safeW, safeH)}</span>
                <span>·</span>
                <span>{fps} fps</span>
                <span>·</span>
                <span className="font-sans truncate max-w-[180px]">{activeTemplateName}</span>
                {hasBgArt && lockBackground && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-sans">
                      <Lock className="w-3 h-3" />
                      Locked layer
                    </span>
                  </>
                )}
              </div>

              {customImgUrl && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-[#1c1e24] p-0.5">
                    {FIT_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setBgFit(m.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                          bgFit === m.id
                            ? 'bg-[#e8472f] text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#2a2e38]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      loadedCustomRef.current = null;
                      setCustomImgUrl(null);
                      setCustomImgName(null);
                    }}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-[#1c1e24] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    Remove image
                  </button>
                </div>
              )}

              {!customImgUrl && dragOver && (
                <p className="text-xs font-medium text-[#e8472f]">Drop image to use as canvas background</p>
              )}
            </div>

            {/* Background Templates */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Background scene
                </h3>
                <button
                  type="button"
                  onClick={() => imgInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e8472f] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import image…
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {BACKGROUND_TEMPLATES.map((tpl) => {
                  const selected = !customImgUrl && bgTemplateId === tpl.id;
                  const thumbUrl = templateThumbs[tpl.id];
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        loadedCustomRef.current = null;
                        setCustomImgUrl(null);
                        setCustomImgName(null);
                        setBgTemplateId(tpl.id);
                      }}
                      title={tpl.description}
                      className={`group rounded-lg overflow-hidden border text-left transition-all cursor-pointer bg-white dark:bg-[#1c1e24] ${
                        selected
                          ? 'border-[#e8472f] ring-1 ring-[#e8472f]'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-[#141519] flex items-center justify-center">
                        {tpl.id === 'none' ? (
                          <div
                            className={`w-full h-full ${
                              paperBg === 'checker'
                                ? 'bg-[conic-gradient(#cbd5e1_25%,#ffffff_0_50%,#cbd5e1_0_75%,#ffffff_0)] bg-[length:12px_12px]'
                                : paperBg === 'cream'
                                  ? 'bg-[#faf3e3]'
                                  : paperBg === 'slate'
                                    ? 'bg-[#1e2430]'
                                    : 'bg-white'
                            }`}
                          />
                        ) : thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={tpl.name}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                          />
                        ) : null}
                      </div>
                      <div className="px-2 py-1.5">
                        <div className={`text-[11px] font-medium truncate ${selected ? 'text-[#e8472f]' : 'text-slate-700 dark:text-slate-200'}`}>
                          {tpl.name}
                        </div>
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => imgInputRef.current?.click()}
                  className={`rounded-lg overflow-hidden border border-dashed text-left transition-colors cursor-pointer flex flex-col ${
                    customImgUrl
                      ? 'border-[#e8472f] bg-[#e8472f]/5'
                      : 'border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#1c1e24]/60 hover:border-[#e8472f]'
                  }`}
                >
                  <div className="aspect-[16/10] w-full flex flex-col items-center justify-center gap-1 text-slate-500 dark:text-slate-400">
                    <ImagePlus className="w-4 h-4" />
                    <span className="text-[10px] font-medium">Custom</span>
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[11px] font-medium truncate text-slate-700 dark:text-slate-200">
                      Import…
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </section>

          {/* Right column: Environment Settings */}
          <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1c1e24] p-4 sm:p-5 space-y-5 min-w-0">
            {/* Project Name */}
            <div className="space-y-1.5">
              <label htmlFor="start-proj-name" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Project name
              </label>
              <input
                id="start-proj-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCreate();
                }}
                placeholder="Untitled animation"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#e8472f]"
              />
            </div>

            {/* Canvas Size */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Canvas size
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const prevW = safeW;
                    const prevH = safeH;
                    setWidth(prevH);
                    setHeight(prevW);
                    setWidthDraft(String(prevH));
                    setHeightDraft(String(prevW));
                  }}
                  title="Swap width and height"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  Swap
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
                {SIZE_PRESETS.map((p) => {
                  const active = safeW === p.w && safeH === p.h;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setWidth(p.w);
                        setHeight(p.h);
                        setWidthDraft(String(p.w));
                        setHeightDraft(String(p.h));
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]'
                          : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#141519] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{p.label}</div>
                      <div className="text-[11px] font-mono-num opacity-75">
                        {p.w} × {p.h}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Width (px)</span>
                  <input
                    type="number"
                    min={160}
                    max={3840}
                    value={widthDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setWidthDraft(raw);
                      const parsed = Number(raw);
                      if (raw !== '' && Number.isFinite(parsed) && parsed >= 160 && parsed <= 3840) {
                        setWidth(Math.round(parsed));
                      }
                    }}
                    onBlur={commitWidthDraft}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-xs font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-[#e8472f]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Height (px)</span>
                  <input
                    type="number"
                    min={160}
                    max={2160}
                    value={heightDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setHeightDraft(raw);
                      const parsed = Number(raw);
                      if (raw !== '' && Number.isFinite(parsed) && parsed >= 160 && parsed <= 2160) {
                        setHeight(Math.round(parsed));
                      }
                    }}
                    onBlur={commitHeightDraft}
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-xs font-mono-num text-slate-900 dark:text-white focus:outline-none focus:border-[#e8472f]"
                  />
                </label>
              </div>
            </div>

            {/* Frame Rate */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Frame rate
              </span>
              <div className="grid grid-cols-5 gap-1 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
                {FPS_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFps(opt)}
                    className={`h-8 rounded-md text-xs font-mono-num font-semibold cursor-pointer transition-colors ${
                      fps === opt
                        ? 'bg-[#e8472f] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#23262f]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {/* Canvas Background */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Canvas background
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {BG_MODES.map((m) => {
                  const active = paperBg === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaperBg(m.id)}
                      className={`h-9 px-2.5 rounded-lg border flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]'
                          : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#141519] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-sm border shrink-0 ${m.swatchClass}`} />
                      <span className="truncate">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Workspace Layout */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Interface layout
              </span>
              <div className="space-y-1.5">
                {UI_MODES.map((m) => {
                  const active = uiMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setUiMode(m.id)}
                      className={`w-full px-3 py-2 rounded-lg border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#e8472f] bg-[#e8472f]/10'
                          : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#141519] hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      <LayoutWireframe mode={m.id} active={active} />
                      <div className="min-w-0">
                        <div className={`text-xs font-semibold ${active ? 'text-[#e8472f]' : 'text-slate-800 dark:text-slate-100'}`}>
                          {m.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {m.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lock background toggle */}
            {hasBgArt && (
              <label className="flex items-center justify-between gap-2 pt-0.5 cursor-pointer select-none">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  Lock background layer
                </span>
                <input
                  type="checkbox"
                  checked={lockBackground}
                  onChange={(e) => setLockBackground(e.target.checked)}
                  className="accent-[#e8472f] w-4 h-4 cursor-pointer"
                />
              </label>
            )}

            {errorMsg && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>
            )}

            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreate()}
              className="w-full h-10 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{creating ? 'Creating workspace…' : 'Create Project'}</span>
            </button>
          </section>
        </div>

        {/* Recent Projects */}
        {(loadingProjects || savedProjects.length > 0) && (
          <section className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recent projects
              </h3>
              {savedProjects.length > 0 && (
                <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  {savedProjects.length} saved locally
                </span>
              )}
            </div>

            {loadingProjects ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking browser storage…</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {savedProjects.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1c1e24] p-2.5 flex items-center gap-3 hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => void handleOpenSaved(p.id)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                    >
                      {p.thumb ? (
                        <img
                          src={p.thumb}
                          alt={p.name}
                          className="w-20 h-12 rounded-md object-cover bg-white border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-20 h-12 rounded-md bg-slate-100 dark:bg-[#141519] border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center text-[10px] font-medium text-slate-400">
                          No preview
                        </div>
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                          {p.frames} {p.frames === 1 ? 'frame' : 'frames'} · {(p.bytes / 1024).toFixed(0)} KB
                        </div>
                        {openingId === p.id && (
                          <div className="text-[11px] text-[#e8472f]">Opening…</div>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (armedDel !== p.id) {
                          setArmedDel(p.id);
                        } else {
                          setArmedDel(null);
                          void onDeleteProject(p.id);
                        }
                      }}
                      title={armedDel === p.id ? 'Click again to delete' : 'Delete saved project'}
                      className={`h-7 px-2 rounded-md text-[11px] shrink-0 cursor-pointer transition-colors ${
                        armedDel === p.id
                          ? 'bg-rose-600 text-white font-semibold'
                          : 'text-slate-400 hover:text-rose-500 hover:bg-rose-500/10'
                      }`}
                    >
                      {armedDel === p.id ? 'Delete' : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
