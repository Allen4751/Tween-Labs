import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Lock,
  PanelRight,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import type { EngineSnapshot } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { ViewportPopover } from '../ViewportPopover';

interface DesktopPageBarProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  showThumbnails: boolean;
  inspectorOpen: boolean;
  onToggleThumbnails: () => void;
  onToggleInspector: () => void;
}

const TOOL_HINTS: Record<string, string> = {
  sel: 'Click to select · Shift+click multi-select · Left-click swatch: fill · Right-click swatch: outline',
  pen: 'Drag to draw freehand · Hold Shift for straight guide · Left-click swatch: brush color',
  eraser: 'Drag to erase pixels or unlocked objects · Adjust Opacity % for soft erasing',
  curve: 'Click to place Bezier anchors · Drag to bend curves · Enter to finish',
  bspline: 'Click to add smooth control points · Enter to finish · Esc to cancel',
  line: 'Drag to draw a straight line · Hold Shift to snap angle',
  rect: 'Drag to draw a rectangle · Left-click swatch: fill · Right-click swatch: outline',
  ellipse: 'Drag to draw an ellipse · Left-click swatch: fill · Right-click swatch: outline',
  text: 'Click on the canvas to place text',
  bubble: 'Click on the canvas to add a speech or thought bubble',
  fill: 'Click inside a closed region to flood fill · Tune Tolerance & Gap Close above',
  pick: 'Click anywhere on the canvas to sample a color',
  lasso: 'Draw a loop around artwork to select it',
  marq: 'Drag a selection box around artwork',
  hand: 'Drag to pan canvas · Scroll wheel to zoom',
};

