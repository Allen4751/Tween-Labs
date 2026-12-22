import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  GripHorizontal,
  Pause,
  Play,
  Repeat,
  X,
} from 'lucide-react';
import type { EngineSnapshot } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { computeExportDimensions } from '../../engine/mediaAndExport';
import { useDraggablePanel } from '../../hooks/useDraggablePanel';

type ExportFmt = 'mp4' | 'webm' | 'gif' | 'png-zip' | 'png' | 'sprite' | 'project';

const FORMAT_OPTIONS: { id: ExportFmt; label: string; desc: string }[] = [
  { id: 'mp4', label: 'MP4 Video', desc: 'Video + audio for YouTube, TikTok & Reels' },
  { id: 'webm', label: 'WebM Video', desc: 'Web video with optional transparency & audio' },
  { id: 'gif', label: 'Animated GIF', desc: 'Looping shareable animation (no audio)' },
  { id: 'png-zip', label: 'PNG Sequence (.zip)', desc: 'Individual frames for editing apps' },
  { id: 'png', label: 'Current Frame (.png)', desc: 'Single still image of active frame' },
  { id: 'sprite', label: 'Sprite Sheet (.png)', desc: 'Grid atlas of all animation frames' },
  { id: 'project', label: 'Project File (.tween.json)', desc: 'Full editable backup with layers & audio' },
];

