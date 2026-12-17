import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioWaveform,
  Bookmark,
  Bot,
  Camera,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Film,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  SkipBack,
  SkipForward,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  Table2,
  Trash2,
  User,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type { EngineSnapshot, FrameData } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';

export type ActiveDrawer =
  | null
  | 'sound'
  | 'multiaud'
  | 'lipsync'
  | 'fx'
  | 'camera'
  | 'loop'
  | 'templates'
  | 'rig'
  | 'character'
  | 'script'
  | 'ai'
  | 'assets'
  | 'sfx';

interface TimelineDockProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  activeDrawer: ActiveDrawer;
  onToggleDrawer: (d: ActiveDrawer) => void;
}

const FrameThumb: React.FC<{
  engine: StudioEngine;
  frame: FrameData;
  index: number;
  width: number;
  height: number;
  tickKey: string;
}> = React.memo(({ engine, frame, index, width, height, tickKey }) => {
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    g.fillStyle = engine.paperBg === 'slate' ? '#1e2430' : engine.paperBg === 'cream' ? '#faf3e3' : '#ffffff';
    g.fillRect(0, 0, cv.width, cv.height);
    const tmp = document.createElement('canvas');
    tmp.width = width;
    tmp.height = height;
    engine.drawFrame(frame, index, tmp, false);
    g.drawImage(tmp, 0, 0, cv.width, cv.height);
  }, [engine, frame, index, width, height, tickKey]);

  return <canvas ref={cvRef} width={96} height={54} className="w-full h-full object-contain block pointer-events-none" />;
});

