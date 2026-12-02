import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Copy, Download, FolderOpen, Trash2, Upload, X } from 'lucide-react';
import type { EngineSnapshot, PaperBgMode, Point, ProjectMeta, TextSpec, VideoImportInfo } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';

const ModalShell: React.FC<{ title: string; onClose: () => void; widthClass?: string; children: React.ReactNode }> = ({
  title,
  onClose,
  widthClass = 'max-w-lg',
  children,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className={`w-full ${widthClass} max-h-[90dvh] sm:max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-xs`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3.5 sm:p-4 overflow-y-auto studio-scroll space-y-3">{children}</div>
      </div>
    </div>
  );
};

export const ProjectsModal: React.FC<{ engine: StudioEngine; snap: EngineSnapshot; onClose: () => void }> = ({
  engine,
  snap,
  onClose,
}) => {
  const [list, setList] = useState<ProjectMeta[]>([]);
  const [armedDel, setArmedDel] = useState<string | null>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  const refresh = () => {
    void engine.listProjects().then(setList);
  };

  useEffect(() => {
    refresh();
  }, []);

  return (
    <ModalShell title="Saved Projects Library" onClose={onClose} widthClass="max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-500 dark:text-slate-400">Stored offline in your browser (IndexedDB)</span>
        <div className="flex items-center gap-2">
          <input
            ref={backupRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void engine.importBackup(f).then(refresh);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => void engine.exportBackup()}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Back up all</span>
          </button>
          <button
            type="button"
            onClick={() => backupRef.current?.click()}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore backup</span>
          </button>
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
                className="w-24 h-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700 bg-white shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white truncate">
                  {p.name}
                  {cur && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#e8472f] text-white">Open</span>}
                </div>
                <div className="text-[11px] text-slate-500">
                  {p.frames} frames · {(p.bytes / 1024).toFixed(0)} KB
                </div>
                <div className="flex items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void engine.loadProj(p.id).then(() => onClose())}
                    className="inline-flex items-center gap-1 h-6 px-2 rounded bg-[#e8472f] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <FolderOpen className="w-3 h-3" />
                    <span>Open</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void engine.duplicateProject(p.id).then(refresh)}
                    className="inline-flex items-center gap-1 h-6 px-2 rounded border border-slate-200 dark:border-slate-700 text-[11px] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (armedDel !== p.id) setArmedDel(p.id);
                      else void engine.deleteProject(p.id).then(() => { setArmedDel(null); refresh(); });
                    }}
                    className={`inline-flex items-center gap-1 h-6 px-2 rounded text-[11px] cursor-pointer ${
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
  { label: '720p HD (1280×720)', w: 1280, h: 720 },
  { label: 'Classic Stage (960×540)', w: 960, h: 540 },
  { label: '1080p Full HD (1920×1080)', w: 1920, h: 1080 },
  { label: 'Reels / Shorts 9:16 (1080×1920)', w: 1080, h: 1920 },
  { label: 'Square 1:1 (1080×1080)', w: 1080, h: 1080 },
  { label: 'Compact 360p (640×360)', w: 640, h: 360 },
];

export const CanvasSizeModal: React.FC<{ engine: StudioEngine; snap: EngineSnapshot; onClose: () => void }> = ({
  engine,
  snap,
  onClose,
}) => {
  const [w, setW] = useState(snap.width);
  const [h, setH] = useState(snap.height);
  const [mode, setMode] = useState<'scale' | 'center'>('scale');
  const [bg, setBg] = useState<PaperBgMode>(snap.paperBg);

  return (
    <ModalShell title="Canvas Size & Paper Background" onClose={onClose} widthClass="max-w-md">
      <div className="space-y-2">
        <div className="font-semibold text-slate-700 dark:text-slate-200">Quick Presets</div>
        <div className="grid grid-cols-2 gap-1.5">
          {CANVAS_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setW(p.w);
                setH(p.h);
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

      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1">
          <span className="text-slate-500">Width (px)</span>
          <input type="number" min={160} max={3840} value={w} onChange={(e) => setW(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block space-y-1">
          <span className="text-slate-500">Height (px)</span>
          <input type="number" min={160} max={2160} value={h} onChange={(e) => setH(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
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
        <div className="grid grid-cols-4 gap-1.5">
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
            engine.setCanvasSizeAndBg(w, h, mode, bg);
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

  const submit = () => {
    engine.placeTextNode({ text, fontSize, fontFamily, bold, italic, align, color }, pos);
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

export const ShortcutsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const rows: [string, string][] = [
    ['V / S / M', 'Select, Lasso, Marquee'],
    ['B / E', 'Pen Brush, Eraser'],
    ['L / R / O / T', 'Line, Rectangle, Ellipse, Text'],
    ['G / I / H', 'Paint Bucket, Eyedropper, Pan Hand'],
    ['U / K', 'Toggle Ruler Guide / Onion Skin'],
    ['[ / ]', 'Decrease / Increase Brush Size'],
    ['Shift + Drag', 'Straight line (Pen/Eraser) or Constrain proportions'],
    ['Ctrl/Cmd + G / Shift+G', 'Group / Ungroup selected objects'],
    ['Ctrl/Cmd + Z / Y', 'Undo / Redo'],
    ['Ctrl/Cmd + Space', 'Play / Stop Animation'],
    ['← / → or , / .', 'Previous / Next Frame'],
    ['N', 'Insert New Blank Frame'],
    ['Space + Drag', 'Pan Canvas'],
    ['Ctrl/Cmd + Wheel / 0', 'Zoom / Fit Canvas to Screen'],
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

export const HelpModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <ModalShell title="Tween Studio Guide" onClose={onClose} widthClass="max-w-lg">
    <div className="space-y-2.5 text-slate-700 dark:text-slate-200 leading-relaxed">
      <p>
        <strong>Objects Mode (default):</strong> Every stroke, shape, text caption, rig, or character becomes a selectable object. Use <strong>V</strong> (Select), <strong>S</strong> (Lasso), or <strong>M</strong> (Marquee) to move, rotate, scale, group, set custom pivot points, or click <strong>Tween</strong> in the right inspector to animate smoothly across frames.
      </p>
      <p>
        <strong>Raster Mode &amp; Coloring:</strong> Toggle <em>Objects</em> off to paint directly onto frame bitmap layers, or use the Paint Bucket (<strong>G</strong>) in either mode to fill closed regions cleanly. Activate the Ruler (<strong>U</strong>) to snap strokes near the guide while keeping freehand drawing anywhere outside it.
      </p>
      <p>
        <strong>Audio, Lip Sync & Video:</strong> Load audio on the bottom dock, record voiceover live with <strong>Mic Rec</strong>, auto-generate 7-shape mouth visemes with <strong>Lip Sync</strong>, and export crisp animated GIFs, PNG sequences, or MP4/WebM videos with mixed multi-track sound.
      </p>
      <p>
        <strong>Auto-Save:</strong> All projects and audio tracks save automatically to your browser&apos;s IndexedDB storage. Use <em>Projects → Back up all</em> to download a complete portable backup archive anytime.
      </p>
    </div>
  </ModalShell>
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
