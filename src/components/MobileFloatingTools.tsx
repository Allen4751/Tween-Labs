import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BoxSelect,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Eraser,
  FlipHorizontal,
  FlipHorizontal2,
  FlipVertical2,
  Frame,
  Grid3x3,
  GripHorizontal,
  GripVertical,
  Hand,
  Lasso,
  LayoutGrid,
  Lock,
  Magnet,
  Maximize,
  MessageCircle,
  Minus,
  MousePointer2,
  PaintBucket,
  Paintbrush,
  PenTool,
  Pipette,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Spline,
  Square,
  Sun,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import type { BrushId, EngineSnapshot, ToolId } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { ShadowPanel } from './ShadowPanel';
import { ViewportPopover } from './ViewportPopover';
import { ColorStudioModal } from './ColorStudioModal';

interface MobileFloatingToolsProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onOpenProps: () => void;
  onLongPressHint: (msg: string) => void;
}

interface DockPos {
  x: number;
  y: number;
}

const TOOL_POS_KEY = 'tw-minimal-tool-pos';
const PROP_POS_KEY = 'tw-minimal-prop-pos';
const DOCK_PAD = 8;

const PRIMARY_TOOLS: { id: ToolId; label: string; icon: React.ReactNode }[] = [
  { id: 'pen', label: 'Brush / Pen', icon: <PenTool className="w-[18px] h-[18px]" /> },
  { id: 'sel', label: 'Select / Move', icon: <MousePointer2 className="w-[18px] h-[18px]" /> },
  { id: 'eraser', label: 'Eraser', icon: <Eraser className="w-[18px] h-[18px]" /> },
  { id: 'lasso', label: 'Lasso Select', icon: <Lasso className="w-[18px] h-[18px]" /> },
  { id: 'fill', label: 'Paint Bucket', icon: <PaintBucket className="w-[18px] h-[18px]" /> },
  { id: 'text', label: 'Text Tool', icon: <Type className="w-[18px] h-[18px]" /> },
];

const SECONDARY_TOOLS: { id: ToolId; label: string; icon: React.ReactNode }[] = [
  { id: 'rect', label: 'Rectangle', icon: <Square className="w-4 h-4" /> },
  { id: 'ellipse', label: 'Ellipse', icon: <Circle className="w-4 h-4" /> },
  { id: 'line', label: 'Line', icon: <Minus className="w-4 h-4" /> },
  { id: 'curve', label: 'Curve Pen', icon: <Spline className="w-4 h-4" /> },
  { id: 'bspline', label: 'B-Spline', icon: <Spline className="w-4 h-4" /> },
  { id: 'marq', label: 'Marquee Box', icon: <BoxSelect className="w-4 h-4" /> },
  { id: 'bubble', label: 'Bubble', icon: <MessageCircle className="w-4 h-4" /> },
  { id: 'pick', label: 'Eyedropper', icon: <Pipette className="w-4 h-4" /> },
  { id: 'hand', label: 'Pan Canvas', icon: <Hand className="w-4 h-4" /> },
];

const BRUSHES: { id: BrushId; label: string }[] = [
  { id: 'round', label: 'Round' },
  { id: 'pencil', label: 'Pencil' },
  { id: 'marker', label: 'Marker' },
  { id: 'highlighter', label: 'Highlighter' },
  { id: 'soft', label: 'Soft' },
  { id: 'chalk', label: 'Chalk' },
  { id: 'chisel', label: 'Chisel' },
  { id: 'calli', label: 'Calligraphy' },
];

