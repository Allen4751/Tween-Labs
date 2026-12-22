import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Circle,
  Copy,
  FolderPlus,
  GitBranch,
  LayoutGrid,
  Pencil,
  Pipette,
  Plus,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { EngineSnapshot } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { useDraggablePanel } from '../hooks/useDraggablePanel';
import {
  clamp,
  getHarmonyColors,
  hexToHsv,
  hsvToHex,
  hsvToRgb,
  normalizeHex,
  rgbToHex,
  rgbToHsv,
  type HarmonyMode,
  type HsvColor,
} from '../utils/color';

type ColorTab = 'wheel' | 'classic' | 'harmony' | 'value' | 'swatch';
type ApplyTarget = 'auto' | 'fill' | 'stroke';

interface PaletteCategory {
  id: string;
  name: string;
  builtIn?: boolean;
}

interface PaletteGroup {
  id: string;
  name: string;
  categoryId: string;
  colors: string[];
  builtIn?: boolean;
}

const CATEGORIES_KEY = 'tw-color-categories-v2';
const PALETTES_KEY_V2 = 'tw-color-palettes-v2';
const PALETTES_KEY_V1 = 'tw-color-palettes-v1';
const ACTIVE_PALETTE_KEY = 'tw-active-palette-id';
const ACTIVE_CATEGORY_KEY = 'tw-active-category-filter';

const DEFAULT_CUSTOM_CATEGORY_ID = 'my-palettes';

const BUILTIN_CATEGORIES: PaletteCategory[] = [
  { id: 'starter', name: 'Starter', builtIn: true },
  { id: 'characters', name: 'Characters', builtIn: true },
  { id: 'scenes', name: 'Scenes', builtIn: true },
  { id: 'styles', name: 'Styles', builtIn: true },
];

const BUILTIN_PALETTES: PaletteGroup[] = [
  {
    id: 'basic',
    name: 'Basic',
    categoryId: 'starter',
    builtIn: true,
    colors: ['#5cd4f2', '#a8dadc', '#e9edc9', '#f4a261', '#ff6b00', '#1b1f2a', '#ffffff'],
  },
  {
    id: 'sketch',
    name: 'Sketch',
    categoryId: 'starter',
    builtIn: true,
    colors: ['#f6df98', '#f2e8cf', '#e9f5db', '#4a473f', '#9fa8da', '#e0fbfc'],
  },
  {
    id: 'skin-tones',
    name: 'Skin Tones',
    categoryId: 'characters',
    builtIn: true,
    colors: ['#ffe6d5', '#f5cba7', '#e0ac69', '#c68642', '#8d5524', '#4e2e16', '#d88c8c'],
  },
  {
    id: 'hair-eyes',
    name: 'Hair & Eyes',
    categoryId: 'characters',
    builtIn: true,
    colors: ['#1e1b18', '#4a3728', '#8b5a2b', '#d9a05b', '#a83232', '#3b6ea5', '#4c8b5e'],
  },
  {
    id: 'warm',
    name: 'Warm Studio',
    categoryId: 'scenes',
    builtIn: true,
    colors: ['#c8c2b4', '#d8dee2', '#f7f5f0', '#383829', '#524f3c', '#9c7a54'],
  },
  {
    id: 'japan',
    name: 'Old Japan',
    categoryId: 'scenes',
    builtIn: true,
    colors: ['#6d525c', '#6e766f', '#c84b31', '#df805c', '#ecba82', '#2d4263'],
  },
  {
    id: 'night',
    name: 'Night Scene',
    categoryId: 'scenes',
    builtIn: true,
    colors: ['#0f172a', '#1e293b', '#334155', '#4f46e5', '#38bdf8', '#fde68a'],
  },
  {
    id: 'retro',
    name: 'Retro Animation',
    categoryId: 'styles',
    builtIn: true,
    colors: ['#ff595e', '#f1f7dc', '#7ca99f', '#636d73', '#3d3f54', '#ffca3a'],
  },
  {
    id: 'cartoon',
    name: 'Fun Cartoon',
    categoryId: 'styles',
    builtIn: true,
    colors: ['#00d1ff', '#6c6c6c', '#ffaa2b', '#ff6d2b', '#ff1d32', '#22c55e'],
  },
  {
    id: 'pop',
    name: 'Pop Vivid',
    categoryId: 'styles',
    builtIn: true,
    colors: ['#a6ff00', '#ffa600', '#ff009d', '#aa00ff', '#00aaff', '#ffffff'],
  },
  {
    id: 'neon',
    name: 'Neon',
    categoryId: 'styles',
    builtIn: true,
    colors: ['#ff0090', '#ffd000', '#aaff00', '#2b8cff', '#aa00ff', '#05f2db'],
  },
];

const HARMONY_MODES: { id: HarmonyMode; label: string }[] = [
  { id: 'complementary', label: 'Comp' },
  { id: 'analogous', label: 'Analog' },
  { id: 'triadic', label: 'Triad' },
  { id: 'split', label: 'Split' },
  { id: 'tetradic', label: 'Tetra' },
];

const WHEEL_CANVAS_PX = 240;
const WHEEL_SV_RATIO = 154 / WHEEL_CANVAS_PX;
const HARMONY_CANVAS_PX = 240;

function loadCustomCategories(): PaletteCategory[] {
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter(
          (c): c is PaletteCategory => c && typeof c.id === 'string' && typeof c.name === 'string',
        );
        if (clean.length > 0) return clean;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [{ id: DEFAULT_CUSTOM_CATEGORY_ID, name: 'My Palettes' }];
}

function saveCustomCategories(cats: PaletteCategory[]) {
  try {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(cats));
  } catch {
    // ignore
  }
}

function loadCustomPalettes(): PaletteGroup[] {
  try {
    const rawV2 = localStorage.getItem(PALETTES_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((p): p is PaletteGroup => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.colors))
          .map((p) => ({
            ...p,
            categoryId: typeof p.categoryId === 'string' && p.categoryId ? p.categoryId : DEFAULT_CUSTOM_CATEGORY_ID,
            colors: p.colors.filter((c): c is string => typeof c === 'string'),
          }));
      }
    }
    // Migrate v1 custom palettes into My Palettes category
    const rawV1 = localStorage.getItem(PALETTES_KEY_V1);
    if (rawV1) {
      const parsed = JSON.parse(rawV1);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.colors))
          .map((p) => ({
            id: p.id,
            name: p.name,
            categoryId: DEFAULT_CUSTOM_CATEGORY_ID,
            colors: p.colors.filter((c: unknown): c is string => typeof c === 'string'),
          }));
      }
    }
    // Migrate legacy flat swatch list
    const legacyRaw = localStorage.getItem('tw-custom-palette');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (Array.isArray(legacy) && legacy.length > 0) {
        return [
          {
            id: 'custom-1',
            name: 'Saved Swatches',
            categoryId: DEFAULT_CUSTOM_CATEGORY_ID,
            colors: legacy.filter((c): c is string => typeof c === 'string'),
          },
        ];
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function saveCustomPalettes(palettes: PaletteGroup[]) {
  try {
    localStorage.setItem(PALETTES_KEY_V2, JSON.stringify(palettes));
  } catch {
    // ignore
  }
}

function readStoredString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function saveStoredString(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

const CHECKER_BG: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, rgba(148,163,184,0.35) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.35) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.35) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.35) 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
};

interface GradientSliderProps {
  value: number;
  min: number;
  max: number;
  background: string;
  thumbColor: string;
  checker?: boolean;
  onChange: (val: number) => void;
  ariaLabel: string;
}

