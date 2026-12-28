import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioWaveform,
  Bookmark,
  Bot,
  Camera,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Mic,
  MicOff,
  Minimize2,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Repeat,
  Repeat2,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  Table2,
  Trash2,
  Undo2,
  Ungroup,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { EngineSnapshot, FrameData, FrameGroup, WaveformStyle } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { ViewportPopover } from './ViewportPopover';

export type ActiveDrawer =
  | null
  | 'sound'
  | 'multiaud'
  | 'lipsync'
  | 'fx'
  | 'camera'
  | 'loop'
  | 'templates'
  | 'character'
  | 'rig'
  | 'script'
  | 'ai'
  | 'assets'
  | 'sfx';

interface TimelineDockProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  uiMode?: 'minimal' | 'classic' | 'desktop';
  frameHeight?: number;
  activeDrawer: ActiveDrawer;
  onToggleDrawer: (d: ActiveDrawer) => void;
  onOpenLayers?: () => void;
  onImportImage?: () => void;
  onImportVideo?: () => void;
  onLongPressHint?: (msg: string) => void;
}

const COL_GAP = 6;
const COL_WIDTHS = [64, 80, 96, 116, 140];
const SAMPLES_PER_FRAME = 16;
const WAVE_ROW_HEIGHT = 36;

const WAVE_STYLES: { id: WaveformStyle; label: string }[] = [
  { id: 'bars', label: 'Bars' },
  { id: 'line', label: 'Line' },
  { id: 'mirrored', label: 'Mirror' },
];

type TimelineRenderItem =
  | { kind: 'frame'; frameIdx: number; slotX: number; slotW: number; group: FrameGroup | null; isGroupStart: boolean; isGroupEnd: boolean }
  | { kind: 'collapsed-group'; group: FrameGroup; frameIndices: number[]; slotX: number; slotW: number };

let thumbScratchCanvas: HTMLCanvasElement | null = null;
function getThumbScratchCanvas(width: number, height: number): HTMLCanvasElement {
  if (!thumbScratchCanvas) {
    thumbScratchCanvas = document.createElement('canvas');
  }
  if (thumbScratchCanvas.width !== width || thumbScratchCanvas.height !== height) {
    thumbScratchCanvas.width = width;
    thumbScratchCanvas.height = height;
  }
  return thumbScratchCanvas;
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
    if (engine.paperBg === 'checker') {
      const sz = 6;
      for (let y = 0; y < cv.height; y += sz) {
        for (let x = 0; x < cv.width; x += sz) {
          g.fillStyle = ((x / sz + y / sz) & 1) === 0 ? '#ffffff' : '#dce2ea';
          g.fillRect(x, y, sz, sz);
        }
      }
    } else {
      g.fillStyle = engine.paperBg === 'slate' ? '#1e2430' : engine.paperBg === 'cream' ? '#faf3e3' : '#ffffff';
      g.fillRect(0, 0, cv.width, cv.height);
    }
    const tmp = getThumbScratchCanvas(width, height);
    engine.drawFrame(frame, index, tmp, false);
    g.drawImage(tmp, 0, 0, cv.width, cv.height);
  }, [engine, frame, index, width, height, tickKey]);

  return <canvas ref={cvRef} width={96} height={54} className="w-full h-full object-contain block pointer-events-none" />;
});