const SCALE_OPTIONS = [
  { value: 0.5, label: '0.5×' },
  { value: 1, label: '1×' },
  { value: 1.5, label: '1.5×' },
  { value: 2, label: '2×' },
];

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2];

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export const ExportSettingsModal: React.FC<{
  engine: StudioEngine;
  snap: EngineSnapshot;
  initialFormat?: ExportFmt;
  onClose: () => void;
}> = ({ engine, snap, initialFormat = 'mp4', onClose }) => {
  const [fmt, setFmt] = useState<ExportFmt>(initialFormat);
  const [scale, setScale] = useState(1);
  const [fps, setFps] = useState(snap.fps);
  const [quality, setQuality] = useState<'draft' | 'standard' | 'high'>('standard');
  const [transparentBg, setTransparentBg] = useState(snap.paperBg === 'checker');
  const [includeAudio, setIncludeAudio] = useState(snap.hasAudio || snap.extraTracks.length > 0);
  const { panelRef, panelStyle, dragHandleProps, dragging } = useDraggablePanel();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const outDims = useMemo(
    () => computeExportDimensions(snap.width, snap.height, scale),
    [snap.width, snap.height, scale],
  );
  const aspectDiv = gcd(snap.width, snap.height);
  const aspectText = `${Math.round(snap.width / aspectDiv)}:${Math.round(snap.height / aspectDiv)}`;

  const supportsScale = fmt === 'mp4' || fmt === 'webm' || fmt === 'gif' || fmt === 'png-zip';
  const supportsFps = fmt === 'mp4' || fmt === 'webm' || fmt === 'gif';
  const supportsQuality = fmt === 'mp4' || fmt === 'webm';
  const supportsAlpha = fmt === 'png' || fmt === 'png-zip' || fmt === 'webm';
  const supportsAudio = fmt === 'mp4' || fmt === 'webm';
  const hasAnyAudio = snap.hasAudio || snap.extraTracks.length > 0;

  const handleExport = () => {
    onClose();
    if (fmt === 'png') {
      engine.exportPng(transparentBg);
    } else if (fmt === 'png-zip') {
      void engine.exportPngZip({ scale, transparentBg });
    } else if (fmt === 'gif') {
      void engine.exportGif({ scale, fps });
    } else if (fmt === 'sprite') {
      void engine.exportSpriteSheet();
    } else if (fmt === 'project') {
      void engine.saveDiskProject(true);
    } else {
      void engine.exportVideo(fmt, { scale, fps, quality, includeAudio, transparentBg });
    }
  };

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
        className={`w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 overflow-hidden text-xs ${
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
            <Film className="w-4 h-4 text-[#e8472f] shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">Export Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export settings"
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div data-wheel-body="true" className="flex-1 min-h-0 overflow-y-auto studio-scroll p-3.5 sm:p-4 space-y-3.5">
          {/* Format grid */}
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Format</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFmt(opt.id)}
                  className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                    fmt === opt.id
                      ? 'border-[#e8472f] bg-[#e8472f]/10'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className={`font-semibold ${fmt === opt.id ? 'text-[#e8472f]' : 'text-slate-900 dark:text-white'}`}>
                    {opt.label}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Summary bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
            <span>
              Output: <strong className="font-mono-num text-slate-900 dark:text-white">{supportsScale ? `${outDims.width}×${outDims.height}` : `${snap.width}×${snap.height}`}</strong>
            </span>
            <span>
              Ratio: <strong className="font-mono-num text-slate-900 dark:text-white">{aspectText}</strong>
            </span>
            <span>
              Frames: <strong className="font-mono-num text-slate-900 dark:text-white">{snap.frameCount}</strong>
            </span>
          </div>

          {supportsScale && (
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200">Resolution Scale</div>
              <div className="grid grid-cols-4 gap-1.5">
                {SCALE_OPTIONS.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => setScale(s.value)}
                    className={`h-8 rounded-lg border font-mono-num font-semibold cursor-pointer ${
                      scale === s.value
                        ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {supportsFps && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Frame Rate (FPS)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={fps}
                  onChange={(e) => setFps(Math.max(1, Math.min(60, Number(e.target.value) || 12)))}
                  className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num"
                />
              </label>

              {supportsQuality && (
                <div className="space-y-1">
                  <span className="block font-semibold text-slate-700 dark:text-slate-200">Quality</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['draft', 'standard', 'high'] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setQuality(q)}
                        className={`h-8 rounded-lg border capitalize text-[11px] font-medium cursor-pointer ${
                          quality === q
                            ? 'border-[#e8472f] bg-[#e8472f]/10 text-[#e8472f]'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {(supportsAlpha || supportsAudio) && (
            <div className="space-y-2 pt-1">
              {supportsAlpha && (
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">Transparent Background</div>
                    <div className="text-[10px] text-slate-500">Keep alpha channel instead of solid paper color</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                    className="w-4 h-4 accent-[#e8472f]"
                  />
                </label>
              )}
              {supportsAudio && (
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">Include Audio</div>
                    <div className="text-[10px] text-slate-500">
                      {hasAnyAudio ? 'Mix main soundtrack & extra audio tracks' : 'No audio loaded in this project'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!hasAnyAudio}
                    checked={includeAudio && hasAnyAudio}
                    onChange={(e) => setIncludeAudio(e.target.checked)}
                    className="w-4 h-4 accent-[#e8472f] disabled:opacity-40"
                  />
                </label>
              )}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Now</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const FullscreenPreviewModal: React.FC<{
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}> = ({ engine, snap, onClose }) => {
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const drawCurrent = () => {
      const cv = cvRef.current;
      if (!cv) return;
      const fr = engine.frames[engine.fi];
      if (!fr) return;
      if (cv.width !== engine.W || cv.height !== engine.H) {
        cv.width = engine.W;
        cv.height = engine.H;
      }
      const bg =
        engine.paperBg === 'cream'
          ? '#faf3e3'
          : engine.paperBg === 'slate'
            ? '#1e2430'
            : engine.paperBg === 'checker'
              ? null
              : '#ffffff';
      engine.drawFrame(fr, engine.fi, cv, false, bg);
    };
    drawCurrent();
    const unsub = engine.subscribe(() => drawCurrent());
    return unsub;
  }, [engine]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        engine.togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        engine.stepFrame(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        engine.stepFrame(1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [engine, onClose]);

  const elapsedSec = useMemo(() => {
    let ticks = 0;
    for (let i = 0; i < snap.frameIndex; i++) {
      ticks += engine.frames[i]?.hold || 1;
    }
    return ticks / Math.max(1, snap.fps);
  }, [engine, snap.frameIndex, snap.fps]);

  return (
    <div
      data-wheel-scope="true"
      className="fixed inset-0 z-[70] bg-black/95 flex flex-col text-white select-none"
    >
      {/* Top Bar */}
      <div className="px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="text-sm font-bold truncate">{snap.projectName} — Preview</div>
          <div className="text-[11px] font-mono-num text-white/60">
            {snap.width}×{snap.height} · {snap.fps} FPS · {snap.playbackSpeed}× speed
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (engine.playing) engine.stop();
            onClose();
          }}
          aria-label="Close fullscreen preview"
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Exit Preview</span>
        </button>
      </div>

      {/* Stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-hidden">
        <canvas
          ref={cvRef}
          onClick={() => engine.togglePlay()}
          className={`max-w-full max-h-full object-contain rounded-lg shadow-2xl cursor-pointer ${
            snap.paperBg === 'checker' ? 'canvas-checker' : ''
          }`}
        />
      </div>

      {/* Transport Controls */}
      <div className="px-3 sm:px-5 py-3 border-t border-white/10 flex flex-wrap items-center justify-center gap-2 sm:gap-3 shrink-0 safe-bottom">
        <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1">
          <button
            type="button"
            onClick={() => engine.stepFrame(-1)}
            aria-label="Previous frame"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => engine.togglePlay()}
            aria-label={snap.playing ? 'Pause' : 'Play'}
            className="w-10 h-9 inline-flex items-center justify-center rounded-lg bg-[#e8472f] hover:bg-[#d13b24] cursor-pointer"
          >
            {snap.playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => engine.stepFrame(1)}
            aria-label="Next frame"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="text-xs font-mono-num text-white/80 min-w-[100px] text-center">
          F{snap.frameIndex + 1}/{snap.frameCount} · {elapsedSec.toFixed(2)}s
        </div>

        <button
          type="button"
          onClick={() => engine.setLoop(!snap.loop)}
          className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
            snap.loop ? 'bg-[#e8472f] text-white' : 'bg-white/10 text-white/75 hover:bg-white/20'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>Loop</span>
        </button>

        <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1">
          {SPEED_OPTIONS.map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => engine.setPlaybackSpeed(sp)}
              className={`h-7 px-2 rounded-lg text-[11px] font-mono-num font-semibold cursor-pointer ${
                Math.abs(snap.playbackSpeed - sp) < 0.01
                  ? 'bg-white text-slate-900'
                  : 'text-white/75 hover:bg-white/10'
              }`}
            >
              {sp}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
