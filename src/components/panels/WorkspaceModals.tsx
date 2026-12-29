import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FolderOpen,
  GitBranch,
  GripHorizontal,
  Monitor,
  RefreshCw,
  Save,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useDraggablePanel } from '../../hooks/useDraggablePanel';
import type {
  EngineSnapshot,
  PaperBgMode,
  Point,
  ProjectMeta,
  SpeechBubbleSpec,
  TextSpec,
  VideoImportInfo,
} from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { renderSpeechBubbleToCanvas } from '../../engine/bubbleAndAssets';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  applyLiveAppUpdate,
  checkForAppUpdates,
  getAppBuildInfo,
  getAppUpdateStatus,
  getRemoteUpdateInfo,
  getStoredLiveSyncUrl,
  saveLiveSyncUrl,
  subscribeAppUpdateStatus,
} from '../../utils/appUpdates';
import { hasDirectDiskSave, hasNativeFfmpeg, isCapacitorApp } from '../../utils/desktopBridge';
import { DocumentationModal } from './DocumentationModal';

const ModalShell: React.FC<{ title: string; onClose: () => void; widthClass?: string; children: React.ReactNode }> = ({
  title,
  onClose,
  widthClass = 'max-w-lg',
  children,
}) => {
  const { panelRef, panelStyle, dragHandleProps, dragging } = useDraggablePanel();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      data-wheel-scope="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        style={panelStyle}
        data-floating-dock="true"
        className={`w-full ${widthClass} max-h-[90dvh] sm:max-h-[85dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 overflow-hidden text-xs ${
          dragging ? 'shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-[#e8472f]/40' : 'shadow-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          {...dragHandleProps}
          className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 touch-none select-none cursor-grab active:cursor-grabbing bg-slate-50/70 dark:bg-[#141519]/50"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div data-wheel-body="true" className="flex-1 min-h-0 p-3.5 sm:p-4 overflow-y-auto overscroll-contain studio-scroll space-y-3">{children}</div>
      </div>
    </div>
  );
};

export const ProjectsModal: React.FC<{
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
  onOpenStartScreen?: () => void;
}> = ({ engine, snap, onClose, onOpenStartScreen }) => {
  const [list, setList] = useState<ProjectMeta[]>([]);
  const [armedDel, setArmedDel] = useState<string | null>(null);
  const projectFileRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  const refresh = () => {
    void engine.listProjects().then(setList);
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleOpenProjectFile = async () => {
    if (hasDirectDiskSave()) {
      const ok = await engine.openDiskProject();
      if (ok) {
        refresh();
        onClose();
      }
    } else {
      projectFileRef.current?.click();
    }
  };

  return (
    <ModalShell title="Saved Projects Library" onClose={onClose} widthClass="max-w-2xl">
      <input
        ref={projectFileRef}
        type="file"
        accept=".tween.json,.json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void engine
              .importProjectJson(f)
              .then(() => {
                refresh();
                onClose();
              })
              .catch((err: Error) => engine.toast(err.message || 'Could not open project file'));
          }
          e.target.value = '';
        }}
      />
      <input
        ref={backupRef}
        type="file"
        accept=".tween.json,.json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void engine.importBackup(f).then((ok) => { if (ok) refresh(); });
          e.target.value = '';
        }}
      />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">
            Auto-saved offline in browser · Press <strong className="font-mono-num">Ctrl+S</strong> anytime to download a <strong className="font-mono-num">.tween.json</strong> file
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenStartScreen && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStartScreen();
                }}
                className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
              >
                <span>New Project Setup…</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleOpenProjectFile()}
              className={`inline-flex items-center gap-1 h-8 px-3 rounded-lg font-semibold cursor-pointer ${
                onOpenStartScreen
                  ? 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38]'
                  : 'bg-[#e8472f] hover:bg-[#d13b24] text-white'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Open Project File…</span>
            </button>
            <button
              type="button"
              onClick={() => void engine.saveDiskProject(true)}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#e8472f]" />
              <span>Save File (.tween.json)</span>
            </button>
            <button
              type="button"
              onClick={() => void engine.exportBackup()}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
              title="Download all projects together as one backup file"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Back up all</span>
            </button>
            <button
              type="button"
              onClick={() => backupRef.current?.click()}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
              title="Restore a full library backup or open a saved .tween.json project file"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Restore backup</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {list.map((p) => {
          const cur = p.id === snap.projectId;
          return (
            <div
              key={p.id}
              className={`p-2.5 rounded-xl border flex gap-2.5 items-center ${
                cur
                  ? 'border-[#e8472f] bg-[#e8472f]/5'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519]/60'
              }`}
            >
              <img
                src={p.thumb}
                alt={p.name}
                className="w-20 sm:w-24 h-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700 bg-white shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  {p.name}
                  {cur && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#e8472f] text-white">Open</span>}
                </div>
                <div className="text-[11px] text-slate-500">
                  {p.frames} frames · {(p.bytes / 1024).toFixed(0)} KB
                </div>
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void engine.loadProj(p.id).then(() => onClose())}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-[#e8472f] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Open</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void engine.duplicateProject(p.id).then(refresh)}
                    className="inline-flex items-center gap-1 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 text-[11px] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (armedDel !== p.id) setArmedDel(p.id);
                      else void engine.deleteProject(p.id).then(() => { setArmedDel(null); refresh(); });
                    }}
                    className={`inline-flex items-center gap-1 h-7 px-2 rounded text-[11px] cursor-pointer ${
                      armedDel === p.id
                        ? 'bg-rose-600 text-white font-semibold'
                        : 'border border-slate-200 dark:border-slate-700 text-rose-500'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                    {armedDel === p.id && <span>Confirm</span>}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
};

const CANVAS_PRESETS = [
  { label: 'YouTube 16:9 (1280×720)', w: 1280, h: 720 },
  { label: 'YouTube 1080p (1920×1080)', w: 1920, h: 1080 },
  { label: 'TikTok / Reels 9:16 (1080×1920)', w: 1080, h: 1920 },
  { label: 'Instagram 1:1 (1080×1080)', w: 1080, h: 1080 },
  { label: 'Instagram 4:5 (1080×1350)', w: 1080, h: 1350 },
  { label: 'Classic Stage (960×540)', w: 960, h: 540 },
  { label: 'Compact 360p (640×360)', w: 640, h: 360 },
];

export const CanvasSizeModal: React.FC<{ engine: StudioEngine; snap: EngineSnapshot; onClose: () => void }> = ({
  engine,
  snap,
  onClose,
}) => {
  const [w, setW] = useState(snap.width);
  const [h, setH] = useState(snap.height);
  const [fps, setFps] = useState(snap.fps);
  const [wDraft, setWDraft] = useState(String(snap.width));
  const [hDraft, setHDraft] = useState(String(snap.height));
  const [fpsDraft, setFpsDraft] = useState(String(snap.fps));
  const [mode, setMode] = useState<'scale' | 'center'>('scale');
  const [bg, setBg] = useState<PaperBgMode>(snap.paperBg);

  const clampDim = (raw: string, min: number, max: number, fallback: number) => {
    const parsed = Number(raw.trim());
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(max, Math.max(min, Math.round(parsed))) : fallback;
  };

  const commitW = () => {
    const next = clampDim(wDraft, 160, 3840, w);
    setW(next);
    setWDraft(String(next));
  };

  const commitH = () => {
    const next = clampDim(hDraft, 160, 2160, h);
    setH(next);
    setHDraft(String(next));
  };

  const commitFps = () => {
    const next = clampDim(fpsDraft, 1, 60, fps);
    setFps(next);
    setFpsDraft(String(next));
  };

  const setOrientation = (dir: 'landscape' | 'portrait' | 'square') => {
    const big = Math.max(w, h);
    const small = Math.min(w, h);
    if (dir === 'landscape') {
      setW(big);
      setH(small);
      setWDraft(String(big));
      setHDraft(String(small));
    } else if (dir === 'portrait') {
      setW(small);
      setH(big);
      setWDraft(String(small));
      setHDraft(String(big));
    } else {
      setW(small);
      setH(small);
      setWDraft(String(small));
      setHDraft(String(small));
    }
  };

  const orient = w > h ? 'landscape' : w < h ? 'portrait' : 'square';

  return (
    <ModalShell title="Project Canvas & Settings" onClose={onClose} widthClass="max-w-md">
      <div className="space-y-2">
        <div className="font-semibold text-slate-700 dark:text-slate-200">Quick Presets</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {CANVAS_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setW(p.w);
                setH(p.h);
                setWDraft(String(p.w));
                setHDraft(String(p.h));
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-left cursor-pointer ${
                w === p.w && h === p.h
                  ? 'border-[#e8472f] bg-[#e8472f]/10 font-semibold text-[#e8472f]'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-slate-500">Orientation</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(['landscape', 'portrait', 'square'] as const).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOrientation(o)}
              className={`h-8 rounded-lg border capitalize font-medium cursor-pointer ${
                orient === o
                  ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="block space-y-1">
          <span className="text-slate-500">Width (px)</span>
          <input
            type="number"
            min={160}
            max={3840}
            value={wDraft}
            onChange={(e) => {
              const raw = e.target.value;
              setWDraft(raw);
              const parsed = Number(raw);
              if (raw !== '' && Number.isFinite(parsed) && parsed >= 160 && parsed <= 3840) {
                setW(Math.round(parsed));
              }
            }}
            onBlur={commitW}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-slate-500">Height (px)</span>
          <input
            type="number"
            min={160}
            max={2160}
            value={hDraft}
            onChange={(e) => {
              const raw = e.target.value;
              setHDraft(raw);
              const parsed = Number(raw);
              if (raw !== '' && Number.isFinite(parsed) && parsed >= 160 && parsed <= 2160) {
                setH(Math.round(parsed));
              }
            }}
            onBlur={commitH}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-slate-500">FPS</span>
          <input
            type="number"
            min={1}
            max={60}
            value={fpsDraft}
            onChange={(e) => {
              const raw = e.target.value;
              setFpsDraft(raw);
              const parsed = Number(raw);
              if (raw !== '' && Number.isFinite(parsed) && parsed >= 1 && parsed <= 60) {
                setFps(Math.round(parsed));
              }
            }}
            onBlur={commitFps}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num"
          />
        </label>
      </div>

      <div className="space-y-1">
        <span className="text-slate-500">Artwork Fit Mode (when resizing)</span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('scale')}
            className={`h-8 rounded-lg border font-medium cursor-pointer ${mode === 'scale' ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]' : 'border-slate-200 dark:border-slate-700'}`}
          >
            Scale Artwork
          </button>
          <button
            type="button"
            onClick={() => setMode('center')}
            className={`h-8 rounded-lg border font-medium cursor-pointer ${mode === 'center' ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]' : 'border-slate-200 dark:border-slate-700'}`}
          >
            Center Crop / Pad
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-slate-500">Stage Paper Surface</span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {(
            [
              ['white', 'White', '#ffffff'],
              ['cream', 'Cream', '#faf3e3'],
              ['slate', 'Dark', '#1e2430'],
              ['checker', 'Transparent', ''],
            ] as [PaperBgMode, string, string][]
          ).map(([id, lbl, hex]) => (
            <button
              key={id}
              type="button"
              onClick={() => setBg(id)}
              className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 cursor-pointer ${
                bg === id ? 'border-[#e8472f] ring-1 ring-[#e8472f]' : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <span
                className={`w-full h-5 rounded border border-slate-300 dark:border-slate-600 ${id === 'checker' ? 'canvas-checker' : ''}`}
                style={hex ? { backgroundColor: hex } : undefined}
              />
              <span className="text-[11px]">{lbl}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            const safeW = clampDim(wDraft, 160, 3840, w);
            const safeH = clampDim(hDraft, 160, 2160, h);
            const safeFps = clampDim(fpsDraft, 1, 60, fps);
            engine.setCanvasSizeAndBg(safeW, safeH, mode, bg);
            if (safeFps !== snap.fps) engine.setFps(safeFps);
            onClose();
          }}
          className="h-8 px-4 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
        >
          Apply
        </button>
      </div>
    </ModalShell>
  );
};

export const TextToolModal: React.FC<{
  engine: StudioEngine;
  snap: EngineSnapshot;
  pos: Point;
  onClose: () => void;
}> = ({ engine, snap, pos, onClose }) => {
  const [text, setText] = useState('Hello!');
  const [fontSize, setFontSize] = useState(48);
  const [fontFamily, setFontFamily] = useState('Plus Jakarta Sans, sans-serif');
  const [bold, setBold] = useState(true);
  const [italic, setItalic] = useState(false);
  const [align, setAlign] = useState<TextSpec['align']>('center');
  const [color, setColor] = useState(snap.color);
  const [outlineOn, setOutlineOn] = useState(false);
  const [outlineColor, setOutlineColor] = useState('#1b1f2a');
  const [outlineWidth, setOutlineWidth] = useState(3);

  const submit = () => {
    engine.placeTextNode(
      {
        text,
        fontSize,
        fontFamily,
        bold,
        italic,
        align,
        color,
        outlineColor: outlineOn ? outlineColor : undefined,
        outlineWidth: outlineOn ? outlineWidth : 0,
      },
      pos,
    );
    onClose();
  };

  return (
    <ModalShell title="Insert Text" onClose={onClose} widthClass="max-w-md">
      <textarea
        autoFocus
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type your caption or title…"
        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-sm outline-none focus:border-[#e8472f]"
      />
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-slate-500">Font Family</span>
          <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
            <option value="Plus Jakarta Sans, sans-serif">Sans (Jakarta)</option>
            <option value="Georgia, serif">Serif (Georgia)</option>
            <option value="'JetBrains Mono', monospace">Monospace</option>
            <option value="'Comic Sans MS', cursive, sans-serif">Comic</option>
            <option value="Impact, sans-serif">Display Impact</option>
          </select>
        </label>
        <label className="block">
          <span className="text-slate-500">Font Size (px)</span>
          <input type="number" min={10} max={240} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setBold((v) => !v)}
          className={`h-8 px-3 rounded-lg border font-bold cursor-pointer ${bold ? 'bg-[#e8472f] text-white border-[#e8472f]' : 'border-slate-200 dark:border-slate-700'}`}
        >
          B
        </button>
        <button
          type="button"
          onClick={() => setItalic((v) => !v)}
          className={`h-8 px-3 rounded-lg border italic cursor-pointer ${italic ? 'bg-[#e8472f] text-white border-[#e8472f]' : 'border-slate-200 dark:border-slate-700'}`}
        >
          I
        </button>
        <select value={align} onChange={(e) => setAlign(e.target.value as TextSpec['align'])} className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
        </select>
        <label className="flex items-center gap-1.5 ml-auto">
          <span className="text-slate-500">Color</span>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-8 h-7 cursor-pointer bg-transparent" />
        </label>
      </div>
      <div className="flex items-center gap-3 pt-1 border-t border-slate-200 dark:border-slate-800">
        <label className="flex items-center gap-1.5 cursor-pointer shrink-0">
          <input type="checkbox" checked={outlineOn} onChange={(e) => setOutlineOn(e.target.checked)} className="accent-[#e8472f]" />
          <span className="text-slate-600 dark:text-slate-300">Outline</span>
        </label>
        {outlineOn && (
          <>
            <input type="color" value={outlineColor} onChange={(e) => setOutlineColor(e.target.value)} aria-label="Text outline color" className="w-7 h-6 cursor-pointer bg-transparent shrink-0" />
            <input
              type="range"
              min={1}
              max={16}
              value={outlineWidth}
              onChange={(e) => setOutlineWidth(Number(e.target.value))}
              aria-label="Text outline width"
              className="flex-1"
            />
            <span className="font-mono-num text-xs text-slate-500 w-7 text-right shrink-0">{outlineWidth}px</span>
          </>
        )}
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
          Cancel
        </button>
        <button type="button" onClick={submit} className="h-8 px-4 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer">
          Place Text
        </button>
      </div>
    </ModalShell>
  );
};

export const VideoImportModal: React.FC<{
  info: VideoImportInfo;
  onResolve: (choice: { fps: number; audio: boolean; start: number; dur: number } | null) => void;
}> = ({ info, onResolve }) => {
  const [fps, setFps] = useState(12);
  const [start, setStart] = useState(0);
  const [dur, setDur] = useState(Math.min(Math.round(info.duration * 10) / 10, Math.floor(info.maxFrames / 12)));
  const [audio, setAudio] = useState(true);

  const estFrames = Math.min(info.maxFrames, Math.max(1, Math.floor(dur * fps)));

  return (
    <ModalShell title={`Import Video: ${info.name}`} onClose={() => onResolve(null)} widthClass="max-w-md">
      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1 text-[11px]">
        <div>
          Source: <strong>{info.videoWidth}×{info.videoHeight}</strong> · {info.duration.toFixed(1)}s
        </div>
        <div>
          Safe import cap: <strong>{info.maxFrames} frames</strong> ({info.usedMb.toFixed(0)} / {info.memBudgetMb} MB RAM)
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="block">
          <span className="text-slate-500">Sample FPS</span>
          <input type="number" min={1} max={30} value={fps} onChange={(e) => setFps(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block">
          <span className="text-slate-500">Start (s)</span>
          <input type="number" min={0} max={Math.max(0, info.duration - 0.1)} step={0.1} value={start} onChange={(e) => setStart(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block">
          <span className="text-slate-500">Duration (s)</span>
          <input type="number" min={0.2} max={info.duration} step={0.2} value={dur} onChange={(e) => setDur(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={audio} onChange={(e) => setAudio(e.target.checked)} className="accent-[#e8472f]" />
        <span>Also extract audio track onto soundtrack</span>
      </label>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <span className="font-mono-num text-slate-500">Will import ~{estFrames} frames</span>
        <div className="flex gap-2">
          <button type="button" onClick={() => onResolve(null)} className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onResolve({ fps, audio, start, dur })}
            className="h-8 px-4 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
          >
            Import Frames
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export const SpeechBubbleModal: React.FC<{
  engine: StudioEngine;
  pos: Point;
  onClose: () => void;
}> = ({ engine, pos, onClose }) => {
  const [text, setText] = useState('Hey there!');
  const [style, setStyle] = useState<SpeechBubbleSpec['style']>('speech');
  const [tail, setTail] = useState<SpeechBubbleSpec['tail']>('bottom-left');
  const [fontSize, setFontSize] = useState(24);
  const [fillColor, setFillColor] = useState('#ffffff');
  const [strokeColor, setStrokeColor] = useState('#1b1f2a');
  const [textColor, setTextColor] = useState('#1b1f2a');
  const prevRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = prevRef.current;
    if (!cv) return;
    const spec: SpeechBubbleSpec = { text, style, tail, fontSize, fillColor, strokeColor, textColor };
    const bmp = renderSpeechBubbleToCanvas(spec);
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, cv.width, cv.height);
    const sc = Math.min(1, (cv.width - 12) / bmp.width, (cv.height - 12) / bmp.height);
    const dw = bmp.width * sc;
    const dh = bmp.height * sc;
    g.drawImage(bmp, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
  }, [text, style, tail, fontSize, fillColor, strokeColor, textColor]);

  const submit = () => {
    engine.placeSpeechBubble({ text, style, tail, fontSize, fillColor, strokeColor, textColor }, pos);
    onClose();
  };

  return (
    <ModalShell title="Insert Speech / Thought Bubble" onClose={onClose} widthClass="max-w-md">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141519] p-2 flex items-center justify-center">
        <canvas ref={prevRef} width={360} height={130} className="max-w-full h-28 object-contain" />
      </div>
      <textarea
        autoFocus
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Enter dialogue, thought, or shout…"
        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-sm outline-none focus:border-[#e8472f]"
      />
      <div className="grid grid-cols-3 gap-2">
        <label className="block">
          <span className="text-slate-500">Bubble Style</span>
          <select value={style} onChange={(e) => setStyle(e.target.value as SpeechBubbleSpec['style'])} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
            <option value="speech">Speech</option>
            <option value="thought">Thought</option>
            <option value="shout">Shout Burst</option>
            <option value="caption">Caption Box</option>
          </select>
        </label>
        <label className="block">
          <span className="text-slate-500">Tail Side</span>
          <select value={tail} onChange={(e) => setTail(e.target.value as SpeechBubbleSpec['tail'])} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
            <option value="bottom-left">Bottom Left</option>
            <option value="bottom-right">Bottom Right</option>
            <option value="top-left">Top Left</option>
            <option value="top-right">Top Right</option>
          </select>
        </label>
        <label className="block">
          <span className="text-slate-500">Text Size</span>
          <input type="number" min={14} max={56} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
          <span className="text-slate-500">Fill</span>
          <input type="color" value={fillColor} onChange={(e) => setFillColor(e.target.value)} className="w-6 h-5 cursor-pointer bg-transparent" />
        </label>
        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
          <span className="text-slate-500">Outline</span>
          <input type="color" value={strokeColor} onChange={(e) => setStrokeColor(e.target.value)} className="w-6 h-5 cursor-pointer bg-transparent" />
        </label>
        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
          <span className="text-slate-500">Text</span>
          <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="w-6 h-5 cursor-pointer bg-transparent" />
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
          Cancel
        </button>
        <button type="button" onClick={submit} className="h-8 px-4 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer">
          Place Bubble
        </button>
      </div>
    </ModalShell>
  );
};

export const ShortcutsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const rows: [string, string][] = [
    ['Ctrl/Cmd + S / Shift+S', 'Save Project to Disk / Save As'],
    ['Ctrl/Cmd + O', 'Open Project File from Disk'],
    ['V / S / M', 'Select, Lasso, Marquee'],
    ['B / C / P / E', 'Pen Brush, Bezier Curve Pen, B-Spline, Eraser'],
    ['L / R / O / T / Q', 'Line, Rectangle, Ellipse, Text, Speech Bubble'],
    ['G / I / H', 'Paint Bucket, Eyedropper, Pan Hand'],
    ['U / Y / K', 'Ruler Guide / Mirror Symmetry / Onion Skin'],
    ['[ / ]', 'Decrease / Increase Brush Size'],
    ['Shift + Click (Select)', 'Add object to multi-selection'],
    ['Shift + Drag', 'Lock axis / 45° / H / V snap (Line, Mirror, Ruler, Rotate)'],
    ['Arrow Keys (Object Selected)', 'Nudge selected object 2px (Shift: 10px, Alt: 1px)'],
    ['Double-Click (Drawing)', 'Finish & drop active drawing tool to Select'],
    ['Ctrl/Cmd + Space', 'Drop current tool to Select / Resume previous tool'],
    ['Shift + Space', 'Play / Stop Animation'],
    ['Ctrl+Z / Backspace (Spline)', 'Undo last B-Spline / Curve point while drawing'],
    ['Shift+Click / Alt+Click (B-Spline)', 'Place clamped corner node / Toggle Smooth ↔ Corner'],
    ['Ctrl/Cmd + G / Shift+G', 'Group / Ungroup selected objects'],
    ['Ctrl/Cmd + Z / Y', 'Undo / Redo'],
    ['← / → or , / .', 'Previous / Next Frame (when no object selected)'],
    ['Home / End', 'Jump Directly to First / Last Frame'],
    ['N', 'Insert New Blank Frame'],
    ['Space + Drag / Middle-Drag', 'Pan Canvas (press scroll wheel down like Corel)'],
    ['Mouse Wheel (Canvas)', 'Zoom In/Out · Shift+Wheel Pan Canvas'],
    ['Mouse Wheel (Panels / Frames)', 'Scroll Menus Vertically or Horizontally'],
    ['Ctrl + 0', 'Fit Canvas to Screen'],
  ];
  return (
    <ModalShell title="Keyboard Shortcuts" onClose={onClose} widthClass="max-w-md">
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {rows.map(([k, d]) => (
          <div key={k} className="py-1.5 flex items-center justify-between gap-4">
            <span className="text-slate-700 dark:text-slate-200">{d}</span>
            <kbd className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#141519] border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] font-semibold shrink-0">
              {k}
            </kbd>
          </div>
        ))}
      </div>
    </ModalShell>
  );
};

export const DesktopAppModal: React.FC<{
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
  onFallbackOpenFile: () => void;
}> = ({ engine, snap, onClose }) => {
  const { isInstallable, isInstalled, isInIframe, install } = usePWAInstall();
  const updateStatus = useSyncExternalStore(subscribeAppUpdateStatus, getAppUpdateStatus);
  const [checkedOnce, setCheckedOnce] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'win' | 'mob' | null>(null);
  const [liveUrlDraft, setLiveUrlDraft] = useState(() => getStoredLiveSyncUrl());
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const directSaveAvailable = hasDirectDiskSave();
  const ffmpegAvailable = hasNativeFfmpeg();
  const isMobileNative = isCapacitorApp();
  const buildInfo = getAppBuildInfo();
  const remoteInfo = getRemoteUpdateInfo();
  const desktopBuildCmd = 'cd desktop && npm install && npm run build:win';
  const mobileBuildCmd = 'cd mobile && npm install && npm run add:android && npm run sync';

  useEffect(() => {
    let active = true;
    if (window.tweenDesktop?.getLiveSyncUrl) {
      void window.tweenDesktop.getLiveSyncUrl().then((u) => {
        if (active && u && !liveUrlDraft) setLiveUrlDraft(u);
      });
    }
    return () => {
      active = false;
    };
  }, [liveUrlDraft]);

  const handleCheckUpdates = async () => {
    setCheckedOnce(true);
    setSyncMsg(null);
    await checkForAppUpdates();
  };

  const handleSaveLiveUrl = async () => {
    const res = await saveLiveSyncUrl(liveUrlDraft);
    if (!res.ok) {
      setSyncMsg(res.error || 'Could not save Live Sync URL');
      return;
    }
    setLiveUrlDraft(res.url);
    setSyncMsg(
      res.url
        ? 'Live Git URL saved — checking for updates now…'
        : 'Cleared Live URL — using offline bundled app.',
    );
    if (res.url) {
      setCheckedOnce(true);
      await checkForAppUpdates();
    }
  };

  const copyCmd = async (kind: 'win' | 'mob', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const modeLabel =
    snap.desktopMode === 'electron'
      ? 'Native Electron Desktop App'
      : isMobileNative
        ? 'Native Mobile App (Capacitor)'
        : snap.desktopMode === 'pwa'
          ? 'Installed App Window (PWA)'
          : isInstalled
            ? 'App Already Installed (Browser View)'
            : 'Browser Studio Mode';

  return (
    <ModalShell title="Desktop, Mobile & Live Git Updates" onClose={onClose} widthClass="max-w-xl">
      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            {isMobileNative ? (
              <Smartphone className="w-4 h-4 text-[#e8472f] shrink-0" />
            ) : (
              <Monitor className="w-4 h-4 text-[#e8472f] shrink-0" />
            )}
            <span>{modeLabel}</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
              snap.desktopMode === 'electron' || isInstalled || isMobileNative
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
            }`}
          >
            {ffmpegAvailable
              ? 'FFmpeg H.264 Ready'
              : directSaveAvailable
                ? 'Direct Disk Save Ready'
                : `v${buildInfo.version} · ${buildInfo.gitCommit}`}
          </span>
        </div>

        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          {snap.diskFileName ? (
            <>
              Linked project file: <strong className="text-slate-900 dark:text-white">{snap.diskFileName}</strong>. Press{' '}
              <kbd className="px-1 py-0.5 rounded bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 font-mono-num">Ctrl+S</kbd>{' '}
              to overwrite directly on disk.
            </>
          ) : directSaveAvailable ? (
            'Use Save / Open below (or Ctrl+S / Ctrl+O) to link a .tween.json project file directly on your computer—no duplicate Downloads.'
          ) : (
            'Save or load portable .tween.json project files anytime, or install this app for offline desktop and mobile use.'
          )}
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => void engine.saveDiskProject(false)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{snap.diskFileName ? 'Save (Ctrl+S)' : 'Save Project File'}</span>
          </button>
          <button
            type="button"
            onClick={() => void engine.saveDiskProject(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] hover:bg-slate-100 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
          >
            <span>Save As…</span>
          </button>
          <button
            type="button"
            onClick={() => void engine.openDiskProject()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] hover:bg-slate-100 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Open File (Ctrl+O)</span>
          </button>
          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCheckUpdates()}
            disabled={updateStatus === 'checking' || updateStatus === 'installing'}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] hover:bg-slate-100 dark:hover:bg-[#2a2e38] font-medium cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updateStatus === 'checking' || updateStatus === 'installing' ? 'animate-spin text-[#e8472f]' : ''}`} />
            <span>
              {updateStatus === 'installing'
                ? 'Installing updates…'
                : updateStatus === 'checking'
                  ? 'Checking…'
                  : updateStatus === 'ready'
                    ? 'Update Ready'
                    : 'Check for Updates'}
            </span>
          </button>
        </div>

        {checkedOnce && updateStatus === 'up-to-date' && (
          <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            Already up to date — no newer updates available (v{buildInfo.version} · {buildInfo.gitCommit}).
          </p>
        )}
        {checkedOnce && updateStatus === 'offline' && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400">
            Offline — connect to the internet to check for updates.
          </p>
        )}
        {updateStatus === 'installing' && (
          <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
            Installing updates in the background…
          </p>
        )}
        {updateStatus === 'ready' && (
          <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              {remoteInfo
                ? `New Git update ready (v${remoteInfo.version} · ${remoteInfo.gitCommit})`
                : 'New update installed — reload to apply.'}
            </span>
            <button
              type="button"
              onClick={() => void engine.saveNow().finally(() => applyLiveAppUpdate())}
              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              Reload App
            </button>
          </div>
        )}
        {isInIframe && !isInstalled && snap.desktopMode !== 'electron' && !isMobileNative && (
          <p className="text-[10px] text-amber-600 dark:text-amber-400">
            Tip: Open the standalone app URL in Chrome, Edge, or Safari to install the offline app or use direct local file save.
          </p>
        )}
      </div>

      {/* Live Git OTA Sync */}
      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <GitBranch className="w-4 h-4 text-[#e8472f] shrink-0" />
          <span>Live Git Updates After Compiling (Desktop &amp; Mobile)</span>
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Point this app to your Git-deployed web URL (Vercel, Netlify, GitHub Pages, or Cloud Run). Every push to Git publishes{' '}
          <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-[#141519]">version.json</code> so compiled Desktop &amp; Mobile apps update automatically while keeping offline fallback.
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="url"
            value={liveUrlDraft}
            onChange={(e) => setLiveUrlDraft(e.target.value)}
            placeholder="https://tweenlab.netlify.app"
            aria-label="Live Git deployment URL"
            className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[180px] h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-xs text-slate-900 dark:text-white outline-none focus:border-[#e8472f]"
          />
          <button
            type="button"
            onClick={() => void handleSaveLiveUrl()}
            className="h-8 px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer shrink-0"
          >
            Save &amp; Sync
          </button>
        </div>
        {syncMsg && <p className="text-[11px] text-slate-600 dark:text-slate-300">{syncMsg}</p>}
      </div>

      {/* Mobile Native App Kit */}
      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Smartphone className="w-4 h-4 text-blue-500 shrink-0" />
          <span>Mobile App Kit — Android (.apk) &amp; iOS (.ipa)</span>
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          A Capacitor wrapper with touch/safe-area polish and Git OTA sync lives in{' '}
          <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-[#141519]">mobile/</code> (plus{' '}
          <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-[#141519]">.github/workflows/build-apps.yml</code> for auto-building on push).
        </p>
        <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-900 text-slate-100 font-mono-num text-[11px] overflow-x-auto overflow-y-hidden studio-scroll">
          <code className="flex-1 whitespace-nowrap">{mobileBuildCmd}</code>
          <button
            type="button"
            onClick={() => void copyCmd('mob', mobileBuildCmd)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white text-[10px] font-sans font-semibold shrink-0 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span>{copiedKey === 'mob' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Desktop Native App Kit */}
      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>Desktop App Kit — Windows (.exe), macOS (.dmg) &amp; Linux</span>
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Electron desktop suite with native menus, unsaved-changes guard, bundled <strong>FFmpeg</strong> H.264 MP4 export, and live Git sync in{' '}
          <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-[#141519]">desktop/</code>.
        </p>
        <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-900 text-slate-100 font-mono-num text-[11px] overflow-x-auto overflow-y-hidden studio-scroll">
          <code className="flex-1 whitespace-nowrap">{desktopBuildCmd}</code>
          <button
            type="button"
            onClick={() => void copyCmd('win', desktopBuildCmd)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white text-[10px] font-sans font-semibold shrink-0 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span>{copiedKey === 'win' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
          <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200/80 dark:border-slate-800">
            <div className="font-semibold text-slate-800 dark:text-slate-100">Windows</div>
            <div className="font-mono-num text-[10px]">npm run build:win</div>
          </div>
          <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200/80 dark:border-slate-800">
            <div className="font-semibold text-slate-800 dark:text-slate-100">macOS</div>
            <div className="font-mono-num text-[10px]">npm run build:mac</div>
          </div>
          <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200/80 dark:border-slate-800">
            <div className="font-semibold text-slate-800 dark:text-slate-100">Linux</div>
            <div className="font-mono-num text-[10px]">npm run build:linux</div>
          </div>
        </div>
      </div>
    </ModalShell>
  );
};

export const HelpModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <DocumentationModal onClose={onClose} />
);

export const ClearAllProjectsModal: React.FC<{ engine: StudioEngine; onClose: () => void }> = ({ engine, onClose }) => (
  <ModalShell title="Delete All Saved Projects?" onClose={onClose} widthClass="max-w-md">
    <div className="flex items-start gap-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/70 text-rose-900 dark:text-rose-200">
      <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
      <div className="space-y-1 leading-relaxed">
        <div className="font-bold">This action cannot be undone.</div>
        <p className="text-[11px] opacity-90">
          Every saved animation project, frame, drawing, and audio track stored in this browser will be permanently erased, and your workspace will reset to a fresh blank canvas.
        </p>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      <button
        type="button"
        onClick={() => void engine.exportBackup()}
        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Download Backup First</span>
      </button>
      <div className="flex items-center gap-2 ml-auto">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            void engine.clearAllSaved();
            onClose();
          }}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete All Projects</span>
        </button>
      </div>
    </div>
  </ModalShell>
);
