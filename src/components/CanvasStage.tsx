import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Eye,
  FlipHorizontal,
  FlipHorizontal2,
  FlipVertical2,
  Frame,
  Grid3x3,
  Group,
  Layers,
  Magnet,
  Maximize,
  MoveHorizontal,
  MoveVertical,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Spline,
  StepForward,
  Trash2,
  Undo2,
  Ungroup,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BrushId, EngineSnapshot } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { ViewportPopover } from './ViewportPopover';

interface CanvasStageProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  inspectorOpen?: boolean;
  onOpenInspectorProps?: () => void;
}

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

export const CanvasStage: React.FC<CanvasStageProps> = ({
  engine,
  snap,
  inspectorOpen = true,
  onOpenInspectorProps,
}) => {
  const viewRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const compRef = useRef<HTMLCanvasElement>(null);
  const onionRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const uiRef = useRef<HTMLCanvasElement>(null);

  const [onionPopOpen, setOnionPopOpen] = useState(false);
  const [mirrorPopOpen, setMirrorPopOpen] = useState(false);
  const [viewPopOpen, setViewPopOpen] = useState(false);
  const onionPopRef = useRef<HTMLDivElement>(null);
  const onionMenuRef = useRef<HTMLDivElement>(null);
  const mirrorPopRef = useRef<HTMLDivElement>(null);
  const mirrorMenuRef = useRef<HTMLDivElement>(null);
  const viewPopRef = useRef<HTMLDivElement>(null);
  const viewMenuRef = useRef<HTMLDivElement>(null);
  const contextBarRef = useRef<HTMLDivElement>(null);
  const scrollBarRef = useRef<HTMLDivElement>(null);
  const zoomHudRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const view = viewRef.current;
    const stage = stageRef.current;
    const paper = paperRef.current;
    const comp = compRef.current;
    const onionC = onionRef.current;
    const live = liveRef.current;
    const uiC = uiRef.current;
    if (!view || !stage || !paper || !comp || !onionC || !live || !uiC) {
      return;
    }
    engine.attachCanvases({
      view,
      stage,
      paper,
      comp,
      onionC,
      live,
      uiC,
      wave: null,
    });
    engine.setZoomHudEl(zoomHudRef.current);

    const canvases = [paper, comp, onionC, live, uiC];
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      engine.handleCanvasContextRestored();
    };
    canvases.forEach((c) => {
      c.addEventListener('contextlost', onContextLost);
      c.addEventListener('contextrestored', onContextRestored);
    });
    return () => {
      engine.setZoomHudEl(null);
      canvases.forEach((c) => {
        c.removeEventListener('contextlost', onContextLost);
        c.removeEventListener('contextrestored', onContextRestored);
      });
    };
  }, [engine]);

  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.shiftKey) {
        engine.panBy(-(e.deltaY || e.deltaX), e.deltaX ? -e.deltaY : 0);
        return;
      }
      if (Math.abs(e.deltaX) > Math.max(4, Math.abs(e.deltaY) * 1.25) && !e.ctrlKey && !e.metaKey) {
        engine.panBy(-e.deltaX, -e.deltaY);
        return;
      }
      const rawDelta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * 120 : e.deltaY;
      if (rawDelta === 0) return;
      const isTrackpadPinch = (e.ctrlKey || e.metaKey) && e.deltaMode === 0 && Math.abs(rawDelta) < 40;
      const delta = isTrackpadPinch
        ? Math.max(-40, Math.min(40, rawDelta))
        : Math.max(-140, Math.min(140, rawDelta));
      const sensitivity = isTrackpadPinch ? 0.006 : 0.0011;
      const factor = Math.exp(-delta * sensitivity);
      engine.zoomStep(factor, e.clientX, e.clientY, true, isTrackpadPinch ? 28 : 11);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [engine]);

  useEffect(() => {
    const el = viewRef.current;
    if (!el) return;
    let prevW = el.clientWidth;
    let prevH = el.clientHeight;
    let prevWinW = window.innerWidth;
    const ro = new ResizeObserver((entries) => {
      if (document.hidden) return;
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 40 || rect.height < 40) return;
      if (prevW >= 40 && prevH >= 40) {
        engine.cancelZoomAnim(false);
        engine.panX += Math.round((rect.width - prevW) / 2);
        engine.panY += Math.round((rect.height - prevH) / 2);
        engine.syncUiCanvasSize();
        engine.applyTx(true);
      } else {
        engine.syncUiCanvasSize();
        engine.fitZoom();
      }
      prevW = rect.width;
      prevH = rect.height;
    });
    ro.observe(el);
    const onResize = () => {
      if (document.hidden || el.clientWidth < 40 || el.clientHeight < 40) return;
      const wChanged = Math.abs(window.innerWidth - prevWinW) > 40;
      prevWinW = window.innerWidth;
      if (wChanged) {
        engine.fitZoom();
      }
    };
    const onOrientation = () => {
      if (document.hidden) return;
      requestAnimationFrame(() => engine.fitZoom());
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrientation);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrientation);
    };
  }, [engine]);

  useEffect(() => {
    if (!onionPopOpen && !mirrorPopOpen && !viewPopOpen) return;
    const onDoc = (e: PointerEvent) => {
      const target = e.target as Node;
      if (onionPopOpen && !onionPopRef.current?.contains(target) && !onionMenuRef.current?.contains(target)) {
        setOnionPopOpen(false);
      }
      if (mirrorPopOpen && !mirrorPopRef.current?.contains(target) && !mirrorMenuRef.current?.contains(target)) {
        setMirrorPopOpen(false);
      }
      if (viewPopOpen && !viewPopRef.current?.contains(target) && !viewMenuRef.current?.contains(target)) {
        setViewPopOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOnionPopOpen(false);
        setMirrorPopOpen(false);
        setViewPopOpen(false);
      }
    };
    const onClose = () => {
      setOnionPopOpen(false);
      setMirrorPopOpen(false);
      setViewPopOpen(false);
    };
    const barEl = scrollBarRef.current;
    document.addEventListener('pointerdown', onDoc, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onClose);
    barEl?.addEventListener('scroll', onClose);
    return () => {
      document.removeEventListener('pointerdown', onDoc, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onClose);
      barEl?.removeEventListener('scroll', onClose);
    };
  }, [onionPopOpen, mirrorPopOpen, viewPopOpen]);

  const hasRigOverlay = !!snap.rigOverlayKind && !snap.playing;
  const hasCurveDraft = !hasRigOverlay && snap.tool === 'curve' && snap.curveAnchorCount > 0 && !snap.playing;
  const hasBSplineDraft = !hasRigOverlay && snap.tool === 'bspline' && snap.bsplineNodeCount > 0 && !snap.playing;
  const hasDockedSelection = !hasRigOverlay && snap.hasSelection && !!snap.selection && !snap.playing;
  const showBrushOpts =
    !hasRigOverlay &&
    !hasCurveDraft &&
    !hasBSplineDraft &&
    !hasDockedSelection &&
    ['pen', 'eraser', 'curve', 'bspline', 'line', 'rect', 'ellipse'].includes(snap.tool);
  const showShapeFill = !hasRigOverlay && !hasDockedSelection && ['rect', 'ellipse', 'curve', 'bspline'].includes(snap.tool);
  const showShapeStroke =
    !hasRigOverlay && !hasDockedSelection && ['rect', 'ellipse', 'curve', 'bspline', 'line'].includes(snap.tool);

  const toolHint =
    !hasRigOverlay && !hasCurveDraft && !hasBSplineDraft && !hasDockedSelection && !showBrushOpts
      ? snap.tool === 'fill'
        ? 'Paint Bucket: click any region to fill'
        : snap.tool === 'pick'
          ? 'Eyedropper: click stage to sample color'
          : snap.tool === 'text'
            ? 'Text Tool: click stage to insert caption'
            : snap.tool === 'bubble'
              ? 'Speech Bubble: click stage to add comic bubble'
              : snap.tool === 'hand'
                ? 'Pan: drag canvas (or hold Space)'
                : snap.tool === 'lasso'
                  ? 'Lasso: draw around strokes to lift & edit'
                  : snap.tool === 'marq'
                    ? 'Marquee: drag box to lift & edit'
                    : 'Select: click an object or drag box'
      : null;

  const pickingLabel =
    snap.pickingMode === 'pivot'
      ? 'Click anywhere on canvas to set rotation pivot'
      : snap.pickingMode === 'cam'
        ? 'Drag anywhere on canvas to position camera focus'
        : snap.pickingMode === 'loop'
          ? 'Drag a rectangle around the art you want to loop-tween'
          : snap.pickingMode === 'lip'
            ? 'Click on canvas where the mouth should be placed'
            : null;

  const dockedBtn =
    'inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border border-transparent bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] cursor-pointer transition whitespace-nowrap shrink-0';

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-slate-100 dark:bg-[#141519] relative overflow-hidden">
      {/* Fixed-Height Single-Row Context & Object Property Bar — NEVER grows or shifts the canvas vertically */}
      <div
        ref={contextBarRef}
        className="h-10 px-2 sm:px-3 flex flex-nowrap items-center gap-1.5 bg-white/95 dark:bg-[#1c1e24]/95 border-b border-slate-200/80 dark:border-slate-800/80 text-xs shrink-0 select-none z-10 overflow-hidden"
      >
        <div
          ref={scrollBarRef}
          data-wheel-scope="true"
          className={`flex-1 min-w-0 h-full flex flex-nowrap items-center gap-1 sm:gap-1.5 overflow-x-auto overflow-y-hidden ${hasDockedSelection ? 'studio-scroll' : 'no-scrollbar'}`}
        >
        {hasRigOverlay ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center px-1.5 h-6 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider shrink-0">
              IK Rig · Drag Joint Pins
            </span>
            <button
              type="button"
              onClick={() => engine.stampCanvasRig(false)}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-semibold bg-[#e8472f] hover:bg-[#d13b24] text-white cursor-pointer shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Stamp Frame</span>
            </button>
            <button
              type="button"
              onClick={() => engine.stampCanvasRig(true)}
              className={dockedBtn}
              title="Stamp pose onto this frame and step to next frame"
            >
              <StepForward className="w-3.5 h-3.5 text-emerald-500" />
              <span>Stamp + Next</span>
            </button>
            <button
              type="button"
              onClick={() => engine.toggleRigAutoStamp()}
              className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium border cursor-pointer shrink-0 ${
                snap.rigOverlayAutoStamp
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-600 dark:text-slate-300'
              }`}
              title="Automatically stamp pose on every joint release"
            >
              <span>Auto-Stamp</span>
            </button>
            <button
              type="button"
              onClick={() => engine.closeCanvasRig()}
              className={dockedBtn}
              title="Exit on-canvas IK rig overlay (Esc)"
            >
              <X className="w-3.5 h-3.5" />
              <span>Done</span>
            </button>
          </div>
        ) : hasCurveDraft ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center px-1.5 h-6 rounded bg-blue-500/15 text-blue-600 dark:text-blue-300 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0">
              Curve Pen · <span className="font-mono-num ml-1">{snap.curveAnchorCount}</span> pts
            </span>
            <button
              type="button"
              onClick={() => engine.undoLastCurveAnchor()}
              className={dockedBtn}
              title="Remove last anchor point (Backspace)"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo Pt</span>
            </button>
            <button
              type="button"
              disabled={snap.curveAnchorCount < 2}
              onClick={() => engine.finishCurveStroke(false)}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-semibold bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-40 text-white cursor-pointer whitespace-nowrap shrink-0"
              title="Commit curve stroke (Enter or double-click)"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Finish Curve</span>
            </button>
            {snap.curveAnchorCount >= 3 && (
              <button
                type="button"
                onClick={() => engine.finishCurveStroke(true)}
                className={dockedBtn}
                title="Close path & fill (or click first green point / Shift+Enter)"
              >
                <span>Close Path</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => engine.cancelCurveStroke()}
              className={dockedBtn}
              title="Discard curve draft (Esc)"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        ) : hasBSplineDraft ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center px-1.5 h-6 rounded bg-blue-500/15 text-blue-600 dark:text-blue-300 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0">
              B-Spline · <span className="font-mono-num ml-1">{snap.bsplineNodeCount}</span> pts
            </span>
            <button
              type="button"
              onClick={() => engine.undoLastBSplineNode()}
              className={dockedBtn}
              title="Undo last drawn node (Ctrl+Z or Backspace)"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo Pt</span>
            </button>
            <button
              type="button"
              onClick={() => engine.toggleBSplineNextCorner()}
              className={`inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border cursor-pointer transition whitespace-nowrap shrink-0 ${
                snap.bsplineNextCorner
                  ? 'bg-amber-500/15 border-amber-500/45 text-amber-700 dark:text-amber-300'
                  : 'border-transparent bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
              }`}
              title="Next clicked node mode: Smooth floating CV vs Clamped Corner (or hold Shift+Click)"
            >
              <span>{snap.bsplineNextCorner ? 'Next: Corner' : 'Next: Smooth'}</span>
            </button>
            <button
              type="button"
              onClick={() => engine.toggleBSplineSelectedCorner()}
              className={`inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border cursor-pointer transition whitespace-nowrap shrink-0 ${
                snap.bsplineSelectedCorner
                  ? 'bg-amber-500/15 border-amber-500/45 text-amber-700 dark:text-amber-300'
                  : 'border-transparent bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
              }`}
              title="Convert selected node between Smooth CV and Clamped Corner (or Alt+Click node)"
            >
              <span>{snap.bsplineSelectedCorner ? 'Corner Pt' : 'Smooth Pt'}</span>
            </button>
            <button
              type="button"
              onClick={() => engine.deleteSelectedBSplineNode()}
              className={dockedBtn}
              title="Delete selected node (Del)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Del Pt</span>
            </button>
            {snap.bsplineNodeCount >= 3 && (
              <>
                <button
                  type="button"
                  onClick={() => engine.toggleBSplineClosed()}
                  className={`inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border cursor-pointer transition whitespace-nowrap shrink-0 ${
                    snap.bsplineClosed
                      ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                      : 'border-transparent bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
                  }`}
                  title="Preview shape closed or open while adjusting nodes"
                >
                  <span>{snap.bsplineClosed ? 'Closed' : 'Open'}</span>
                </button>
                <label className="hidden sm:flex items-center gap-1 h-7 px-2 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0">
                  <input
                    type="checkbox"
                    checked={snap.fillShape}
                    onChange={(e) => engine.setFillShape(e.target.checked)}
                    className="accent-[#e8472f]"
                  />
                  <span>Fill</span>
                </label>
              </>
            )}
            <button
              type="button"
              disabled={snap.bsplineNodeCount < 2}
              onClick={() => engine.finishBSplineStroke(snap.bsplineClosed)}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-semibold bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-40 text-white cursor-pointer whitespace-nowrap shrink-0"
              title="Commit B-Spline curve (Enter or double-click)"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Finish</span>
            </button>
            {snap.bsplineNodeCount >= 3 && !snap.bsplineClosed && (
              <button
                type="button"
                onClick={() => engine.finishBSplineStroke(true)}
                className={dockedBtn}
                title="Close & finish shape (click green start node or Shift+Enter)"
              >
                <span>Close &amp; Finish</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => engine.cancelBSplineStroke()}
              className={dockedBtn}
              title="Discard B-Spline draft (Esc)"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        ) : hasDockedSelection && snap.selection ? (
          <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 shrink-0">
            {snap.selection.hasShape && snap.selection.shapeClosed ? (
              <div className="inline-flex items-center gap-1 h-7 px-1.5 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] shrink-0">
                <button
                  type="button"
                  onClick={() => engine.setSelectionShape({ fill: !snap.selection!.shapeFill })}
                  title={
                    snap.selection.shapeFill
                      ? 'Click to remove fill (make transparent inside)'
                      : 'No Fill (Transparent) — click to fill'
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                >
                  <span>{snap.selection.shapeFill ? 'Fill' : 'No Fill'}</span>
                  {!snap.selection.shapeFill && (
                    <span className="w-4 h-4 rounded border border-slate-400/70 swatch-none inline-block shrink-0" />
                  )}
                </button>
                {snap.selection.shapeFill && (
                  <>
                    <input
                      type="color"
                      value={snap.selection.shapeFillColor}
                      onChange={(e) => engine.recolorSelection(e.target.value)}
                      onBlur={(e) => engine.commitRecentColor(e.target.value)}
                      aria-label="Selection fill color"
                      title={
                        snap.selection.shapeFillColor.toLowerCase() === '#ffffff'
                          ? 'Solid White fill (opaque — covers items below)'
                          : `Fill color: ${snap.selection.shapeFillColor}`
                      }
                      className="w-5 h-5 rounded border border-slate-300 dark:border-slate-500 cursor-pointer bg-transparent shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => engine.applyNoFill()}
                      title="Set No Fill (Transparent)"
                      aria-label="Set No Fill (Transparent)"
                      className="w-4 h-4 rounded border border-slate-300 dark:border-slate-600 swatch-none cursor-pointer hover:scale-110 transition shrink-0"
                    />
                  </>
                )}
              </div>
            ) : (
              <label
                className="inline-flex items-center gap-1 h-7 px-1.5 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                title="Object Color"
              >
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Color</span>
                <input
                  type="color"
                  value={
                    snap.selection.hasText
                      ? snap.selection.textColor
                      : snap.selection.hasShape
                        ? snap.selection.shapeColor
                        : snap.color
                  }
                  onChange={(e) => engine.recolorSelection(e.target.value)}
                  onBlur={(e) => engine.commitRecentColor(e.target.value)}
                  aria-label="Selection primary color"
                  className="w-5 h-5 rounded border border-slate-300 dark:border-slate-500 cursor-pointer bg-transparent shrink-0"
                />
              </label>
            )}
            {snap.selection.hasShape && snap.selection.shapeClosed && (
              <div className="inline-flex items-center gap-1 h-7 px-1.5 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] shrink-0">
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={snap.selection.shapeStroke}
                    onChange={(e) => engine.setSelectionShape({ stroke: e.target.checked })}
                    className="accent-[#e8472f]"
                  />
                  <span>Line</span>
                </label>
                {snap.selection.shapeStroke ? (
                  <input
                    type="color"
                    value={snap.selection.shapeColor}
                    onChange={(e) => engine.setSelectionShape({ color: e.target.value })}
                    onBlur={(e) => engine.commitRecentColor(e.target.value)}
                    aria-label="Shape outline color"
                    className="w-5 h-5 rounded border border-slate-300 dark:border-slate-500 cursor-pointer bg-transparent shrink-0"
                  />
                ) : (
                  <span
                    className="w-4 h-4 rounded border border-slate-400/70 swatch-none inline-block shrink-0"
                    title="No Outline"
                  />
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => engine.rotateSelectionBy(-90)}
              className={dockedBtn}
              title="Rotate -90°"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engine.rotateSelectionBy(90)}
              className={dockedBtn}
              title="Rotate +90°"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engine.alignSelectionOrientation('horizontal')}
              className={dockedBtn}
              title="Make Horizontal"
            >
              <MoveHorizontal className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engine.alignSelectionOrientation('vertical')}
              className={dockedBtn}
              title="Make Vertical"
            >
              <MoveVertical className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engine.flipSelection('h')}
              className={dockedBtn}
              title="Flip horizontal"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engine.flipSelection('v')}
              className={dockedBtn}
              title="Flip vertical"
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={snap.selection.zCount <= 1 || snap.selection.zIndex <= 0}
              onClick={() => engine.reorderSelection('backward')}
              className={`${dockedBtn} disabled:opacity-35 disabled:pointer-events-none`}
              title="Send Backward"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={snap.selection.zCount <= 1 || snap.selection.zIndex >= snap.selection.zCount - 1}
              onClick={() => engine.reorderSelection('forward')}
              className={`${dockedBtn} disabled:opacity-35 disabled:pointer-events-none`}
              title="Bring Forward"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            {snap.selection.isGroup && snap.selection.isTempGroup && (
              <button type="button" onClick={() => engine.groupSelection()} className={dockedBtn} title="Group (Ctrl+G)">
                <Group className="w-3.5 h-3.5" />
                <span>Group</span>
              </button>
            )}
            {snap.selection.isGroup && (
              <button type="button" onClick={() => engine.ungroupSelection()} className={dockedBtn} title="Ungroup (Ctrl+Shift+G)">
                <Ungroup className="w-3.5 h-3.5" />
                <span>Ungroup</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => engine.toggleMotionArc()}
              className={`inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md text-xs font-medium border cursor-pointer transition shrink-0 ${
                snap.motionArcOn
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#2a2e38]'
              }`}
              title="Curved Bezier motion arc handle for Tween"
            >
              <Spline className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Arc</span>
            </button>
            <button
              type="button"
              onClick={() => void engine.saveSelectionAsAsset()}
              className={dockedBtn}
              title="Save selection to My Assets library"
              aria-label="Save to My Assets"
            >
              <Bookmark className="w-3.5 h-3.5 text-blue-500" />
            </button>
            <div className="w-px h-4 bg-slate-200/80 dark:bg-white/10 shrink-0 mx-0.5" />
            <button
              type="button"
              onClick={() => engine.cutSelection()}
              className={dockedBtn}
              title="Cut (Ctrl+X)"
              aria-label="Cut selection"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Cut</span>
            </button>
            <button
              type="button"
              onClick={() => engine.copySelection()}
              className={dockedBtn}
              title="Copy (Ctrl+C)"
              aria-label="Copy selection"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Copy</span>
            </button>
            <input
              type="text"
              value={snap.selection.objectName}
              onChange={(e) => engine.setSelectionName(e.target.value)}
              aria-label="Object name"
              className="hidden sm:block w-24 h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-xs font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-[#e8472f] shrink-0"
            />
          </div>
        ) : showBrushOpts ? (
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 shrink-0">
              <span>Size</span>
              <input
                type="range"
                min={1}
                max={80}
                value={snap.size}
                onChange={(e) => engine.setToolProp({ size: Number(e.target.value) })}
                className="w-16 sm:w-20"
              />
              <span className="font-mono-num w-6 text-right font-semibold text-slate-900 dark:text-white">
                {snap.size}
              </span>
            </label>

            <label
              className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 shrink-0"
              title={
                snap.tool === 'eraser'
                  ? '100% erases completely · lower opacity fades softly per stroke'
                  : 'Stroke opacity'
              }
            >
              <span>{snap.tool === 'eraser' ? 'Erase' : 'Opacity'}</span>
              <input
                type="range"
                min={5}
                max={100}
                value={snap.alphaPct}
                onChange={(e) => engine.setToolProp({ alphaPct: Number(e.target.value) })}
                aria-label={snap.tool === 'eraser' ? 'Eraser opacity' : 'Opacity'}
                className="w-14 sm:w-16"
              />
              <span className="font-mono-num w-8 text-right">{snap.alphaPct}%</span>
            </label>

            {snap.tool === 'pen' && (
              <>
                <select
                  value={snap.brush}
                  onChange={(e) => engine.setToolProp({ brush: e.target.value as BrushId })}
                  aria-label="Brush preset"
                  className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-800 dark:text-slate-100 text-xs shrink-0"
                >
                  {BRUSHES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>

                <label className="hidden md:flex items-center gap-1.5 text-slate-600 dark:text-slate-300 shrink-0">
                  <span>Smooth</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={snap.smooth}
                    onChange={(e) => engine.setToolProp({ smooth: Number(e.target.value) })}
                    className="w-16"
                  />
                </label>

                <label className="hidden md:flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0">
                  <input
                    type="checkbox"
                    checked={snap.pressureOn}
                    onChange={(e) => engine.setToolProp({ press: e.target.checked })}
                    className="accent-[#e8472f]"
                  />
                  <span>Pressure</span>
                </label>

                {snap.objMode && (
                  <div className="flex items-center gap-1 pl-1 border-l border-slate-200 dark:border-slate-700 shrink-0">
                    <label className="flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0">
                      <input
                        type="checkbox"
                        checked={snap.penOutlineOn}
                        onChange={(e) => engine.setPenOutline({ on: e.target.checked })}
                        className="accent-[#e8472f]"
                      />
                      <span>Outline</span>
                    </label>
                    {snap.penOutlineOn && (
                      <>
                        <input
                          type="color"
                          value={snap.penOutlineColor}
                          onChange={(e) => engine.setPenOutline({ color: e.target.value })}
                          aria-label="Stroke outline color"
                          className="w-5 h-5 rounded border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent shrink-0"
                        />
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={snap.penOutlineWidth}
                          onChange={(e) => engine.setPenOutline({ width: Number(e.target.value) })}
                          aria-label="Stroke outline width"
                          className="w-10 h-6 px-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num text-[11px] text-slate-800 dark:text-slate-100 shrink-0"
                        />
                      </>
                    )}
                  </div>
                )}
              </>
            )}

            {snap.tool === 'fill' && (
              <>
                <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 shrink-0">
                  <span>Tol</span>
                  <input
                    type="range"
                    min={8}
                    max={160}
                    value={snap.fillTol}
                    onChange={(e) => engine.setFillOptions({ tolerance: Number(e.target.value) })}
                    className="w-14 sm:w-16"
                    aria-label="Fill tolerance"
                  />
                  <span className="font-mono-num w-6 text-right">{snap.fillTol}</span>
                </label>
                <label className="flex items-center gap-1 text-slate-600 dark:text-slate-300 shrink-0">
                  <span>Gap</span>
                  <select
                    value={snap.fillGapClose}
                    onChange={(e) => engine.setFillOptions({ gapClose: Number(e.target.value) })}
                    aria-label="Fill gap closing"
                    className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-800 dark:text-slate-100 text-xs shrink-0"
                  >
                    <option value={0}>Off</option>
                    <option value={1}>1px</option>
                    <option value={2}>2px</option>
                    <option value={3}>3px</option>
                  </select>
                </label>
              </>
            )}

            {showShapeStroke && (
              <div className="flex items-center gap-1 pl-1 border-l border-slate-200 dark:border-slate-700 shrink-0">
                {snap.tool !== 'line' ? (
                  <label className="flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0">
                    <input
                      type="checkbox"
                      checked={snap.outlineShape}
                      onChange={(e) => engine.setOutlineShape(e.target.checked)}
                      className="accent-[#e8472f]"
                    />
                    <span>Outline</span>
                  </label>
                ) : (
                  <span className="text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">Color</span>
                )}
                <input
                  type="color"
                  value={snap.color}
                  onChange={(e) => engine.setColor(e.target.value, false)}
                  onBlur={(e) => engine.commitRecentColor(e.target.value)}
                  aria-label="Outline color"
                  title="Outline color"
                  className="w-5 h-5 rounded border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent shrink-0"
                />
              </div>
            )}

            {showShapeFill && (
              <div className="flex items-center gap-1 pl-1 border-l border-slate-200 dark:border-slate-700 shrink-0">
                <label className="flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0">
                  <input
                    type="checkbox"
                    checked={snap.fillShape}
                    onChange={(e) => engine.setFillShape(e.target.checked)}
                    className="accent-[#e8472f]"
                  />
                  <span>{snap.fillShape ? 'Fill' : 'No Fill'}</span>
                </label>
                {snap.fillShape ? (
                  <input
                    type="color"
                    value={snap.fillColor}
                    onChange={(e) => engine.setFillColor(e.target.value, false)}
                    onBlur={(e) => engine.commitRecentColor(e.target.value)}
                    aria-label="Shape fill color"
                    title={
                      snap.fillColor.toLowerCase() === '#ffffff'
                        ? 'Solid White fill (opaque)'
                        : `Fill color: ${snap.fillColor}`
                    }
                    className="w-5 h-5 rounded border border-slate-300 dark:border-slate-500 cursor-pointer bg-transparent shrink-0"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => engine.setFillShape(true)}
                    title="Transparent (No Fill) — click to enable fill"
                    className="w-4 h-4 rounded border border-slate-400/70 swatch-none cursor-pointer shrink-0"
                  />
                )}
              </div>
            )}

            {snap.tool === 'curve' && (
              <span className="hidden lg:inline text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                Click/drag points · Click start to close · Ctrl+Z undo · Enter finish
              </span>
            )}
            {snap.tool === 'bspline' && (
              <span className="hidden lg:inline text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                Click smooth points · Shift+Click corner · Drag nodes · Ctrl+Z undo · Double-click/Enter finish
              </span>
            )}
          </div>
        ) : (
          toolHint && (
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              {toolHint}
            </span>
          )
        )}

        </div>

        {/* Stationary Right Controls: Always-visible Selection Actions when an object is selected, otherwise Mode & View Toggles */}
        <div className="flex flex-nowrap items-center gap-1 shrink-0 pl-1.5 border-l border-slate-200/70 dark:border-slate-800/80">
        {hasDockedSelection && snap.selection && (
          <>
            <button
              type="button"
              onClick={() => engine.duplicateSelection()}
              className={dockedBtn}
              title="Duplicate (Ctrl+D)"
              aria-label="Duplicate selection"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Dup</span>
            </button>
            <button
              type="button"
              onClick={() => engine.deleteSelection()}
              className="inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg text-xs font-semibold border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/55 cursor-pointer transition whitespace-nowrap shrink-0"
              title="Delete (Del)"
              aria-label="Delete selection"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Delete</span>
            </button>
            {onOpenInspectorProps && (
              <button
                type="button"
                onClick={onOpenInspectorProps}
                className={`${dockedBtn} ${inspectorOpen ? '' : 'ring-1 ring-[#e8472f]/40 text-[#e8472f]'}`}
                title="Open Object Properties & Tween"
                aria-label="Object Properties"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Props</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => engine.commitFloat()}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-semibold bg-[#e8472f] hover:bg-[#d13b24] text-white cursor-pointer transition whitespace-nowrap shrink-0"
              title="Done placing (Enter)"
              aria-label="Done placing"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Done</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => engine.toggleCheckerBg()}
          title={
            snap.paperBg === 'checker'
              ? 'Transparent checkerboard preview ON (click for white paper)'
              : 'Preview transparency with checkerboard (distinguishes white vs no fill)'
          }
          aria-label="Toggle transparency checkerboard preview"
          className={`${hasDockedSelection ? 'hidden lg:inline-flex' : 'hidden sm:inline-flex'} items-center gap-1 h-7 px-1.5 rounded-lg border transition cursor-pointer shrink-0 ${
            snap.paperBg === 'checker'
              ? 'border-[#e8472f]/60 bg-[#e8472f]/10 text-[#e8472f]'
              : 'border-transparent bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/[0.11]'
          }`}
        >
          <span className="w-4 h-4 rounded-sm border border-slate-400/70 canvas-checker block shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => engine.setObjMode(!snap.objMode)}
          title="Objects mode keeps every stroke/shape individually movable & tweenable"
          className={`${hasDockedSelection ? 'hidden xl:inline-flex' : 'inline-flex'} items-center gap-1 h-7 px-2 sm:px-2.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap shrink-0 ${
            snap.objMode
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
              : 'bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-200/80'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span className="sm:hidden">{snap.objMode ? 'Obj' : 'Raster'}</span>
          <span className="hidden sm:inline">{snap.objMode ? 'Objects: On' : 'Raster Mode'}</span>
        </button>

        {/* Mobile (< md): Calm Stage View Popover for Mirror, Snap, Grid, Guides */}
        <div ref={viewPopRef} className={`${hasDockedSelection ? 'hidden' : 'relative md:hidden'} shrink-0`}>
          <button
            type="button"
            onClick={() => setViewPopOpen((v) => !v)}
            title="Mirror, Snap, Grid, Guides & Transparency"
            className={`inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border cursor-pointer shrink-0 ${
              snap.symmetryOn || snap.snapGuidesOn || snap.gridMode !== 'off' || snap.safeGuides || snap.paperBg === 'checker'
                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/35'
                : 'border-transparent bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View</span>
          </button>
          {viewPopOpen && (
            <ViewportPopover
              anchorRef={viewPopRef}
              innerRef={viewMenuRef}
              placement="bottom"
              align="end"
              widthPx={216}
              className="p-2 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl grid grid-cols-2 gap-1.5 text-xs"
            >
              <button
                type="button"
                onClick={() => engine.toggleSymmetry()}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl font-medium cursor-pointer ${
                  snap.symmetryOn
                    ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                    : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
                <span>Mirror</span>
              </button>
              <button
                type="button"
                onClick={() => engine.toggleSnapGuides()}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl font-medium cursor-pointer ${
                  snap.snapGuidesOn
                    ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300'
                    : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                }`}
              >
                <Magnet className="w-3.5 h-3.5" />
                <span>Snap</span>
              </button>
              <button
                type="button"
                onClick={() => engine.cycleGridMode()}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl font-medium cursor-pointer ${
                  snap.gridMode !== 'off'
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                    : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
                <span>{snap.gridMode === 'thirds' ? '3rds' : snap.gridMode === 'grid' ? 'Grid On' : 'Grid'}</span>
              </button>
              <button
                type="button"
                onClick={() => engine.toggleSafeGuides()}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl font-medium cursor-pointer ${
                  snap.safeGuides
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300'
                    : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                }`}
              >
                <Frame className="w-3.5 h-3.5" />
                <span>Guides</span>
              </button>
              <button
                type="button"
                onClick={() => engine.toggleCheckerBg()}
                className={`col-span-2 flex items-center gap-2 px-2.5 py-2 rounded-xl font-medium cursor-pointer ${
                  snap.paperBg === 'checker'
                    ? 'bg-[#e8472f]/12 text-[#e8472f]'
                    : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="w-4 h-4 rounded-sm border border-slate-400/70 canvas-checker block shrink-0" />
                <span>Transparency Checker</span>
              </button>
              {snap.symmetryOn && (
                <>
              <div className="col-span-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => engine.resetSymmetryAxis()}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl font-medium cursor-pointer bg-violet-500/12 text-violet-700 dark:text-violet-300"
                >
                  <span>Center Line</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    engine.setSymmetryOrientation(Math.abs(snap.symmetryAngleDeg - 90) < 20 ? 'vertical' : 'horizontal')
                  }
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl font-medium cursor-pointer bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200"
                >
                  <span>{Math.abs(snap.symmetryAngleDeg - 90) < 20 ? 'Make Vert' : 'Make Horiz'}</span>
                </button>
              </div>
                </>
              )}
            </ViewportPopover>
          )}
        </div>

        {/* Desktop/Tablet (md+): Direct View Toggles */}
        <div ref={mirrorPopRef} className="hidden md:flex relative items-center rounded-lg overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => engine.toggleSymmetry()}
            title="Mirror Symmetry (Y) — drag the violet handle on canvas to move or tilt"
            className={`inline-flex items-center gap-1 h-7 px-2 text-xs font-medium border cursor-pointer shrink-0 ${
              snap.symmetryOn
                ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35 rounded-l-lg'
                : 'bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-200/80 dark:hover:bg-white/[0.11] rounded-lg'
            }`}
          >
            <FlipHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Mirror</span>
          </button>
          {snap.symmetryOn && (
            <button
              type="button"
              onClick={() => setMirrorPopOpen((v) => !v)}
              title="Mirror line position & angle settings"
              aria-label="Mirror line settings"
              className="inline-flex items-center justify-center h-7 px-1.5 border-l border-violet-500/25 bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-500/25 cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>
          )}
          {mirrorPopOpen && snap.symmetryOn && (
            <ViewportPopover
              anchorRef={mirrorPopRef}
              innerRef={mirrorMenuRef}
              placement="bottom"
              align="end"
              widthPx={240}
              className="p-3 rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">Mirror Axis</span>
                <button
                  type="button"
                  onClick={() => {
                    engine.toggleSymmetry();
                    setMirrorPopOpen(false);
                  }}
                  className="text-[11px] font-semibold text-[#e8472f] cursor-pointer"
                >
                  Turn Off
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => engine.setSymmetryOrientation('vertical')}
                  className={`h-7 rounded-lg font-medium cursor-pointer border ${
                    snap.symmetryAngleDeg === 0
                      ? 'bg-violet-500/15 border-violet-500/40 text-violet-700 dark:text-violet-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Vertical (0°)
                </button>
                <button
                  type="button"
                  onClick={() => engine.setSymmetryOrientation('horizontal')}
                  className={`h-7 rounded-lg font-medium cursor-pointer border ${
                    snap.symmetryAngleDeg === 90
                      ? 'bg-violet-500/15 border-violet-500/40 text-violet-700 dark:text-violet-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Horizontal (90°)
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                <span>
                  X {snap.symmetryX} · Y {snap.symmetryY}
                </span>
                <span>{snap.symmetryAngleDeg}°</span>
              </div>
              <button
                type="button"
                onClick={() => engine.resetSymmetryAxis()}
                className="w-full h-7 rounded-lg bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Reset to Canvas Center
              </button>
              <p className="text-[10px] leading-snug text-slate-400">
                Drag the violet crosshair grip on canvas to move the mirror line anywhere, or drag the knob to tilt it.
              </p>
            </ViewportPopover>
          )}
        </div>

        <button
          type="button"
          onClick={() => engine.toggleSnapGuides()}
          title="Smart alignment snap guides when moving objects (hold Alt to bypass)"
          className={`hidden md:inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border cursor-pointer shrink-0 ${
            snap.snapGuidesOn
              ? 'bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/35'
              : 'bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-200/80 dark:hover:bg-white/[0.11]'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Snap</span>
        </button>

        <button
          type="button"
          onClick={() => engine.cycleGridMode()}
          title="Cycle grid overlay: Off / Studio Grid / Rule of Thirds"
          className={`hidden md:inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border cursor-pointer shrink-0 ${
            snap.gridMode !== 'off'
              ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/35'
              : 'bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-200/80 dark:hover:bg-white/[0.11]'
          }`}
        >
          <Grid3x3 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline whitespace-nowrap">
            {snap.gridMode === 'thirds' ? '3rds' : 'Grid'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => engine.toggleSafeGuides()}
          title="Safe-area guides & center crosshair"
          className={`hidden md:inline-flex items-center gap-1 h-7 px-2 rounded-lg text-xs font-medium border cursor-pointer shrink-0 ${
            snap.safeGuides
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/35'
              : 'bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-200/80 dark:hover:bg-white/[0.11]'
          }`}
        >
          <Frame className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Guides</span>
        </button>

        {/* Onion Skin + Settings Popover (hidden on < sm while selecting to keep tool controls usable) */}
        <div ref={onionPopRef} className={`${hasDockedSelection ? 'hidden sm:flex' : 'flex'} relative items-center rounded-lg overflow-hidden shrink-0`}>
          <button
            type="button"
            onClick={() => engine.setOnion(!snap.onion)}
            title="Toggle Onion Skin (K)"
            className={`inline-flex items-center gap-1 h-7 px-2 text-xs font-medium border cursor-pointer ${
              snap.onion
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35 rounded-l-lg'
                : 'bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-200/80 dark:hover:bg-white/[0.11]'
            }`}
          >
            <span>Onion</span>
          </button>
          <button
            type="button"
            onClick={() => setOnionPopOpen((v) => !v)}
            title="Onion skin frames & opacity"
            aria-label="Onion skin settings"
            className="inline-flex items-center justify-center h-7 px-1.5 border-l border-slate-200/70 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" />
          </button>
          {onionPopOpen && (
            <ViewportPopover
              anchorRef={onionPopRef}
              innerRef={onionMenuRef}
              placement="bottom"
              align="end"
              widthPx={256}
              className="p-3 rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">Onion Skin</span>
                <button
                  type="button"
                  onClick={() => engine.setOnion(!snap.onion)}
                  className="text-[11px] font-semibold text-[#e8472f] cursor-pointer"
                >
                  {snap.onion ? 'Turn Off' : 'Turn On'}
                </button>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <input
                      type="color"
                      value={snap.onionPrevColor}
                      onChange={(e) => engine.setOnionAdvanced({ on: true, prevColor: e.target.value })}
                      aria-label="Previous frame onion skin tint"
                      className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>Previous frames</span>
                  </span>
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
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <input
                      type="color"
                      value={snap.onionNextColor}
                      onChange={(e) => engine.setOnionAdvanced({ on: true, nextColor: e.target.value })}
                      aria-label="Next frame onion skin tint"
                      className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>Next frames</span>
                  </span>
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
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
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
            </ViewportPopover>
          )}
        </div>
        </div>
      </div>

      {/* Stage Viewport Wrapper */}
      <div className="relative flex-1 min-h-0 flex">
        {/* Floating Interactive Picking Banner (overlays stage without shifting canvas vertically) */}
        {pickingLabel && (
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-1rem)] px-3 py-1.5 rounded-xl bg-blue-600/95 text-white border border-blue-500 shadow-lg text-xs font-semibold flex items-center gap-2 select-none backdrop-blur-sm">
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{pickingLabel}</span>
            <button
              type="button"
              onClick={() => engine.setPickingMode(null)}
              className="px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-[11px] cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
        )}
        {/* Stage Viewport */}
        <div
          ref={viewRef}
          data-canvas-stage="true"
          onContextMenu={(e) => e.preventDefault()}
          onMouseDown={(e) => {
            if (e.button === 1 || e.button === 2) e.preventDefault();
          }}
          onAuxClick={(e) => {
            if (e.button === 1 || e.button === 2) e.preventDefault();
          }}
          onPointerDown={(e) => engine.onStagePointerDown(e.nativeEvent)}
          onPointerMove={(e) => engine.onStagePointerMove(e.nativeEvent)}
          onPointerUp={(e) => engine.onStagePointerUp(e.nativeEvent)}
          onPointerCancel={(e) => engine.onStagePointerUp(e.nativeEvent)}
          onPointerLeave={() => engine.onStagePointerLeave()}
          onDoubleClick={(e) => engine.onStageDoubleClick(e.nativeEvent)}
          className={`flex-1 relative overflow-hidden touch-none select-none ${
            snap.tool === 'hand' || engine.spaceDown
              ? 'cursor-grab active:cursor-grabbing'
              : snap.tool === 'sel'
                ? 'cursor-default'
                : 'cursor-crosshair'
          }`}
        >
          <div
            ref={stageRef}
            className={`absolute top-0 left-0 origin-top-left will-change-transform shadow-[0_12px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.55)] ring-1 ring-black/10 dark:ring-white/10 ${
              snap.paperBg === 'cream'
                ? 'bg-[#faf3e3]'
                : snap.paperBg === 'slate'
                  ? 'bg-[#1e2430]'
                  : snap.paperBg === 'checker'
                    ? 'canvas-checker'
                    : 'bg-white'
            }`}
          >
            <canvas ref={paperRef} className="absolute inset-0 pointer-events-none block" />
            <canvas ref={compRef} className="absolute inset-0 pointer-events-none block" />
            <canvas ref={onionRef} className="absolute inset-0 pointer-events-none block" />
            <canvas ref={liveRef} className="absolute inset-0 pointer-events-none block" />
          </div>
          <canvas ref={uiRef} className="absolute inset-0 w-full h-full pointer-events-none block z-[5]" />
        </div>

        {/* Bottom-left Stage Status & Zoom HUD */}
        <div className="absolute bottom-2.5 left-2 sm:left-2.5 z-10 h-8 flex items-center gap-0.5 sm:gap-1 px-1 sm:px-2.5 rounded-xl bg-white/92 dark:bg-[#191b22]/92 border border-slate-200/70 dark:border-white/10 shadow-lg backdrop-blur-md text-xs select-none max-w-[calc(100%-5.25rem)] sm:max-w-none overflow-hidden">
          <button
            type="button"
            onClick={() => engine.zoomStep(0.8)}
            title="Zoom out (Ctrl+-)"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#2a2e38] text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span ref={zoomHudRef} className={`${snap.soloLayerIndex != null ? 'hidden sm:inline' : 'inline'} font-mono-num text-[11px] font-semibold px-0.5 sm:px-1 text-slate-700 dark:text-slate-200 shrink-0`}>
            {Math.round(snap.zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => engine.zoomStep(1.25)}
            title="Zoom in (Ctrl+=)"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#2a2e38] text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => engine.fitZoom(true)}
            title="Fit stage to viewport (Ctrl+0)"
            className="inline-flex items-center gap-1 px-1 sm:px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-[#2a2e38] text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <Maximize className="w-3 h-3" />
            <span className="hidden sm:inline">Fit</span>
          </button>
          <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
          <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            F{snap.frameIndex + 1}/{snap.frameCount}
            <span className="hidden sm:inline"> · {snap.memMb.toFixed(1)} MB</span>
          </span>
          {snap.soloLayerIndex != null && (
            <button
              type="button"
              onClick={() => engine.toggleLayerSolo(snap.soloLayerIndex!)}
              title="Layer Solo active — click to exit"
              className="ml-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              Solo
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