export const DesktopPageBar: React.FC<DesktopPageBarProps> = ({
  engine,
  snap,
  showThumbnails,
  inspectorOpen,
  onToggleThumbnails,
  onToggleInspector,
}) => {
  const [jumpDraft, setJumpDraft] = useState(String(snap.frameIndex + 1));
  const [jumpFocused, setJumpFocused] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ idx: number; rect: { left: number; right: number; top: number; bottom: number } } | null>(null);

  const cursorSpanRef = useRef<HTMLSpanElement>(null);
  const activeTabRef = useRef<HTMLButtonElement | null>(null);
  const ctxPopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!jumpFocused) setJumpDraft(String(snap.frameIndex + 1));
  }, [snap.frameIndex, jumpFocused]);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [snap.frameIndex]);

  // Update live cursor coordinates directly in DOM (zero React re-renders per mouse move)
  useEffect(() => {
    const el = cursorSpanRef.current;
    if (!el) return;
    const unsub = engine.subscribeHover((pt) => {
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
        el.textContent = '— , — px';
      } else {
        el.textContent = `${Math.round(pt.x)}, ${Math.round(pt.y)} px`;
      }
    });
    return unsub;
  }, [engine]);

  useEffect(() => {
    if (!ctxMenu) return;
    const onDown = (e: PointerEvent) => {
      if (ctxPopRef.current?.contains(e.target as Node)) return;
      setCtxMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  const commitJump = () => {
    const n = parseInt(jumpDraft, 10);
    if (Number.isFinite(n)) {
      const clamped = Math.max(1, Math.min(snap.frameCount, n));
      engine.selectFrame(clamped - 1);
      setJumpDraft(String(clamped));
    } else {
      setJumpDraft(String(snap.frameIndex + 1));
    }
  };

  const navBtn =
    'w-[22px] h-[22px] inline-flex items-center justify-center rounded-sm text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer shrink-0 transition-colors';

  const shapeActive = snap.selection?.hasShape;
  const activeFill = shapeActive
    ? snap.selection?.shapeFill
      ? snap.selection.shapeFillColor || snap.fillColor
      : null
    : snap.fillShape
      ? snap.fillColor
      : null;
  const activeStroke = shapeActive ? snap.selection?.shapeColor || snap.color : snap.color;
  const hint = snap.hasSelection
    ? 'Drag to move · Handles to scale/rotate · Shift+click multi-select · Del to remove'
    : TOOL_HINTS[snap.tool] || 'Ready';

  return (
    <footer className="shrink-0 select-none z-20 flex flex-col">
      {/* Document / Frame Page Tabs Row */}
      <div className="h-[29px] px-1 flex items-center gap-1 bg-slate-100 dark:bg-[#1a1c22] border-t border-slate-300 dark:border-white/10">
        {/* Navigation Controls */}
        <div className="flex items-center gap-0.5 shrink-0 pr-1 border-r border-slate-300 dark:border-white/10">
          <button
            type="button"
            disabled={snap.frameIndex <= 0}
            onClick={() => engine.selectFrame(0)}
            title="First frame"
            aria-label="First frame"
            className={`hidden sm:inline-flex ${navBtn.replace('inline-flex', '')}`}
          >
            <SkipBack className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={snap.frameIndex <= 0}
            onClick={() => engine.stepFrame(-1)}
            title="Previous frame"
            aria-label="Previous frame"
            className={navBtn}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div className="inline-flex items-center gap-0.5 sm:gap-1 px-0.5 sm:px-1 text-[11px] font-mono-num text-slate-700 dark:text-slate-200">
            <input
              type="text"
              inputMode="numeric"
              value={jumpDraft}
              onFocus={() => setJumpFocused(true)}
              onBlur={() => {
                setJumpFocused(false);
                commitJump();
              }}
              onChange={(e) => setJumpDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitJump();
                  (e.target as HTMLInputElement).blur();
                } else if (e.key === 'Escape') {
                  setJumpDraft(String(snap.frameIndex + 1));
                  (e.target as HTMLInputElement).blur();
                }
              }}
              aria-label="Current frame number"
              className="w-[26px] sm:w-[30px] h-[20px] text-center rounded-sm bg-white dark:bg-[#141519] border border-slate-300 dark:border-white/15 outline-none focus:border-[#e8472f] text-[11px]"
            />
            <span className="opacity-65 whitespace-nowrap">
              <span className="hidden sm:inline">of </span>
              <span className="sm:hidden">/</span>
              {snap.frameCount}
            </span>
          </div>

          <button
            type="button"
            disabled={snap.frameIndex >= snap.frameCount - 1}
            onClick={() => engine.stepFrame(1)}
            title="Next frame"
            aria-label="Next frame"
            className={navBtn}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={snap.frameIndex >= snap.frameCount - 1}
            onClick={() => engine.selectFrame(Math.max(0, snap.frameCount - 1))}
            title="Last frame"
            aria-label="Last frame"
            className={`hidden sm:inline-flex ${navBtn.replace('inline-flex', '')}`}
          >
            <SkipForward className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => engine.addBlankFrame()}
            title="Add blank frame"
            aria-label="Add blank frame"
            className={`${navBtn} text-[#e8472f] hover:bg-[#e8472f]/10`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Scrollable Draggable Frame Page Tabs */}
        <div
          className="flex-1 min-w-0 h-full flex items-end gap-[2px] overflow-x-auto no-scrollbar pt-[3px]"
          role="tablist"
          aria-label="Animation frames"
        >
          {Array.from({ length: snap.frameCount }, (_, i) => {
            const active = i === snap.frameIndex;
            const isDrop = dragOver === i && dragFrom !== null && dragFrom !== i;
            return (
              <button
                key={i}
                ref={active ? activeTabRef : undefined}
                type="button"
                role="tab"
                aria-selected={active}
                draggable
                onDragStart={(e) => {
                  setDragFrom(i);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', String(i));
                }}
                onDragOver={(e) => {
                  if (dragFrom === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOver !== i) setDragOver(i);
                }}
                onDragLeave={() => {
                  if (dragOver === i) setDragOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom !== null && dragFrom !== i) {
                    engine.moveFrameTo(dragFrom, i);
                  }
                  setDragFrom(null);
                  setDragOver(null);
                }}
                onDragEnd={() => {
                  setDragFrom(null);
                  setDragOver(null);
                }}
                onClick={() => engine.selectFrame(i)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  engine.selectFrame(i);
                  const r = e.currentTarget.getBoundingClientRect();
                  setCtxMenu({
                    idx: i,
                    rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
                  });
                }}
                title={`Frame ${i + 1} (drag to reorder · right-click for actions)`}
                className={`h-[24px] px-3 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer border-t border-x transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#262a34] text-slate-900 dark:text-white border-slate-300 dark:border-white/20 font-semibold'
                    : 'bg-slate-200/65 dark:bg-[#141519]/80 text-slate-600 dark:text-slate-400 border-slate-300/70 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-[#1f222b] hover:text-slate-900 dark:hover:text-slate-200'
                } ${isDrop ? 'ring-2 ring-inset ring-[#e8472f]' : ''}`}
              >
                Frame {i + 1}
              </button>
            );
          })}
        </div>

        {/* Right Playback & Strip Toggles */}
        <div className="flex items-center gap-1 shrink-0 pl-1.5 border-l border-slate-300 dark:border-white/10">
          <button
            type="button"
            onClick={() => engine.togglePlay()}
            title={snap.playing ? 'Pause (Space)' : 'Play (Space)'}
            aria-label={snap.playing ? 'Pause' : 'Play'}
            className="w-[24px] h-[22px] inline-flex items-center justify-center rounded-sm bg-[#e8472f] hover:bg-[#d13b24] text-white cursor-pointer shrink-0"
          >
            {snap.playing ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => engine.setLoop(!snap.loop)}
            title="Toggle loop playback"
            aria-label="Loop playback"
            className={`w-[22px] h-[22px] inline-flex items-center justify-center rounded-sm cursor-pointer shrink-0 ${
              snap.loop
                ? 'bg-[#e8472f]/15 text-[#e8472f]'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10'
            }`}
          >
            <Repeat className="w-3 h-3" />
          </button>
          <span className="hidden sm:inline font-mono-num text-[10.5px] text-slate-600 dark:text-slate-400 px-1 whitespace-nowrap">
            {snap.fps} fps
          </span>
          <button
            type="button"
            onClick={onToggleThumbnails}
            title={showThumbnails ? 'Switch to compact Frame Tabs' : 'Show full Timeline Thumbnails & Audio track'}
            className={`h-[22px] px-1.5 inline-flex items-center gap-1 rounded-sm text-[10.5px] font-medium cursor-pointer shrink-0 whitespace-nowrap ${
              showThumbnails
                ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-inset ring-[#e8472f]/40'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
            }`}
          >
            <Film className="w-3 h-3" />
            <span className="hidden md:inline">Thumbnails</span>
          </button>
          <button
            type="button"
            onClick={onToggleInspector}
            title={inspectorOpen ? 'Hide inspector dock' : 'Show layers & properties inspector'}
            aria-label="Toggle inspector"
            className={`w-[22px] h-[22px] inline-flex items-center justify-center rounded-sm cursor-pointer shrink-0 ${
              inspectorOpen
                ? 'bg-[#e8472f]/15 text-[#e8472f]'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
            }`}
          >
            <PanelRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Slim Bottom Status Bar */}
      <div className="h-[22px] px-2 flex items-center justify-between gap-2 sm:gap-3 bg-slate-50 dark:bg-[#141519] border-t border-slate-300 dark:border-white/10 text-[10.5px] text-slate-600 dark:text-slate-400 overflow-hidden">
        <span className="truncate min-w-0">{hint}</span>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0 font-mono-num">
          <span ref={cursorSpanRef} className="w-[68px] sm:w-[78px] text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
            — , — px
          </span>

          <span className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap" title="Active fill color">
            <span
              className="w-2.5 h-2.5 relative border border-slate-500/60 shrink-0"
              style={{ backgroundColor: activeFill ?? '#ffffff' }}
            >
              {!activeFill && (
                <span className="absolute inset-0 block bg-[linear-gradient(to_top_right,transparent_42%,#dc2626_44%,#dc2626_56%,transparent_58%)]" />
              )}
            </span>
            <span>{activeFill ? activeFill.toUpperCase() : 'None'}</span>
          </span>

          <span className="hidden md:inline-flex items-center gap-1 whitespace-nowrap" title="Active outline color and stroke width">
            <span className="w-2.5 h-2.5 border border-slate-500/60 shrink-0" style={{ backgroundColor: activeStroke }} />
            <span>
              {activeStroke.toUpperCase()} · {snap.size}px
            </span>
          </span>

          {snap.lockedObjectCount > 0 && (
            <button
              type="button"
              onClick={() => engine.unlockAllObjectsOnLayer()}
              title="Unlock all locked objects on active layer"
              className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-2.5 h-2.5" />
              <span>{snap.lockedObjectCount}</span>
            </button>
          )}

          <span className="whitespace-nowrap">{Math.round(snap.zoom * 100)}%</span>
        </div>
      </div>

      {/* Frame Tab Context Menu */}
      {ctxMenu && (
        <ViewportPopover
          anchorRect={ctxMenu.rect}
          innerRef={ctxPopRef}
          placement="top"
          align="start"
          gap={4}
          widthPx={176}
          className="rounded-md bg-white dark:bg-[#1e2028] border border-slate-300 dark:border-white/15 shadow-xl py-1 text-[11.5px]"
        >
          <button
            type="button"
            onClick={() => {
              const i = ctxMenu.idx;
              setCtxMenu(null);
              engine.dupFrame(i);
            }}
            className="w-full px-3 py-1.5 text-left text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white cursor-pointer"
          >
            Duplicate Frame
          </button>
          <button
            type="button"
            onClick={() => {
              const i = ctxMenu.idx;
              setCtxMenu(null);
              engine.addBlankFrame(i + 1);
            }}
            className="w-full px-3 py-1.5 text-left text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white cursor-pointer"
          >
            Insert Blank After
          </button>
          <button
            type="button"
            onClick={() => {
              const i = ctxMenu.idx;
              setCtxMenu(null);
              engine.copyFrame(i);
            }}
            className="w-full px-3 py-1.5 text-left text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white cursor-pointer"
          >
            Copy Frame
          </button>
          <button
            type="button"
            disabled={!snap.hasFrameClipboard}
            onClick={() => {
              const i = ctxMenu.idx;
              setCtxMenu(null);
              engine.pasteFrame(i);
            }}
            className="w-full px-3 py-1.5 text-left text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            Paste Frame After
          </button>
          <div className="my-1 border-t border-slate-200 dark:border-white/10" />
          <button
            type="button"
            disabled={snap.frameCount <= 1}
            onClick={() => {
              const i = ctxMenu.idx;
              setCtxMenu(null);
              engine.deleteFrame(i);
            }}
            className="w-full px-3 py-1.5 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            Delete Frame
          </button>
        </ViewportPopover>
      )}
    </footer>
  );
};
