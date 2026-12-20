import React, { useEffect, useRef, useState } from 'react';
import {
  BoxSelect,
  Circle,
  Eraser,
  FlipHorizontal,
  Hand,
  Lasso,
  LayoutGrid,
  MessageCircle,
  Minus,
  MousePointer2,
  PaintBucket,
  PenTool,
  Pipette,
  Ruler,
  Spline,
  Square,
  Type,
} from 'lucide-react';
import type { EngineSnapshot, ToolId } from '../types/studio';
import { BASE_SWATCHES, StudioEngine } from '../engine/studioEngine';
import { hexRGB, normalizeHex, rgbToHex } from '../utils/color';
import { ViewportPopover } from './ViewportPopover';

interface ToolRailProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
}

const BSplineIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 18 C 5 6, 19 6, 20 18" />
    <path d="M4 18 L 7 6 L 17 6 L 20 18" strokeDasharray="2 2" strokeWidth="1.2" opacity="0.65" />
    <circle cx="4" cy="18" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="7" cy="6" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="17" cy="6" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="20" cy="18" r="1.5" fill="currentColor" stroke="none" />
  </svg>
);

const TOOLS: { id: ToolId; label: string; key: string; primary?: boolean; icon: React.ReactNode }[] = [
  { id: 'sel', label: 'Select / Transform', key: 'V', primary: true, icon: <MousePointer2 className="w-4 h-4" /> },
  { id: 'pen', label: 'Pen / Brush', key: 'B', primary: true, icon: <PenTool className="w-4 h-4" /> },
  { id: 'eraser', label: 'Eraser', key: 'E', primary: true, icon: <Eraser className="w-4 h-4" /> },
  { id: 'fill', label: 'Paint Bucket', key: 'G', primary: true, icon: <PaintBucket className="w-4 h-4" /> },
  { id: 'lasso', label: 'Lasso Select', key: 'S', icon: <Lasso className="w-4 h-4" /> },
  { id: 'marq', label: 'Marquee Box', key: 'M', icon: <BoxSelect className="w-4 h-4" /> },
  { id: 'curve', label: 'Bezier Curve Pen', key: 'C', icon: <Spline className="w-4 h-4" /> },
  { id: 'bspline', label: 'B-Spline Smooth Curve', key: 'P', icon: <BSplineIcon /> },
  { id: 'line', label: 'Line', key: 'L', icon: <Minus className="w-4 h-4" /> },
  { id: 'rect', label: 'Rectangle', key: 'R', primary: true, icon: <Square className="w-4 h-4" /> },
  { id: 'ellipse', label: 'Ellipse', key: 'O', icon: <Circle className="w-4 h-4" /> },
  { id: 'text', label: 'Text Tool', key: 'T', primary: true, icon: <Type className="w-4 h-4" /> },
  { id: 'bubble', label: 'Speech / Thought Bubble', key: 'Q', icon: <MessageCircle className="w-4 h-4" /> },
  { id: 'pick', label: 'Eyedropper', key: 'I', icon: <Pipette className="w-4 h-4" /> },
  { id: 'hand', label: 'Pan Canvas', key: 'H', primary: true, icon: <Hand className="w-4 h-4" /> },
];