export const TimelineDock: React.FC<TimelineDockProps> = ({
  engine,
  snap,
  activeDrawer,
  onToggleDrawer,
}) => {
  const waveRef = useRef<HTMLCanvasElement>(null);
  const mobileWaveRef = useRef<HTMLCanvasElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const audInputRef = useRef<HTMLInputElement>(null);
  const ctxMenuRef = useRef<HTMLDivElement>(null);
  const frameMenuRef = useRef<HTMLDivElement>(null);
  const row3MenuRef = useRef<HTMLDivElement>(null);
  const [ctxMenu, setCtxMenu] = useState<{ index: number; x: number; y: number } | null>(null);
  const [frameMenuOpen, setFrameMenuOpen] = useState(false);
  const [row3Menu, setRow3Menu] = useState<'audio' | 'fx' | 'cast' | null>(null);
  const [bulkHold, setBulkHold] = useState(2);
  const [showXSheet, setShowXSheet] = useState(false);

  useEffect(() => {
    const target =
      mobileWaveRef.current && mobileWaveRef.current.offsetParent !== null
        ? mobileWaveRef.current
        : waveRef.current;
    engine.setWaveCanvas(target);
  }, [engine, snap.hasAudio, row3Menu]);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const behavior: ScrollBehavior = snap.playing ? 'auto' : 'smooth';
    if (snap.frameIndex <= 0) {
      strip.scrollTo({ left: 0, behavior });
      return;
    }
    if (snap.frameIndex >= snap.frameCount - 1) {
      strip.scrollTo({ left: strip.scrollWidth, behavior });
      return;
    }
    const el = strip.querySelector<HTMLElement>(`[data-frame-idx="${snap.frameIndex}"]`);
    if (el) {
      const stripRect = strip.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const pad = 12;
      if (elRect.left < stripRect.left + pad) {
        const nextLeft = Math.max(0, strip.scrollLeft + (elRect.left - stripRect.left) - pad);
        strip.scrollTo({ left: nextLeft, behavior });
      } else if (elRect.right > stripRect.right - pad) {
        const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
        const nextLeft = Math.min(maxScroll, strip.scrollLeft + (elRect.right - stripRect.right) + pad);
        strip.scrollTo({ left: nextLeft, behavior });
      }
    }
  }, [snap.frameIndex, snap.frameCount, snap.playing]);

  useEffect(() => {
    if (!ctxMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (ctxMenuRef.current && ctxMenuRef.current.contains(e.target as Node)) return;
      setCtxMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [ctxMenu]);

  useEffect(() => {
    if (!frameMenuOpen && !row3Menu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        if (frameMenuRef.current?.contains(target)) return;
        if (row3MenuRef.current?.contains(target)) return;
      }
      setFrameMenuOpen(false);
      setRow3Menu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFrameMenuOpen(false);
        setRow3Menu(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [frameMenuOpen, row3Menu]);

  const handleToggleDrawer = (next: ActiveDrawer) => {
    setFrameMenuOpen(false);
    setRow3Menu(null);
    onToggleDrawer(next);
  };

  const btnCls =
    'inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border border-transparent bg-slate-100/85 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition shrink-0';

  const studioBtn = (id: ActiveDrawer, label: string, icon: React.ReactNode, fullWidth = false) => {
    const on = activeDrawer === id;
    return (
      <button
        type="button"
        data-drawer-btn={id || undefined}
        onClick={() => handleToggleDrawer(on ? null : id)}
        className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
          fullWidth ? 'w-full justify-start h-8' : ''
        } ${
          on
            ? 'bg-[#e8472f] text-white border-[#e8472f] shadow-sm'
            : 'border-transparent bg-slate-100/85 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
        }`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  const hasLoopRange = snap.loopIn != null || snap.loopOut != null;
  const loopMin = snap.loopIn ?? 0;
  const loopMax = snap.loopOut ?? snap.frameCount - 1;

  const audioDrawerActive = activeDrawer === 'sound' || activeDrawer === 'sfx' || activeDrawer === 'multiaud' || activeDrawer === 'lipsync';
  const fxDrawerActive = activeDrawer === 'fx' || activeDrawer === 'camera' || activeDrawer === 'loop' || activeDrawer === 'templates' || activeDrawer === 'assets';
  const castDrawerActive = activeDrawer === 'character' || activeDrawer === 'rig' || activeDrawer === 'script';

  const atFirst = snap.frameIndex <= 0;
  const atLast = snap.frameIndex >= snap.frameCount - 1;

  return (
    <footer className="bg-white/95 dark:bg-[#191b22]/95 border-t border-slate-200/70 dark:border-white/[0.06] shrink-0 select-none safe-bottom">
      {/* Row 1: Transport & Frame Controls */}
      <div className="px-2 sm:px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 border-b border-slate-200/60 dark:border-white/[0.05] text-xs">
        {/* Clean Playback Capsule */}
        <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100/85 dark:bg-white/[0.06] shrink-0">
          <button
            type="button"
            disabled={atFirst}
            onClick={() => engine.jumpToFirstFrame()}
            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors ${
              atFirst
                ? 'text-slate-400 dark:text-slate-500 opacity-35 pointer-events-none cursor-default'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10 active:scale-95 cursor-pointer'
            }`}
            title="First frame (Home)"
            aria-label="Jump to first frame"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={atFirst}
            onClick={() => engine.stepFrame(-1)}
            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors ${
              atFirst
                ? 'text-slate-400 dark:text-slate-500 opacity-35 pointer-events-none cursor-default'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10 active:scale-95 cursor-pointer'
            }`}
            title="Previous frame (,)"
            aria-label="Previous frame"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => engine.togglePlay()}
            title="Play / Stop (Shift+Space)"
            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
              snap.playing
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-[#e8472f] hover:bg-[#d13b24] text-white shadow-sm'
            }`}
          >
            {snap.playing ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
            <span>{snap.playing ? 'Stop' : 'Play'}</span>
          </button>

          <button
            type="button"
            disabled={atLast}
            onClick={() => engine.stepFrame(1)}
            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors ${
              atLast
                ? 'text-slate-400 dark:text-slate-500 opacity-35 pointer-events-none cursor-default'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10 active:scale-95 cursor-pointer'
            }`}
            title="Next frame (.)"
            aria-label="Next frame"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={atLast}
            onClick={() => engine.jumpToLastFrame()}
            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors ${
              atLast
                ? 'text-slate-400 dark:text-slate-500 opacity-35 pointer-events-none cursor-default'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10 active:scale-95 cursor-pointer'
            }`}
            title="Last frame (End)"
            aria-label="Jump to last frame"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* FPS */}
        <div className="flex items-center gap-1 bg-slate-100/85 dark:bg-white/[0.06] px-2 h-7 rounded-lg shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">FPS</span>
          <button type="button" onClick={() => engine.setFps(snap.fps - 1)} className="px-1 font-bold hover:text-[#e8472f] cursor-pointer">
            -
          </button>
          <span className="font-mono-num font-semibold w-5 text-center text-slate-900 dark:text-white">{snap.fps}</span>
          <button type="button" onClick={() => engine.setFps(snap.fps + 1)} className="px-1 font-bold hover:text-[#e8472f] cursor-pointer">
            +
          </button>
        </div>

        {/* Quick + Frame button visible everywhere */}
        <button type="button" onClick={() => engine.addBlankFrame()} className={btnCls} title="New blank frame (N)">
          <Plus className="w-3.5 h-3.5 text-[#e8472f]" />
          <span className="hidden sm:inline">Frame</span>
        </button>

        {/* Mobile/Tablet (< lg): Compact Timing & Frame Actions Popover */}
        <div ref={frameMenuRef} className="relative lg:hidden ml-auto">
          <button
            type="button"
            onClick={() => {
              setRow3Menu(null);
              setFrameMenuOpen((v) => !v);
            }}
            className={`${btnCls} ${
              frameMenuOpen || snap.frameSelectMode || hasLoopRange || snap.sessionPaused || showXSheet
                ? 'bg-[#e8472f]/12 text-[#e8472f] dark:text-[#ff7863]'
                : ''
            }`}
            title="Timing, loop range & frame actions"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="text-[11px] font-semibold">Frames</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {frameMenuOpen && (
            <div
              data-wheel-scope="true"
              className="absolute right-0 bottom-full mb-2 w-72 max-w-[calc(100vw-16px)] max-h-[65dvh] overflow-y-auto studio-scroll p-2.5 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl z-50 space-y-2.5"
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span>Playback & Timing</span>
                <span className="font-mono-num text-slate-600 dark:text-slate-300">
                  {snap.totalDurationSec.toFixed(1)}s · {snap.frameCount}f
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => engine.togglePauseSession()}
                  className={`${btnCls} justify-start h-8 ${snap.sessionPaused ? 'ring-2 ring-amber-500 text-amber-600 dark:text-amber-300' : ''}`}
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>{snap.sessionPaused ? 'Resume' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engine.setLoop(!snap.loop)}
                  className={`${btnCls} justify-start h-8 ${snap.loop ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300' : ''}`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>Loop: {snap.loop ? 'On' : 'Off'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-slate-100/85 dark:bg-white/[0.06] px-2 h-8 rounded-lg">
                  <span className="text-[11px] text-slate-500">Hold</span>
                  <button type="button" onClick={() => engine.setFrameHold(snap.frameHold - 1)} className="px-1.5 font-bold hover:text-[#e8472f] cursor-pointer">
                    -
                  </button>
                  <span className="font-mono-num font-semibold w-6 text-center text-slate-900 dark:text-white">×{snap.frameHold}</span>
                  <button type="button" onClick={() => engine.setFrameHold(snap.frameHold + 1)} className="px-1.5 font-bold hover:text-[#e8472f] cursor-pointer">
                    +
                  </button>
                </div>

                <div className="flex items-center rounded-lg overflow-hidden bg-slate-100/85 dark:bg-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => engine.setLoopRange(snap.frameIndex, snap.loopOut)}
                    title="Set Loop In marker ([)"
                    className="px-2.5 h-8 hover:bg-slate-200/70 dark:hover:bg-white/10 font-mono-num font-bold text-xs cursor-pointer"
                  >
                    [ In
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.setLoopRange(snap.loopIn, snap.frameIndex)}
                    title="Set Loop Out marker (])"
                    className="px-2.5 h-8 hover:bg-slate-200/70 dark:hover:bg-white/10 font-mono-num font-bold text-xs border-l border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    Out ]
                  </button>
                  {hasLoopRange && (
                    <button
                      type="button"
                      onClick={() => engine.setLoopRange(null, null)}
                      title="Clear loop range"
                      className="px-2 h-8 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono-num text-[10px] font-semibold border-l border-slate-200 dark:border-white/10 cursor-pointer"
                    >
                      {loopMin + 1}-{loopMax + 1} ×
                    </button>
                  )}
                </div>
              </div>

              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                Frame Actions
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    engine.dupFrame();
                    setFrameMenuOpen(false);
                  }}
                  className={`${btnCls} justify-start h-8`}
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.deleteFrame();
                    setFrameMenuOpen(false);
                  }}
                  className={`${btnCls} justify-start h-8 text-rose-600 dark:text-rose-400`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  disabled={snap.frameIndex <= 0}
                  onClick={() => engine.moveFrame(-1)}
                  className={`${btnCls} justify-start h-8`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Move Left</span>
                </button>
                <button
                  type="button"
                  disabled={snap.frameIndex >= snap.frameCount - 1}
                  onClick={() => engine.moveFrame(1)}
                  className={`${btnCls} justify-start h-8`}
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Move Right</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.setFrameSelectMode(!snap.frameSelectMode);
                    setFrameMenuOpen(false);
                  }}
                  className={`${btnCls} justify-start h-8 ${snap.frameSelectMode ? 'ring-2 ring-[#e8472f] text-[#e8472f]' : ''}`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>Multi-Select</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowXSheet((v) => !v);
                    setFrameMenuOpen(false);
                  }}
                  className={`${btnCls} justify-start h-8 ${showXSheet ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300' : ''}`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Tracks View</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Desktop (lg+): Inline Controls */}
        <div className="hidden lg:flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => engine.togglePauseSession()}
            title="Pause / Resume at current frame"
            className={`${btnCls} ${snap.sessionPaused ? 'ring-2 ring-amber-500 text-amber-600 dark:text-amber-300' : ''}`}
          >
            <Pause className="w-3.5 h-3.5" />
            <span>{snap.sessionPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={() => engine.setLoop(!snap.loop)}
            title="Loop playback"
            className={`${btnCls} ${snap.loop ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300' : ''}`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          {/* Loop Range Markers ([ In / Out ]) */}
          <div className="flex items-center rounded-lg overflow-hidden bg-slate-100/85 dark:bg-white/[0.06] shrink-0">
            <button
              type="button"
              onClick={() => engine.setLoopRange(snap.frameIndex, snap.loopOut)}
              title="Set Loop In marker at current frame"
              className="px-1.5 h-7 hover:bg-slate-200/70 dark:hover:bg-white/10 font-mono-num font-bold text-[11px] cursor-pointer"
            >
              [
            </button>
            <button
              type="button"
              onClick={() => engine.setLoopRange(snap.loopIn, snap.frameIndex)}
              title="Set Loop Out marker at current frame"
              className="px-1.5 h-7 hover:bg-slate-200/70 dark:hover:bg-white/10 font-mono-num font-bold text-[11px] border-l border-slate-200/70 dark:border-white/10 cursor-pointer"
            >
              ]
            </button>
            {hasLoopRange && (
              <button
                type="button"
                onClick={() => engine.setLoopRange(null, null)}
                title="Clear loop range"
                className="px-1.5 h-7 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono-num text-[10px] font-semibold border-l border-slate-200/70 dark:border-white/10 cursor-pointer"
              >
                {loopMin + 1}-{loopMax + 1} ×
              </button>
            )}
          </div>

          {/* Hold */}
          <div
            className="flex items-center gap-1 bg-slate-100/85 dark:bg-white/[0.06] px-2 h-7 rounded-lg"
            title="Frame hold duration (ticks)"
          >
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Hold</span>
            <button type="button" onClick={() => engine.setFrameHold(snap.frameHold - 1)} className="px-1 font-bold hover:text-[#e8472f] cursor-pointer">
              -
            </button>
            <span className="font-mono-num font-semibold w-5 text-center text-slate-900 dark:text-white">×{snap.frameHold}</span>
            <button type="button" onClick={() => engine.setFrameHold(snap.frameHold + 1)} className="px-1 font-bold hover:text-[#e8472f] cursor-pointer">
              +
            </button>
          </div>

          <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 px-1">
            {snap.totalDurationSec.toFixed(1)}s
          </span>

          <div className="h-4 w-px bg-slate-200/80 dark:bg-white/[0.08] mx-0.5" />

          <button type="button" onClick={() => engine.dupFrame()} className={btnCls} title="Duplicate current frame">
            <CopyPlus className="w-3.5 h-3.5" />
            <span>Dup</span>
          </button>
          <button
            type="button"
            disabled={snap.frameIndex <= 0}
            onClick={() => engine.moveFrame(-1)}
            className={btnCls}
            title="Reorder: swap current frame one slot left"
            aria-label="Move frame left"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={snap.frameIndex >= snap.frameCount - 1}
            onClick={() => engine.moveFrame(1)}
            className={btnCls}
            title="Reorder: swap current frame one slot right"
            aria-label="Move frame right"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => engine.deleteFrame()} className={btnCls} title="Delete current frame">
            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
          </button>
          <button
            type="button"
            onClick={() => engine.setFrameSelectMode(!snap.frameSelectMode)}
            className={`${btnCls} ${snap.frameSelectMode ? 'ring-2 ring-[#e8472f] text-[#e8472f]' : ''}`}
            title="Multi-select frames for bulk actions"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Select</span>
          </button>
          <button
            type="button"
            onClick={() => setShowXSheet((v) => !v)}
            className={`${btnCls} ${showXSheet ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300' : ''}`}
            title="Toggle Multi-Track Layer Exposure Matrix"
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Tracks View</span>
          </button>
        </div>

        {/* Bulk Bar */}
        {(snap.frameSelectMode || snap.selectedFramesCount > 0) && (
          <div className="flex flex-wrap items-center gap-1 ml-1 px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-500/25 max-w-full">
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
              {snap.selectedFramesCount} selected
            </span>
            <button type="button" onClick={() => engine.selectAllFrames()} className="text-[11px] underline px-1 cursor-pointer whitespace-nowrap shrink-0">
              All
            </button>
            <input
              type="number"
              min={1}
              max={24}
              value={bulkHold}
              onChange={(e) => setBulkHold(Math.max(1, Number(e.target.value)))}
              aria-label="Bulk hold duration"
              className="w-10 h-5 px-1 rounded border border-amber-400/50 bg-white dark:bg-[#141519] text-[11px] font-mono-num text-center"
            />
            <button
              type="button"
              onClick={() => engine.setSelectedFramesHold(bulkHold)}
              className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Hold
            </button>
            <button
              type="button"
              disabled={snap.selectedFramesCount < 1}
              onClick={() => engine.duplicateSelectedFrames()}
              title="Duplicate selected frames in sequence"
              className="px-1.5 py-0.5 rounded bg-blue-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Dup
            </button>
            <button
              type="button"
              disabled={snap.selectedFramesCount < 2}
              onClick={() => engine.reverseSelectedFrames()}
              title="Reverse order of selected frames (great after Dup for ping-pong loops)"
              className="px-1.5 py-0.5 rounded bg-indigo-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Reverse
            </button>
            <button
              type="button"
              disabled={snap.selectedFramesCount < 1}
              onClick={() => engine.deleteSelectedFrames()}
              className="px-1.5 py-0.5 rounded bg-rose-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {/* Multi-Track Layer Exposure Matrix (Collapsible X-Sheet) */}
      {showXSheet && (
        <div className="px-2.5 py-1.5 bg-slate-100/70 dark:bg-[#141519] border-b border-slate-200/60 dark:border-white/[0.05] overflow-x-auto max-h-28 overflow-y-auto studio-scroll">
          <div className="inline-flex flex-col gap-0.5 min-w-full">
            {[...snap.layers]
              .map((m, li) => ({ m, li }))
              .reverse()
              .map(({ m, li }) => (
                <div key={li} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => engine.selectLayer(li)}
                    className={`w-24 text-left px-1.5 py-0.5 rounded text-[10px] font-semibold truncate shrink-0 cursor-pointer ${
                      li === snap.layerIndex
                        ? 'bg-[#e8472f] text-white'
                        : 'bg-white dark:bg-[#1c1e24] text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10'
                    }`}
                  >
                    {m.name}
                  </button>
                  <div className="flex items-center gap-0.5">
                    {engine.frames.map((fr, fi) => {
                      const lay = fr.layers[li];
                      const hasContent = !!lay && (!!lay._d || (lay._objs && lay._objs.length > 0));
                      const isCur = fi === snap.frameIndex && li === snap.layerIndex;
                      return (
                        <button
                          key={fi}
                          type="button"
                          onClick={() => {
                            engine.selectFrame(fi);
                            if (engine.curF().layers[li]) engine.selectLayer(li);
                          }}
                          title={`Frame ${fi + 1} · ${m.name}`}
                          className={`w-5 h-5 rounded flex items-center justify-center border text-[9px] font-mono-num cursor-pointer transition ${
                            isCur
                              ? 'border-[#e8472f] ring-1 ring-[#e8472f] bg-[#e8472f]/15'
                              : hasContent
                                ? 'border-slate-300/80 dark:border-slate-700 bg-white dark:bg-[#22252d]'
                                : 'border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-[#181a20] opacity-60'
                          }`}
                        >
                          {hasContent ? (
                            <span className={`w-1.5 h-1.5 rounded-full ${isCur ? 'bg-[#e8472f]' : 'bg-blue-500'}`} />
                          ) : (
                            <span className="text-slate-400">·</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Row 2: Frame Strip */}
      <div
        ref={stripRef}
        className="px-2 sm:px-2.5 py-1.5 sm:py-2 flex items-center gap-1.5 overflow-x-auto overflow-y-hidden studio-scroll bg-slate-50/70 dark:bg-[#141519]/70 border-b border-slate-200/60 dark:border-white/[0.05] min-h-[64px] sm:min-h-[78px]"
      >
        {engine.frames.map((frame, i) => {
          const active = i === snap.frameIndex;
          const sel = snap.selectedFrameIndices.includes(i);
          const inLoop = hasLoopRange && i >= loopMin && i <= loopMax;
          const camKey = !!frame.cam;
          const fxKey = frame.fx ? JSON.stringify(frame.fx) : '';
          const tickKey = `${snap.paperBg}_${snap.resumeSeq}_${snap.frameIndex === i ? snap.memMb.toFixed(2) : ''}_${frame.hold}_${fxKey}_${camKey}_${frame.layers.map((l) => l._d || 0).join(',')}`;

          return (
            <div
              key={i}
              data-frame-idx={i}
              onClick={(e) => {
                if (snap.frameSelectMode || e.shiftKey) {
                  engine.toggleFrameSelected(i);
                  return;
                }
                if (active && !snap.playing) {
                  const r = e.currentTarget.getBoundingClientRect();
                  setCtxMenu({ index: i, x: r.left, y: r.top - 10 });
                } else {
                  engine.selectFrame(i);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setCtxMenu({ index: i, x: e.clientX, y: e.clientY });
              }}
              className={`relative w-20 h-12 sm:w-24 sm:h-[58px] rounded-xl overflow-hidden shrink-0 border-2 cursor-pointer transition bg-white dark:bg-[#1c1e24] ${
                sel
                  ? 'border-amber-500 ring-2 ring-amber-400/50'
                  : active
                    ? 'border-[#e8472f] ring-2 ring-[#e8472f]/30 shadow-sm'
                    : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-400 dark:hover:border-white/25'
              }`}
            >
              <FrameThumb
                engine={engine}
                frame={frame}
                index={i}
                width={snap.width}
                height={snap.height}
                tickKey={tickKey}
              />
              {inLoop && <span className="absolute top-0 inset-x-0 h-1 bg-emerald-500 pointer-events-none" />}
              <span className="absolute top-0.5 left-1 px-1 rounded bg-black/60 text-white font-mono-num text-[10px] font-semibold">
                {i + 1}
              </span>
              {(frame.hold || 1) > 1 && (
                <span className="absolute bottom-0.5 right-1 px-1 rounded bg-[#e8472f] text-white font-mono-num text-[10px] font-bold">
                  ×{frame.hold}
                </span>
              )}
              {camKey && (
                <span className="absolute top-0.5 right-1 px-1 rounded bg-blue-600 text-white text-[9px] font-bold">
                  CAM
                </span>
              )}
              {fxKey && (
                <span className="absolute bottom-0.5 left-1 px-1 rounded bg-purple-600 text-white text-[9px] font-bold">
                  FX
                </span>
              )}
            </div>
          );
        })}

        {/* FlipaClip-style quick + frame card at end of strip */}
        <button
          type="button"
          onClick={() => engine.addBlankFrame(engine.frames.length)}
          title="Add blank frame at end"
          aria-label="Add blank frame at end"
          className="w-12 h-12 sm:w-14 sm:h-[58px] rounded-xl border-2 border-dashed border-slate-300/90 dark:border-white/15 hover:border-[#e8472f] hover:text-[#e8472f] hover:bg-[#e8472f]/5 flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0 cursor-pointer transition"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Frame Context Menu */}
      {ctxMenu && (
        <div
          ref={ctxMenuRef}
          style={{
            left: Math.min(window.innerWidth - 184, Math.max(8, ctxMenu.x)),
            top: Math.min(window.innerHeight - 260, Math.max(8, ctxMenu.y - 220)),
          }}
          className="fixed z-50 w-44 max-h-[calc(100dvh-16px)] overflow-y-auto studio-scroll p-1 rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col gap-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => {
              engine.addBlankFrame(ctxMenu.index + 1);
              setCtxMenu(null);
            }}
            className="text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
          >
            Insert blank after
          </button>
          <button
            type="button"
            onClick={() => {
              engine.dupFrame(ctxMenu.index);
              setCtxMenu(null);
            }}
            className="text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
          >
            Duplicate frame
          </button>
          <button
            type="button"
            onClick={() => {
              engine.selectFrame(ctxMenu.index);
              engine.moveFrame(-1);
              setCtxMenu(null);
            }}
            className="text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
          >
            Move left
          </button>
          <button
            type="button"
            onClick={() => {
              engine.selectFrame(ctxMenu.index);
              engine.moveFrame(1);
              setCtxMenu(null);
            }}
            className="text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
          >
            Move right
          </button>
          <button
            type="button"
            onClick={() => {
              engine.setLoopRange(ctxMenu.index, snap.loopOut);
              setCtxMenu(null);
            }}
            className="text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
          >
            Set Loop In ([)
          </button>
          <button
            type="button"
            onClick={() => {
              engine.setLoopRange(snap.loopIn, ctxMenu.index);
              setCtxMenu(null);
            }}
            className="text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
          >
            Set Loop Out (])
          </button>
          <button
            type="button"
            onClick={() => {
              engine.clearFrameArt(ctxMenu.index);
              setCtxMenu(null);
            }}
            className="text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
          >
            Clear frame art
          </button>
          <button
            type="button"
            onClick={() => {
              engine.deleteFrame(ctxMenu.index);
              setCtxMenu(null);
            }}
            className="text-left px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
          >
            Delete frame
          </button>
        </div>
      )}

      {/* Row 3: Audio & Studio Tools Bar */}
      <input
        ref={audInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void engine.setAudioFile(f);
          e.target.value = '';
        }}
      />

      {/* Mobile (< md): Clean 4-button Launcher Row */}
      <div ref={row3MenuRef} className="md:hidden relative px-2 py-1.5 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setFrameMenuOpen(false);
              setRow3Menu((v) => (v === 'audio' ? null : 'audio'));
            }}
            className={`${btnCls} ${
              row3Menu === 'audio' || audioDrawerActive || snap.recording
                ? 'bg-[#e8472f] text-white hover:bg-[#d13b24]'
                : ''
            }`}
          >
            <Music className={`w-3.5 h-3.5 ${row3Menu === 'audio' || audioDrawerActive ? 'text-white' : 'text-blue-500'}`} />
            <span>Audio</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          <button
            type="button"
            onClick={() => {
              setFrameMenuOpen(false);
              setRow3Menu((v) => (v === 'fx' ? null : 'fx'));
            }}
            className={`${btnCls} ${
              row3Menu === 'fx' || fxDrawerActive
                ? 'bg-[#e8472f] text-white hover:bg-[#d13b24]'
                : ''
            }`}
          >
            <Wand2 className={`w-3.5 h-3.5 ${row3Menu === 'fx' || fxDrawerActive ? 'text-white' : 'text-purple-500'}`} />
            <span>Motion & FX</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          <button
            type="button"
            onClick={() => {
              setFrameMenuOpen(false);
              setRow3Menu((v) => (v === 'cast' ? null : 'cast'));
            }}
            className={`${btnCls} ${
              row3Menu === 'cast' || castDrawerActive
                ? 'bg-[#e8472f] text-white hover:bg-[#d13b24]'
                : ''
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Cast & Rig</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>
        </div>

        {studioBtn('ai', 'AI', <Bot className={`w-3.5 h-3.5 ${activeDrawer === 'ai' ? 'text-white' : 'text-[#e8472f]'}`} />)}

        {/* Mobile Row 3 Popover */}
        {row3Menu === 'audio' && (
          <div
            data-wheel-scope="true"
            className="absolute left-2 bottom-full mb-2 w-72 max-w-[calc(100vw-16px)] max-h-[60dvh] overflow-y-auto studio-scroll p-2.5 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl z-50 space-y-2"
          >
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => audInputRef.current?.click()}
                className={`${btnCls} flex-1 justify-start h-8`}
              >
                <Music className="w-3.5 h-3.5 text-blue-500" />
                <span className="truncate">{snap.hasAudio ? snap.audioName : 'Load Audio Track'}</span>
              </button>
              {snap.hasAudio && (
                <>
                  <button
                    type="button"
                    onClick={() => engine.toggleAudioScrub()}
                    className={`${btnCls} h-8 ${snap.audioScrubOn ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300' : 'opacity-65'}`}
                    title={snap.audioScrubOn ? 'Audio scrubbing ON' : 'Audio scrubbing muted'}
                  >
                    {snap.audioScrubOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.clearAudio()}
                    className={`${btnCls} h-8 text-rose-500`}
                    title="Remove main audio"
                  >
                    ×
                  </button>
                </>
              )}
            </div>

            {snap.hasAudio && (
              <canvas
                ref={mobileWaveRef}
                width={240}
                height={28}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  engine.seekAudio((e.clientX - r.left) / r.width);
                }}
                className="w-full h-7 rounded-lg bg-slate-100 dark:bg-[#141519] cursor-pointer"
              />
            )}

            <div className="grid grid-cols-2 gap-1.5">
              {studioBtn('sound', 'Sound', <Volume2 className="w-3.5 h-3.5" />, true)}
              {studioBtn('sfx', 'SFX', <AudioWaveform className="w-3.5 h-3.5 text-amber-500" />, true)}
              {studioBtn('multiaud', `Tracks${snap.extraTracks.length ? ` (${snap.extraTracks.length})` : ''}`, <Sliders className="w-3.5 h-3.5" />, true)}
              {studioBtn('lipsync', 'Lip Sync', <Sparkles className="w-3.5 h-3.5" />, true)}
            </div>

            <button
              type="button"
              onClick={() => void engine.toggleRecordWhilePlaying()}
              disabled={snap.recordingPending}
              className={`w-full inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                snap.recording
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-slate-100/85 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
              }`}
            >
              {snap.recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-rose-500" />}
              <span>{snap.recording ? 'Stop Voice Recording' : 'Mic Record Voiceover'}</span>
            </button>
          </div>
        )}

        {row3Menu === 'fx' && (
          <div
            data-wheel-scope="true"
            className="absolute left-12 bottom-full mb-2 w-60 max-w-[calc(100vw-16px)] p-2 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl z-50 grid grid-cols-1 gap-1.5"
          >
            {studioBtn('assets', 'My Assets', <Bookmark className="w-3.5 h-3.5 text-blue-500" />, true)}
            {studioBtn('fx', 'Effects', <Wand2 className={`w-3.5 h-3.5 ${activeDrawer === 'fx' ? 'text-white' : 'text-purple-500'}`} />, true)}
            {studioBtn('camera', 'Camera', <Camera className="w-3.5 h-3.5" />, true)}
            {studioBtn('loop', 'Loop Tween', <RefreshCw className="w-3.5 h-3.5" />, true)}
            {studioBtn('templates', 'Templates', <Film className="w-3.5 h-3.5" />, true)}
          </div>
        )}

        {row3Menu === 'cast' && (
          <div
            data-wheel-scope="true"
            className="absolute right-2 bottom-full mb-2 w-56 max-w-[calc(100vw-16px)] p-2 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl z-50 grid grid-cols-1 gap-1.5"
          >
            {studioBtn('character', 'Character', <User className="w-3.5 h-3.5" />, true)}
            {studioBtn('rig', 'Stick Rig', <Users className="w-3.5 h-3.5" />, true)}
            {studioBtn('script', 'Script Studio', <Video className="w-3.5 h-3.5" />, true)}
          </div>
        )}
      </div>

      {/* Desktop (md+): Full 1-Click Horizontal Studio Bar */}
      <div className="hidden md:flex px-2.5 py-1.5 items-center gap-1.5 overflow-x-auto overflow-y-hidden studio-scroll">
        <button type="button" onClick={() => audInputRef.current?.click()} className={btnCls} title="Load main soundtrack audio">
          <Music className="w-3.5 h-3.5 text-blue-500" />
          <span>{snap.hasAudio ? snap.audioName.slice(0, 14) : 'Audio'}</span>
        </button>

        {snap.hasAudio && (
          <>
            <canvas
              ref={waveRef}
              width={180}
              height={24}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                engine.seekAudio((e.clientX - r.left) / r.width);
              }}
              title="Click waveform to scrub"
              className="w-36 h-6 rounded-lg bg-slate-100 dark:bg-[#141519] cursor-pointer shrink-0"
            />
            <button
              type="button"
              onClick={() => engine.toggleAudioScrub()}
              title={snap.audioScrubOn ? 'Audio scrubbing ON while stepping frames' : 'Audio scrubbing muted'}
              className={`${btnCls} ${snap.audioScrubOn ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300' : 'opacity-65'}`}
            >
              {snap.audioScrubOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => engine.clearAudio()}
              className={btnCls}
              title="Remove main audio"
            >
              ×
            </button>
          </>
        )}

        {studioBtn('sound', 'Sound', <Volume2 className="w-3.5 h-3.5" />)}
        {studioBtn('sfx', 'SFX', <AudioWaveform className="w-3.5 h-3.5 text-amber-500" />)}
        {studioBtn('multiaud', `Tracks${snap.extraTracks.length ? ` (${snap.extraTracks.length})` : ''}`, <Sliders className="w-3.5 h-3.5" />)}

        <button
          type="button"
          onClick={() => void engine.toggleRecordWhilePlaying()}
          disabled={snap.recordingPending}
          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-semibold border border-transparent cursor-pointer transition shrink-0 ${
            snap.recording
              ? 'bg-rose-600 text-white animate-pulse'
              : 'bg-slate-100/85 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
          }`}
          title="Record voiceover with mic while playing"
        >
          {snap.recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-rose-500" />}
          <span>{snap.recording ? 'Stop Rec' : 'Mic Rec'}</span>
        </button>

        {studioBtn('lipsync', 'Lip Sync', <Sparkles className="w-3.5 h-3.5" />)}

        <div className="h-4 w-px bg-slate-200/80 dark:bg-white/[0.08] mx-0.5 shrink-0" />

        {studioBtn('assets', 'My Assets', <Bookmark className="w-3.5 h-3.5 text-blue-500" />)}
        {studioBtn('fx', 'Effects', <Wand2 className={`w-3.5 h-3.5 ${activeDrawer === 'fx' ? 'text-white' : 'text-purple-500'}`} />)}
        {studioBtn('camera', 'Camera', <Camera className="w-3.5 h-3.5" />)}
        {studioBtn('loop', 'Loop Tween', <RefreshCw className="w-3.5 h-3.5" />)}
        {studioBtn('templates', 'Templates', <Film className="w-3.5 h-3.5" />)}
        {studioBtn('rig', 'Stick Rig', <Users className="w-3.5 h-3.5" />)}
        {studioBtn('character', 'Character', <User className="w-3.5 h-3.5" />)}
        {studioBtn('script', 'Script Studio', <Video className="w-3.5 h-3.5" />)}
        {studioBtn('ai', 'AI Bridge', <Bot className={`w-3.5 h-3.5 ${activeDrawer === 'ai' ? 'text-white' : 'text-[#e8472f]'}`} />)}
      </div>
    </footer>
  );
};