export const TimelineDock: React.FC<TimelineDockProps> = ({
  engine,
  snap,
  uiMode = 'classic',
  activeDrawer,
  onToggleDrawer,
  onOpenLayers,
  onImportImage,
  onImportVideo,
  onLongPressHint,
  frameHeight,
}) => {
  const isMinimal = uiMode === 'minimal';
  const cardH = Math.max(42, Math.min(180, Math.round(frameHeight ?? 54)));
  const cardScale = cardH / 54;
  const waveRef = useRef<HTMLCanvasElement>(null);
  const mobileWaveRef = useRef<HTMLCanvasElement>(null);
  const timelineWaveRef = useRef<HTMLCanvasElement>(null);
  const trackWrapRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const audInputRef = useRef<HTMLInputElement>(null);
  const frameMenuRef = useRef<HTMLDivElement>(null);
  const frameMenuPopRef = useRef<HTMLDivElement>(null);
  const mobileTimingBtnRef = useRef<HTMLButtonElement>(null);
  const row3MenuRef = useRef<HTMLDivElement>(null);
  const row3MenuPopRef = useRef<HTMLDivElement>(null);
  const framePopupRef = useRef<HTMLDivElement>(null);
  const groupPopupRef = useRef<HTMLDivElement>(null);

  // FlipaClip-style Frame Popup
  const [framePopup, setFramePopup] = useState<{ index: number; x: number; y: number } | null>(null);
  const [frameDurSubOpen, setFrameDurSubOpen] = useState(false);
  const [frameDurUnit, setFrameDurUnit] = useState<'frames' | 'seconds'>('frames');
  const [frameDurDraft, setFrameDurDraft] = useState('1');

  // FlipaClip-style Group Popup
  const [groupPopup, setGroupPopup] = useState<{ groupId: string; x: number; y: number } | null>(null);
  const [groupSubView, setGroupSubView] = useState<'main' | 'rename' | 'duration'>('main');
  const [groupRenameDraft, setGroupRenameDraft] = useState('');
  const [groupDurUnit, setGroupDurUnit] = useState<'frames' | 'seconds'>('frames');
  const [groupDurDraft, setGroupDurDraft] = useState('1');

  // Drag-add frames state
  const [dragAddState, setDragAddState] = useState<{
    baseIdx: number;
    startClientX: number;
    addedCount: number;
  } | null>(null);

  // Long-press drag-to-reorder frames state (works in both Minimal & Classic)
  const [reorderDrag, setReorderDrag] = useState<{
    fromIdx: number;
    overIdx: number;
    curX: number;
    curY: number;
  } | null>(null);
  const reorderTimerRef = useRef<number | null>(null);
  const reorderStartRef = useRef<{ idx: number; pointerId: number; x: number; y: number } | null>(null);
  const reorderActiveRef = useRef<{ fromIdx: number; overIdx: number; pointerId: number } | null>(null);
  const suppressFrameClickRef = useRef(false);
  const reorderFrameRectsRef = useRef<{ x: number; w: number }[]>([]);
  const onLongPressHintRef = useRef(onLongPressHint);
  onLongPressHintRef.current = onLongPressHint;

  const [frameMenuOpen, setFrameMenuOpen] = useState(false);
  const [mobileTimingOpen, setMobileTimingOpen] = useState(false);
  const [row3Menu, setRow3Menu] = useState<'audio' | 'fx' | 'cast' | 'media' | null>(null);
  const [row3AnchorRect, setRow3AnchorRect] = useState<{ left: number; right: number; top: number; bottom: number } | null>(null);
  const [framePopupCoords, setFramePopupCoords] = useState<{ left: number; top: number }>({ left: 8, top: 8 });
  const [groupPopupCoords, setGroupPopupCoords] = useState<{ left: number; top: number }>({ left: 8, top: 8 });
  const [bulkHold, setBulkHold] = useState(2);
  const [showXSheet, setShowXSheet] = useState(false);
  const [classicView, setClassicView] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tw-timeline-classic') === '1';
    } catch {
      return false;
    }
  });
  const toggleClassicView = () => {
    setClassicView((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tw-timeline-classic', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };
  const [colWidthIdx, setColWidthIdx] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 1 : 2
  ); // 80px on phones, 96px on larger screens
  const [dragHandle, setDragHandle] = useState<'start' | 'end' | null>(null);
  const waveScrubbingRef = useRef(false);

  const colW = Math.round((COL_WIDTHS[colWidthIdx] ?? 96) * cardScale);
  const colPitch = colW + COL_GAP;

  // Build unified coordinate layout across expanded frames and collapsed groups
  const timelineLayout = useMemo(() => {
    const items: TimelineRenderItem[] = [];
    const frameRects: { x: number; w: number }[] = new Array(snap.frameCount);
    const groupRects: { group: FrameGroup; x: number; w: number; start: number; end: number; count: number }[] = [];
    const groupMap = new Map<string, FrameGroup>();
    snap.frameGroups.forEach((g) => groupMap.set(g.id, g));

    let curX = 0;
    let i = 0;
    while (i < engine.frames.length) {
      const f = engine.frames[i];
      const gid = f?.groupId || null;
      const grp = gid ? groupMap.get(gid) || null : null;

      if (grp) {
        let end = i;
        while (end + 1 < engine.frames.length && engine.frames[end + 1]?.groupId === grp.id) {
          end++;
        }
        const indices: number[] = [];
        for (let k = i; k <= end; k++) indices.push(k);

        if (grp.collapsed) {
          const slotX = curX;
          const slotW = colW;
          items.push({ kind: 'collapsed-group', group: grp, frameIndices: indices, slotX, slotW });
          const subW = slotW / indices.length;
          indices.forEach((fi, k) => {
            frameRects[fi] = { x: slotX + k * subW, w: subW };
          });
          groupRects.push({ group: grp, x: slotX, w: slotW, start: i, end, count: indices.length });
          curX += slotW + COL_GAP;
        } else {
          const gStartX = curX;
          indices.forEach((fi, k) => {
            const sx = curX;
            items.push({
              kind: 'frame',
              frameIdx: fi,
              slotX: sx,
              slotW: colW,
              group: grp,
              isGroupStart: k === 0,
              isGroupEnd: k === indices.length - 1,
            });
            frameRects[fi] = { x: sx, w: colW };
            curX += colW + COL_GAP;
          });
          const gW = curX - COL_GAP - gStartX;
          groupRects.push({ group: grp, x: gStartX, w: gW, start: i, end, count: indices.length });
        }
        i = end + 1;
      } else {
        items.push({
          kind: 'frame',
          frameIdx: i,
          slotX: curX,
          slotW: colW,
          group: null,
          isGroupStart: false,
          isGroupEnd: false,
        });
        frameRects[i] = { x: curX, w: colW };
        curX += colW + COL_GAP;
        i++;
      }
    }

    const totalW = Math.max(0, curX - (items.length > 0 ? COL_GAP : 0));
    return { items, frameRects, groupRects, totalW };
  }, [engine.frames, snap.frameCount, snap.frameGroups, snap.memMb, colW]);

  const trackW = timelineLayout.totalW;
  reorderFrameRectsRef.current = timelineLayout.frameRects;

  useEffect(() => {
    const clearTimer = () => {
      if (reorderTimerRef.current !== null) {
        window.clearTimeout(reorderTimerRef.current);
        reorderTimerRef.current = null;
      }
    };

    const hitTestFrameIdx = (clientX: number): number | null => {
      const wrap = trackWrapRef.current;
      const rects = reorderFrameRectsRef.current;
      if (!wrap || rects.length === 0) return null;
      const localX = clientX - wrap.getBoundingClientRect().left;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let idx = 0; idx < rects.length; idx++) {
        const r = rects[idx];
        if (!r) continue;
        if (localX >= r.x && localX <= r.x + r.w) return idx;
        const center = r.x + r.w / 2;
        const dist = Math.abs(localX - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      }
      return bestIdx;
    };

    const onMove = (e: PointerEvent) => {
      const active = reorderActiveRef.current;
      if (active && e.pointerId === active.pointerId) {
        e.preventDefault();
        e.stopPropagation();
        const strip = stripRef.current;
        if (strip) {
          const sr = strip.getBoundingClientRect();
          const edge = 44;
          if (e.clientX < sr.left + edge) {
            strip.scrollLeft -= Math.min(18, Math.max(4, (sr.left + edge - e.clientX) * 0.45));
          } else if (e.clientX > sr.right - edge) {
            strip.scrollLeft += Math.min(18, Math.max(4, (e.clientX - (sr.right - edge)) * 0.45));
          }
        }
        const hit = hitTestFrameIdx(e.clientX);
        const overIdx = hit !== null ? hit : active.overIdx;
        active.overIdx = overIdx;
        setReorderDrag({
          fromIdx: active.fromIdx,
          overIdx,
          curX: e.clientX,
          curY: e.clientY,
        });
        return;
      }

      const start = reorderStartRef.current;
      if (start && e.pointerId === start.pointerId) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
          clearTimer();
          reorderStartRef.current = null;
        } else {
          start.x = e.clientX;
          start.y = e.clientY;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (reorderActiveRef.current) {
        e.preventDefault();
      }
    };

    const onEnd = (e: PointerEvent) => {
      const start = reorderStartRef.current;
      if (start && e.pointerId === start.pointerId) {
        clearTimer();
        reorderStartRef.current = null;
      }

      const active = reorderActiveRef.current;
      if (active && e.pointerId === active.pointerId) {
        reorderActiveRef.current = null;
        setReorderDrag(null);
        if (e.type === 'pointerup' && active.overIdx !== active.fromIdx) {
          engine.moveFrameTo(active.fromIdx, active.overIdx);
          onLongPressHintRef.current?.(`Moved frame ${active.fromIdx + 1} → ${active.overIdx + 1}`);
        }
        window.setTimeout(() => {
          suppressFrameClickRef.current = false;
        }, 80);
      }
    };

    window.addEventListener('pointermove', onMove, { capture: true, passive: false });
    window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onEnd, { capture: true });
    window.addEventListener('pointercancel', onEnd, { capture: true });
    return () => {
      clearTimer();
      window.removeEventListener('pointermove', onMove, { capture: true });
      window.removeEventListener('touchmove', onTouchMove, { capture: true });
      window.removeEventListener('pointerup', onEnd, { capture: true });
      window.removeEventListener('pointercancel', onEnd, { capture: true });
    };
  }, [engine]);

  useEffect(() => {
    const target =
      mobileWaveRef.current && mobileWaveRef.current.offsetParent !== null
        ? mobileWaveRef.current
        : waveRef.current;
    engine.setWaveCanvas(target);
  }, [engine, snap.hasAudio, row3Menu]);

  // Auto-scroll timeline to active frame without interrupting dragging
  useEffect(() => {
    if (dragHandle || dragAddState) return;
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
    const rect = timelineLayout.frameRects[snap.frameIndex];
    if (rect) {
      const viewLeft = strip.scrollLeft;
      const viewRight = viewLeft + strip.clientWidth;
      const pad = 24;
      if (rect.x < viewLeft + pad) {
        strip.scrollTo({ left: Math.max(0, rect.x - pad), behavior });
      } else if (rect.x + rect.w > viewRight - pad) {
        const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
        strip.scrollTo({ left: Math.min(maxScroll, rect.x + rect.w - strip.clientWidth + pad), behavior });
      }
    }
  }, [snap.frameIndex, snap.frameCount, snap.playing, colW, dragHandle, dragAddState, timelineLayout.frameRects]);

  // Render pre-analyzed frame-aligned audio waveform canvas under frame strip
  useEffect(() => {
    const cv = timelineWaveRef.current;
    if (!cv || trackW <= 0) return;

    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const MAX_WAVE_CANVAS_W = 8192;
    const pw = Math.max(1, Math.min(MAX_WAVE_CANVAS_W, Math.round(trackW * dpr)));
    const ph = Math.max(1, Math.round(WAVE_ROW_HEIGHT * dpr));
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
    }

    const g = cv.getContext('2d');
    if (!g) return;
    g.save();
    g.scale(pw / trackW, dpr);
    g.clearRect(0, 0, trackW, WAVE_ROW_HEIGHT);

    const hasAnyAudio = snap.hasAudio || snap.extraTracks.length > 0;
    const waveData = engine.getTimelineWaveformData(SAMPLES_PER_FRAME);
    const range = snap.playbackRange;
    const style = snap.waveformStyle;
    const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const rects = timelineLayout.frameRects;

    for (let i = 0; i < snap.frameCount; i++) {
      const r = rects[i];
      if (!r) continue;
      const isActive = i === snap.frameIndex;
      const inRange = !range || (i >= range.startFrame && i <= range.endFrame);

      if (isActive) {
        g.fillStyle = isDark ? 'rgba(232, 71, 47, 0.14)' : 'rgba(232, 71, 47, 0.09)';
        g.fillRect(r.x, 0, r.w, WAVE_ROW_HEIGHT);
      } else if (range && inRange) {
        g.fillStyle = isDark ? 'rgba(16, 185, 129, 0.07)' : 'rgba(16, 185, 129, 0.06)';
        g.fillRect(r.x, 0, r.w, WAVE_ROW_HEIGHT);
      }

      if (i > 0 && rects[i - 1] && r.x - (rects[i - 1].x + rects[i - 1].w) > 1) {
        g.fillStyle = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.08)';
        g.fillRect(r.x - COL_GAP / 2, 3, 1, WAVE_ROW_HEIGHT - 6);
      }
    }

    const midY = WAVE_ROW_HEIGHT / 2;
    const baseY = style === 'mirrored' ? midY : WAVE_ROW_HEIGHT - 4;
    g.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.10)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, baseY);
    g.lineTo(trackW, baseY);
    g.stroke();

    if (hasAnyAudio && waveData.length >= snap.frameCount * SAMPLES_PER_FRAME) {
      if (style === 'bars') {
        const usableH = WAVE_ROW_HEIGHT - 7;
        for (let i = 0; i < snap.frameCount; i++) {
          const r = rects[i];
          if (!r) continue;
          const inRange = !range || (i >= range.startFrame && i <= range.endFrame);
          const isActive = i === snap.frameIndex;
          g.fillStyle = isActive
            ? '#e8472f'
            : inRange
              ? isDark
                ? '#38bdf8'
                : '#0284c7'
              : isDark
                ? 'rgba(148, 163, 184, 0.32)'
                : 'rgba(100, 116, 139, 0.32)';

          const barSlot = r.w / SAMPLES_PER_FRAME;
          const barW = Math.max(1, Math.min(3.5, barSlot - 0.8));
          const baseIdx = i * SAMPLES_PER_FRAME;
          for (let s = 0; s < SAMPLES_PER_FRAME; s++) {
            const amp = Math.min(1, Math.max(0, waveData[baseIdx + s] || 0));
            const h = Math.max(1.5, amp * usableH);
            const bx = r.x + s * barSlot + (barSlot - barW) * 0.5;
            const by = WAVE_ROW_HEIGHT - 4 - h;
            g.fillRect(bx, by, barW, h);
          }
        }
      } else if (style === 'mirrored') {
        const halfUsable = (WAVE_ROW_HEIGHT - 6) * 0.48;
        for (let i = 0; i < snap.frameCount; i++) {
          const r = rects[i];
          if (!r) continue;
          const inRange = !range || (i >= range.startFrame && i <= range.endFrame);
          const isActive = i === snap.frameIndex;
          g.fillStyle = isActive
            ? '#e8472f'
            : inRange
              ? isDark
                ? '#38bdf8'
                : '#0284c7'
              : isDark
                ? 'rgba(148, 163, 184, 0.32)'
                : 'rgba(100, 116, 139, 0.32)';

          const barSlot = r.w / SAMPLES_PER_FRAME;
          const barW = Math.max(1, Math.min(3.5, barSlot - 0.8));
          const baseIdx = i * SAMPLES_PER_FRAME;
          for (let s = 0; s < SAMPLES_PER_FRAME; s++) {
            const amp = Math.min(1, Math.max(0, waveData[baseIdx + s] || 0));
            const halfH = Math.max(1, amp * halfUsable);
            const bx = r.x + s * barSlot + (barSlot - barW) * 0.5;
            g.fillRect(bx, midY - halfH, barW, halfH * 2);
          }
        }
      } else {
        const usableH = WAVE_ROW_HEIGHT - 7;
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i < snap.frameCount; i++) {
          const r = rects[i];
          if (!r) continue;
          const baseIdx = i * SAMPLES_PER_FRAME;
          for (let s = 0; s < SAMPLES_PER_FRAME; s++) {
            const amp = Math.min(1, Math.max(0, waveData[baseIdx + s] || 0));
            const x = r.x + ((s + 0.5) / SAMPLES_PER_FRAME) * r.w;
            const y = WAVE_ROW_HEIGHT - 4 - amp * usableH;
            pts.push({ x, y });
          }
        }

        if (pts.length > 0) {
          g.beginPath();
          g.moveTo(pts[0].x, WAVE_ROW_HEIGHT - 4);
          for (let p = 0; p < pts.length; p++) {
            g.lineTo(pts[p].x, pts[p].y);
          }
          g.lineTo(pts[pts.length - 1].x, WAVE_ROW_HEIGHT - 4);
          g.closePath();
          g.fillStyle = isDark ? 'rgba(56, 189, 248, 0.18)' : 'rgba(2, 132, 199, 0.14)';
          g.fill();

          g.beginPath();
          for (let p = 0; p < pts.length; p++) {
            if (p === 0) g.moveTo(pts[p].x, pts[p].y);
            else g.lineTo(pts[p].x, pts[p].y);
          }
          g.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
          g.lineWidth = 1.6;
          g.lineJoin = 'round';
          g.stroke();

          const ai = snap.frameIndex;
          const aStart = ai * SAMPLES_PER_FRAME;
          const aEnd = Math.min(pts.length, aStart + SAMPLES_PER_FRAME);
          if (aEnd > aStart) {
            g.beginPath();
            for (let p = aStart; p < aEnd; p++) {
              if (p === aStart) g.moveTo(pts[p].x, pts[p].y);
              else g.lineTo(pts[p].x, pts[p].y);
            }
            g.strokeStyle = '#e8472f';
            g.lineWidth = 2;
            g.stroke();
          }
        }
      }
    }

    // Crisp vertical playhead synced to the active frame
    const activeRect = rects[snap.frameIndex];
    if (activeRect) {
      const px = Math.round(activeRect.x) + 0.5;
      g.strokeStyle = '#e8472f';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(px, 0);
      g.lineTo(px, WAVE_ROW_HEIGHT);
      g.stroke();
    }

    g.restore();
  }, [
    engine,
    trackW,
    timelineLayout.frameRects,
    snap.frameCount,
    snap.frameIndex,
    snap.hasAudio,
    snap.audMuted,
    snap.audVolPct,
    snap.extraTracks.length,
    snap.audioAnalysisVersion,
    snap.waveformStyle,
    snap.playbackRange,
    snap.fps,
    snap.memMb,
    classicView,
  ]);

  // Outside click / Escape dismissal for Frame Popup & Group Popup
  useEffect(() => {
    if (!framePopup && !groupPopup) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (framePopupRef.current?.contains(target)) return;
      if (groupPopupRef.current?.contains(target)) return;
      setFramePopup(null);
      setGroupPopup(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFramePopup(null);
        setGroupPopup(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [framePopup, groupPopup]);

  useEffect(() => {
    if (!frameMenuOpen && !mobileTimingOpen && !row3Menu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        if (frameMenuRef.current?.contains(target) || frameMenuPopRef.current?.contains(target)) return;
        if (mobileTimingBtnRef.current?.contains(target)) return;
        if (row3MenuRef.current?.contains(target) || row3MenuPopRef.current?.contains(target)) return;
      }
      setFrameMenuOpen(false);
      setMobileTimingOpen(false);
      setRow3Menu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFrameMenuOpen(false);
        setMobileTimingOpen(false);
        setRow3Menu(null);
      }
    };
    const onResize = () => {
      setFrameMenuOpen(false);
      setMobileTimingOpen(false);
      setRow3Menu(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [frameMenuOpen, mobileTimingOpen, row3Menu]);

  // Measure actual Frame / Group popup dimensions so they stay cleanly inside short & narrow viewports
  useLayoutEffect(() => {
    if (!framePopup || !framePopupRef.current) return;
    const rect = framePopupRef.current.getBoundingClientRect();
    const pad = 8;
    const left = Math.min(Math.max(pad, framePopup.x), Math.max(pad, window.innerWidth - rect.width - pad));
    const aboveTop = framePopup.y - rect.height - 8;
    const top = Math.min(
      Math.max(pad, aboveTop),
      Math.max(pad, window.innerHeight - rect.height - pad),
    );
    setFramePopupCoords({ left, top });
  }, [framePopup, frameDurSubOpen]);

  useLayoutEffect(() => {
    if (!groupPopup || !groupPopupRef.current) return;
    const rect = groupPopupRef.current.getBoundingClientRect();
    const pad = 8;
    const left = Math.min(Math.max(pad, groupPopup.x), Math.max(pad, window.innerWidth - rect.width - pad));
    const aboveTop = groupPopup.y - rect.height - 8;
    const top = Math.min(
      Math.max(pad, aboveTop),
      Math.max(pad, window.innerHeight - rect.height - pad),
    );
    setGroupPopupCoords({ left, top });
  }, [groupPopup, groupSubView]);

  // Real-time window dragging for Start / End playback range lines
  useEffect(() => {
    if (!dragHandle) return;
    const onPointerMove = (e: PointerEvent) => {
      const wrap = trackWrapRef.current;
      const curRange = engine.playbackRange;
      if (!wrap || !curRange) return;
      const rect = wrap.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const rects = timelineLayout.frameRects;
      const maxI = Math.max(0, engine.frames.length - 1);

      const findNearestStart = () => {
        let best = 0;
        let bestDist = Infinity;
        for (let idx = 0; idx <= curRange.endFrame; idx++) {
          const r = rects[idx];
          if (!r) continue;
          const d = Math.abs(relX - r.x);
          if (d < bestDist) {
            bestDist = d;
            best = idx;
          }
        }
        return best;
      };

      const findNearestEnd = () => {
        let best = curRange.startFrame;
        let bestDist = Infinity;
        for (let idx = curRange.startFrame; idx <= maxI; idx++) {
          const r = rects[idx];
          if (!r) continue;
          const d = Math.abs(relX - (r.x + r.w));
          if (d < bestDist) {
            bestDist = d;
            best = idx;
          }
        }
        return best;
      };

      if (dragHandle === 'start') {
        const nextStart = findNearestStart();
        if (nextStart !== curRange.startFrame) {
          engine.setPlaybackRange({ startFrame: nextStart, endFrame: curRange.endFrame });
        }
      } else {
        const nextEnd = findNearestEnd();
        if (nextEnd !== curRange.endFrame) {
          engine.setPlaybackRange({ startFrame: curRange.startFrame, endFrame: nextEnd });
        }
      }
    };
    const onPointerUp = () => setDragHandle(null);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [dragHandle, engine, timelineLayout.frameRects]);

  // Real-time window dragging for FlipaClip Add Frame Drag Mode
  useEffect(() => {
    if (!dragAddState) return;
    const stepPx = Math.max(38, colPitch * 0.65);

    const onPointerMove = (e: PointerEvent) => {
      const dx = Math.max(0, e.clientX - dragAddState.startClientX);
      const targetAdded = Math.max(0, Math.min(48, Math.floor(dx / stepPx)));
      if (targetAdded !== dragAddState.addedCount) {
        const actual = engine.updateAddFrameDragCount(targetAdded);
        setDragAddState((prev) => (prev ? { ...prev, addedCount: actual } : null));
        // Auto-scroll strip cleanly while adding frames rightward
        const strip = stripRef.current;
        if (strip) {
          const r = strip.getBoundingClientRect();
          if (e.clientX > r.right - 56) {
            strip.scrollLeft += 48;
          }
        }
      }
    };

    const onPointerUp = () => {
      engine.commitAddFrameDrag();
      setDragAddState(null);
    };

    const onPointerCancel = () => {
      engine.cancelAddFrameDrag();
      setDragAddState(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, [dragAddState, engine, colPitch]);

  const handleToggleDrawer = (next: ActiveDrawer) => {
    setFrameMenuOpen(false);
    setMobileTimingOpen(false);
    setRow3Menu(null);
    onToggleDrawer(next);
  };

  const openRow3Popover = (id: 'audio' | 'fx' | 'cast' | 'media', el: HTMLElement, _estWidth: number) => {
    setFrameMenuOpen(false);
    setMobileTimingOpen(false);
    if (row3Menu === id) {
      setRow3Menu(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setRow3AnchorRect({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    setRow3Menu(id);
  };

  const openFramePopupAt = (index: number, x: number, y: number) => {
    const f = engine.frames[index];
    const hold = f?.hold || 1;
    setGroupPopup(null);
    setFrameDurSubOpen(false);
    setFrameDurUnit('frames');
    setFrameDurDraft(String(hold));
    setFramePopupCoords({
      left: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - 276)),
      top: Math.max(8, y - 300),
    });
    setFramePopup({ index, x, y });
  };

  const openGroupPopupAt = (group: FrameGroup, x: number, y: number) => {
    const bounds = engine.getGroupBounds(group.id);
    const totalTicks = bounds?.totalTicks || 1;
    setFramePopup(null);
    setGroupSubView('main');
    setGroupRenameDraft(group.name);
    setGroupDurUnit('frames');
    setGroupDurDraft(String(totalTicks));
    setGroupPopupCoords({
      left: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - 292)),
      top: Math.max(8, y - 340),
    });
    setGroupPopup({ groupId: group.id, x, y });
  };

  const scrubTimelineAtPointer = (clientX: number) => {
    const cv = timelineWaveRef.current;
    if (!cv || snap.frameCount <= 0) return;
    const rect = cv.getBoundingClientRect();
    const x = Math.max(0, Math.min(trackW, clientX - rect.left));
    const rects = timelineLayout.frameRects;
    let fi = snap.frameCount - 1;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r && x <= r.x + r.w + COL_GAP * 0.5) {
        fi = i;
        break;
      }
    }
    const r = rects[fi];
    const frac = r ? Math.max(0, Math.min(1, (x - r.x) / Math.max(1, r.w))) : 0;
    if (fi !== snap.frameIndex) engine.selectFrame(fi);
    engine.scrubAudioAtFrameFraction(fi, frac);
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

  const range = snap.playbackRange;
  const hasLoopRange = !!range;
  const loopMin = range ? range.startFrame : 0;
  const loopMax = range ? range.endFrame : Math.max(0, snap.frameCount - 1);
  const startRect = range ? timelineLayout.frameRects[range.startFrame] : undefined;
  const endRect = range ? timelineLayout.frameRects[range.endFrame] : undefined;
  const startLineX = startRect ? startRect.x : 0;
  const endLineX = endRect ? endRect.x + endRect.w : trackW;

  const audioDrawerActive = activeDrawer === 'sound' || activeDrawer === 'sfx' || activeDrawer === 'multiaud' || activeDrawer === 'lipsync';
  const fxDrawerActive = activeDrawer === 'fx' || activeDrawer === 'camera' || activeDrawer === 'loop' || activeDrawer === 'templates' || activeDrawer === 'assets';
  const castDrawerActive = activeDrawer === 'character' || activeDrawer === 'rig' || activeDrawer === 'script';

  const atFirst = snap.frameIndex <= 0;
  const atLast = snap.frameIndex >= snap.frameCount - 1;
  const hasAnyAudio = snap.hasAudio || snap.extraTracks.length > 0;
  const showWaveformTrack = hasAnyAudio || classicView;
  const anySelectedGrouped = snap.selectedFrameIndices.some((idx) => !!engine.frames[idx]?.groupId);

  const activeGroupPopupData = groupPopup ? snap.frameGroups.find((g) => g.id === groupPopup.groupId) || null : null;
  const activeGroupBounds = activeGroupPopupData ? engine.getGroupBounds(activeGroupPopupData.id) : null;
  const popupFrameData = framePopup ? engine.frames[framePopup.index] : null;
  const popupFrameGroup = popupFrameData?.groupId ? snap.frameGroups.find((g) => g.id === popupFrameData.groupId) || null : null;

  const activeLayerName = snap.layers[snap.layerIndex]?.name || 'Layer';
  const canPasteAny = snap.hasClipboard || snap.hasFrameClipboard;

  return (
    <footer className="bg-white/95 dark:bg-[#191b22]/95 border-t border-slate-200/70 dark:border-white/[0.06] shrink-0 select-none safe-bottom">
      {/* Row 1 (Classic mode: transport, zoom, FPS, +Frame, inline/popover actions) */}
      {!isMinimal && (
      <div className="flex px-2.5 py-1.5 items-center gap-1.5 border-b border-slate-200/60 dark:border-white/[0.05] text-xs">
        <div className="flex-1 min-w-0 flex items-center gap-1 sm:gap-1.5 overflow-x-auto sm:overflow-visible sm:flex-wrap studio-scroll">
        <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100/85 dark:bg-white/[0.06] shrink-0">
          <button
            type="button"
            disabled={atFirst}
            onClick={() => engine.jumpToFirstFrame()}
            className={`hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors ${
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
            title={hasLoopRange ? `Play range F${loopMin + 1}–F${loopMax + 1} (Shift+Space)` : 'Play / Stop (Shift+Space)'}
            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
              snap.playing
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-[#e8472f] hover:bg-[#d13b24] text-white shadow-sm'
            }`}
          >
            {snap.playing ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
            <span className="hidden sm:inline">{snap.playing ? 'Stop' : 'Play'}</span>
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
            className={`hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors ${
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

        {/* Loop Playback Toggle */}
        <button
          type="button"
          onClick={() => engine.setLoop(!snap.loop)}
          title={hasLoopRange ? 'Loop continuously within playback range' : 'Loop playback'}
          className={`${btnCls} ${snap.loop ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30' : ''}`}
        >
          <Repeat className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{snap.loop ? 'Loop On' : 'Loop'}</span>
        </button>

        {/* Playback Range Lines Toggle */}
        <div className="flex items-center rounded-lg overflow-hidden bg-slate-100/85 dark:bg-white/[0.06] shrink-0">
          <button
            type="button"
            onClick={() => engine.ensurePlaybackRange()}
            title="Place / toggle two draggable playback range lines across frames & waveform"
            className={`px-2 h-7 text-[11px] font-semibold cursor-pointer transition ${
              hasLoopRange
                ? 'bg-emerald-600 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
          >
            Range
          </button>
          <button
            type="button"
            onClick={() => engine.setLoopRange(snap.frameIndex, range?.endFrame ?? null)}
            title="Set Range Start line at current frame ([)"
            className="hidden sm:inline-flex items-center px-1.5 h-7 hover:bg-slate-200/70 dark:hover:bg-white/10 font-mono-num font-bold text-[11px] border-l border-slate-200/70 dark:border-white/10 cursor-pointer"
          >
            [
          </button>
          <button
            type="button"
            onClick={() => engine.setLoopRange(range?.startFrame ?? null, snap.frameIndex)}
            title="Set Range End line at current frame (])"
            className="hidden sm:inline-flex items-center px-1.5 h-7 hover:bg-slate-200/70 dark:hover:bg-white/10 font-mono-num font-bold text-[11px] border-l border-slate-200/70 dark:border-white/10 cursor-pointer"
          >
            ]
          </button>
          {hasLoopRange && (
            <button
              type="button"
              onClick={() => engine.setPlaybackRange(null)}
              title="Clear playback range"
              className="inline-flex items-center gap-1 px-2 h-7 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono-num text-[10px] font-semibold border-l border-slate-200/70 dark:border-white/10 cursor-pointer"
            >
              <span>F{loopMin + 1}–F{loopMax + 1}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Waveform Style Switcher (shown only when audio is loaded or Classic View is active) */}
        {showWaveformTrack && (
          <div className="hidden sm:flex items-center gap-1 bg-slate-100/85 dark:bg-white/[0.06] p-0.5 rounded-lg shrink-0" title="Timeline waveform display style">
            {WAVE_STYLES.map((ws) => (
              <button
                key={ws.id}
                type="button"
                onClick={() => engine.setWaveformStyle(ws.id)}
                className={`px-1.5 h-6 rounded-md text-[10px] font-semibold cursor-pointer transition ${
                  snap.waveformStyle === ws.id
                    ? 'bg-white dark:bg-[#252832] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {ws.label}
              </button>
            ))}
          </div>
        )}

        {/* Timeline Zoom */}
        <div className="hidden sm:flex items-center gap-0.5 bg-slate-100/85 dark:bg-white/[0.06] px-1 h-7 rounded-lg shrink-0" title="Zoom timeline columns">
          <button
            type="button"
            disabled={colWidthIdx <= 0}
            onClick={() => setColWidthIdx((idx) => Math.max(0, idx - 1))}
            aria-label="Zoom out timeline"
            className="p-1 rounded hover:text-[#e8472f] disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={colWidthIdx >= COL_WIDTHS.length - 1}
            onClick={() => setColWidthIdx((idx) => Math.min(COL_WIDTHS.length - 1, idx + 1))}
            aria-label="Zoom in timeline"
            className="p-1 rounded hover:text-[#e8472f] disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="w-3 h-3" />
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

        {/* Quick + Frame */}
        <button type="button" onClick={() => engine.addBlankFrame()} className={btnCls} title="New blank frame (N)">
          <Plus className="w-3.5 h-3.5 text-[#e8472f]" />
          <span className="hidden sm:inline">Frame</span>
        </button>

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
          <button
            type="button"
            onClick={toggleClassicView}
            className={`${btnCls} ${showWaveformTrack ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : ''}`}
            title="Classic View — always show audio waveform lane under frames (FlipaClip-style)"
          >
            <AudioWaveform className="w-3.5 h-3.5" />
            <span>Classic</span>
          </button>
        </div>
        </div>

        {/* Tablet/Desktop (md+): Timing & Frame Actions Popover */}
        <div ref={frameMenuRef} className="relative lg:hidden shrink-0">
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
            title="Timing, zoom, waveform style & frame actions"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="text-[11px] font-semibold">Frames</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {frameMenuOpen && (
            <ViewportPopover
              anchorRef={frameMenuRef}
              innerRef={frameMenuPopRef}
              placement="top"
              align="end"
              widthPx={288}
              gap={8}
              className="p-2.5 rounded-2xl bg-white/98 dark:bg-[#1c1e24]/98 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span>Playback &amp; Timing</span>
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

                <div className="flex items-center gap-0.5 bg-slate-100/85 dark:bg-white/[0.06] px-1 h-8 rounded-lg shrink-0" title="Zoom timeline frames">
                  <button
                    type="button"
                    disabled={colWidthIdx <= 0}
                    onClick={() => setColWidthIdx((idx) => Math.max(0, idx - 1))}
                    aria-label="Zoom out timeline"
                    className="p-1.5 rounded hover:text-[#e8472f] disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[10px] font-mono-num text-slate-500 w-7 text-center">{colW}px</span>
                  <button
                    type="button"
                    disabled={colWidthIdx >= COL_WIDTHS.length - 1}
                    onClick={() => setColWidthIdx((idx) => Math.min(COL_WIDTHS.length - 1, idx + 1))}
                    aria-label="Zoom in timeline"
                    className="p-1.5 rounded hover:text-[#e8472f] disabled:opacity-35 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showWaveformTrack && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">Waveform</span>
                  <div className="flex items-center gap-1 bg-slate-100/85 dark:bg-white/[0.06] p-0.5 rounded-lg">
                    {WAVE_STYLES.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => engine.setWaveformStyle(ws.id)}
                        className={`px-2 h-7 rounded-md text-[10px] font-semibold cursor-pointer ${
                          snap.waveformStyle === ws.id ? 'bg-white dark:bg-[#252832] text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        {ws.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  toggleClassicView();
                  setFrameMenuOpen(false);
                }}
                className={`${btnCls} w-full justify-between h-9 ${
                  classicView ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : ''
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <AudioWaveform className="w-3.5 h-3.5" />
                  <span>Classic View (Audio Track)</span>
                </span>
                <span className="text-[10px] font-semibold">{classicView || hasAnyAudio ? 'On' : 'Off'}</span>
              </button>

              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                Frame Actions
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    engine.setAddFrameDragMode(true);
                    setFrameMenuOpen(false);
                  }}
                  className={`${btnCls} justify-start h-9 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Drag Add Frames</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.dupFrame();
                    setFrameMenuOpen(false);
                  }}
                  className={`${btnCls} justify-start h-9`}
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
                  className={`${btnCls} justify-start h-9 text-rose-600 dark:text-rose-400`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  disabled={snap.frameIndex <= 0}
                  onClick={() => engine.moveFrame(-1)}
                  className={`${btnCls} justify-start h-9`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Move Left</span>
                </button>
                <button
                  type="button"
                  disabled={snap.frameIndex >= snap.frameCount - 1}
                  onClick={() => engine.moveFrame(1)}
                  className={`${btnCls} justify-start h-9`}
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
                  className={`${btnCls} justify-start h-9 ${snap.frameSelectMode ? 'ring-2 ring-[#e8472f] text-[#e8472f]' : ''}`}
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
                  className={`${btnCls} justify-start h-9 ${showXSheet ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300' : ''}`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Tracks View</span>
                </button>
              </div>
            </ViewportPopover>
          )}
        </div>
      </div>
      )}

      {/* Bulk Bar (dedicated row so it never disrupts Row 1 scrolling) */}
      {(snap.frameSelectMode || snap.selectedFramesCount > 0) && (
        <div className="px-2 sm:px-2.5 py-1 border-b border-amber-500/20 bg-amber-500/[0.08] flex flex-wrap items-center gap-1 text-xs">
          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0 mr-0.5">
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
            className="w-10 h-6 px-1 rounded border border-amber-400/50 bg-white dark:bg-[#141519] text-[11px] font-mono-num text-center"
          />
          <button
            type="button"
            onClick={() => engine.setSelectedFramesHold(bulkHold)}
            className="px-2 h-6 rounded bg-amber-600 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Hold
          </button>
          <button
            type="button"
            disabled={snap.selectedFramesCount < 2}
            onClick={() => engine.groupSelectedFrames()}
            title="Group selected frames into a loop bracket"
            className="inline-flex items-center gap-1 px-2 h-6 rounded bg-cyan-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Repeat2 className="w-3 h-3" />
            <span>Group</span>
          </button>
          {anySelectedGrouped && (
            <button
              type="button"
              onClick={() => engine.ungroupSelectedFrames()}
              title="Ungroup selected frames"
              className="inline-flex items-center gap-1 px-2 h-6 rounded bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Ungroup className="w-3 h-3" />
              <span>Ungroup</span>
            </button>
          )}
          <button
            type="button"
            disabled={snap.selectedFramesCount < 1}
            onClick={() => engine.duplicateSelectedFrames()}
            title="Duplicate selected frames in sequence"
            className="px-2 h-6 rounded bg-blue-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Dup
          </button>
          <button
            type="button"
            disabled={snap.selectedFramesCount < 2}
            onClick={() => engine.reverseSelectedFrames()}
            title="Reverse order of selected frames"
            className="px-2 h-6 rounded bg-indigo-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Reverse
          </button>
          <button
            type="button"
            disabled={snap.selectedFramesCount < 1}
            onClick={() => engine.deleteSelectedFrames()}
            className="px-2 h-6 rounded bg-rose-600 disabled:opacity-40 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Delete
          </button>
          <button
            type="button"
            onClick={() => engine.setFrameSelectMode(false)}
            className="px-2 h-6 rounded bg-white/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      )}

      {/* Add-Frame Drag Mode Banner (shown cleanly after clicking "Add frame") */}
      {snap.addFrameDragMode && (
        <div className="px-3 py-1.5 bg-cyan-500/12 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Repeat2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
              {dragAddState
                ? `Adding ${dragAddState.addedCount + 1} grouped frames (release to finish)`
                : 'Touch & drag right on any frame to add & loop frames'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (dragAddState) engine.commitAddFrameDrag();
              else engine.setAddFrameDragMode(false);
              setDragAddState(null);
            }}
            className="px-2.5 h-7 rounded-lg bg-white dark:bg-[#252832] border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      )}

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

      {/* Minimal Mode Subtle Grab Handle for Timing / FPS / Loop / Frame Actions */}
      {isMinimal && (
      <div className="relative flex items-center justify-center pt-1 bg-slate-50/70 dark:bg-[#141519]/70">
        <button
          ref={mobileTimingBtnRef}
          type="button"
          onClick={(e) => {
            setRow3Menu(null);
            setFrameMenuOpen(false);
            const r = e.currentTarget.getBoundingClientRect();
            setRow3AnchorRect({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
            setMobileTimingOpen((v) => !v);
          }}
          aria-label="Timeline timing & frame options"
          title="FPS, Hold, Loop, Range & Frame Options"
          className="flex flex-col items-center justify-center px-6 py-0.5 rounded-full cursor-pointer group"
        >
          <span
            className={`w-9 h-1 rounded-full transition-colors ${
              mobileTimingOpen ? 'bg-[#e8472f]' : 'bg-slate-300 dark:bg-white/25 group-hover:bg-[#e8472f]'
            }`}
          />
        </button>
      </div>
      )}

      {/* Row 2: Unified Timeline (Minimal: [Layer | Frames + + | Play], Classic: full width) */}
      <div className={`${isMinimal ? 'flex items-center gap-1.5 px-2' : 'block'} bg-slate-50/70 dark:bg-[#141519]/70 border-b border-slate-200/60 dark:border-white/[0.05]`}>
        {/* Minimal Layer Card Button */}
        {isMinimal && onOpenLayers && (
          <button
            type="button"
            onClick={onOpenLayers}
            title={`Layers (${activeLayerName})`}
            aria-label={`Open Layers (${activeLayerName})`}
            style={{ height: Math.min(Math.max(cardH - 2, 46), 92) }}
            className="shrink-0 min-w-[66px] max-w-[76px] px-2 rounded-2xl bg-white dark:bg-white text-slate-900 border border-slate-200/90 dark:border-transparent shadow-sm flex flex-col items-center justify-center cursor-pointer active:scale-95 transition"
          >
            <span className="text-[11px] font-semibold italic leading-tight truncate max-w-full">
              {activeLayerName}
            </span>
          </button>
        )}

      <div
        ref={stripRef}
        className={`${isMinimal ? 'flex-1 min-w-0 px-0.5' : 'w-full px-2 sm:px-3'} py-1.5 overflow-x-auto overflow-y-hidden studio-scroll ${
          snap.addFrameDragMode ? 'touch-none' : ''
        }`}
      >
        <div className="inline-flex items-start min-w-full">
          <div
            ref={trackWrapRef}
            style={{ width: trackW }}
            className={`relative shrink-0 pb-1 ${
              timelineLayout.groupRects.length > 0 ? (range ? 'pt-9' : 'pt-6') : range ? 'pt-5' : 'pt-2.5'
            }`}
          >
            {/* Group Indicator Brackets & Clickable Loop Headers */}
            {timelineLayout.groupRects.map((gr) => {
              const g = gr.group;
              return (
                <div
                  key={g.id}
                  style={{ left: Math.max(0, gr.x - 2), width: gr.w + 4, height: cardH + 26 }}
                  className={`pointer-events-none absolute ${range ? 'top-3.5' : 'top-0.5'} rounded-xl border-2 transition ${
                    g.hidden
                      ? 'border-slate-400/60 bg-slate-400/10 opacity-75'
                      : 'border-cyan-500/80 bg-cyan-500/[0.07]'
                  }`}
                >
                  <div className="pointer-events-auto absolute -top-0.5 left-1 max-w-[calc(100%-8px)] flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const r = e.currentTarget.getBoundingClientRect();
                        openGroupPopupAt(g, r.left, r.top);
                      }}
                      title={`${g.name} · Tap to rename, open, hide, duration, repeat or opacity`}
                      className={`min-w-0 h-5 px-1.5 rounded-l-md flex items-center gap-1 text-[10px] font-bold shadow-xs cursor-pointer transition ${
                        g.hidden
                          ? 'bg-slate-600 text-white'
                          : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                      }`}
                    >
                      <Repeat2 className="w-3 h-3 shrink-0" />
                      <span className="truncate">{g.name}</span>
                      {g.repeat > 1 && <span className="font-mono-num opacity-95">×{g.repeat}</span>}
                      {g.hidden && <EyeOff className="w-2.5 h-2.5 shrink-0" />}
                      {g.opacity < 0.99 && (
                        <span className="font-mono-num opacity-90">{Math.round(g.opacity * 100)}%</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        engine.ungroupFrameGroup(g.id);
                        setGroupPopup(null);
                      }}
                      title={`Ungroup ${g.name}`}
                      aria-label={`Ungroup ${g.name}`}
                      className="h-5 px-1 rounded-r-md bg-slate-800/85 hover:bg-rose-600 text-white flex items-center justify-center shadow-xs cursor-pointer transition shrink-0"
                    >
                      <Ungroup className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Frames Row (positioned accurately along shared slotX) */}
            <div className="relative z-10" style={{ width: trackW, height: cardH }}>
              {timelineLayout.items.map((item) => {
                if (item.kind === 'collapsed-group') {
                  const g = item.group;
                  const firstIdx = item.frameIndices[0];
                  const firstFrame = engine.frames[firstIdx];
                  const activeInGroup = item.frameIndices.includes(snap.frameIndex);
                  const isDropTarget = snap.dropFrameIdx === firstIdx;
                  const totalHolds = item.frameIndices.reduce((acc, idx) => acc + (engine.frames[idx]?.hold || 1), 0);
                  const tickKey = `${snap.paperBg}_${snap.resumeSeq}_${firstFrame?.layers.map((l) => l._d || 0).join(',')}`;

                  return (
                    <div
                      key={`cg_${g.id}`}
                      data-frame-idx={firstIdx}
                      style={{ left: item.slotX, width: item.slotW, height: cardH }}
                      onClick={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        openGroupPopupAt(g, r.left, r.top);
                      }}
                      className={`absolute top-0 rounded-xl overflow-hidden border-2 cursor-pointer transition bg-white dark:bg-[#1c1e24] ${
                        isDropTarget
                          ? 'border-sky-500 ring-2 ring-sky-400/70 scale-[1.03] z-20 shadow-lg'
                          : activeInGroup
                            ? 'border-cyan-500 ring-2 ring-cyan-400/40 shadow-sm'
                            : 'border-cyan-500/70 hover:border-cyan-400'
                      } ${g.hidden ? 'opacity-45' : ''}`}
                    >
                      {firstFrame && (
                        <FrameThumb
                          engine={engine}
                          frame={firstFrame}
                          index={firstIdx}
                          width={snap.width}
                          height={snap.height}
                          tickKey={tickKey}
                        />
                      )}
                      <div className="absolute inset-0 bg-cyan-950/20 pointer-events-none" />
                      {isDropTarget && (
                        <div className="absolute inset-0 bg-sky-500/20 flex items-center justify-center pointer-events-none">
                          <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[9px] font-bold shadow-sm">
                            Drop copy
                          </span>
                        </div>
                      )}
                      <span className="absolute top-0.5 left-1 px-1 rounded bg-cyan-600 text-white font-mono-num text-[9px] font-bold flex items-center gap-0.5">
                        <Repeat2 className="w-2.5 h-2.5" />
                        <span>{item.frameIndices.length}f</span>
                      </span>
                      <span className="absolute bottom-0.5 right-1 px-1 rounded bg-black/70 text-white font-mono-num text-[9px] font-semibold">
                        {totalHolds}t
                      </span>
                    </div>
                  );
                }

                const i = item.frameIdx;
                const frame = engine.frames[i];
                if (!frame) return null;
                const active = i === snap.frameIndex;
                const sel = snap.selectedFrameIndices.includes(i);
                const inLoop = hasLoopRange && i >= loopMin && i <= loopMax;
                const isThumb = snap.thumbnailFrameIndex === i;
                const isDropTarget = snap.dropFrameIdx === i;
                const isHiddenGrp = !!item.group?.hidden;
                const camKey = !!frame.cam;
                const fxKey = frame.fx ? JSON.stringify(frame.fx) : '';
                const grpKey = item.group ? `${item.group.hidden ? 'h' : 'v'}_${Math.round(item.group.opacity * 100)}` : '';
                const tickKey = `${snap.paperBg}_${snap.resumeSeq}_${snap.frameIndex === i ? snap.memMb.toFixed(2) : ''}_${frame.hold}_${fxKey}_${camKey}_${grpKey}_${frame.layers.map((l) => l._d || 0).join(',')}`;

                const isReorderSrc = reorderDrag?.fromIdx === i;
                const isReorderTarget = !!reorderDrag && reorderDrag.overIdx === i && reorderDrag.fromIdx !== i;

                return (
                  <div
                    key={i}
                    data-frame-idx={i}
                    style={{ left: item.slotX, width: item.slotW, height: cardH }}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      if (snap.addFrameDragMode) {
                        e.stopPropagation();
                        e.preventDefault();
                        engine.beginAddFrameDrag(i);
                        setDragAddState({
                          baseIdx: i,
                          startClientX: e.clientX,
                          addedCount: 0,
                        });
                        return;
                      }
                      if (engine.frames.length < 2 || snap.playing) return;
                      const startX = e.clientX;
                      const startY = e.clientY;
                      const pid = e.pointerId;
                      reorderStartRef.current = { idx: i, pointerId: pid, x: startX, y: startY };
                      if (reorderTimerRef.current !== null) window.clearTimeout(reorderTimerRef.current);
                      reorderTimerRef.current = window.setTimeout(() => {
                        reorderTimerRef.current = null;
                        const st = reorderStartRef.current;
                        if (!st || st.pointerId !== pid) return;
                        reorderStartRef.current = null;
                        try {
                          navigator.vibrate?.(18);
                        } catch {
                          // ignore vibrate unsupported
                        }
                        setFramePopup(null);
                        setGroupPopup(null);
                        suppressFrameClickRef.current = true;
                        reorderActiveRef.current = { fromIdx: i, overIdx: i, pointerId: pid };
                        setReorderDrag({ fromIdx: i, overIdx: i, curX: st.x, curY: st.y });
                        onLongPressHintRef.current?.('Drag left or right to swap frame');
                      }, 320);
                    }}
                    onClick={(e) => {
                      if (snap.addFrameDragMode) return;
                      if (suppressFrameClickRef.current) {
                        suppressFrameClickRef.current = false;
                        return;
                      }
                      if (snap.frameSelectMode || e.shiftKey) {
                        engine.toggleFrameSelected(i);
                        return;
                      }
                      if (active && !snap.playing) {
                        const r = e.currentTarget.getBoundingClientRect();
                        openFramePopupAt(i, r.left, r.top);
                      } else {
                        setFramePopup(null);
                        setGroupPopup(null);
                        engine.selectFrame(i);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (reorderActiveRef.current || suppressFrameClickRef.current) return;
                      openFramePopupAt(i, e.clientX, e.clientY);
                    }}
                    className={`absolute top-0 rounded-xl overflow-hidden border-2 transition select-none bg-white dark:bg-[#1c1e24] ${
                      snap.addFrameDragMode
                        ? 'cursor-ew-resize ring-1 ring-cyan-400/50'
                        : isReorderSrc
                          ? 'cursor-grabbing opacity-40 scale-95'
                          : 'cursor-pointer'
                    } ${isHiddenGrp ? 'opacity-45' : ''} ${
                      isReorderTarget
                        ? 'border-[#e8472f] ring-2 ring-[#e8472f]/70 scale-[1.04] z-20 shadow-lg'
                        : isDropTarget
                          ? 'border-sky-500 ring-2 ring-sky-400/70 scale-[1.03] z-20 shadow-lg'
                          : sel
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
                    {isDropTarget && (
                      <div className="absolute inset-0 bg-sky-500/20 flex items-center justify-center pointer-events-none">
                        <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[9px] font-bold shadow-sm">
                          Drop copy
                        </span>
                      </div>
                    )}
                    <span className="absolute top-0.5 left-1 px-1 rounded bg-black/60 text-white font-mono-num text-[10px] font-semibold">
                      {i + 1}
                    </span>
                    {isThumb && (
                      <span
                        title="Project Thumbnail Frame"
                        className="absolute bottom-0.5 left-1 px-1 rounded bg-amber-500 text-slate-950 font-bold text-[9px] flex items-center gap-0.5"
                      >
                        <ImageIcon className="w-2.5 h-2.5" />
                      </span>
                    )}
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
                    {fxKey && !isThumb && (
                      <span className="absolute bottom-0.5 left-1 px-1 rounded bg-purple-600 text-white text-[9px] font-bold">
                        FX
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Frame-Aligned Audio Waveform Track (shown only when audio exists or Classic View is enabled) */}
            {showWaveformTrack && (
              <div
                className="mt-1.5 relative z-10 rounded-lg overflow-hidden bg-slate-100/90 dark:bg-[#101217] border border-slate-200/70 dark:border-white/[0.06]"
                style={{ width: trackW, height: WAVE_ROW_HEIGHT }}
              >
                <canvas
                  ref={timelineWaveRef}
                  style={{ width: trackW, height: WAVE_ROW_HEIGHT }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    waveScrubbingRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    scrubTimelineAtPointer(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!waveScrubbingRef.current) return;
                    scrubTimelineAtPointer(e.clientX);
                  }}
                  onPointerUp={() => {
                    waveScrubbingRef.current = false;
                  }}
                  onPointerCancel={() => {
                    waveScrubbingRef.current = false;
                  }}
                  title={hasAnyAudio ? 'Frame-aligned audio waveform (click or drag to scrub)' : 'Load audio to display frame-aligned waveform'}
                  className="block cursor-pointer touch-none"
                />
                {!hasAnyAudio && (
                  <button
                    type="button"
                    onClick={() => audInputRef.current?.click()}
                    className="absolute inset-0 flex items-center justify-center text-[10px] font-medium text-slate-400 dark:text-slate-500 hover:text-[#e8472f] cursor-pointer"
                  >
                    Tap to load audio
                  </button>
                )}
              </div>
            )}

            {/* Two Draggable Playback Range Lines Overlay */}
            {range && (
              <div className="pointer-events-none absolute inset-y-0 left-0 right-0 z-20">
                {startLineX > 0 && (
                  <div
                    style={{ left: 0, width: startLineX }}
                    className="absolute top-2 bottom-0.5 bg-slate-900/20 dark:bg-black/40 rounded-l-lg"
                  />
                )}
                <div
                  style={{ left: startLineX, width: Math.max(24, endLineX - startLineX) }}
                  className="absolute top-2 bottom-0.5 bg-emerald-500/12 border-y border-emerald-500/45"
                />
                {endLineX < trackW && (
                  <div
                    style={{ left: endLineX, width: trackW - endLineX }}
                    className="absolute top-2 bottom-0.5 bg-slate-900/20 dark:bg-black/40 rounded-r-lg"
                  />
                )}

                <div
                  role="slider"
                  aria-label="Playback range start frame"
                  aria-valuemin={1}
                  aria-valuemax={range.endFrame + 1}
                  aria-valuenow={range.startFrame + 1}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setDragHandle('start');
                  }}
                  style={{ left: startLineX }}
                  title={`Range Start: Frame ${range.startFrame + 1} (drag left/right)`}
                  className="pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 w-8 flex flex-col items-center justify-between cursor-ew-resize touch-none group"
                >
                  <span className="px-1.5 h-4 rounded-sm bg-emerald-600 text-white font-mono-num text-[9px] font-bold flex items-center whitespace-nowrap shadow-md group-hover:scale-105 transition">
                    IN {range.startFrame + 1}
                  </span>
                  <span className="w-[2.5px] flex-1 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]" />
                  <span className="w-3.5 h-2.5 rounded-sm bg-emerald-600 border border-white/80 shadow-sm" />
                </div>

                <div
                  role="slider"
                  aria-label="Playback range end frame"
                  aria-valuemin={range.startFrame + 1}
                  aria-valuemax={snap.frameCount}
                  aria-valuenow={range.endFrame + 1}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setDragHandle('end');
                  }}
                  style={{ left: endLineX }}
                  title={`Range End: Frame ${range.endFrame + 1} (drag left/right)`}
                  className="pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 w-8 flex flex-col items-center justify-between cursor-ew-resize touch-none group"
                >
                  <span className="px-1.5 h-4 rounded-sm bg-amber-500 text-slate-950 font-mono-num text-[9px] font-bold flex items-center whitespace-nowrap shadow-md group-hover:scale-105 transition">
                    OUT {range.endFrame + 1}
                  </span>
                  <span className="w-[2.5px] flex-1 bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.65)]" />
                  <span className="w-3.5 h-2.5 rounded-sm bg-amber-500 border border-white/80 shadow-sm" />
                </div>
              </div>
            )}
          </div>

          {/* Quick + Frame button */}
          <button
            type="button"
            onClick={() => engine.addBlankFrame(engine.frames.length)}
            title="Add blank frame at end"
            aria-label="Add blank frame at end"
            style={{ height: cardH }}
            className={`${timelineLayout.groupRects.length > 0 ? (range ? 'mt-9' : 'mt-6') : range ? 'mt-5' : 'mt-2.5'} ml-2 w-12 rounded-xl border-2 border-dashed border-slate-300/90 dark:border-white/15 hover:border-[#e8472f] hover:text-[#e8472f] hover:bg-[#e8472f]/5 flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0 cursor-pointer transition`}
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

        {/* Minimal Play / Stop Button */}
        {isMinimal && (
        <button
          type="button"
          onClick={() => engine.togglePlay()}
          title={snap.playing ? 'Stop playback' : 'Play animation'}
          aria-label={snap.playing ? 'Stop playback' : 'Play animation'}
          style={{ height: Math.min(Math.max(cardH - 2, 46), 92) }}
          className={`shrink-0 w-11 rounded-2xl flex items-center justify-center cursor-pointer active:scale-95 transition ${
            snap.playing
              ? 'bg-[#e8472f] text-white shadow-sm'
              : 'bg-white/90 dark:bg-white/[0.08] text-slate-900 dark:text-white border border-slate-200/80 dark:border-white/10'
          }`}
        >
          {snap.playing ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
        </button>
        )}
      </div>

      {/* FlipaClip-Style Frame Tap Popup */}
      {framePopup && popupFrameData && (
        <div
          ref={framePopupRef}
          style={{
            left: framePopupCoords.left,
            top: framePopupCoords.top,
          }}
          className="fixed z-50 w-[268px] max-w-[calc(100vw-16px)] max-h-[calc(100dvh-16px)] overflow-y-auto overflow-x-hidden studio-scroll p-2.5 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl space-y-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-bold text-slate-900 dark:text-white">
                Frame {framePopup.index + 1}
              </span>
              <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                · {popupFrameData.hold || 1}f ({((popupFrameData.hold || 1) / Math.max(1, snap.fps)).toFixed(2)}s)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFramePopup(null)}
              aria-label="Close frame menu"
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {frameDurSubOpen ? (
            <div className="space-y-2.5 pt-0.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setFrameDurSubOpen(false)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <span className="text-[11px] font-bold text-slate-500">Set Duration</span>
              </div>

              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-[#141519]">
                {(['frames', 'seconds'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => {
                      const curVal = Math.max(0.05, Number(frameDurDraft) || 1);
                      const fps = Math.max(1, snap.fps);
                      if (unit === 'seconds' && frameDurUnit === 'frames') {
                        setFrameDurDraft((curVal / fps).toFixed(2));
                      } else if (unit === 'frames' && frameDurUnit === 'seconds') {
                        setFrameDurDraft(String(Math.max(1, Math.round(curVal * fps))));
                      }
                      setFrameDurUnit(unit);
                    }}
                    className={`h-8 rounded-lg text-xs font-semibold capitalize cursor-pointer transition ${
                      frameDurUnit === unit
                        ? 'bg-white dark:bg-[#252832] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {unit}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const fps = Math.max(1, snap.fps);
                    const curTicks =
                      frameDurUnit === 'frames'
                        ? Math.max(1, Math.round(Number(frameDurDraft) || 1))
                        : Math.max(1, Math.round((Number(frameDurDraft) || 0) * fps));
                    const nextTicks = Math.max(1, curTicks - 1);
                    engine.setFrameHoldAt(framePopup.index, nextTicks);
                    setFrameDurDraft(frameDurUnit === 'frames' ? String(nextTicks) : (nextTicks / fps).toFixed(2));
                  }}
                  className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] font-bold text-base hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  -
                </button>
                <input
                  type="number"
                  min={frameDurUnit === 'frames' ? 1 : 0.05}
                  step={frameDurUnit === 'frames' ? 1 : 0.1}
                  value={frameDurDraft}
                  onChange={(e) => {
                    setFrameDurDraft(e.target.value);
                    const num = Number(e.target.value);
                    if (!Number.isFinite(num) || num <= 0) return;
                    const fps = Math.max(1, snap.fps);
                    const ticks = frameDurUnit === 'frames' ? Math.round(num) : Math.round(num * fps);
                    engine.setFrameHoldAt(framePopup.index, Math.max(1, ticks));
                  }}
                  className="flex-1 min-w-0 h-10 px-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141519] text-center font-mono-num font-bold text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const fps = Math.max(1, snap.fps);
                    const curTicks =
                      frameDurUnit === 'frames'
                        ? Math.max(1, Math.round(Number(frameDurDraft) || 1))
                        : Math.max(1, Math.round((Number(frameDurDraft) || 0) * fps));
                    const nextTicks = Math.min(240, curTicks + 1);
                    engine.setFrameHoldAt(framePopup.index, nextTicks);
                    setFrameDurDraft(frameDurUnit === 'frames' ? String(nextTicks) : (nextTicks / fps).toFixed(2));
                  }}
                  className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] font-bold text-base hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  +
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    engine.setFrameHoldAt(framePopup.index, 1);
                    setFrameDurDraft(frameDurUnit === 'frames' ? '1' : (1 / Math.max(1, snap.fps)).toFixed(2));
                  }}
                  className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFrameDurSubOpen(false)}
                  className="flex-1 h-9 rounded-xl bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 3 Core FlipaClip Frame Actions */}
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const hold = popupFrameData.hold || 1;
                    setFrameDurUnit('frames');
                    setFrameDurDraft(String(hold));
                    setFrameDurSubOpen(true);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-[#e8472f]" />
                    <span>Set duration</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFramePopup(null);
                    engine.setAddFrameDragMode(true);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between bg-cyan-500/12 hover:bg-cyan-500/20 font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Layers className="w-4 h-4" />
                    <span>Add frame</span>
                  </span>
                  <span className="text-[10px] opacity-80">Drag to add</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    engine.setThumbnailFrame(framePopup.index);
                    setFramePopup(null);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer transition"
                >
                  <span className="flex items-center gap-2.5">
                    <ImageIcon className="w-4 h-4 text-amber-500" />
                    <span>Set as thumbnail</span>
                  </span>
                  {snap.thumbnailFrameIndex === framePopup.index && (
                    <Check className="w-4 h-4 text-emerald-500" />
                  )}
                </button>

                {popupFrameGroup && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openGroupPopupAt(popupFrameGroup, framePopup.x, framePopup.y)}
                      className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl flex items-center justify-between border border-cyan-500/35 bg-cyan-500/8 hover:bg-cyan-500/15 font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer transition"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Repeat2 className="w-4 h-4 shrink-0" />
                        <span className="truncate">Group: {popupFrameGroup.name}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        engine.ungroupFrameGroup(popupFrameGroup.id);
                        setFramePopup(null);
                      }}
                      title={`Ungroup ${popupFrameGroup.name}`}
                      className="min-h-[40px] px-2.5 rounded-xl flex items-center gap-1 border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 font-semibold text-rose-600 dark:text-rose-300 cursor-pointer shrink-0 transition"
                    >
                      <Ungroup className="w-3.5 h-3.5" />
                      <span>Ungroup</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Frame Tools */}
              <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.07] grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    engine.addBlankFrame(framePopup.index + 1);
                    setFramePopup(null);
                  }}
                  className="h-8 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                >
                  Insert blank
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.dupFrame(framePopup.index);
                    setFramePopup(null);
                  }}
                  className="h-8 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.copyFrame(framePopup.index);
                    setFramePopup(null);
                  }}
                  className="h-8 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                >
                  Copy frame
                </button>
                <button
                  type="button"
                  disabled={!snap.hasFrameClipboard}
                  onClick={() => {
                    engine.pasteFrame(framePopup.index);
                    setFramePopup(null);
                  }}
                  className="h-8 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 text-left font-medium cursor-pointer"
                >
                  Paste frame
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.setLoopRange(framePopup.index, range?.endFrame ?? null);
                    setFramePopup(null);
                  }}
                  className="h-8 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                >
                  Range Start ([)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.setLoopRange(range?.startFrame ?? null, framePopup.index);
                    setFramePopup(null);
                  }}
                  className="h-8 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                >
                  Range End (])
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.clearFrameArt(framePopup.index);
                    setFramePopup(null);
                  }}
                  className="h-8 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                >
                  Clear art
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.deleteFrame(framePopup.index);
                    setFramePopup(null);
                  }}
                  className="h-8 px-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-left font-medium cursor-pointer"
                >
                  Delete frame
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* FlipaClip-Style Frame Group Popup (Rename, Open, Hide, Duration w/ Frames|Seconds + Reset, Repeat, Opacity Slider) */}
      {groupPopup && activeGroupPopupData && activeGroupBounds && (
        <div
          ref={groupPopupRef}
          style={{
            left: groupPopupCoords.left,
            top: groupPopupCoords.top,
          }}
          className="fixed z-50 w-[284px] max-w-[calc(100vw-16px)] max-h-[calc(100dvh-16px)] overflow-y-auto overflow-x-hidden studio-scroll p-3 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80 dark:border-white/[0.08]">
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                <Repeat2 className="w-4 h-4 text-cyan-500 shrink-0" />
                <span className="truncate">{activeGroupPopupData.name}</span>
              </div>
              <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                F{activeGroupBounds.start + 1}–F{activeGroupBounds.end + 1} · {activeGroupBounds.count} frames
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGroupPopup(null)}
              aria-label="Close group menu"
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {groupSubView === 'rename' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setGroupSubView('main')}
                  className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <span className="font-bold text-slate-500">Rename Group</span>
              </div>
              <input
                autoFocus
                type="text"
                value={groupRenameDraft}
                onChange={(e) => setGroupRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    engine.renameFrameGroup(activeGroupPopupData.id, groupRenameDraft);
                    setGroupSubView('main');
                  }
                }}
                placeholder="Group name..."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141519] text-sm font-medium outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={() => {
                  engine.renameFrameGroup(activeGroupPopupData.id, groupRenameDraft);
                  setGroupSubView('main');
                }}
                className="w-full h-10 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer"
              >
                Save Name
              </button>
            </div>
          )}

          {groupSubView === 'duration' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setGroupSubView('main')}
                  className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <span className="font-bold text-slate-500">Group Duration</span>
              </div>

              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-[#141519]">
                {(['frames', 'seconds'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => {
                      const curVal = Math.max(0.05, Number(groupDurDraft) || activeGroupBounds.totalTicks);
                      const fps = Math.max(1, snap.fps);
                      if (unit === 'seconds' && groupDurUnit === 'frames') {
                        setGroupDurDraft((curVal / fps).toFixed(2));
                      } else if (unit === 'frames' && groupDurUnit === 'seconds') {
                        setGroupDurDraft(String(Math.max(activeGroupBounds.count, Math.round(curVal * fps))));
                      }
                      setGroupDurUnit(unit);
                    }}
                    className={`h-9 rounded-lg text-xs font-semibold capitalize cursor-pointer transition ${
                      groupDurUnit === unit
                        ? 'bg-white dark:bg-[#252832] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {unit}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const fps = Math.max(1, snap.fps);
                    const nextTicks = Math.max(activeGroupBounds.count, activeGroupBounds.totalTicks - 1);
                    engine.setFrameGroupDurationTicks(activeGroupPopupData.id, nextTicks);
                    setGroupDurDraft(groupDurUnit === 'frames' ? String(nextTicks) : (nextTicks / fps).toFixed(2));
                  }}
                  className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] font-bold text-base hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  -
                </button>
                <input
                  type="number"
                  min={groupDurUnit === 'frames' ? activeGroupBounds.count : Number((activeGroupBounds.count / Math.max(1, snap.fps)).toFixed(2))}
                  step={groupDurUnit === 'frames' ? 1 : 0.1}
                  value={groupDurDraft}
                  onChange={(e) => {
                    setGroupDurDraft(e.target.value);
                    const num = Number(e.target.value);
                    if (!Number.isFinite(num) || num <= 0) return;
                    const fps = Math.max(1, snap.fps);
                    const ticks = groupDurUnit === 'frames' ? Math.round(num) : Math.round(num * fps);
                    engine.setFrameGroupDurationTicks(activeGroupPopupData.id, ticks);
                  }}
                  className="flex-1 min-w-0 h-10 px-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141519] text-center font-mono-num font-bold text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const fps = Math.max(1, snap.fps);
                    const nextTicks = activeGroupBounds.totalTicks + 1;
                    engine.setFrameGroupDurationTicks(activeGroupPopupData.id, nextTicks);
                    setGroupDurDraft(groupDurUnit === 'frames' ? String(nextTicks) : (nextTicks / fps).toFixed(2));
                  }}
                  className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] font-bold text-base hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  +
                </button>
              </div>

              <div className="text-center font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                Total: {activeGroupBounds.totalTicks} frames · {(activeGroupBounds.totalTicks / Math.max(1, snap.fps)).toFixed(2)}s
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    engine.resetFrameGroupDuration(activeGroupPopupData.id);
                    const fps = Math.max(1, snap.fps);
                    const resetTicks = activeGroupBounds.count;
                    setGroupDurDraft(groupDurUnit === 'frames' ? String(resetTicks) : (resetTicks / fps).toFixed(2));
                  }}
                  className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGroupSubView('main')}
                  className="flex-1 h-9 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {groupSubView === 'main' && (
            <div className="space-y-1.5">
              {/* Rename */}
              <button
                type="button"
                onClick={() => {
                  setGroupRenameDraft(activeGroupPopupData.name);
                  setGroupSubView('rename');
                }}
                className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Pencil className="w-4 h-4 text-slate-500" />
                  <span>Rename</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              {/* Open / Collapse */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    engine.setFrameGroupOpen(activeGroupPopupData.id, true);
                    setGroupPopup(null);
                  }}
                  className="min-h-[40px] px-3 rounded-xl flex items-center justify-center gap-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 font-semibold text-cyan-700 dark:text-cyan-300 cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>Open</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.setFrameGroupOpen(activeGroupPopupData.id, !!activeGroupPopupData.collapsed);
                  }}
                  className="min-h-[40px] px-3 rounded-xl flex items-center justify-center gap-1.5 bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4" />
                  <span>{activeGroupPopupData.collapsed ? 'Expand' : 'Fold'}</span>
                </button>
              </div>

              {/* Hide / Show */}
              <button
                type="button"
                onClick={() => engine.toggleFrameGroupHidden(activeGroupPopupData.id)}
                className={`w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between font-semibold cursor-pointer transition ${
                  activeGroupPopupData.hidden
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {activeGroupPopupData.hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-slate-500" />}
                  <span>{activeGroupPopupData.hidden ? 'Show group' : 'Hide'}</span>
                </span>
                <span className="text-[11px] opacity-80">{activeGroupPopupData.hidden ? 'Hidden' : 'Visible'}</span>
              </button>

              {/* Duration */}
              <button
                type="button"
                onClick={() => {
                  const fps = Math.max(1, snap.fps);
                  setGroupDurDraft(
                    groupDurUnit === 'frames'
                      ? String(activeGroupBounds.totalTicks)
                      : (activeGroupBounds.totalTicks / fps).toFixed(2),
                  );
                  setGroupSubView('duration');
                }}
                className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/[0.12] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-[#e8472f]" />
                  <span>Duration</span>
                </span>
                <span className="flex items-center gap-1 font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{activeGroupBounds.totalTicks}f</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>

              {/* Repeat Stepper */}
              <div className="min-h-[42px] px-3 rounded-xl flex items-center justify-between bg-slate-100/80 dark:bg-white/[0.06]">
                <span className="flex items-center gap-2.5 font-semibold text-slate-800 dark:text-slate-100">
                  <Repeat2 className="w-4 h-4 text-cyan-500" />
                  <span>Repeat</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeGroupPopupData.repeat <= 1}
                    onClick={() => engine.setFrameGroupRepeat(activeGroupPopupData.id, activeGroupPopupData.repeat - 1)}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-[#252832] border border-slate-200 dark:border-white/10 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    -
                  </button>
                  <span className="font-mono-num font-bold w-7 text-center">{activeGroupPopupData.repeat}×</span>
                  <button
                    type="button"
                    onClick={() => engine.setFrameGroupRepeat(activeGroupPopupData.id, activeGroupPopupData.repeat + 1)}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-[#252832] border border-slate-200 dark:border-white/10 font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Opacity Slider */}
              <div className="px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-white/[0.06] space-y-1.5">
                <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-100">
                  <span>Opacity</span>
                  <span className="font-mono-num text-[11px]">{Math.round(activeGroupPopupData.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(activeGroupPopupData.opacity * 100)}
                  onChange={(e) => engine.setFrameGroupOpacity(activeGroupPopupData.id, Number(e.target.value) / 100)}
                  aria-label="Frame group opacity"
                  className="w-full accent-cyan-600 cursor-pointer h-2"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  engine.ungroupFrameGroup(activeGroupPopupData.id);
                  setGroupPopup(null);
                }}
                className="w-full min-h-[38px] px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Ungroup className="w-4 h-4" />
                <span>Ungroup frames</span>
              </button>
            </div>
          )}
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

      {/* Minimal Mode: Clean 6-Button Thumb Action Bar (Undo · Redo · Copy · Paste · Media · Audio) */}
      {isMinimal && (
      <div ref={row3MenuRef} className="relative px-1 py-1 grid grid-cols-6 items-center bg-white dark:bg-[#191b22]">
        <button
          type="button"
          disabled={!snap.canUndo}
          onClick={() => engine.undo()}
          title="Undo"
          aria-label="Undo"
          className="min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-800 dark:text-slate-100 disabled:opacity-30 active:bg-slate-100 dark:active:bg-white/10 cursor-pointer transition"
        >
          <Undo2 className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none">Undo</span>
        </button>

        <button
          type="button"
          disabled={!snap.canRedo}
          onClick={() => engine.redo()}
          title="Redo"
          aria-label="Redo"
          className="min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-800 dark:text-slate-100 disabled:opacity-30 active:bg-slate-100 dark:active:bg-white/10 cursor-pointer transition"
        >
          <Redo2 className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none">Redo</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (snap.hasSelection) {
              engine.copySelection();
            } else {
              engine.copyFrame();
              onLongPressHint?.(`Copied Frame ${snap.frameIndex + 1}`);
            }
          }}
          title={snap.hasSelection ? 'Copy object' : 'Copy frame'}
          aria-label={snap.hasSelection ? 'Copy object' : 'Copy frame'}
          className="min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-800 dark:text-slate-100 active:bg-slate-100 dark:active:bg-white/10 cursor-pointer transition"
        >
          <Copy className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none">Copy</span>
        </button>

        <button
          type="button"
          disabled={!canPasteAny}
          onClick={() => {
            if (snap.hasClipboard) engine.pasteSelection();
            else if (snap.hasFrameClipboard) engine.pasteFrame();
          }}
          title={snap.hasClipboard ? 'Paste object' : 'Paste frame'}
          aria-label={snap.hasClipboard ? 'Paste object' : 'Paste frame'}
          className="min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-800 dark:text-slate-100 disabled:opacity-30 active:bg-slate-100 dark:active:bg-white/10 cursor-pointer transition"
        >
          <ClipboardPaste className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none">Paste</span>
        </button>

        <button
          type="button"
          onClick={(e) => openRow3Popover('media', e.currentTarget, 224)}
          title="Add image or video"
          aria-label="Add image or video"
          className={`min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 active:bg-slate-100 dark:active:bg-white/10 cursor-pointer transition ${
            row3Menu === 'media' ? 'text-[#e8472f]' : 'text-slate-800 dark:text-slate-100'
          }`}
        >
          <ImageIcon className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none whitespace-nowrap">Media</span>
        </button>

        <button
          type="button"
          onClick={(e) => openRow3Popover('audio', e.currentTarget, 288)}
          title="Add audio, record voice, SFX & lip sync"
          aria-label="Add audio"
          className={`min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 active:bg-slate-100 dark:active:bg-white/10 cursor-pointer transition ${
            row3Menu === 'audio' || audioDrawerActive || snap.recording
              ? 'text-[#e8472f]'
              : 'text-slate-800 dark:text-slate-100'
          }`}
        >
          <Music className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none whitespace-nowrap">Audio</span>
        </button>

        {/* Mobile Media Popover */}
        {row3Menu === 'media' && (
          <ViewportPopover
            anchorRect={row3AnchorRect}
            innerRef={row3MenuPopRef}
            placement="top"
            align="end"
            widthPx={224}
            gap={8}
            className="p-2 rounded-2xl bg-white dark:bg-[#1f2128] border border-slate-200 dark:border-white/10 shadow-2xl grid grid-cols-1 gap-1.5"
          >
            <button
              type="button"
              onClick={() => {
                setRow3Menu(null);
                onImportImage?.();
              }}
              className={`${btnCls} w-full justify-start h-10 text-xs`}
            >
              <ImageIcon className="w-4 h-4 text-sky-500" />
              <span>Import Image / Sequence</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRow3Menu(null);
                onImportVideo?.();
              }}
              className={`${btnCls} w-full justify-start h-10 text-xs`}
            >
              <Video className="w-4 h-4 text-purple-500" />
              <span>Import Video Frames</span>
            </button>
          </ViewportPopover>
        )}

        {/* Mobile Frame Timing Popover (opened via grab handle above frame strip) */}
        {mobileTimingOpen && row3AnchorRect && (
          <ViewportPopover
            anchorRect={row3AnchorRect}
            innerRef={frameMenuPopRef}
            placement="top"
            align="start"
            widthPx={288}
            gap={8}
            className="p-3 rounded-2xl bg-white/98 dark:bg-[#1f2128]/98 backdrop-blur-md border border-slate-200 dark:border-white/10 shadow-2xl space-y-2.5 text-xs"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>Timing &amp; Frames</span>
              <span className="font-mono-num text-slate-700 dark:text-slate-200">
                {snap.totalDurationSec.toFixed(1)}s · {snap.frameCount}f
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="flex items-center justify-between gap-1 bg-slate-100/85 dark:bg-white/[0.06] px-2 h-8 rounded-xl">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">FPS</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => engine.setFps(snap.fps - 1)} className="w-5 font-bold cursor-pointer">-</button>
                  <span className="font-mono-num font-semibold w-5 text-center">{snap.fps}</span>
                  <button type="button" onClick={() => engine.setFps(snap.fps + 1)} className="w-5 font-bold cursor-pointer">+</button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-1 bg-slate-100/85 dark:bg-white/[0.06] px-2 h-8 rounded-xl">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Hold</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => engine.setFrameHold(snap.frameHold - 1)} className="w-5 font-bold cursor-pointer">-</button>
                  <span className="font-mono-num font-semibold w-5 text-center">×{snap.frameHold}</span>
                  <button type="button" onClick={() => engine.setFrameHold(snap.frameHold + 1)} className="w-5 font-bold cursor-pointer">+</button>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <button type="button" onClick={() => engine.dupFrame()} className={`${btnCls} h-9 flex-col gap-0 px-1`}>
                <CopyPlus className="w-3.5 h-3.5" />
                <span className="text-[9px]">Dup</span>
              </button>
              <button type="button" disabled={atFirst} onClick={() => engine.moveFrame(-1)} className={`${btnCls} h-9 flex-col gap-0 px-1`}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="text-[9px]">Left</span>
              </button>
              <button type="button" disabled={atLast} onClick={() => engine.moveFrame(1)} className={`${btnCls} h-9 flex-col gap-0 px-1`}>
                <ArrowRight className="w-3.5 h-3.5" />
                <span className="text-[9px]">Right</span>
              </button>
              <button type="button" onClick={() => engine.deleteFrame()} className={`${btnCls} h-9 flex-col gap-0 px-1 text-rose-500`}>
                <Trash2 className="w-3.5 h-3.5" />
                <span className="text-[9px]">Del</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => engine.setLoop(!snap.loop)}
                className={`${btnCls} h-8 justify-start ${snap.loop ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300' : ''}`}
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>{snap.loop ? 'Loop: On' : 'Loop: Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => engine.ensurePlaybackRange()}
                className={`${btnCls} h-8 justify-start ${hasLoopRange ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : ''}`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{hasLoopRange ? `F${loopMin + 1}–${loopMax + 1}` : 'Range'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  engine.setFrameSelectMode(!snap.frameSelectMode);
                  setMobileTimingOpen(false);
                }}
                className={`${btnCls} h-8 justify-start ${snap.frameSelectMode ? 'bg-[#e8472f]/15 text-[#e8472f]' : ''}`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Multi-Select</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowXSheet((v) => !v);
                  setMobileTimingOpen(false);
                }}
                className={`${btnCls} h-8 justify-start ${showXSheet ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300' : ''}`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Tracks View</span>
              </button>
            </div>
            <button
              type="button"
              onClick={toggleClassicView}
              className={`${btnCls} w-full justify-between h-8 ${classicView ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : ''}`}
            >
              <span className="inline-flex items-center gap-1.5">
                <AudioWaveform className="w-3.5 h-3.5" />
                <span>Classic Waveform View</span>
              </span>
              <span className="text-[10px] font-semibold">{showWaveformTrack ? 'On' : 'Off'}</span>
            </button>
          </ViewportPopover>
        )}

        {/* Mobile Row 3 Popovers (fixed & viewport-clamped so they never clip on 320px or landscape phones) */}
        {row3Menu === 'audio' && (
          <ViewportPopover
            anchorRect={row3AnchorRect}
            innerRef={row3MenuPopRef}
            placement="top"
            align="end"
            widthPx={288}
            gap={8}
            className="p-2.5 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl space-y-2"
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
                    onClick={() => engine.toggleMainAudioMute()}
                    className={`${btnCls} h-8 ${snap.audMuted ? 'bg-rose-500/15 text-rose-500' : 'text-sky-600 dark:text-sky-400'}`}
                    title={snap.audMuted ? 'Unmute main audio' : 'Mute main audio'}
                  >
                    {snap.audMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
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
              <div className="space-y-1">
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
                <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400 px-0.5">
                  <span>{snap.audioDuration.toFixed(1)}s audio</span>
                  {snap.audioDuration > snap.totalDurationSec + 0.05 && (
                    <button
                      type="button"
                      onClick={() => engine.fitFramesToAudio()}
                      className="text-sky-600 dark:text-sky-400 font-semibold cursor-pointer"
                    >
                      Match Timeline
                    </button>
                  )}
                </div>
              </div>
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

            <button
              type="button"
              onClick={toggleClassicView}
              className={`${btnCls} w-full justify-between h-8 ${
                classicView ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : ''
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <AudioWaveform className="w-3.5 h-3.5" />
                <span>Classic Waveform View</span>
              </span>
              <span className="text-[10px] font-semibold">{showWaveformTrack ? 'On' : 'Off'}</span>
            </button>
          </ViewportPopover>
        )}

        {row3Menu === 'fx' && (
          <ViewportPopover
            anchorRect={row3AnchorRect}
            innerRef={row3MenuPopRef}
            placement="top"
            align="start"
            widthPx={240}
            gap={8}
            className="p-2 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl grid grid-cols-1 gap-1.5"
          >
            {studioBtn('assets', 'My Assets', <Bookmark className="w-3.5 h-3.5 text-blue-500" />, true)}
            {studioBtn('fx', 'Effects', <Wand2 className={`w-3.5 h-3.5 ${activeDrawer === 'fx' ? 'text-white' : 'text-purple-500'}`} />, true)}
            {studioBtn('camera', 'Camera', <Camera className="w-3.5 h-3.5" />, true)}
            {studioBtn('loop', 'Loop Tween', <RefreshCw className="w-3.5 h-3.5" />, true)}
            {studioBtn('templates', 'Templates', <Film className="w-3.5 h-3.5" />, true)}
          </ViewportPopover>
        )}

        {row3Menu === 'cast' && (
          <ViewportPopover
            anchorRect={row3AnchorRect}
            innerRef={row3MenuPopRef}
            placement="top"
            align="end"
            widthPx={224}
            gap={8}
            className="p-2 rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-white/10 shadow-2xl grid grid-cols-1 gap-1.5"
          >
            {studioBtn('character', 'Character', <Sparkles className={`w-3.5 h-3.5 ${activeDrawer === 'character' ? 'text-white' : 'text-[#e8472f]'}`} />, true)}
            {studioBtn('rig', 'Stick Rig', <Users className="w-3.5 h-3.5" />, true)}
            {studioBtn('script', 'Script Studio', <Video className="w-3.5 h-3.5" />, true)}
          </ViewportPopover>
        )}
      </div>
      )}

      {/* Classic Mode: Full 1-Click Horizontal Studio Bar */}
      {!isMinimal && (
      <div className="flex px-2.5 py-1.5 items-center gap-1.5 overflow-x-auto overflow-y-hidden studio-scroll">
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
              title="Click overview waveform to scrub"
              className="w-32 h-6 rounded-lg bg-slate-100 dark:bg-[#141519] cursor-pointer shrink-0"
            />
            <span className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
              {snap.audioDuration.toFixed(1)}s
            </span>
            <button
              type="button"
              onClick={() => engine.toggleMainAudioMute()}
              title={snap.audMuted ? 'Unmute main audio' : 'Mute main audio'}
              className={`${btnCls} ${snap.audMuted ? 'bg-rose-500/15 text-rose-500' : 'text-sky-600 dark:text-sky-400'}`}
            >
              {snap.audMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            {snap.audioDuration > snap.totalDurationSec + 0.05 && (
              <button
                type="button"
                onClick={() => engine.fitFramesToAudio()}
                title={`Extend timeline to match ${snap.audioDuration.toFixed(1)}s audio`}
                className="inline-flex items-center h-7 px-2 rounded-lg text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 cursor-pointer shrink-0"
              >
                Match
              </button>
            )}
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
        {studioBtn('character', 'Character', <Sparkles className={`w-3.5 h-3.5 ${activeDrawer === 'character' ? 'text-white' : 'text-[#e8472f]'}`} />)}
        {studioBtn('rig', 'Stick Rig', <Users className="w-3.5 h-3.5" />)}
        {studioBtn('script', 'Script Studio', <Video className="w-3.5 h-3.5" />)}
        {studioBtn('ai', 'AI Bridge', <Bot className={`w-3.5 h-3.5 ${activeDrawer === 'ai' ? 'text-white' : 'text-[#e8472f]'}`} />)}
      </div>
      )}
      {reorderDrag && (
        <div
          className="fixed pointer-events-none z-[120] -translate-x-1/2 -translate-y-full px-3 py-1.5 rounded-xl bg-[#e8472f] text-white text-[11px] font-bold shadow-2xl border border-white/25 whitespace-nowrap"
          style={{ left: reorderDrag.curX, top: reorderDrag.curY - 18 }}
        >
          Frame {reorderDrag.fromIdx + 1}
          {reorderDrag.overIdx !== reorderDrag.fromIdx ? ` → ${reorderDrag.overIdx + 1}` : ''}
        </div>
      )}
      {snap.dragGhost && (
        <div
          className="fixed pointer-events-none z-[120] px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[11px] font-semibold shadow-xl border border-sky-300/60 whitespace-nowrap"
          style={{ left: snap.dragGhost.x + 12, top: snap.dragGhost.y + 12 }}
        >
          Copy &ldquo;{snap.dragGhost.name}&rdquo; &rarr; F{(snap.dropFrameIdx ?? 0) + 1}
        </div>
      )}
    </footer>
  );
};
