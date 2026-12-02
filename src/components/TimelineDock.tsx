import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckSquare,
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
  Sliders,
  Sparkles,
  Square,
  Trash2,
  User,
  Users,
  Video,
  Volume2,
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
  | 'script';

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
    g.fillStyle = engine.paperBg === 'slate' ? '#1e2430' : '#ffffff';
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
  const audInputRef = useRef<HTMLInputElement>(null);
  const ctxMenuRef = useRef<HTMLDivElement>(null);
  const [ctxMenu, setCtxMenu] = useState<{ index: number; x: number; y: number } | null>(null);
  const [bulkHold, setBulkHold] = useState(2);

  useEffect(() => {
    engine.setWaveCanvas(waveRef.current);
  }, [engine, snap.hasAudio]);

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

  const btnCls =
    'inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#2a2e38] cursor-pointer transition shrink-0';

  const studioBtn = (id: ActiveDrawer, label: string, icon: React.ReactNode) => {
    const on = activeDrawer === id;
    return (
      <button
        type="button"
        data-drawer-btn={id || undefined}
        onClick={() => onToggleDrawer(on ? null : id)}
        className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
          on
            ? 'bg-[#e8472f] text-white border-[#e8472f] shadow-sm'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#2a2e38]'
        }`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  return (
    <footer className="bg-white dark:bg-[#1c1e24] border-t border-slate-200 dark:border-slate-800 shrink-0 select-none">
      {/* Row 1: Transport & Frame Controls */}
      <div className="px-2 sm:px-2.5 py-1 sm:py-1.5 flex flex-wrap items-center gap-1 sm:gap-1.5 border-b border-slate-200 dark:border-slate-800 text-xs">
        <button type="button" onClick={() => engine.selectFrame(snap.frameIndex - 1)} className={btnCls} title="Previous frame (,)">
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => engine.togglePlay()}
          title="Play / Stop (Ctrl+Space)"
          className={`inline-flex items-center gap-1 h-7 px-3 rounded-md text-xs font-semibold cursor-pointer transition shrink-0 ${
            snap.playing
              ? 'bg-rose-600 text-white'
              : 'bg-[#e8472f] hover:bg-[#d13b24] text-white'
          }`}
        >
          {snap.playing ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
          <span>{snap.playing ? 'Stop' : 'Play'}</span>
        </button>

        <button
          type="button"
          onClick={() => engine.togglePauseSession()}
          title="Pause / Resume at current frame"
          className={`${btnCls} ${snap.sessionPaused ? 'ring-2 ring-amber-500 text-amber-600 dark:text-amber-300' : ''}`}
        >
          <Pause className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{snap.sessionPaused ? 'Resume' : 'Pause'}</span>
        </button>

        <button type="button" onClick={() => engine.selectFrame(snap.frameIndex + 1)} className={btnCls} title="Next frame (.)">
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => engine.setLoop(!snap.loop)}
          title="Loop playback"
          className={`${btnCls} ${snap.loop ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/40' : ''}`}
        >
          <Repeat className="w-3.5 h-3.5" />
        </button>

        {/* FPS */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#141519] px-2 h-7 rounded-md border border-slate-200 dark:border-slate-800">
          <span className="text-[11px] text-slate-500">FPS</span>
          <button type="button" onClick={() => engine.setFps(snap.fps - 1)} className="px-1 font-bold hover:text-[#e8472f] cursor-pointer">
            -
          </button>
          <span className="font-mono-num font-semibold w-5 text-center text-slate-900 dark:text-white">{snap.fps}</span>
          <button type="button" onClick={() => engine.setFps(snap.fps + 1)} className="px-1 font-bold hover:text-[#e8472f] cursor-pointer">
            +
          </button>
        </div>

        {/* Hold */}
        <div
          className="flex items-center gap-1 bg-slate-100 dark:bg-[#141519] px-2 h-7 rounded-md border border-slate-200 dark:border-slate-800"
          title="Frame hold duration (ticks)"
        >
          <span className="text-[11px] text-slate-500">Hold</span>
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

        <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" />

        {/* Frame Operations */}
        <button type="button" onClick={() => engine.addBlankFrame()} className={btnCls} title="New blank frame (N)">
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Frame</span>
        </button>
        <button type="button" onClick={() => engine.dupFrame()} className={btnCls} title="Duplicate current frame">
          <CopyPlus className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Dup</span>
        </button>
        <button type="button" onClick={() => engine.moveFrame(-1)} className={btnCls} title="Move frame left">
          ←
        </button>
        <button type="button" onClick={() => engine.moveFrame(1)} className={btnCls} title="Move frame right">
          →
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
          <span className="hidden sm:inline">Select</span>
        </button>

        {/* Bulk Bar */}
        {(snap.frameSelectMode || snap.selectedFramesCount > 0) && (
          <div className="flex items-center gap-1 ml-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30">
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              {snap.selectedFramesCount} selected
            </span>
            <button type="button" onClick={() => engine.selectAllFrames()} className="text-[11px] underline px-1 cursor-pointer">
              All
            </button>
            <input
              type="number"
              min={1}
              max={24}
              value={bulkHold}
              onChange={(e) => setBulkHold(Math.max(1, Number(e.target.value)))}
              className="w-10 h-5 px-1 rounded border border-amber-400/50 bg-white dark:bg-[#141519] text-[11px] font-mono-num text-center"
            />
            <button
              type="button"
              onClick={() => engine.setSelectedFramesHold(bulkHold)}
              className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[11px] font-semibold cursor-pointer"
            >
              Set Hold
            </button>
            <button
              type="button"
              onClick={() => engine.deleteSelectedFrames()}
              className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Frame Strip */}
      <div className="px-2 sm:px-2.5 py-1.5 sm:py-2 flex items-center gap-1.5 overflow-x-auto studio-scroll bg-slate-50/60 dark:bg-[#141519]/60 border-b border-slate-200 dark:border-slate-800 min-h-[64px] sm:min-h-[78px]">
        {engine.frames.map((frame, i) => {
          const active = i === snap.frameIndex;
          const sel = snap.selectedFrameIndices.includes(i);
          const camKey = !!frame.cam;
          const hasFx = !!frame.fx;
          const tickKey = `${snap.frameIndex === i ? snap.memMb.toFixed(2) : ''}_${frame.hold}_${hasFx}_${camKey}_${frame.layers.map((l) => l._d || 0).join(',')}`;

          return (
            <div
              key={i}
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
              className={`relative w-20 h-12 sm:w-24 sm:h-[58px] rounded-lg overflow-hidden shrink-0 border-2 cursor-pointer transition bg-white dark:bg-[#1c1e24] ${
                sel
                  ? 'border-amber-500 ring-2 ring-amber-400/50'
                  : active
                    ? 'border-[#e8472f] ring-2 ring-[#e8472f]/30'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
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
              <span className="absolute top-0.5 left-1 px-1 rounded bg-black/65 text-white font-mono-num text-[10px] font-semibold">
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
              {hasFx && (
                <span className="absolute bottom-0.5 left-1 px-1 rounded bg-purple-600 text-white text-[9px] font-bold">
                  FX
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Frame Context Menu */}
      {ctxMenu && (
        <div
          ref={ctxMenuRef}
          style={{
            left: Math.min(window.innerWidth - 184, Math.max(8, ctxMenu.x)),
            top: Math.min(window.innerHeight - 190, Math.max(8, ctxMenu.y - 170)),
          }}
          className="fixed z-50 w-44 p-1 rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col gap-0.5 text-xs"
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
      <div className="px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto studio-scroll">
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
              className="w-36 h-6 rounded bg-slate-100 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 cursor-pointer shrink-0"
            />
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
        {studioBtn('multiaud', `Tracks${snap.extraTracks.length ? ` (${snap.extraTracks.length})` : ''}`, <Sliders className="w-3.5 h-3.5" />)}

        <button
          type="button"
          onClick={() => void engine.toggleRecordWhilePlaying()}
          disabled={snap.recordingPending}
          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer transition shrink-0 ${
            snap.recording
              ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#2a2e38]'
          }`}
          title="Record voiceover with mic while playing"
        >
          {snap.recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-rose-500" />}
          <span>{snap.recording ? 'Stop Rec' : 'Mic Rec'}</span>
        </button>

        {studioBtn('lipsync', 'Lip Sync', <Sparkles className="w-3.5 h-3.5" />)}

        <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 shrink-0" />

        {studioBtn('fx', 'Effects', <Wand2 className="w-3.5 h-3.5" />)}
        {studioBtn('camera', 'Camera', <Camera className="w-3.5 h-3.5" />)}
        {studioBtn('loop', 'Loop Tween', <RefreshCw className="w-3.5 h-3.5" />)}
        {studioBtn('templates', 'Templates', <Film className="w-3.5 h-3.5" />)}
        {studioBtn('rig', 'Stick Rig', <Users className="w-3.5 h-3.5" />)}
        {studioBtn('character', 'Character', <User className="w-3.5 h-3.5" />)}
        {studioBtn('script', 'Script Studio', <Video className="w-3.5 h-3.5" />)}
      </div>
    </footer>
  );
};