function readSavedPos(key: string): DockPos | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<DockPos>;
    if (typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y)) {
      return { x: p.x, y: p.y };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function savePos(key: string, pos: DockPos | null) {
  try {
    if (pos) localStorage.setItem(key, JSON.stringify(pos));
    else localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function clampToParent(pos: DockPos, el: HTMLElement | null, parent: HTMLElement | null): DockPos {
  if (!el || !parent) return pos;
  const maxX = Math.max(DOCK_PAD, parent.clientWidth - el.offsetWidth - DOCK_PAD);
  const maxY = Math.max(DOCK_PAD, parent.clientHeight - el.offsetHeight - DOCK_PAD);
  return {
    x: Math.round(Math.max(DOCK_PAD, Math.min(pos.x, maxX))),
    y: Math.round(Math.max(DOCK_PAD, Math.min(pos.y, maxY))),
  };
}

function useLongPress(onHint: (msg: string) => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firedRef = useRef(false);

  const clear = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clear, []);

  return (label: string, onClick: () => void) => ({
    title: label,
    'aria-label': label,
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      firedRef.current = false;
      clear();
      timerRef.current = setTimeout(() => {
        firedRef.current = true;
        onHint(label);
      }, 380);
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onClick: () => {
      if (firedRef.current) {
        firedRef.current = false;
        return;
      }
      onClick();
    },
  });
}

type LeftPop = null | 'brush' | 'size' | 'guides' | 'moreTools' | 'shadow';

export const MobileFloatingTools: React.FC<MobileFloatingToolsProps> = ({
  engine,
  snap,
  onOpenProps,
  onLongPressHint,
}) => {
  const [openPop, setOpenPop] = useState<LeftPop>(null);
  const [colorStudioOpen, setColorStudioOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [toolPos, setToolPos] = useState<DockPos | null>(() => readSavedPos(TOOL_POS_KEY));
  const [propPos, setPropPos] = useState<DockPos | null>(() => readSavedPos(PROP_POS_KEY));
  const [dragging, setDragging] = useState<null | 'tool' | 'prop'>(null);
  const [propOnRightHalf, setPropOnRightHalf] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const toolDockRef = useRef<HTMLDivElement>(null);
  const propDockRef = useRef<HTMLDivElement>(null);
  const moreAnchorRef = useRef<HTMLDivElement>(null);
  const brushAnchorRef = useRef<HTMLDivElement>(null);
  const sizeAnchorRef = useRef<HTMLDivElement>(null);
  const guidesAnchorRef = useRef<HTMLDivElement>(null);
  const shadowAnchorRef = useRef<HTMLDivElement>(null);
  const activePopRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    which: 'tool' | 'prop';
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    liveX: number;
    liveY: number;
    rafId: number | null;
    handleEl: HTMLElement | null;
  } | null>(null);
  const endDragRef = useRef<((pointerId?: number) => void) | null>(null);

  const lp = useLongPress(onLongPressHint);

  const syncDockSide = useCallback(() => {
    const parent = overlayRef.current;
    const dock = propDockRef.current;
    if (!parent || !dock) return;
    const pr = parent.getBoundingClientRect();
    const dr = dock.getBoundingClientRect();
    setPropOnRightHalf(dr.left + dr.width / 2 > pr.left + pr.width / 2);
  }, []);

  // Re-clamp dragged docks when viewport or container resizes
  useLayoutEffect(() => {
    const clampAll = () => {
      const parent = overlayRef.current;
      if (!parent) return;
      if (toolPos && toolDockRef.current) {
        const next = clampToParent(toolPos, toolDockRef.current, parent);
        if (next.x !== toolPos.x || next.y !== toolPos.y) setToolPos(next);
      }
      if (propPos && propDockRef.current) {
        const next = clampToParent(propPos, propDockRef.current, parent);
        if (next.x !== propPos.x || next.y !== propPos.y) setPropPos(next);
      }
      syncDockSide();
    };
    clampAll();
    const ro = typeof ResizeObserver !== 'undefined' && overlayRef.current ? new ResizeObserver(clampAll) : null;
    if (ro && overlayRef.current) ro.observe(overlayRef.current);
    window.addEventListener('resize', clampAll);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', clampAll);
    };
  }, [toolPos, propPos, dockCollapsed, syncDockSide]);

  useEffect(() => {
    if (!openPop) return;
    const onDoc = (e: PointerEvent) => {
      const t = e.target as Node;
      if (
        activePopRef.current?.contains(t) ||
        moreAnchorRef.current?.contains(t) ||
        brushAnchorRef.current?.contains(t) ||
        sizeAnchorRef.current?.contains(t) ||
        guidesAnchorRef.current?.contains(t) ||
        shadowAnchorRef.current?.contains(t)
      ) {
        return;
      }
      setOpenPop(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPop(null);
    };
    document.addEventListener('pointerdown', onDoc, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDoc, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [openPop]);

  const applyDragTransform = useCallback(() => {
    const st = dragStateRef.current;
    if (!st) return;
    st.rafId = null;
    const el = st.which === 'tool' ? toolDockRef.current : propDockRef.current;
    if (!el) return;
    el.style.left = '0px';
    el.style.top = '0px';
    el.style.transform = `translate3d(${st.liveX}px, ${st.liveY}px, 0)`;
  }, []);

  const finishActiveDrag = useCallback(
    (pointerId?: number) => {
      const st = dragStateRef.current;
      if (!st) return;
      if (pointerId != null && st.pointerId !== pointerId) return;
      if (st.rafId != null) {
        cancelAnimationFrame(st.rafId);
        st.rafId = null;
      }
      if (st.handleEl) {
        try {
          if (st.handleEl.hasPointerCapture?.(st.pointerId)) {
            st.handleEl.releasePointerCapture(st.pointerId);
          }
        } catch {
          // ignore
        }
      }
      const el = st.which === 'tool' ? toolDockRef.current : propDockRef.current;
      const finalPos: DockPos = { x: Math.round(st.liveX), y: Math.round(st.liveY) };
      if (el) {
        el.style.left = `${finalPos.x}px`;
        el.style.top = `${finalPos.y}px`;
        el.style.transform = '';
      }
      dragStateRef.current = null;
      delete document.body.dataset.dockDragging;
      if (st.which === 'tool') {
        savePos(TOOL_POS_KEY, finalPos);
        setToolPos(finalPos);
      } else {
        savePos(PROP_POS_KEY, finalPos);
        setPropPos(finalPos);
      }
      setDragging(null);
      requestAnimationFrame(() => syncDockSide());
    },
    [syncDockSide],
  );

  useEffect(() => {
    endDragRef.current = finishActiveDrag;
  }, [finishActiveDrag]);

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st || st.pointerId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      const el = st.which === 'tool' ? toolDockRef.current : propDockRef.current;
      const parent = overlayRef.current;
      const next = clampToParent(
        {
          x: st.origX + (e.clientX - st.startClientX),
          y: st.origY + (e.clientY - st.startClientY),
        },
        el,
        parent,
      );
      st.liveX = next.x;
      st.liveY = next.y;
      if (st.rafId == null) {
        st.rafId = requestAnimationFrame(applyDragTransform);
      }
    };
    const onWinUp = (e: PointerEvent) => {
      if (!dragStateRef.current || dragStateRef.current.pointerId !== e.pointerId) return;
      e.stopPropagation();
      endDragRef.current?.(e.pointerId);
    };
    const onWinTouchMove = (e: TouchEvent) => {
      if (dragStateRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onBlur = () => endDragRef.current?.();
    window.addEventListener('pointermove', onWinMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onWinUp, { capture: true });
    window.addEventListener('pointercancel', onWinUp, { capture: true });
    window.addEventListener('touchmove', onWinTouchMove, { capture: true, passive: false });
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointermove', onWinMove, { capture: true });
      window.removeEventListener('pointerup', onWinUp, { capture: true });
      window.removeEventListener('pointercancel', onWinUp, { capture: true });
      window.removeEventListener('touchmove', onWinTouchMove, { capture: true });
      window.removeEventListener('blur', onBlur);
      if (dragStateRef.current?.rafId != null) cancelAnimationFrame(dragStateRef.current.rafId);
      delete document.body.dataset.dockDragging;
    };
  }, [applyDragTransform]);

  const beginDrag = (which: 'tool' | 'prop', e: React.PointerEvent<HTMLElement>) => {
    const el = which === 'tool' ? toolDockRef.current : propDockRef.current;
    const parent = overlayRef.current;
    if (!el || !parent) return;
    e.stopPropagation();
    e.preventDefault();
    setOpenPop(null);
    const pr = parent.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const origX = Math.round(er.left - pr.left);
    const origY = Math.round(er.top - pr.top);
    dragStateRef.current = {
      which,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX,
      origY,
      liveX: origX,
      liveY: origY,
      rafId: null,
      handleEl: e.currentTarget,
    };
    document.body.dataset.dockDragging = '1';
    el.style.left = '0px';
    el.style.top = '0px';
    el.style.transform = `translate3d(${origX}px, ${origY}px, 0)`;
    setDragging(which);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // window capture listeners still track the drag seamlessly
    }
  };

  const resetDockPositions = () => {
    setToolPos(null);
    setPropPos(null);
    setPropOnRightHalf(false);
    savePos(TOOL_POS_KEY, null);
    savePos(PROP_POS_KEY, null);
    onLongPressHint('Floating bars reset');
  };


  const activeIsSecondary = SECONDARY_TOOLS.some((t) => t.id === snap.tool);
  const activeSecondaryObj = SECONDARY_TOOLS.find((t) => t.id === snap.tool);
  const hasRigOverlay = !!snap.rigOverlayKind && !snap.playing;
  const hasCurveDraft = !hasRigOverlay && snap.tool === 'curve' && snap.curveAnchorCount > 0 && !snap.playing;
  const hasBSplineDraft = !hasRigOverlay && snap.tool === 'bspline' && snap.bsplineNodeCount > 0 && !snap.playing;
  const hasSelection = !hasRigOverlay && !hasCurveDraft && !hasBSplineDraft && snap.hasSelection && !!snap.selection && !snap.playing;
  const isShapeTool = ['rect', 'ellipse', 'line', 'curve', 'bspline'].includes(snap.tool);
  const guidesActive =
    snap.rulerOn || snap.symmetryOn || snap.onion || snap.snapGuidesOn || snap.gridMode !== 'off' || snap.safeGuides;

  const previewDotSize = Math.max(4, Math.min(22, Math.round(snap.size * 0.42)));
  const popSide: 'side-right' | 'side-left' = propOnRightHalf ? 'side-left' : 'side-right';

  const togglePop = (p: Exclude<LeftPop, null>) => {
    syncDockSide();
    setOpenPop((cur) => (cur === p ? null : p));
  };

  return (
    <div ref={overlayRef} className="absolute inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Top Floating Pill: Movable Primary Tools OR Context Actions */}
      <div
        ref={toolDockRef}
        data-floating-dock="true"
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        style={
          toolPos
            ? { left: toolPos.x, top: toolPos.y }
            : undefined
        }
        className={`absolute pointer-events-auto max-w-[calc(100%-16px)] touch-none will-change-transform ${
          toolPos ? '' : 'top-2.5 left-1/2 -translate-x-1/2'
        } ${dragging === 'tool' ? 'z-30' : 'z-20'}`}
      >
        <div
          className={`flex items-center gap-0.5 pl-0.5 pr-1 sm:pl-1 sm:pr-1.5 py-1 sm:py-1.5 rounded-2xl bg-white/95 dark:bg-[#1f2128]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 ${
            dragging === 'tool' ? 'shadow-2xl ring-2 ring-[#e8472f]/45' : 'shadow-xl transition-shadow'
          }`}
        >
          {/* 6-dot Drag Handle */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Drag toolbar"
            title="Drag to move toolbar"
            onPointerDown={(e) => beginDrag('tool', e)}
            className="w-6 sm:w-7 h-9 sm:h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing touch-none shrink-0"
          >
            <GripVertical className="w-4 h-4 pointer-events-none" />
          </div>

          {hasRigOverlay ? (
            <>
              <button
                type="button"
                {...lp('Stamp pose to frame', () => engine.stampCanvasRig(false))}
                className="h-9 px-3 rounded-xl bg-[#e8472f] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Stamp</span>
              </button>
              <button
                type="button"
                {...lp('Auto-stamp on release', () => engine.toggleRigAutoStamp())}
                className={`h-9 px-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  snap.rigOverlayAutoStamp ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                {...lp('Done posing rig', () => engine.closeCanvasRig())}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          ) : hasCurveDraft || hasBSplineDraft ? (
            <>
              <button
                type="button"
                {...lp('Undo last point', () =>
                  hasCurveDraft ? engine.undoLastCurveAnchor() : engine.undoLastBSplineNode(),
                )}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              {hasBSplineDraft && (
                <button
                  type="button"
                  {...lp('Toggle smooth / corner point', () => engine.toggleBSplineNextCorner())}
                  className={`h-9 px-2.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
                    snap.bsplineNextCorner ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {snap.bsplineNextCorner ? 'Corner' : 'Smooth'}
                </button>
              )}
              <button
                type="button"
                {...lp('Finish curve', () =>
                  hasCurveDraft ? engine.finishCurveStroke(false) : engine.finishBSplineStroke(snap.bsplineClosed),
                )}
                className="h-9 px-3 rounded-xl bg-[#e8472f] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Done</span>
              </button>
              <button
                type="button"
                {...lp('Cancel curve', () =>
                  hasCurveDraft ? engine.cancelCurveStroke() : engine.cancelBSplineStroke(),
                )}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          ) : hasSelection && snap.selection ? (
            <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                {...lp('Rotate +90°', () => engine.rotateSelectionBy(90))}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <RotateCw className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                {...lp('Flip horizontal', () => engine.flipSelection('h'))}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <FlipHorizontal2 className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                {...lp('Flip vertical', () => engine.flipSelection('v'))}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <FlipVertical2 className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                {...lp('Cut selection', () => engine.cutSelection())}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <Scissors className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                {...lp('Duplicate selection', () => engine.duplicateSelection())}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <Copy className="w-[18px] h-[18px]" />
              </button>
              <div ref={shadowAnchorRef} className="shrink-0">
                <button
                  type="button"
                  {...lp('Shadow tool', () => togglePop('shadow'))}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition ${
                    openPop === 'shadow' || snap.selection.shadow?.enabled
                      ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                      : 'text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  <Sun className="w-[18px] h-[18px]" />
                </button>
              </div>
              <button
                type="button"
                {...lp('Lock object', () => {
                  setOpenPop(null);
                  engine.setSelectionLocked(true);
                })}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-100 hover:bg-amber-500/15 hover:text-amber-600 dark:hover:text-amber-300 cursor-pointer shrink-0"
              >
                <Lock className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                {...lp('Object properties', onOpenProps)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                {...lp('Delete selection', () => engine.deleteSelection())}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0"
              >
                <Trash2 className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                {...lp('Done selecting', () => engine.commitFloat())}
                className="w-9 h-9 ml-0.5 rounded-xl flex items-center justify-center bg-[#e8472f] text-white shadow-sm cursor-pointer shrink-0"
              >
                <Check className="w-[18px] h-[18px]" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
              {PRIMARY_TOOLS.map((t) => {
                const active = snap.tool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    {...lp(t.label, () => engine.setTool(t.id))}
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#e8472f] text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    {t.icon}
                  </button>
                );
              })}
              <div ref={moreAnchorRef} className="shrink-0">
                <button
                  type="button"
                  {...lp('Shapes & more tools', () => togglePop('moreTools'))}
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center transition cursor-pointer ${
                    activeIsSecondary || openPop === 'moreTools'
                      ? 'bg-[#e8472f]/15 text-[#e8472f]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  {activeIsSecondary && activeSecondaryObj ? activeSecondaryObj.icon : <LayoutGrid className="w-[18px] h-[18px]" />}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Movable Floating Properties Dock (Brush · Size · Color · Ruler) */}
      <div
        ref={propDockRef}
        data-floating-dock="true"
        onPointerDown={(e) => {
          e.stopPropagation();
          if (!(e.target as Element).closest('button, input, label, a, select')) {
            beginDrag('prop', e);
          }
        }}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        style={
          propPos
            ? { left: propPos.x, top: propPos.y }
            : undefined
        }
        className={`absolute pointer-events-auto touch-none will-change-transform max-h-[calc(100%-64px)] ${
          propPos ? '' : 'left-2 top-1/2 -translate-y-1/2'
        } ${dragging === 'prop' ? 'z-30' : 'z-20'}`}
      >
        {dockCollapsed ? (
          <div
            className={`flex flex-col items-center gap-0.5 py-1 px-0.5 rounded-2xl bg-white/92 dark:bg-[#1f2128]/92 backdrop-blur-md border border-slate-200/80 dark:border-white/10 ${
              dragging === 'prop' ? 'shadow-2xl ring-2 ring-[#e8472f]/45' : 'shadow-lg'
            }`}
          >
            <div
              role="button"
              tabIndex={0}
              aria-label="Drag collapsed dock"
              title="Drag to move"
              onPointerDown={(e) => beginDrag('prop', e)}
              className="w-8 h-7 flex items-center justify-center text-slate-400 cursor-grab active:cursor-grabbing touch-none"
            >
              <GripHorizontal className="w-4 h-4 pointer-events-none" />
            </div>
            <button
              type="button"
              {...lp('Show tool controls', () => setDockCollapsed(false))}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-100 dark:hover:bg-white/10"
            >
              {propOnRightHalf ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        ) : (
          <div
            className={`w-[54px] max-h-[calc(100dvh-190px)] overflow-y-auto no-scrollbar py-1.5 px-1 rounded-2xl bg-white/94 dark:bg-[#1f2128]/94 backdrop-blur-md border border-slate-200/80 dark:border-white/10 flex flex-col items-center gap-1 ${
              dragging === 'prop' ? 'shadow-2xl ring-2 ring-[#e8472f]/45' : 'shadow-xl transition-shadow'
            }`}
          >
            {/* 6-dot Drag Handle */}
            <div
              role="button"
              tabIndex={0}
              aria-label="Drag tool panel"
              title="Drag to move panel anywhere"
              onPointerDown={(e) => beginDrag('prop', e)}
              className="w-full h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing touch-none"
            >
              <GripHorizontal className="w-4 h-4 pointer-events-none" />
            </div>

            {snap.tool === 'fill' ? (
              <>
                {/* Paint Bucket contextual dock: Threshold + Color */}
                <div ref={brushAnchorRef} className="w-full">
                  <button
                    type="button"
                    {...lp(`Fill threshold (${snap.fillTol})`, () => togglePop('brush'))}
                    className={`w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                      openPop === 'brush'
                        ? 'bg-[#e8472f]/15 text-[#e8472f]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full border-2 border-slate-300 dark:border-slate-500 flex items-center justify-center relative bg-slate-50 dark:bg-[#141519]">
                      <span
                        className="rounded-full bg-[#e8472f]/85 transition-all"
                        style={{
                          width: Math.max(6, Math.min(20, Math.round(6 + ((snap.fillTol - 8) / 152) * 14))),
                          height: Math.max(6, Math.min(20, Math.round(6 + ((snap.fillTol - 8) / 152) * 14))),
                        }}
                      />
                    </span>
                    <span className="text-[8.5px] font-semibold leading-none tracking-tight">Thresh</span>
                  </button>
                </div>

                {/* Color Swatch -> Opens full 5-tab Color Studio */}
                <div className="w-full">
                  <button
                    type="button"
                    {...lp(`Color Studio (${snap.color})`, () => {
                      setOpenPop(null);
                      setColorStudioOpen(true);
                    })}
                    className={`w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                      colorStudioOpen
                        ? 'bg-[#e8472f]/15 text-[#e8472f]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-lg border-2 border-white dark:border-slate-600 ring-1 ring-slate-300 dark:ring-slate-500 block shadow-xs"
                      style={{ backgroundColor: snap.color }}
                    />
                    <span className="text-[9px] font-semibold leading-none">Color</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* 1. Brush / Tool preset */}
                <div ref={brushAnchorRef} className="w-full">
                  <button
                    type="button"
                    {...lp(isShapeTool ? 'Shape style' : 'Brush preset', () => togglePop('brush'))}
                    className={`w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                      openPop === 'brush'
                        ? 'bg-[#e8472f]/15 text-[#e8472f]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    {isShapeTool ? <Square className="w-5 h-5" /> : <Paintbrush className="w-5 h-5" />}
                    <span className="text-[9px] font-semibold leading-none">{isShapeTool ? 'Shape' : 'Brush'}</span>
                  </button>
                </div>

                {/* 2. Size + Opacity / Erase% */}
                <div ref={sizeAnchorRef} className="w-full">
                  <button
                    type="button"
                    {...lp(snap.tool === 'eraser' ? 'Size & Erase opacity' : 'Size & Opacity', () => togglePop('size'))}
                    className={`w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                      openPop === 'size'
                        ? 'bg-[#e8472f]/15 text-[#e8472f]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-full border border-slate-300 dark:border-slate-500 flex items-center justify-center bg-slate-50 dark:bg-[#141519]">
                      <span
                        className="rounded-full bg-slate-800 dark:bg-slate-100 block"
                        style={{ width: previewDotSize, height: previewDotSize }}
                      />
                    </span>
                    <span className="text-[9px] font-semibold leading-none">Size</span>
                  </button>
                </div>

                {/* 3. Color Swatch -> Opens full 5-tab Color Studio */}
                <div className="w-full">
                  <button
                    type="button"
                    {...lp(`Color Studio (${snap.color})`, () => {
                      setOpenPop(null);
                      setColorStudioOpen(true);
                    })}
                    className={`w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                      colorStudioOpen
                        ? 'bg-[#e8472f]/15 text-[#e8472f]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-lg border-2 border-white dark:border-slate-600 ring-1 ring-slate-300 dark:ring-slate-500 block shadow-xs"
                      style={{ backgroundColor: snap.color }}
                    />
                    <span className="text-[9px] font-semibold leading-none">Color</span>
                  </button>
                </div>

                <div className="w-7 h-px bg-slate-200 dark:bg-white/10 my-0.5" />

                {/* 4. Ruler / Guides / Mirror / Onion */}
                <div ref={guidesAnchorRef} className="w-full">
                  <button
                    type="button"
                    {...lp('Ruler, Mirror & Onion Skin', () => togglePop('guides'))}
                    className={`w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                      openPop === 'guides' || guidesActive
                        ? 'bg-[#e8472f]/15 text-[#e8472f]'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <Ruler className="w-5 h-5" />
                    <span className="text-[9px] font-semibold leading-none">Ruler</span>
                  </button>
                </div>
              </>
            )}

            {/* Subtle collapse button */}
            <button
              type="button"
              {...lp('Collapse panel', () => {
                setOpenPop(null);
                setDockCollapsed(true);
              })}
              className="w-full h-5 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              {propOnRightHalf ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}
      </div>

      {/* Portaled, Viewport-Clamped Popovers (auto-flip side based on dragged dock position) */}
      {openPop === 'moreTools' && (
        <ViewportPopover
          anchorRef={moreAnchorRef}
          innerRef={activePopRef}
          placement="bottom"
          align="end"
          widthPx={252}
          gap={8}
          className="p-2.5 rounded-2xl bg-white/98 dark:bg-[#1f2128]/98 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-2xl space-y-2"
        >
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">Shapes &amp; Tools</div>
          <div className="grid grid-cols-3 gap-1.5">
            {SECONDARY_TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  engine.setTool(t.id);
                  setOpenPop(null);
                }}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-xl text-[10px] font-medium cursor-pointer transition ${
                  snap.tool === t.id
                    ? 'bg-[#e8472f] text-white'
                    : 'bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
                }`}
              >
                {t.icon}
                <span className="truncate max-w-full">{t.label}</span>
              </button>
            ))}
          </div>
        </ViewportPopover>
      )}

      {openPop === 'brush' && (
        <ViewportPopover
          anchorRef={brushAnchorRef}
          innerRef={activePopRef}
          placement={popSide}
          widthPx={248}
          gap={10}
          className="p-3 rounded-2xl bg-white/98 dark:bg-[#1f2128]/98 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-2xl space-y-3 text-xs"
        >
          {snap.tool === 'fill' ? (
            <>
              <div className="font-semibold text-slate-900 dark:text-white">Paint Bucket</div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Tolerance</span>
                  <span className="font-mono-num">{snap.fillTol}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={160}
                  value={snap.fillTol}
                  onChange={(e) => engine.setFillOptions({ tolerance: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
              <div className="space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Gap Closing</div>
                <div className="grid grid-cols-4 gap-1">
                  {[0, 1, 2, 3].map((px) => (
                    <button
                      key={px}
                      type="button"
                      onClick={() => engine.setFillOptions({ gapClose: px })}
                      className={`h-8 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        snap.fillGapClose === px
                          ? 'bg-[#e8472f] text-white'
                          : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {px === 0 ? 'Off' : `${px}px`}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : isShapeTool ? (
            <>
              <div className="font-semibold text-slate-900 dark:text-white">Shape Style</div>
              {snap.tool !== 'line' && (
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-slate-700 dark:text-slate-200">Outline</span>
                  <input
                    type="checkbox"
                    checked={snap.outlineShape}
                    onChange={(e) => engine.setOutlineShape(e.target.checked)}
                    className="accent-[#e8472f] w-4 h-4"
                  />
                </label>
              )}
              {snap.tool !== 'line' && (
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={snap.fillShape}
                      onChange={(e) => engine.setFillShape(e.target.checked)}
                      className="accent-[#e8472f] w-4 h-4"
                    />
                    <span className="text-slate-700 dark:text-slate-200">Fill Shape</span>
                  </label>
                  {snap.fillShape && (
                    <input
                      type="color"
                      value={snap.fillColor}
                      onChange={(e) => engine.setFillColor(e.target.value, false)}
                      onBlur={(e) => engine.commitRecentColor(e.target.value)}
                      className="w-7 h-7 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent cursor-pointer"
                    />
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="font-semibold text-slate-900 dark:text-white">Brushes</div>
              <div className="grid grid-cols-2 gap-1.5">
                {BRUSHES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      engine.setTool('pen');
                      engine.setToolProp({ brush: b.id });
                    }}
                    className={`h-8 px-2 rounded-xl text-[11px] font-semibold cursor-pointer transition ${
                      snap.brush === b.id && snap.tool === 'pen'
                        ? 'bg-[#e8472f] text-white'
                        : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Smoothing</span>
                  <span className="font-mono-num">{snap.smooth}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={snap.smooth}
                  onChange={(e) => engine.setToolProp({ smooth: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer text-[11px] text-slate-700 dark:text-slate-200">
                <span>Pressure Sensitivity</span>
                <input
                  type="checkbox"
                  checked={snap.pressureOn}
                  onChange={(e) => engine.setToolProp({ press: e.target.checked })}
                  className="accent-[#e8472f] w-4 h-4"
                />
              </label>
            </>
          )}
        </ViewportPopover>
      )}

      {openPop === 'size' && (
        <ViewportPopover
          anchorRef={sizeAnchorRef}
          innerRef={activePopRef}
          placement={popSide}
          widthPx={228}
          gap={10}
          className="p-3 rounded-2xl bg-white/98 dark:bg-[#1f2128]/98 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-2xl space-y-3 text-xs"
        >
          <div className="flex items-center justify-center py-2 rounded-xl bg-slate-100/80 dark:bg-[#141519]">
            <span
              className="rounded-full block"
              style={{
                width: Math.max(4, Math.min(56, snap.size)),
                height: Math.max(4, Math.min(56, snap.size)),
                backgroundColor: snap.tool === 'eraser' ? '#94a3b8' : snap.color,
                opacity: snap.alphaPct / 100,
              }}
            />
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300 font-medium">
              <span>Size</span>
              <span className="font-mono-num">{snap.size} px</span>
            </div>
            <input
              type="range"
              min={1}
              max={80}
              value={snap.size}
              onChange={(e) => engine.setToolProp({ size: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300 font-medium">
              <span>{snap.tool === 'eraser' ? 'Eraser Opacity' : 'Opacity'}</span>
              <span className="font-mono-num">{snap.alphaPct}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={snap.alphaPct}
              onChange={(e) => engine.setToolProp({ alphaPct: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          {snap.tool === 'eraser' && (
            <p className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
              100% erases completely · lower opacity fades evenly per stroke.
            </p>
          )}
        </ViewportPopover>
      )}


      {openPop === 'guides' && (
        <ViewportPopover
          anchorRef={guidesAnchorRef}
          innerRef={activePopRef}
          placement={popSide}
          widthPx={252}
          gap={10}
          className="p-3 rounded-2xl bg-white/98 dark:bg-[#1f2128]/98 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-2xl space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => engine.toggleRuler()}
              className={`h-9 px-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
                snap.rulerOn ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Ruler className="w-4 h-4" />
              <span>Ruler</span>
            </button>
            <button
              type="button"
              onClick={() => engine.toggleSymmetry()}
              className={`h-9 px-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
                snap.symmetryOn ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
              }`}
            >
              <FlipHorizontal className="w-4 h-4" />
              <span>Mirror</span>
            </button>
            <button
              type="button"
              onClick={() => engine.toggleSnapGuides()}
              className={`h-9 px-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
                snap.snapGuidesOn ? 'bg-fuchsia-600 text-white' : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Magnet className="w-4 h-4" />
              <span>Snap</span>
            </button>
            <button
              type="button"
              onClick={() => engine.cycleGridMode()}
              className={`h-9 px-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer ${
                snap.gridMode !== 'off' ? 'bg-cyan-600 text-white' : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Grid3x3 className="w-4 h-4" />
              <span>{snap.gridMode === 'thirds' ? '3rds' : snap.gridMode === 'grid' ? 'Grid On' : 'Grid'}</span>
            </button>
            <button
              type="button"
              onClick={() => engine.toggleSafeGuides()}
              className={`col-span-2 h-9 px-2 rounded-xl font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                snap.safeGuides ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Frame className="w-4 h-4" />
              <span>Safe Guides</span>
            </button>
          </div>

          <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900 dark:text-white">Onion Skin</span>
              <button
                type="button"
                onClick={() => engine.setOnion(!snap.onion)}
                className={`px-2.5 h-6 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  snap.onion ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300' : 'bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'
                }`}
              >
                {snap.onion ? 'On' : 'Off'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Prev</span>
                  <span className="font-mono-num">{snap.onionPrevN}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  value={snap.onionPrevN}
                  onChange={(e) => engine.setOnionAdvanced({ on: true, prevN: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
              <label className="space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Next</span>
                  <span className="font-mono-num">{snap.onionNextN}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  value={snap.onionNextN}
                  onChange={(e) => engine.setOnionAdvanced({ on: true, nextN: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            </div>
            <label className="block space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              <div className="flex justify-between">
                <span>Opacity</span>
                <span className="font-mono-num">{snap.onionOpacityPct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={80}
                value={snap.onionOpacityPct}
                onChange={(e) => engine.setOnionAdvanced({ on: true, opacityPct: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => engine.fitZoom(true)}
              className="flex-1 h-8 rounded-xl bg-slate-100 dark:bg-white/[0.06] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Maximize className="w-3.5 h-3.5" />
              <span>Fit ({Math.round(snap.zoom * 100)}%)</span>
            </button>
            <button
              type="button"
              onClick={() => engine.resetSymmetryAxis()}
              disabled={!snap.symmetryOn}
              className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.06] disabled:opacity-40 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Center Line
            </button>
          </div>

          {(toolPos || propPos) && (
            <button
              type="button"
              onClick={resetDockPositions}
              className="w-full h-8 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Floating Bars</span>
            </button>
          )}

          {snap.soloLayerIndex != null && (
            <button
              type="button"
              onClick={() => engine.toggleLayerSolo(snap.soloLayerIndex!)}
              className="w-full h-8 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
            >
              Exit Layer Solo
            </button>
          )}
        </ViewportPopover>
      )}

      {/* Subtle zoom readout only when zoomed away from 100% */}
      {Math.abs(snap.zoom - 1) > 0.08 && (
        <button
          type="button"
          onClick={() => engine.fitZoom(true)}
          title="Tap to fit canvas"
          className="absolute top-14 right-2 z-10 px-2 h-6 rounded-full bg-white/85 dark:bg-[#1f2128]/85 border border-slate-200/70 dark:border-white/10 text-[10px] font-mono-num font-semibold text-slate-600 dark:text-slate-300 shadow-sm pointer-events-auto cursor-pointer"
        >
          {Math.round(snap.zoom * 100)}% · Fit
        </button>
      )}
      {openPop === 'shadow' && hasSelection && snap.selection && (
        <ViewportPopover
          anchorRef={shadowAnchorRef}
          innerRef={activePopRef}
          widthPx={272}
          placement="bottom"
          align="end"
          gap={8}
          className="p-3 rounded-2xl bg-white/95 dark:bg-[#1e2027]/95 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-2xl pointer-events-auto"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
              <Sun className="w-3.5 h-3.5 text-[#e8472f]" />
              <span>Shadow Tool</span>
            </span>
            <button
              type="button"
              onClick={() => setOpenPop(null)}
              aria-label="Close shadow tool"
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <ShadowPanel
            engine={engine}
            shadow={snap.selection.shadow}
            hasShadowClipboard={snap.hasShadowClipboard}
            compact
          />
        </ViewportPopover>
      )}
      {colorStudioOpen && (
        <ColorStudioModal
          engine={engine}
          snap={snap}
          onClose={() => setColorStudioOpen(false)}
        />
      )}
    </div>
  );
};