const GradientSlider: React.FC<GradientSliderProps> = ({
  value,
  min,
  max,
  background,
  thumbColor,
  checker,
  onChange,
  ariaLabel,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return;
    const t = clamp((clientX - r.left) / r.width, 0, 1);
    onChange(min + t * (max - min));
  };

  const pct = clamp(((value - min) / Math.max(1e-6, max - min)) * 100, 0, 100);

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        draggingRef.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        updateFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        e.stopPropagation();
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      style={checker ? CHECKER_BG : undefined}
      className="relative h-6 sm:h-7 w-full rounded-full overflow-hidden border border-white/15 cursor-pointer touch-none select-none shadow-inner"
    >
      <div className="absolute inset-0 pointer-events-none" style={{ background }} />
      <div
        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-white shadow-[0_2px_8px_rgba(0,0,0,0.45)] pointer-events-none"
        style={{
          left: `clamp(11px, ${pct}%, calc(100% - 11px))`,
          backgroundColor: thumbColor,
        }}
      />
    </div>
  );
};

interface ColorStudioModalProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

export const ColorStudioModal: React.FC<ColorStudioModalProps> = ({ engine, snap, onClose }) => {
  const { panelRef, panelStyle, dragHandleProps, dragging } = useDraggablePanel({ persistKey: 'tw-color-studio-pos' });
  const [tab, setTab] = useState<ColorTab>(() => {
    const saved = readStoredString('tw-color-tab', 'wheel');
    return saved === 'wheel' || saved === 'classic' || saved === 'harmony' || saved === 'value' || saved === 'swatch'
      ? saved
      : 'wheel';
  });

  const canChooseTarget = !!snap.selection?.hasShape && !!snap.selection?.shapeClosed;
  const [applyTarget, setApplyTarget] = useState<ApplyTarget>('auto');

  const activeInitialColor =
    canChooseTarget && applyTarget === 'stroke'
      ? snap.selection!.shapeColor
      : canChooseTarget && applyTarget === 'fill' && snap.selection!.shapeFillColor
        ? snap.selection!.shapeFillColor
        : snap.color;

  const [initialColor] = useState(activeInitialColor);
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(activeInitialColor));
  const [hexDraft, setHexDraft] = useState(activeInitialColor.toUpperCase());
  const [harmonyMode, setHarmonyMode] = useState<HarmonyMode>('complementary');

  const [customCategories, setCustomCategories] = useState<PaletteCategory[]>(() => loadCustomCategories());
  const [customPalettes, setCustomPalettes] = useState<PaletteGroup[]>(() => loadCustomPalettes());
  const [activePaletteId, setActivePaletteId] = useState<string>(() => readStoredString(ACTIVE_PALETTE_KEY, 'basic'));
  const [categoryFilter, setCategoryFilter] = useState<string>(() => readStoredString(ACTIVE_CATEGORY_KEY, 'all'));

  const [editSwatches, setEditSwatches] = useState(false);
  const [showNewCategoryForm, setShowNewCategoryForm] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showNewPaletteForm, setShowNewPaletteForm] = useState(false);
  const [newPaletteName, setNewPaletteName] = useState('');
  const [newPaletteCatId, setNewPaletteCatId] = useState<string>(() => {
    const saved = readStoredString(ACTIVE_CATEGORY_KEY, 'all');
    if (saved && saved !== 'all') return saved;
    return DEFAULT_CUSTOM_CATEGORY_ID;
  });
  const [renamingPaletteId, setRenamingPaletteId] = useState<string | null>(null);
  const [renamePaletteDraft, setRenamePaletteDraft] = useState('');
  const [renamingCategoryId, setRenamingCategoryId] = useState<string | null>(null);
  const [renameCategoryDraft, setRenameCategoryDraft] = useState('');
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const wheelRingRef = useRef<HTMLCanvasElement>(null);
  const wheelSvRef = useRef<HTMLCanvasElement>(null);
  const wheelDragModeRef = useRef<null | 'hue' | 'sv'>(null);
  const wheelWrapRef = useRef<HTMLDivElement>(null);

  const classicSvRef = useRef<HTMLCanvasElement>(null);
  const classicSvDragRef = useRef(false);
  const classicAlphaRef = useRef<HTMLDivElement>(null);
  const classicAlphaDragRef = useRef(false);

  const harmonyDiscRef = useRef<HTMLCanvasElement>(null);
  const harmonyDragRef = useRef(false);

  const commitTimerRef = useRef<number | null>(null);
  const lastPushedHexRef = useRef<string>(activeInitialColor.toLowerCase());

  const showNotice = (msg: string) => {
    setLocalNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setLocalNotice(null);
      noticeTimerRef.current = null;
    }, 2000);
  };

  const currentHex = useMemo(() => hsvToHex(hsv.h, hsv.s, hsv.v), [hsv.h, hsv.s, hsv.v]);
  const currentRgb = useMemo(() => hsvToRgb(hsv.h, hsv.s, hsv.v), [hsv.h, hsv.s, hsv.v]);
  const harmonyColors = useMemo(() => getHarmonyColors(hsv, harmonyMode), [hsv, harmonyMode]);

  const allCategories = useMemo(
    () => [...customCategories, ...BUILTIN_CATEGORIES],
    [customCategories],
  );
  const categoryMap = useMemo(() => {
    const map = new Map<string, PaletteCategory>();
    allCategories.forEach((c) => map.set(c.id, c));
    return map;
  }, [allCategories]);

  const allPalettes = useMemo(
    () => [...customPalettes, ...BUILTIN_PALETTES],
    [customPalettes],
  );
  const activePalette = useMemo(
    () => allPalettes.find((p) => p.id === activePaletteId) || allPalettes[0] || BUILTIN_PALETTES[0],
    [allPalettes, activePaletteId],
  );

  // If active category filter was deleted, fall back cleanly to 'all'
  useEffect(() => {
    if (categoryFilter !== 'all' && !categoryMap.has(categoryFilter)) {
      setCategoryFilter('all');
      saveStoredString(ACTIVE_CATEGORY_KEY, 'all');
    }
  }, [categoryFilter, categoryMap]);

  const visiblePalettes = useMemo(() => {
    if (categoryFilter === 'all') return allPalettes;
    return allPalettes.filter((p) => p.categoryId === categoryFilter);
  }, [allPalettes, categoryFilter]);

  const activeCategoryObj = categoryFilter !== 'all' ? categoryMap.get(categoryFilter) || null : null;

  useEffect(() => {
    saveStoredString('tw-color-tab', tab);
  }, [tab]);

  // Keep HSV synced if color changes externally (e.g. switching Stroke/Fill target or undo)
  useEffect(() => {
    const ext = activeInitialColor.toLowerCase();
    if (ext && ext !== lastPushedHexRef.current) {
      lastPushedHexRef.current = ext;
      setHsv(hexToHsv(ext));
      setHexDraft(ext.toUpperCase());
    }
  }, [activeInitialColor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
          setShowNewCategoryForm(false);
          setShowNewPaletteForm(false);
          setRenamingPaletteId(null);
          setRenamingCategoryId(null);
          return;
        }
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (commitTimerRef.current !== null) window.clearTimeout(commitTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, [onClose]);

  const pushColor = (nextHsv: HsvColor, commitNow = false) => {
    setHsv(nextHsv);
    const hex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    lastPushedHexRef.current = hex.toLowerCase();
    setHexDraft(hex.toUpperCase());
    const targetMode = canChooseTarget ? applyTarget : 'auto';
    engine.applyPaletteColor(hex, targetMode, commitNow);
    if (!commitNow) {
      if (commitTimerRef.current !== null) window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = window.setTimeout(() => {
        engine.commitRecentColor(hex);
        commitTimerRef.current = null;
      }, 450);
    }
  };

  // Draw Wheel Hue Ring
  useEffect(() => {
    if (tab !== 'wheel') return;
    const cv = wheelRingRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const size = cv.width;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size / 2 - 2;
    const innerR = outerR - 30;
    g.clearRect(0, 0, size, size);
    for (let deg = 0; deg < 360; deg++) {
      const a0 = ((deg - 90.6) * Math.PI) / 180;
      const a1 = ((deg - 89.2) * Math.PI) / 180;
      g.beginPath();
      g.arc(cx, cy, (outerR + innerR) / 2, a0, a1);
      g.strokeStyle = `hsl(${deg}, 100%, 50%)`;
      g.lineWidth = outerR - innerR;
      g.stroke();
    }
  }, [tab]);

  // Draw Wheel inner SV disc
  useEffect(() => {
    if (tab !== 'wheel') return;
    const cv = wheelSvRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const size = cv.width;
    g.clearRect(0, 0, size, size);
    g.save();
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    g.clip();
    const gradH = g.createLinearGradient(0, 0, size, 0);
    gradH.addColorStop(0, '#ffffff');
    gradH.addColorStop(1, `hsl(${hsv.h}, 100%, 50%)`);
    g.fillStyle = gradH;
    g.fillRect(0, 0, size, size);
    const gradV = g.createLinearGradient(0, 0, 0, size);
    gradV.addColorStop(0, 'rgba(0,0,0,0)');
    gradV.addColorStop(1, '#000000');
    g.fillStyle = gradV;
    g.fillRect(0, 0, size, size);
    g.restore();
  }, [tab, hsv.h]);

  // Draw Classic SV square
  useEffect(() => {
    if (tab !== 'classic') return;
    const cv = classicSvRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const w = cv.width;
    const h = cv.height;
    const gradH = g.createLinearGradient(0, 0, w, 0);
    gradH.addColorStop(0, '#ffffff');
    gradH.addColorStop(1, `hsl(${hsv.h}, 100%, 50%)`);
    g.fillStyle = gradH;
    g.fillRect(0, 0, w, h);
    const gradV = g.createLinearGradient(0, 0, 0, h);
    gradV.addColorStop(0, 'rgba(0,0,0,0)');
    gradV.addColorStop(1, '#000000');
    g.fillStyle = gradV;
    g.fillRect(0, 0, w, h);
  }, [tab, hsv.h]);

  // Draw Harmony HS disc (darkened dynamically by current Value/Brightness!)
  useEffect(() => {
    if (tab !== 'harmony') return;
    const cv = harmonyDiscRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const size = cv.width;
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 2;
    g.clearRect(0, 0, size, size);
    for (let deg = 0; deg < 360; deg++) {
      const a0 = ((deg - 90.8) * Math.PI) / 180;
      const a1 = ((deg - 89.2) * Math.PI) / 180;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, r, a0, a1);
      g.closePath();
      g.fillStyle = `hsl(${deg}, 100%, 50%)`;
      g.fill();
    }
    const rad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    rad.addColorStop(0, '#ffffff');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rad;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    const shadeAlpha = clamp(1 - hsv.v / 100, 0, 1);
    if (shadeAlpha > 0.01) {
      g.fillStyle = `rgba(0,0,0,${shadeAlpha.toFixed(3)})`;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    }
  }, [tab, hsv.v]);

  const handleWheelPointer = (clientX: number, clientY: number) => {
    const wrap = wheelWrapRef.current;
    const svEl = wheelSvRef.current;
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    if (wr.width <= 0) return;
    const cx = wr.left + wr.width / 2;
    const cy = wr.top + wr.height / 2;
    const svRadiusRendered = (wr.width * WHEEL_SV_RATIO) / 2;
    const dist = Math.hypot(clientX - cx, clientY - cy);
    const mode = wheelDragModeRef.current || (dist >= svRadiusRendered + 3 ? 'hue' : 'sv');
    wheelDragModeRef.current = mode;

    if (mode === 'hue') {
      const deg = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90;
      const h = ((Math.round(deg) % 360) + 360) % 360;
      pushColor({ ...hsv, h });
    } else if (svEl) {
      const sr = svEl.getBoundingClientRect();
      if (sr.width <= 0 || sr.height <= 0) return;
      const s = clamp(((clientX - sr.left) / sr.width) * 100, 0, 100);
      const v = clamp((1 - (clientY - sr.top) / sr.height) * 100, 0, 100);
      pushColor({ ...hsv, s: Math.round(s), v: Math.round(v) });
    }
  };

  const handleClassicSvPointer = (clientX: number, clientY: number) => {
    const r = classicSvRef.current?.getBoundingClientRect();
    if (!r || r.width <= 0 || r.height <= 0) return;
    const s = clamp(((clientX - r.left) / r.width) * 100, 0, 100);
    const v = clamp((1 - (clientY - r.top) / r.height) * 100, 0, 100);
    pushColor({ ...hsv, s: Math.round(s), v: Math.round(v) });
  };

  const handleClassicAlphaPointer = (clientY: number) => {
    const r = classicAlphaRef.current?.getBoundingClientRect();
    if (!r || r.height <= 0) return;
    const pct = clamp((1 - (clientY - r.top) / r.height) * 95 + 5, 5, 100);
    engine.setToolProp({ alphaPct: Math.round(pct) });
  };

  const handleHarmonyPointer = (clientX: number, clientY: number) => {
    const r = harmonyDiscRef.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const maxR = r.width / 2 - 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    const h = ((Math.round(deg) % 360) + 360) % 360;
    const s = clamp((Math.hypot(dx, dy) / Math.max(1, maxR)) * 100, 0, 100);
    pushColor({ ...hsv, h, s: Math.round(s) });
  };

  // --- Category & Palette CRUD ---
  const openNewPaletteDrawer = () => {
    setTab('swatch');
    setShowNewCategoryForm(false);
    setShowNewPaletteForm(true);
    setNewPaletteName(`Palette ${customPalettes.length + 1}`);
    setNewPaletteCatId(
      categoryFilter !== 'all' && categoryMap.has(categoryFilter)
        ? categoryFilter
        : customCategories[0]?.id || DEFAULT_CUSTOM_CATEGORY_ID,
    );
  };

  const createCategory = () => {
    const name = newCategoryName.trim();
    if (!name) return;
    const nextCat: PaletteCategory = {
      id: `cat-${Date.now()}`,
      name,
    };
    const next = [...customCategories, nextCat];
    setCustomCategories(next);
    saveCustomCategories(next);
    setCategoryFilter(nextCat.id);
    saveStoredString(ACTIVE_CATEGORY_KEY, nextCat.id);
    setNewPaletteCatId(nextCat.id);
    setNewCategoryName('');
    setShowNewCategoryForm(false);
    showNotice(`Created category "${name}"`);
  };

  const commitCategoryRename = (catId: string) => {
    const name = renameCategoryDraft.trim();
    if (name) {
      const next = customCategories.map((c) => (c.id === catId ? { ...c, name } : c));
      setCustomCategories(next);
      saveCustomCategories(next);
      showNotice(`Renamed category to "${name}"`);
    }
    setRenamingCategoryId(null);
  };

  const deleteCustomCategory = (catId: string) => {
    if (customCategories.length <= 1 && catId === DEFAULT_CUSTOM_CATEGORY_ID) {
      showNotice('Keep at least one custom category');
      return;
    }
    const target = customCategories.find((c) => c.id === catId);
    const nextCats = customCategories.filter((c) => c.id !== catId);
    const fallbackCatId = nextCats[0]?.id || DEFAULT_CUSTOM_CATEGORY_ID;
    const nextPalettes = customPalettes.map((p) =>
      p.categoryId === catId ? { ...p, categoryId: fallbackCatId } : p,
    );
    setCustomCategories(nextCats.length ? nextCats : [{ id: DEFAULT_CUSTOM_CATEGORY_ID, name: 'My Palettes' }]);
    saveCustomCategories(nextCats.length ? nextCats : [{ id: DEFAULT_CUSTOM_CATEGORY_ID, name: 'My Palettes' }]);
    setCustomPalettes(nextPalettes);
    saveCustomPalettes(nextPalettes);
    if (categoryFilter === catId) {
      setCategoryFilter('all');
      saveStoredString(ACTIVE_CATEGORY_KEY, 'all');
    }
    showNotice(`Deleted "${target?.name || 'category'}"`);
  };

  const createPalette = (opts?: { name?: string; categoryId?: string; colors?: string[] }) => {
    const name = (opts?.name ?? newPaletteName).trim() || `Palette ${customPalettes.length + 1}`;
    const catId = opts?.categoryId ?? newPaletteCatId;
    const validCatId = categoryMap.has(catId) ? catId : customCategories[0]?.id || DEFAULT_CUSTOM_CATEGORY_ID;
    const colors = (opts?.colors && opts.colors.length ? opts.colors : [currentHex]).map((c) => c.toLowerCase());
    const uniqueColors = Array.from(new Set(colors));
    const nextPalette: PaletteGroup = {
      id: `custom-${Date.now()}`,
      name,
      categoryId: validCatId,
      colors: uniqueColors,
    };
    const next = [nextPalette, ...customPalettes];
    setCustomPalettes(next);
    saveCustomPalettes(next);
    setActivePaletteId(nextPalette.id);
    saveStoredString(ACTIVE_PALETTE_KEY, nextPalette.id);
    setShowNewPaletteForm(false);
    setNewPaletteName('');
    setTab('swatch');
    if (categoryFilter !== 'all' && categoryFilter !== validCatId) {
      setCategoryFilter(validCatId);
      saveStoredString(ACTIVE_CATEGORY_KEY, validCatId);
    }
    const catLabel = categoryMap.get(validCatId)?.name || 'My Palettes';
    showNotice(`Added "${name}" in ${catLabel}`);
  };

  const duplicatePalette = (pal: PaletteGroup) => {
    const copyName = `${pal.name} Copy`;
    const copyCatId = pal.builtIn ? customCategories[0]?.id || DEFAULT_CUSTOM_CATEGORY_ID : pal.categoryId;
    createPalette({ name: copyName, categoryId: copyCatId, colors: [...pal.colors] });
  };

  const movePaletteToCategory = (paletteId: string, nextCatId: string) => {
    const next = customPalettes.map((p) => (p.id === paletteId ? { ...p, categoryId: nextCatId } : p));
    setCustomPalettes(next);
    saveCustomPalettes(next);
    showNotice(`Moved to ${categoryMap.get(nextCatId)?.name || 'category'}`);
  };

  const addColorToPalette = (paletteId: string, hex: string) => {
    const norm = hex.toLowerCase();
    const targetBuiltIn = BUILTIN_PALETTES.find((p) => p.id === paletteId);
    if (targetBuiltIn) {
      const cloned: PaletteGroup = {
        id: `custom-${Date.now()}`,
        name: `${targetBuiltIn.name} (Custom)`,
        categoryId: targetBuiltIn.categoryId,
        colors: targetBuiltIn.colors.includes(norm) ? [...targetBuiltIn.colors] : [...targetBuiltIn.colors, norm],
      };
      const next = [cloned, ...customPalettes];
      setCustomPalettes(next);
      saveCustomPalettes(next);
      setActivePaletteId(cloned.id);
      saveStoredString(ACTIVE_PALETTE_KEY, cloned.id);
      showNotice(`Saved ${norm.toUpperCase()} to "${cloned.name}"`);
      return;
    }
    const target = customPalettes.find((p) => p.id === paletteId);
    if (target && target.colors.some((c) => c.toLowerCase() === norm)) {
      showNotice(`${norm.toUpperCase()} is already in "${target.name}"`);
      return;
    }
    const next = customPalettes.map((p) =>
      p.id === paletteId ? { ...p, colors: [...p.colors, norm] } : p,
    );
    setCustomPalettes(next);
    saveCustomPalettes(next);
    showNotice(`Added ${norm.toUpperCase()} to "${target?.name || 'palette'}"`);
  };

  const removeColorFromPalette = (paletteId: string, hex: string) => {
    const next = customPalettes.map((p) =>
      p.id === paletteId ? { ...p, colors: p.colors.filter((c) => c.toLowerCase() !== hex.toLowerCase()) } : p,
    );
    setCustomPalettes(next);
    saveCustomPalettes(next);
    showNotice(`Removed ${hex.toUpperCase()}`);
  };

  const deleteCustomPalette = (paletteId: string) => {
    const target = customPalettes.find((p) => p.id === paletteId);
    const next = customPalettes.filter((p) => p.id !== paletteId);
    setCustomPalettes(next);
    saveCustomPalettes(next);
    if (activePaletteId === paletteId) {
      setActivePaletteId('basic');
      saveStoredString(ACTIVE_PALETTE_KEY, 'basic');
    }
    showNotice(`Deleted "${target?.name || 'palette'}"`);
  };

  const commitPaletteRename = (paletteId: string) => {
    const name = renamePaletteDraft.trim();
    if (name) {
      const next = customPalettes.map((p) => (p.id === paletteId ? { ...p, name } : p));
      setCustomPalettes(next);
      saveCustomPalettes(next);
      showNotice(`Renamed to "${name}"`);
    }
    setRenamingPaletteId(null);
  };

  const selectPalette = (id: string) => {
    setActivePaletteId(id);
    saveStoredString(ACTIVE_PALETTE_KEY, id);
  };

  const selectCategoryFilter = (catId: string) => {
    setCategoryFilter(catId);
    saveStoredString(ACTIVE_CATEGORY_KEY, catId);
    setRenamingCategoryId(null);
  };

  const applyHexDraft = () => {
    const norm = normalizeHex(hexDraft);
    if (norm) {
      pushColor(hexToHsv(norm), true);
    } else {
      setHexDraft(currentHex.toUpperCase());
    }
  };

  // Proportional thumb positions in % so they stay exact at every viewport size
  const hueRad = ((hsv.h - 90) * Math.PI) / 180;
  const wheelRingMidPct = ((WHEEL_CANVAS_PX / 2 - 17) / WHEEL_CANVAS_PX) * 100;
  const wheelThumbLeftPct = 50 + Math.cos(hueRad) * wheelRingMidPct;
  const wheelThumbTopPct = 50 + Math.sin(hueRad) * wheelRingMidPct;

  const harmonyMaxPct = 49;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-wheel-scope="true"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        style={panelStyle}
        data-wheel-body="true"
        data-floating-dock="true"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={`relative w-full sm:max-w-[380px] max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#202126] text-slate-100 border border-white/10 overflow-hidden select-none safe-bottom ${
          dragging ? 'shadow-[0_24px_60px_rgba(0,0,0,0.55)] ring-1 ring-[#e8472f]/40' : 'shadow-2xl'
        }`}
      >
        {/* In-modal feedback pill (never hidden behind z-[70] modal!) */}
        {localNotice && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 rounded-full bg-slate-950/95 border border-white/15 text-[11px] font-semibold text-white shadow-xl whitespace-nowrap max-w-[calc(100%-24px)] truncate">
            {localNotice}
          </div>
        )}

        {/* Header: Close | Eyedropper + New Palette | No Fill + Prev + Current (drag empty area to move) */}
        <div
          {...dragHandleProps}
          className="flex items-center justify-between gap-1.5 px-3 sm:px-4 py-2.5 shrink-0 border-b border-white/[0.06] touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Color Studio"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 cursor-pointer transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.08] shrink-0">
            <button
              type="button"
              onClick={() => {
                engine.setTool('pick');
                onClose();
              }}
              title="Eyedropper — tap canvas to sample color"
              aria-label="Eyedropper"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-100 hover:bg-white/10 cursor-pointer transition"
            >
              <Pipette className="w-[17px] h-[17px]" />
            </button>
            <div className="w-px h-4 bg-white/10" />
            <button
              type="button"
              onClick={openNewPaletteDrawer}
              title="Create a new palette in any category"
              aria-label="New palette"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-100 hover:bg-white/10 cursor-pointer transition"
            >
              <Plus className="w-[17px] h-[17px]" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (canChooseTarget && applyTarget === 'stroke') engine.applyNoOutline();
                else engine.applyNoFill();
                onClose();
              }}
              title={canChooseTarget && applyTarget === 'stroke' ? 'No Outline (Transparent)' : 'No Fill (Transparent)'}
              aria-label="No Fill"
              className="w-7 h-7 rounded-full swatch-none border border-white/30 cursor-pointer hover:scale-105 transition"
            />
            <button
              type="button"
              onClick={() => {
                pushColor(hexToHsv(initialColor), true);
                showNotice(`Reverted to ${initialColor.toUpperCase()}`);
              }}
              title={`Revert to ${initialColor}`}
              aria-label="Previous color"
              className="w-7 h-7 rounded-full border border-white/25 cursor-pointer hover:scale-105 transition"
              style={{ backgroundColor: initialColor }}
            />
            <span
              title={`Current ${currentHex.toUpperCase()}`}
              className="w-8 h-8 rounded-full border-2 border-white shadow-md block"
              style={{ backgroundColor: currentHex }}
            />
          </div>
        </div>

        {/* Shape Fill / Stroke Channel Target Toggle (only when a closed shape is selected) */}
        {canChooseTarget && (
          <div className="px-4 py-1.5 bg-white/[0.03] border-b border-white/[0.06] flex items-center justify-between gap-2 text-[11px] shrink-0">
            <span className="text-slate-400 font-medium">Apply color to</span>
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/30">
              <button
                type="button"
                onClick={() => setApplyTarget('fill')}
                className={`px-2.5 h-6 rounded-md font-semibold cursor-pointer transition ${
                  applyTarget === 'fill' || applyTarget === 'auto'
                    ? 'bg-[#e8472f] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Fill
              </button>
              <button
                type="button"
                onClick={() => setApplyTarget('stroke')}
                className={`px-2.5 h-6 rounded-md font-semibold cursor-pointer transition ${
                  applyTarget === 'stroke'
                    ? 'bg-[#e8472f] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Outline
              </button>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll px-4 py-3 flex flex-col gap-3">
          {tab === 'wheel' && (
            <div className="flex flex-col items-center gap-3">
              <div
                ref={wheelWrapRef}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  handleWheelPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!wheelDragModeRef.current) return;
                  e.preventDefault();
                  e.stopPropagation();
                  handleWheelPointer(e.clientX, e.clientY);
                }}
                onPointerUp={() => {
                  wheelDragModeRef.current = null;
                }}
                onPointerCancel={() => {
                  wheelDragModeRef.current = null;
                }}
                className="relative touch-none cursor-crosshair shrink-0 w-[min(232px,62vw,38dvh)] aspect-square"
              >
                <canvas
                  ref={wheelRingRef}
                  width={WHEEL_CANVAS_PX}
                  height={WHEEL_CANVAS_PX}
                  className="block w-full h-full rounded-full pointer-events-none"
                />
                {/* Hue Thumb */}
                <div
                  className="absolute w-7 h-7 sm:w-8 sm:h-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-white shadow-lg pointer-events-none"
                  style={{
                    left: `${wheelThumbLeftPct}%`,
                    top: `${wheelThumbTopPct}%`,
                    backgroundColor: `hsl(${hsv.h}, 100%, 50%)`,
                  }}
                />
                {/* Inner SV Disc */}
                <div
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full overflow-hidden shadow-[0_6px_22px_rgba(0,0,0,0.45)] ring-1 ring-white/15 pointer-events-none"
                  style={{ width: `${WHEEL_SV_RATIO * 100}%`, height: `${WHEEL_SV_RATIO * 100}%` }}
                >
                  <canvas ref={wheelSvRef} width={154} height={154} className="block w-full h-full" />
                  <div
                    className="absolute w-5 h-5 sm:w-6 sm:h-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md pointer-events-none"
                    style={{
                      left: `${clamp(hsv.s, 4, 96)}%`,
                      top: `${clamp(100 - hsv.v, 4, 96)}%`,
                      backgroundColor: currentHex,
                    }}
                  />
                </div>
              </div>

              <div className="w-full space-y-1">
                <div className="flex justify-between text-[11px] font-medium text-slate-400 px-0.5">
                  <span>{currentHex.toUpperCase()}</span>
                  <span className="font-mono-num text-slate-200">Opacity {snap.alphaPct}%</span>
                </div>
                <GradientSlider
                  value={snap.alphaPct}
                  min={5}
                  max={100}
                  checker
                  background={`linear-gradient(90deg, rgba(${currentRgb[0]},${currentRgb[1]},${currentRgb[2]},0), rgba(${currentRgb[0]},${currentRgb[1]},${currentRgb[2]},1))`}
                  thumbColor={currentHex}
                  onChange={(v) => engine.setToolProp({ alphaPct: Math.round(v) })}
                  ariaLabel="Color opacity"
                />
              </div>
            </div>
          )}

          {tab === 'classic' && (
            <div className="flex flex-col gap-3">
              <div className="flex gap-2.5 items-stretch justify-center">
                <div className="relative flex-1 max-w-[232px] aspect-square max-h-[38dvh] rounded-2xl overflow-hidden border border-white/10 shadow-inner touch-none cursor-crosshair">
                  <canvas
                    ref={classicSvRef}
                    width={224}
                    height={224}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      classicSvDragRef.current = true;
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      handleClassicSvPointer(e.clientX, e.clientY);
                    }}
                    onPointerMove={(e) => {
                      if (!classicSvDragRef.current) return;
                      e.preventDefault();
                      e.stopPropagation();
                      handleClassicSvPointer(e.clientX, e.clientY);
                    }}
                    onPointerUp={() => {
                      classicSvDragRef.current = false;
                    }}
                    onPointerCancel={() => {
                      classicSvDragRef.current = false;
                    }}
                    className="w-full h-full block"
                  />
                  <div
                    className="absolute w-6 h-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg pointer-events-none"
                    style={{
                      left: `clamp(12px, ${hsv.s}%, calc(100% - 12px))`,
                      top: `clamp(12px, ${100 - hsv.v}%, calc(100% - 12px))`,
                      backgroundColor: currentHex,
                    }}
                  />
                </div>

                {/* Vertical Opacity Bar */}
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <div
                    ref={classicAlphaRef}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      classicAlphaDragRef.current = true;
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      handleClassicAlphaPointer(e.clientY);
                    }}
                    onPointerMove={(e) => {
                      if (!classicAlphaDragRef.current) return;
                      e.preventDefault();
                      e.stopPropagation();
                      handleClassicAlphaPointer(e.clientY);
                    }}
                    onPointerUp={() => {
                      classicAlphaDragRef.current = false;
                    }}
                    onPointerCancel={() => {
                      classicAlphaDragRef.current = false;
                    }}
                    style={CHECKER_BG}
                    title={`Opacity ${snap.alphaPct}%`}
                    className="relative flex-1 min-h-[120px] w-7 sm:w-8 rounded-full overflow-hidden border border-white/15 touch-none cursor-pointer"
                  >
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: `linear-gradient(180deg, rgba(${currentRgb[0]},${currentRgb[1]},${currentRgb[2]},1), rgba(${currentRgb[0]},${currentRgb[1]},${currentRgb[2]},0))`,
                      }}
                    />
                    <div
                      className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-white shadow-md pointer-events-none"
                      style={{
                        top: `clamp(12px, ${((100 - snap.alphaPct) / 95) * 100}%, calc(100% - 12px))`,
                        backgroundColor: currentHex,
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-mono-num text-slate-300">{snap.alphaPct}%</span>
                </div>
              </div>

              <div className="space-y-2">
                <GradientSlider
                  value={hsv.h}
                  min={0}
                  max={360}
                  background="linear-gradient(90deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)"
                  thumbColor={`hsl(${hsv.h}, 100%, 50%)`}
                  onChange={(h) => pushColor({ ...hsv, h: Math.round(h) % 360 })}
                  ariaLabel="Hue"
                />
                <GradientSlider
                  value={hsv.s}
                  min={0}
                  max={100}
                  background={`linear-gradient(90deg, ${hsvToHex(hsv.h, 0, hsv.v)}, ${hsvToHex(hsv.h, 100, hsv.v)})`}
                  thumbColor={currentHex}
                  onChange={(s) => pushColor({ ...hsv, s: Math.round(s) })}
                  ariaLabel="Saturation"
                />
                <GradientSlider
                  value={hsv.v}
                  min={0}
                  max={100}
                  background={`linear-gradient(90deg, #000000, ${hsvToHex(hsv.h, hsv.s, 100)})`}
                  thumbColor={currentHex}
                  onChange={(v) => pushColor({ ...hsv, v: Math.round(v) })}
                  ariaLabel="Brightness"
                />
              </div>
            </div>
          )}

          {tab === 'harmony' && (
            <div className="flex flex-col items-center gap-2.5">
              <div className="grid grid-cols-5 gap-1 w-full bg-white/[0.05] p-1 rounded-xl">
                {HARMONY_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setHarmonyMode(m.id)}
                    className={`h-7 rounded-lg text-[10.5px] font-semibold cursor-pointer transition ${
                      harmonyMode === m.id ? 'bg-[#e8472f] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="relative touch-none cursor-crosshair shrink-0 w-[min(228px,60vw,36dvh)] aspect-square">
                <canvas
                  ref={harmonyDiscRef}
                  width={HARMONY_CANVAS_PX}
                  height={HARMONY_CANVAS_PX}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    harmonyDragRef.current = true;
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    handleHarmonyPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (!harmonyDragRef.current) return;
                    e.preventDefault();
                    e.stopPropagation();
                    handleHarmonyPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => {
                    harmonyDragRef.current = false;
                  }}
                  onPointerCancel={() => {
                    harmonyDragRef.current = false;
                  }}
                  className="block w-full h-full rounded-full shadow-lg"
                />
                {/* Connecting SVG lines between center & harmony points */}
                <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none">
                  {harmonyColors.map((hc, idx) => {
                    const rad = ((hc.h - 90) * Math.PI) / 180;
                    const dist = (hc.s / 100) * harmonyMaxPct;
                    const x = 50 + Math.cos(rad) * dist;
                    const y = 50 + Math.sin(rad) * dist;
                    return (
                      <line
                        key={`ln-${idx}`}
                        x1={50}
                        y1={50}
                        x2={x}
                        y2={y}
                        stroke="rgba(255,255,255,0.65)"
                        strokeWidth={idx === 0 ? 1.1 : 0.7}
                      />
                    );
                  })}
                </svg>
                {harmonyColors.map((hc, idx) => {
                  const rad = ((hc.h - 90) * Math.PI) / 180;
                  const dist = (hc.s / 100) * harmonyMaxPct;
                  const xPct = 50 + Math.cos(rad) * dist;
                  const yPct = 50 + Math.sin(rad) * dist;
                  const hex = hsvToHex(hc.h, hc.s, hc.v);
                  return (
                    <div
                      key={`${hc.h}-${idx}`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg pointer-events-none ${
                        idx === 0 ? 'w-7 h-7 z-10' : 'w-5 h-5'
                      }`}
                      style={{ left: `${xPct}%`, top: `${yPct}%`, backgroundColor: hex }}
                    />
                  );
                })}
              </div>

              <div className="w-full space-y-1">
                <div className="flex justify-between text-[10.5px] font-medium text-slate-400 px-0.5">
                  <span>Brightness</span>
                  <span className="font-mono-num text-slate-200">{hsv.v}%</span>
                </div>
                <GradientSlider
                  value={hsv.v}
                  min={0}
                  max={100}
                  background={`linear-gradient(90deg, #000000, ${hsvToHex(hsv.h, hsv.s, 100)})`}
                  thumbColor={currentHex}
                  onChange={(v) => pushColor({ ...hsv, v: Math.round(v) })}
                  ariaLabel="Brightness"
                />
              </div>

              <div className="flex items-center justify-center gap-1.5 w-full">
                {harmonyColors.map((hc, idx) => {
                  const hex = hsvToHex(hc.h, hc.s, hc.v);
                  return (
                    <button
                      key={`chip-${idx}`}
                      type="button"
                      onClick={() => pushColor(hc, true)}
                      title={`Use ${hex.toUpperCase()}`}
                      className="h-8 flex-1 rounded-xl border border-white/25 cursor-pointer hover:scale-[1.03] transition"
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  createPalette({
                    name: `${HARMONY_MODES.find((m) => m.id === harmonyMode)?.label || 'Harmony'} Set`,
                    categoryId: customCategories[0]?.id || DEFAULT_CUSTOM_CATEGORY_ID,
                    colors: harmonyColors.map((hc) => hsvToHex(hc.h, hc.s, hc.v)),
                  })
                }
                className="w-full h-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-[11px] font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5 text-[#e8472f]" />
                <span>Save Harmony as Palette</span>
              </button>
            </div>
          )}

          {tab === 'value' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-1">
                <span className="text-sm font-semibold text-white">Hexadecimal</span>
                <input
                  type="text"
                  value={hexDraft}
                  onChange={(e) => setHexDraft(e.target.value)}
                  onBlur={applyHexDraft}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyHexDraft();
                  }}
                  maxLength={7}
                  aria-label="Hexadecimal color"
                  className="w-24 bg-transparent border-b border-white/30 focus:border-[#e8472f] text-right font-mono-num text-sm py-0.5 text-white outline-none"
                />
              </div>

              {(
                [
                  {
                    label: 'H',
                    val: hsv.h,
                    min: 0,
                    max: 360,
                    bg: 'linear-gradient(90deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                    set: (v: number, commit?: boolean) => pushColor({ ...hsv, h: ((Math.round(v) % 360) + 360) % 360 }, commit),
                  },
                  {
                    label: 'S',
                    val: hsv.s,
                    min: 0,
                    max: 100,
                    bg: `linear-gradient(90deg, ${hsvToHex(hsv.h, 0, hsv.v)}, ${hsvToHex(hsv.h, 100, hsv.v)})`,
                    set: (v: number, commit?: boolean) => pushColor({ ...hsv, s: clamp(Math.round(v), 0, 100) }, commit),
                  },
                  {
                    label: 'V',
                    val: hsv.v,
                    min: 0,
                    max: 100,
                    bg: `linear-gradient(90deg, #000000, ${hsvToHex(hsv.h, hsv.s, 100)})`,
                    set: (v: number, commit?: boolean) => pushColor({ ...hsv, v: clamp(Math.round(v), 0, 100) }, commit),
                  },
                ] as const
              ).map((row) => (
                <div key={row.label} className="flex items-center gap-2">
                  <span className="w-4 text-xs font-bold text-slate-300 shrink-0">{row.label}</span>
                  <div className="flex-1 min-w-0">
                    <GradientSlider
                      value={row.val}
                      min={row.min}
                      max={row.max}
                      background={row.bg}
                      thumbColor={currentHex}
                      onChange={(v) => row.set(v, false)}
                      ariaLabel={row.label}
                    />
                  </div>
                  <input
                    type="number"
                    min={row.min}
                    max={row.max}
                    value={row.val}
                    onChange={(e) => row.set(Number(e.target.value) || 0, true)}
                    aria-label={`${row.label} value`}
                    className="w-12 text-right font-mono-num text-xs bg-transparent text-slate-200 border-b border-white/20 focus:border-[#e8472f] pb-0.5 outline-none shrink-0"
                  />
                </div>
              ))}

              <div className="h-px bg-white/[0.08] my-1" />

              {(
                [
                  {
                    label: 'R',
                    idx: 0,
                    bg: `linear-gradient(90deg, ${rgbToHex(0, currentRgb[1], currentRgb[2])}, ${rgbToHex(255, currentRgb[1], currentRgb[2])})`,
                  },
                  {
                    label: 'G',
                    idx: 1,
                    bg: `linear-gradient(90deg, ${rgbToHex(currentRgb[0], 0, currentRgb[2])}, ${rgbToHex(currentRgb[0], 255, currentRgb[2])})`,
                  },
                  {
                    label: 'B',
                    idx: 2,
                    bg: `linear-gradient(90deg, ${rgbToHex(currentRgb[0], currentRgb[1], 0)}, ${rgbToHex(currentRgb[0], currentRgb[1], 255)})`,
                  },
                ] as const
              ).map((row) => (
                <div key={row.label} className="flex items-center gap-2">
                  <span className="w-4 text-xs font-bold text-slate-300 shrink-0">{row.label}</span>
                  <div className="flex-1 min-w-0">
                    <GradientSlider
                      value={currentRgb[row.idx]}
                      min={0}
                      max={255}
                      background={row.bg}
                      thumbColor={currentHex}
                      onChange={(v) => {
                        const nextRgb: [number, number, number] = [...currentRgb] as [number, number, number];
                        nextRgb[row.idx] = clamp(Math.round(v), 0, 255);
                        pushColor(rgbToHsv(nextRgb[0], nextRgb[1], nextRgb[2]));
                      }}
                      ariaLabel={row.label}
                    />
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={255}
                    value={currentRgb[row.idx]}
                    onChange={(e) => {
                      const nextRgb: [number, number, number] = [...currentRgb] as [number, number, number];
                      nextRgb[row.idx] = clamp(Number(e.target.value) || 0, 0, 255);
                      pushColor(rgbToHsv(nextRgb[0], nextRgb[1], nextRgb[2]), true);
                    }}
                    aria-label={`${row.label} value`}
                    className="w-12 text-right font-mono-num text-xs bg-transparent text-slate-200 border-b border-white/20 focus:border-[#e8472f] pb-0.5 outline-none shrink-0"
                  />
                </div>
              ))}

              <div className="flex items-center gap-2 pt-0.5">
                <span className="w-4 text-xs font-bold text-slate-300 shrink-0">A</span>
                <div className="flex-1 min-w-0">
                  <GradientSlider
                    value={snap.alphaPct}
                    min={5}
                    max={100}
                    checker
                    background={`linear-gradient(90deg, rgba(${currentRgb[0]},${currentRgb[1]},${currentRgb[2]},0), rgba(${currentRgb[0]},${currentRgb[1]},${currentRgb[2]},1))`}
                    thumbColor={currentHex}
                    onChange={(v) => engine.setToolProp({ alphaPct: Math.round(v) })}
                    ariaLabel="Opacity"
                  />
                </div>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={snap.alphaPct}
                  onChange={(e) => engine.setToolProp({ alphaPct: clamp(Math.round(Number(e.target.value) || 5), 5, 100) })}
                  aria-label="Opacity percentage"
                  className="w-12 text-right font-mono-num text-xs bg-transparent text-slate-200 border-b border-white/20 focus:border-[#e8472f] pb-0.5 outline-none shrink-0"
                />
              </div>
            </div>
          )}

          {tab === 'swatch' && (
            <div className="space-y-3">
              {/* Category Filter Chips + Add Category */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => selectCategoryFilter('all')}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                    categoryFilter === 'all'
                      ? 'bg-[#e8472f] text-white'
                      : 'bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]'
                  }`}
                >
                  All ({allPalettes.length})
                </button>
                {allCategories.map((cat) => {
                  const count = allPalettes.filter((p) => p.categoryId === cat.id).length;
                  const active = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => selectCategoryFilter(cat.id)}
                      className={`h-7 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                        active ? 'bg-[#e8472f] text-white' : 'bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]'
                      }`}
                    >
                      {cat.name}
                      {count > 0 ? ` (${count})` : ''}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setShowNewPaletteForm(false);
                    setShowNewCategoryForm((v) => !v);
                  }}
                  title="Add a new palette category"
                  className="h-7 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 border border-dashed border-white/25 text-slate-200 hover:border-[#e8472f] hover:text-white inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <FolderPlus className="w-3 h-3" />
                  <span>Category</span>
                </button>
              </div>

              {/* Action Toolbar */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openNewPaletteDrawer}
                    className="h-7 px-2.5 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Palette</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditSwatches((v) => !v)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                      editSwatches
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                        : 'bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]'
                    }`}
                  >
                    {editSwatches ? 'Done Editing' : 'Edit Colors'}
                  </button>
                </div>

                {/* Custom category Rename / Delete controls */}
                {activeCategoryObj && !activeCategoryObj.builtIn && (
                  <div className="flex items-center gap-1">
                    {renamingCategoryId === activeCategoryObj.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          autoFocus
                          value={renameCategoryDraft}
                          onChange={(e) => setRenameCategoryDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitCategoryRename(activeCategoryObj.id);
                          }}
                          className="w-24 h-7 px-2 rounded-lg bg-white/10 text-[11px] text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitCategoryRename(activeCategoryObj.id)}
                          className="h-7 px-2 rounded-lg bg-[#e8472f] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingCategoryId(activeCategoryObj.id);
                            setRenameCategoryDraft(activeCategoryObj.name);
                          }}
                          title="Rename category"
                          className="w-7 h-7 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] flex items-center justify-center text-slate-300 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        {customCategories.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteCustomCategory(activeCategoryObj.id)}
                            title="Delete category (palettes move to first custom category)"
                            className="w-7 h-7 rounded-lg bg-white/[0.07] hover:bg-rose-500/20 flex items-center justify-center text-slate-300 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Inline Create Category Form */}
              {showNewCategoryForm && (
                <div className="p-2.5 rounded-2xl bg-white/[0.05] border border-white/10 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-200">New Palette Category</div>
                  <div className="flex gap-1.5">
                    <input
                      autoFocus
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') createCategory();
                      }}
                      placeholder="e.g. Hero Outfits, Backgrounds"
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-black/30 border border-white/15 focus:border-[#e8472f] text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      disabled={!newCategoryName.trim()}
                      onClick={createCategory}
                      className="h-8 px-3 rounded-lg bg-[#e8472f] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewCategoryForm(false)}
                      className="h-8 px-2 rounded-lg bg-white/10 text-slate-300 text-xs cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Create Palette Form */}
              {showNewPaletteForm && (
                <div className="p-2.5 rounded-2xl bg-white/[0.05] border border-white/10 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-200">Create New Palette</div>
                  <input
                    autoFocus
                    value={newPaletteName}
                    onChange={(e) => setNewPaletteName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') createPalette();
                    }}
                    placeholder="Palette name"
                    className="w-full h-8 px-2.5 rounded-lg bg-black/30 border border-white/15 focus:border-[#e8472f] text-xs text-white outline-none"
                  />
                  <div className="flex items-center gap-1.5">
                    <select
                      value={newPaletteCatId}
                      onChange={(e) => setNewPaletteCatId(e.target.value)}
                      aria-label="Palette category"
                      className="flex-1 min-w-0 h-8 px-2 rounded-lg bg-[#16171b] border border-white/15 text-xs text-white outline-none"
                    >
                      {allCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          Category: {cat.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => createPalette()}
                      className="h-8 px-3 rounded-lg bg-[#e8472f] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Create
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewPaletteForm(false)}
                      className="h-8 px-2 rounded-lg bg-white/10 text-slate-300 text-xs cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Palette List */}
              {visiblePalettes.length === 0 ? (
                <div className="py-6 text-center space-y-2 rounded-2xl bg-white/[0.03] border border-dashed border-white/15 px-3">
                  <div className="text-xs font-medium text-slate-300">No palettes in this category yet.</div>
                  <button
                    type="button"
                    onClick={openNewPaletteDrawer}
                    className="h-8 px-3 rounded-lg bg-[#e8472f] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Palette</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {visiblePalettes.map((pal) => {
                    const isActive = pal.id === activePalette.id;
                    const isCustom = !pal.builtIn;
                    const catName = categoryMap.get(pal.categoryId)?.name;
                    return (
                      <div
                        key={pal.id}
                        className={`p-2.5 rounded-2xl border space-y-2 transition ${
                          isActive
                            ? 'bg-white/[0.06] border-[#e8472f]/50'
                            : 'bg-white/[0.03] border-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1 flex items-center gap-1.5">
                            {renamingPaletteId === pal.id ? (
                              <input
                                autoFocus
                                value={renamePaletteDraft}
                                onChange={(e) => setRenamePaletteDraft(e.target.value)}
                                onBlur={() => commitPaletteRename(pal.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitPaletteRename(pal.id);
                                }}
                                className="flex-1 min-w-0 bg-black/40 border border-[#e8472f] rounded-lg px-2 py-0.5 text-xs font-semibold text-white outline-none"
                              />
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => selectPalette(pal.id)}
                                  className="text-xs font-semibold text-slate-100 hover:text-white truncate text-left cursor-pointer"
                                >
                                  {pal.name}
                                </button>
                                {categoryFilter === 'all' && catName && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-white/[0.08] text-[9.5px] font-medium text-slate-300 whitespace-nowrap shrink-0">
                                    {catName}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingPaletteId(pal.id);
                                  setRenamePaletteDraft(pal.name);
                                }}
                                title="Rename palette"
                                aria-label={`Rename ${pal.name}`}
                                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => duplicatePalette(pal)}
                              title="Duplicate palette to customize"
                              aria-label={`Duplicate ${pal.name}`}
                              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            {isCustom && (
                              <button
                                type="button"
                                onClick={() => deleteCustomPalette(pal.id)}
                                title="Delete palette"
                                aria-label={`Delete ${pal.name}`}
                                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => selectPalette(pal.id)}
                              title={isActive ? 'Active palette' : 'Set as active palette'}
                              aria-label={isActive ? 'Active palette' : `Activate ${pal.name}`}
                              className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition ${
                                isActive ? 'bg-[#e8472f] text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isCustom && editSwatches && (
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                            <span>Category:</span>
                            <select
                              value={pal.categoryId}
                              onChange={(e) => movePaletteToCategory(pal.id, e.target.value)}
                              aria-label={`Move ${pal.name} to category`}
                              className="h-6 px-1.5 rounded-md bg-[#16171b] border border-white/15 text-[10px] text-slate-200 outline-none"
                            >
                              {allCategories.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="flex items-center gap-2 flex-wrap">
                          {pal.colors.map((hex) => (
                            <div key={`${pal.id}-${hex}`} className="relative">
                              <button
                                type="button"
                                onClick={() => {
                                  if (editSwatches && isCustom) {
                                    removeColorFromPalette(pal.id, hex);
                                  } else {
                                    pushColor(hexToHsv(hex), true);
                                    showNotice(`Selected ${hex.toUpperCase()}`);
                                  }
                                }}
                                onContextMenu={(e) => {
                                  if (!isCustom) return;
                                  e.preventDefault();
                                  removeColorFromPalette(pal.id, hex);
                                }}
                                title={
                                  isCustom
                                    ? editSwatches
                                      ? `Tap to remove ${hex.toUpperCase()}`
                                      : `${hex.toUpperCase()} · Tap to use · Right-click or Edit to remove`
                                    : hex.toUpperCase()
                                }
                                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border cursor-pointer transition hover:scale-105 ${
                                  currentHex.toLowerCase() === hex.toLowerCase()
                                    ? 'border-white ring-2 ring-[#e8472f]'
                                    : 'border-white/20'
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                              {editSwatches && isCustom && (
                                <span className="pointer-events-none absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center shadow">
                                  <X className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => addColorToPalette(pal.id, currentHex)}
                            title={`Add ${currentHex.toUpperCase()} to ${pal.name}`}
                            aria-label={`Add current color to ${pal.name}`}
                            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-dashed border-white/30 flex items-center justify-center text-slate-300 hover:text-white hover:border-[#e8472f] hover:bg-white/10 cursor-pointer transition"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Pinned Active Palette Strip (on Wheel, Classic, Harmony, Value) */}
          {tab !== 'swatch' && (
            <div className="pt-2 border-t border-white/[0.07] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200 truncate">
                  {activePalette.name}
                  <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                    {categoryMap.get(activePalette.categoryId)?.name || ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setTab('swatch')}
                  className="text-[10.5px] font-semibold text-[#ff7a61] hover:text-white cursor-pointer shrink-0"
                >
                  All Palettes
                </button>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                {activePalette.colors.slice(0, 14).map((hex) => (
                  <button
                    key={`pin-${hex}`}
                    type="button"
                    onClick={() => pushColor(hexToHsv(hex), true)}
                    title={hex.toUpperCase()}
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border shrink-0 cursor-pointer transition ${
                      currentHex.toLowerCase() === hex.toLowerCase()
                        ? 'border-white ring-2 ring-[#e8472f]'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => addColorToPalette(activePalette.id, currentHex)}
                  title={`Save ${currentHex.toUpperCase()} to ${activePalette.name}`}
                  aria-label="Save current color to active palette"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-dashed border-white/30 shrink-0 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom 5-Tab Navigation Bar */}
        <div className="grid grid-cols-5 items-center border-t border-white/[0.08] bg-[#18191d] px-1.5 py-2 shrink-0">
          {(
            [
              { id: 'wheel', label: 'Wheel', icon: <Circle className="w-5 h-5" /> },
              { id: 'classic', label: 'Classic', icon: <Square className="w-5 h-5" /> },
              { id: 'harmony', label: 'Harmony', icon: <GitBranch className="w-5 h-5" /> },
              { id: 'value', label: 'Value', icon: <SlidersHorizontal className="w-5 h-5" /> },
              { id: 'swatch', label: 'Swatch', icon: <LayoutGrid className="w-5 h-5" /> },
            ] as { id: ColorTab; label: string; icon: React.ReactNode }[]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1 rounded-xl cursor-pointer transition ${
                  active ? 'text-[#e8472f]' : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wide leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
};