export const ToolRail: React.FC<ToolRailProps> = ({ engine, snap }) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const colorRef = useRef<HTMLDivElement>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const pickerTimerRef = useRef<number | null>(null);
  const pendingPickerHexRef = useRef<string | null>(null);
  const [hexInput, setHexInput] = useState(snap.color);
  const [customPalette, setCustomPalette] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('tw-custom-palette');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 15) : [];
    } catch {
      return [];
    }
  });
  const rgb = hexRGB(snap.color);

  useEffect(() => {
    setHexInput(snap.color);
  }, [snap.color]);

  const applyHexInput = () => {
    const norm = normalizeHex(hexInput);
    if (norm) {
      engine.applyPaletteColor(norm, 'auto', true);
      setHexInput(norm);
    } else {
      setHexInput(snap.color);
    }
  };

  const addCustomSwatch = () => {
    const norm = snap.color.toLowerCase();
    setCustomPalette((prev) => {
      if (prev.includes(norm)) return prev;
      const next = [norm, ...prev].slice(0, 15);
      try {
        localStorage.setItem('tw-custom-palette', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const removeCustomSwatch = (hex: string) => {
    setCustomPalette((prev) => {
      const next = prev.filter((c) => c !== hex);
      try {
        localStorage.setItem('tw-custom-palette', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    return () => {
      if (pickerTimerRef.current !== null) {
        window.clearTimeout(pickerTimerRef.current);
      }
    };
  }, []);

  const handlePickerChange = (hex: string) => {
    pendingPickerHexRef.current = hex;
    engine.applyPaletteColor(hex, 'auto', false);
    if (pickerTimerRef.current !== null) {
      window.clearTimeout(pickerTimerRef.current);
    }
    pickerTimerRef.current = window.setTimeout(() => {
      if (pendingPickerHexRef.current) {
        engine.commitRecentColor(pendingPickerHexRef.current);
        pendingPickerHexRef.current = null;
      }
      pickerTimerRef.current = null;
    }, 650);
  };

  const handlePickerBlur = (hex: string) => {
    if (pickerTimerRef.current !== null) {
      window.clearTimeout(pickerTimerRef.current);
      pickerTimerRef.current = null;
    }
    const target = pendingPickerHexRef.current || hex;
    pendingPickerHexRef.current = null;
    engine.commitRecentColor(target);
  };

  useEffect(() => {
    if (!moreOpen && !colorOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (
        moreOpen &&
        moreRef.current &&
        !moreRef.current.contains(t) &&
        !moreMenuRef.current?.contains(t)
      ) {
        setMoreOpen(false);
      }
      if (
        colorOpen &&
        colorRef.current &&
        !colorRef.current.contains(t) &&
        !colorMenuRef.current?.contains(t)
      ) {
        setColorOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setColorOpen(false);
      }
    };
    const onResize = () => {
      setMoreOpen(false);
      setColorOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [moreOpen, colorOpen]);

  const primaryTools = TOOLS.filter((t) => t.primary);
  const secondaryTools = TOOLS.filter((t) => !t.primary);
  const activeIsSecondary = secondaryTools.some((t) => t.id === snap.tool);
  const activeToolObj = TOOLS.find((t) => t.id === snap.tool);

  return (
    <aside className="w-12 sm:w-[80px] py-2 px-1.5 flex flex-col items-center gap-1.5 bg-white dark:bg-[#1c1e24] border-r border-slate-200/80 dark:border-slate-800/80 shrink-0 overflow-y-auto studio-scroll select-none relative z-20">
      {/* Compact Phone (< sm): Clean FlipaClip-style Primary Tools + More Tools Popover */}
      <div className="sm:hidden flex flex-col items-center gap-1.5 w-full">
        {primaryTools.map((t) => {
          const active = snap.tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => engine.setTool(t.id)}
              title={`${t.label} (${t.key})`}
              aria-label={t.label}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                active
                  ? 'bg-[#e8472f] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              {t.icon}
            </button>
          );
        })}

        {/* Active secondary tool indicator or More Tools launcher */}
        <div ref={moreRef} className="relative">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            title="More drawing tools, shapes, ruler & symmetry"
            aria-label="More tools"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
              activeIsSecondary || snap.rulerOn || snap.symmetryOn
                ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-[#e8472f]/40'
                : 'text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-white/[0.05] hover:bg-slate-200/80 dark:hover:bg-white/[0.1]'
            }`}
          >
            {activeIsSecondary && activeToolObj ? activeToolObj.icon : <LayoutGrid className="w-4 h-4" />}
          </button>

          {moreOpen && (
            <ViewportPopover
              anchorRef={moreRef}
              innerRef={moreMenuRef}
              placement="side-right"
              widthPx={240}
              gap={8}
              className="p-2.5 rounded-2xl bg-white/98 dark:bg-[#1c1e24]/98 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl space-y-2"
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">
                More Tools &amp; Guides
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {secondaryTools.map((t) => {
                  const active = snap.tool === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        engine.setTool(t.id);
                        setMoreOpen(false);
                      }}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[10px] font-medium cursor-pointer transition ${
                        active
                          ? 'bg-[#e8472f] text-white shadow-sm'
                          : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80'
                      }`}
                    >
                      {t.icon}
                      <span className="truncate max-w-full">{t.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    engine.toggleRuler();
                    setMoreOpen(false);
                  }}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[10px] font-medium cursor-pointer transition ${
                    snap.rulerOn
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Ruler className="w-4 h-4" />
                  <span>Ruler</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.toggleSymmetry();
                    setMoreOpen(false);
                  }}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[10px] font-medium cursor-pointer transition ${
                    snap.symmetryOn
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FlipHorizontal className="w-4 h-4" />
                  <span>Mirror</span>
                </button>
              </div>
            </ViewportPopover>
          )}
        </div>

        <div className="w-7 h-px bg-slate-200 dark:bg-slate-800 my-0.5 shrink-0" />

        {/* Mobile Color Circle Popover */}
        <div ref={colorRef} className="relative">
          <button
            type="button"
            onClick={() => setColorOpen((v) => !v)}
            title={`Color & Swatches (${snap.color})`}
            aria-label="Color & swatches"
            className="w-8 h-8 rounded-full border-2 border-white dark:border-slate-700 ring-2 ring-slate-300 dark:ring-slate-600 cursor-pointer shadow-sm transition active:scale-95"
            style={{ backgroundColor: snap.color }}
          />
          {colorOpen && (
            <ViewportPopover
              anchorRef={colorRef}
              innerRef={colorMenuRef}
              placement="side-right"
              widthPx={236}
              gap={8}
              className="p-3 rounded-2xl bg-white/98 dark:bg-[#1c1e24]/98 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Color</span>
                <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] cursor-pointer text-[11px] font-mono-num">
                  <span
                    className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600"
                    style={{ backgroundColor: snap.color }}
                  />
                  <span>{snap.color}</span>
                  <input
                    type="color"
                    value={snap.color}
                    onChange={(e) => handlePickerChange(e.target.value)}
                    onBlur={(e) => handlePickerBlur(e.target.value)}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="space-y-1.5 pb-2 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase text-slate-400 w-7">HEX</span>
                  <input
                    type="text"
                    value={hexInput}
                    onChange={(e) => setHexInput(e.target.value)}
                    onBlur={applyHexInput}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyHexInput();
                    }}
                    maxLength={7}
                    aria-label="HEX color code"
                    className="flex-1 min-w-0 h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num text-[11px] text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['R', 'G', 'B'] as const).map((ch, idx) => (
                    <label
                      key={ch}
                      className="flex items-center gap-1 bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-700 rounded-md px-1.5 h-6"
                    >
                      <span className="text-[9px] font-bold text-slate-400">{ch}</span>
                      <input
                        type="number"
                        min={0}
                        max={255}
                        value={rgb[idx]}
                        onChange={(e) => {
                          const next: [number, number, number] = [...rgb] as [number, number, number];
                          next[idx] = Math.max(0, Math.min(255, Number(e.target.value) || 0));
                          engine.applyPaletteColor(rgbToHex(next[0], next[1], next[2]), 'auto', true);
                        }}
                        aria-label={`${ch} channel`}
                        className="w-full min-w-0 bg-transparent font-mono-num text-[10px] text-slate-800 dark:text-slate-100 focus:outline-none"
                      />
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-5 gap-2 place-items-center">
                <button
                  type="button"
                  onClick={() => {
                    engine.applyNoFill();
                    setColorOpen(false);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    engine.applyNoOutline();
                    setColorOpen(false);
                  }}
                  title="No Fill (Transparent) · Right-click: No Outline"
                  aria-label="No Fill (Transparent)"
                  className={`w-7 h-7 rounded-full swatch-none border cursor-pointer transition ${
                    !snap.fillShape && !snap.hasSelection
                      ? 'ring-2 ring-[#e8472f] scale-110 border-slate-400'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                />
                {BASE_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      engine.applyPaletteColor(hex, 'auto', true);
                      setColorOpen(false);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      engine.applyPaletteColor(hex, 'stroke', true);
                      setColorOpen(false);
                    }}
                    title={
                      hex.toLowerCase() === '#ffffff'
                        ? snap.hasSelection
                          ? 'Solid White (#ffffff, opaque) · Click: Fill · Right-click: Outline'
                          : 'Solid White (#ffffff, opaque)'
                        : snap.hasSelection
                          ? `${hex} · Click: Color/Fill · Right-click: Outline`
                          : hex
                    }
                    className={`w-7 h-7 rounded-full border cursor-pointer transition ${
                      snap.color === hex ? 'ring-2 ring-[#e8472f] scale-110' : 'border-slate-300 dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">Custom Palette</span>
                  <button
                    type="button"
                    onClick={addCustomSwatch}
                    title="Save current color to custom palette"
                    className="text-[10px] font-semibold text-[#e8472f] hover:underline cursor-pointer"
                  >
                    + Save Color
                  </button>
                </div>
                {customPalette.length === 0 ? (
                  <p className="text-[10px] text-slate-400">Save favorite colors here (right-click to remove).</p>
                ) : (
                  <div className="grid grid-cols-5 gap-2 place-items-center">
                    {customPalette.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => {
                          engine.applyPaletteColor(hex, 'auto', true);
                          setColorOpen(false);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          removeCustomSwatch(hex);
                        }}
                        title={`${hex} · Click to use · Right-click to remove`}
                        className={`w-7 h-7 rounded-full border cursor-pointer ${
                          snap.color === hex ? 'ring-2 ring-[#e8472f]' : 'border-slate-300 dark:border-slate-700'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}
              </div>
              {snap.recentColors.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Recent</div>
                  <div className="grid grid-cols-5 gap-2 place-items-center">
                    {snap.recentColors.slice(0, 6).map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => {
                          engine.applyPaletteColor(hex, 'auto', true);
                          setColorOpen(false);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          engine.applyPaletteColor(hex, 'stroke', true);
                          setColorOpen(false);
                        }}
                        title={snap.hasSelection ? `${hex} · Click: Color/Fill · Right-click: Outline` : hex}
                        className={`w-7 h-7 rounded-full border cursor-pointer ${
                          snap.color === hex ? 'ring-2 ring-[#e8472f]' : 'border-slate-300 dark:border-slate-700'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </ViewportPopover>
          )}
        </div>
      </div>

      {/* Tablet & Desktop (sm+): Full Direct-Access Tool Rail */}
      <div className="hidden sm:grid grid-cols-2 gap-1 w-full place-items-center">
        {TOOLS.map((t) => {
          const active = snap.tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => engine.setTool(t.id)}
              title={`${t.label} (${t.key})`}
              aria-label={t.label}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer relative shrink-0 ${
                active
                  ? 'bg-[#e8472f] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              {t.icon}
            </button>
          );
        })}

        {/* Straight Ruler Toggle */}
        <button
          type="button"
          onClick={() => engine.toggleRuler()}
          title="Straight Ruler Guide (U)"
          aria-label="Ruler Guide"
          className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
            snap.rulerOn
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
          }`}
        >
          <Ruler className="w-4 h-4" />
        </button>

        {/* Vertical Mirror Symmetry Toggle */}
        <button
          type="button"
          onClick={() => engine.toggleSymmetry()}
          title="Mirror Symmetry Drawing (Y)"
          aria-label="Mirror Symmetry"
          className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
            snap.symmetryOn
              ? 'bg-violet-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
          }`}
        >
          <FlipHorizontal className="w-4 h-4" />
        </button>
      </div>

      <div className="hidden sm:block w-8 md:w-12 h-px bg-slate-200/80 dark:bg-slate-800/80 my-0.5 shrink-0" />

      {/* Desktop/Tablet Color Picker */}
      <label
        className="hidden sm:block w-8 h-8 rounded-full border-2 border-white dark:border-slate-700 ring-2 ring-slate-300 dark:ring-slate-600 cursor-pointer overflow-hidden shrink-0 shadow-sm"
        style={{ backgroundColor: snap.color }}
        title={snap.hasSelection ? `Color selection (${snap.color})` : `Color: ${snap.color}`}
      >
        <input
          type="color"
          value={snap.color}
          onChange={(e) => handlePickerChange(e.target.value)}
          onBlur={(e) => handlePickerBlur(e.target.value)}
          className="opacity-0 w-full h-full cursor-pointer"
        />
      </label>

      {/* Desktop/Tablet Base Swatches */}
      <div className="hidden sm:grid grid-cols-3 gap-1 pt-0.5">
        <button
          type="button"
          onClick={() => engine.applyNoFill()}
          onContextMenu={(e) => {
            e.preventDefault();
            engine.applyNoOutline();
          }}
          title="No Fill (Transparent) · Right-click: No Outline"
          aria-label="No Fill (Transparent)"
          className={`w-4 h-4 rounded-full swatch-none border cursor-pointer transition ${
            (snap.hasSelection && snap.selection?.shapeClosed && !snap.selection?.shapeFill) ||
            (!snap.hasSelection && !snap.fillShape)
              ? 'ring-2 ring-[#e8472f] scale-110 border-slate-400'
              : 'border-slate-300 dark:border-slate-600'
          }`}
        />
        {BASE_SWATCHES.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => engine.applyPaletteColor(hex, 'auto', true)}
            onContextMenu={(e) => {
              e.preventDefault();
              engine.applyPaletteColor(hex, 'stroke', true);
            }}
            title={
              hex.toLowerCase() === '#ffffff'
                ? snap.hasSelection
                  ? 'Solid White (#ffffff, opaque) · Click: Fill · Right-click: Outline'
                  : 'Solid White (#ffffff, opaque)'
                : snap.hasSelection
                  ? `${hex} · Click: Fill/Color · Right-click: Outline`
                  : hex
            }
            className={`w-4 h-4 rounded-full border cursor-pointer transition ${
              snap.color === hex ? 'ring-2 ring-[#e8472f] scale-110' : 'border-slate-300 dark:border-slate-700'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>

      {/* Desktop/Tablet Recent Colors */}
      {snap.recentColors.length > 0 && (
        <div className="hidden sm:grid grid-cols-3 gap-1 pt-1 border-t border-slate-200/80 dark:border-slate-800/80 mt-0.5">
          {snap.recentColors.slice(0, 6).map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => engine.applyPaletteColor(hex, 'auto', true)}
              onContextMenu={(e) => {
                e.preventDefault();
                engine.applyPaletteColor(hex, 'stroke', true);
              }}
              title={snap.hasSelection ? `Recent ${hex} · Click: Fill/Color · Right-click: Outline` : `Recent: ${hex}`}
              className={`w-4 h-4 rounded-full border cursor-pointer ${
                snap.color === hex ? 'ring-2 ring-[#e8472f]' : 'border-slate-300 dark:border-slate-700'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      )}
    </aside>
  );
};
