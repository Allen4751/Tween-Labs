import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, GripHorizontal, Loader2, Moon, Sun, X } from 'lucide-react';
import type { EngineSnapshot, ThemeMode } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import type { ActiveDrawer } from '../TimelineDock';
import { ViewportPopover } from '../ViewportPopover';
import { useDraggablePanel } from '../../hooks/useDraggablePanel';

export type DeskUiMode = 'minimal' | 'classic' | 'desktop';

interface MenuEntry {
  kind: 'item' | 'sep' | 'label';
  label?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onClick?: () => void;
}

interface DesktopMenuBarProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  theme: ThemeMode;
  uiMode: DeskUiMode;
  inspectorOpen: boolean;
  showThumbnails: boolean;
  onSetUiMode: (mode: DeskUiMode) => void;
  onToggleTheme: () => void;
  onToggleInspector: () => void;
  onToggleThumbnails: () => void;
  onSelectDrawer: (d: ActiveDrawer) => void;
  onOpenProjects: () => void;
  onOpenCanvasSize: () => void;
  onOpenShortcuts: () => void;
  onOpenHelp: () => void;
  onOpenDesktopApp: () => void;
  onRequestClearAll: () => void;
  onOpenExportSettings: () => void;
  onOpenFullscreenPreview: () => void;
  onOpenStudio: () => void;
  mediaTriggerRef?: React.MutableRefObject<{ image: () => void; video: () => void } | null>;
}

const MENU_KEYS = ['File', 'Edit', 'View', 'Frame', 'Object', 'Effects', 'Audio', 'Window', 'Help'] as const;
type MenuKey = (typeof MENU_KEYS)[number];

export const DesktopMenuBar: React.FC<DesktopMenuBarProps> = ({
  engine,
  snap,
  theme,
  uiMode,
  inspectorOpen,
  showThumbnails,
  onSetUiMode,
  onToggleTheme,
  onToggleInspector,
  onToggleThumbnails,
  onSelectDrawer,
  onOpenProjects,
  onOpenCanvasSize,
  onOpenShortcuts,
  onOpenHelp,
  onOpenDesktopApp,
  onRequestClearAll,
  onOpenExportSettings,
  onOpenFullscreenPreview,
  onOpenStudio,
  mediaTriggerRef,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('Untitled');
  const [nameDraft, setNameDraft] = useState(snap.projectName);
  const newModalDrag = useDraggablePanel();

  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const menuPopRef = useRef<HTMLDivElement>(null);
  const layoutBtnRef = useRef<HTMLButtonElement>(null);
  const layoutPopRef = useRef<HTMLDivElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const vidInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameDraft(snap.projectName);
  }, [snap.projectName]);

  useEffect(() => {
    engine.onOpenFileFallback = () => jsonInputRef.current?.click();
    if (mediaTriggerRef) {
      mediaTriggerRef.current = {
        image: () => imgInputRef.current?.click(),
        video: () => vidInputRef.current?.click(),
      };
    }
    return () => {
      engine.onOpenFileFallback = undefined;
      if (mediaTriggerRef) mediaTriggerRef.current = null;
    };
  }, [engine, mediaTriggerRef]);

  useEffect(() => {
    if (!newOpen) return;
    newModalDrag.resetPosition();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [newOpen, newModalDrag.resetPosition]);

  useEffect(() => {
    if (!openMenu && !layoutOpen) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuPopRef.current?.contains(t) || layoutPopRef.current?.contains(t)) return;
      if (layoutBtnRef.current?.contains(t)) return;
      for (const k of MENU_KEYS) {
        if (btnRefs.current[k]?.contains(t)) return;
      }
      setOpenMenu(null);
      setLayoutOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setLayoutOpen(false);
      }
    };
    const onResize = () => {
      setOpenMenu(null);
      setLayoutOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [openMenu, layoutOpen]);

  const buildMenu = (key: MenuKey): MenuEntry[] => {
    switch (key) {
      case 'File':
        return [
          {
            kind: 'item',
            label: 'New Project…',
            onClick: () => {
              setNewName('Untitled');
              setNewOpen(true);
            },
          },
          { kind: 'item', label: 'Projects Library…', onClick: onOpenProjects },
          { kind: 'item', label: 'Open Project File…', shortcut: 'Ctrl+O', onClick: () => void engine.openDiskProject() },
          { kind: 'sep' },
          {
            kind: 'item',
            label: snap.diskFileName ? `Save (${snap.diskFileName})` : 'Save Project File',
            shortcut: 'Ctrl+S',
            onClick: () => void engine.saveDiskProject(false),
          },
          { kind: 'item', label: 'Save Project As…', shortcut: 'Ctrl+Shift+S', onClick: () => void engine.saveDiskProject(true) },
          { kind: 'sep' },
          { kind: 'item', label: 'Import Image / Sequence…', onClick: () => imgInputRef.current?.click() },
          { kind: 'item', label: 'Import Video Frames…', onClick: () => vidInputRef.current?.click() },
          { kind: 'sep' },
          { kind: 'item', label: 'Export Current Frame (.png)', onClick: () => engine.exportPng() },
          { kind: 'item', label: 'Export Animated GIF (.gif)', onClick: () => void engine.exportGif() },
          { kind: 'item', label: 'Export Video MP4 (.mp4)', onClick: () => void engine.exportVideo('mp4') },
          { kind: 'item', label: 'Export Video WebM (.webm)', onClick: () => void engine.exportVideo('webm') },
          { kind: 'item', label: 'Export PNG Sequence (.zip)', onClick: () => void engine.exportPngZip() },
          { kind: 'item', label: 'Export Sprite Sheet (.png)', onClick: () => void engine.exportSpriteSheet() },
          { kind: 'item', label: 'Export Settings…', onClick: onOpenExportSettings },
          { kind: 'sep' },
          { kind: 'item', label: 'Canvas Size & Background…', onClick: onOpenCanvasSize },
          { kind: 'item', label: 'Clear All Projects…', danger: true, onClick: onRequestClearAll },
        ];
      case 'Edit':
        return [
          { kind: 'item', label: 'Undo', shortcut: 'Ctrl+Z', disabled: !snap.canUndo, onClick: () => engine.undo() },
          { kind: 'item', label: 'Redo', shortcut: 'Ctrl+Y', disabled: !snap.canRedo, onClick: () => engine.redo() },
          { kind: 'sep' },
          { kind: 'item', label: 'Cut', shortcut: 'Ctrl+X', disabled: !snap.hasSelection, onClick: () => engine.cutSelection() },
          { kind: 'item', label: 'Copy', shortcut: 'Ctrl+C', disabled: !snap.hasSelection, onClick: () => engine.copySelection() },
          { kind: 'item', label: 'Paste', shortcut: 'Ctrl+V', disabled: !snap.hasClipboard, onClick: () => engine.pasteSelection() },
          { kind: 'item', label: 'Duplicate', shortcut: 'Ctrl+D', disabled: !snap.hasSelection, onClick: () => engine.duplicateSelection() },
          { kind: 'item', label: 'Delete Selection', shortcut: 'Del', disabled: !snap.hasSelection, onClick: () => engine.deleteSelection() },
          { kind: 'sep' },
          { kind: 'item', label: 'Clear Active Layer', danger: true, onClick: () => engine.clearActiveLayer() },
        ];
      case 'View':
        return [
          { kind: 'item', label: 'Fit Canvas to Window', shortcut: '0', onClick: () => engine.fitZoom(true) },
          { kind: 'item', label: 'Zoom In', shortcut: '+', onClick: () => engine.zoomStep(1.25) },
          { kind: 'item', label: 'Zoom Out', shortcut: '−', onClick: () => engine.zoomStep(0.8) },
          { kind: 'item', label: 'Actual Size (100%)', onClick: () => engine.setZoomExact(1) },
          { kind: 'sep' },
          { kind: 'item', label: `Grid (${snap.gridMode === 'off' ? 'Off' : snap.gridMode === 'grid' ? 'Square' : 'Thirds'})`, checked: snap.gridMode !== 'off', onClick: () => engine.cycleGridMode() },
          { kind: 'item', label: 'Safe Guides', checked: snap.safeGuides, onClick: () => engine.toggleSafeGuides() },
          { kind: 'item', label: 'Snap Guides', checked: snap.snapGuidesOn, onClick: () => engine.toggleSnapGuides() },
          { kind: 'item', label: 'Straightedge Ruler', checked: snap.rulerOn, onClick: () => engine.toggleRuler() },
          { kind: 'item', label: 'Mirror / Symmetry', checked: snap.symmetryOn, onClick: () => engine.toggleSymmetry() },
          { kind: 'item', label: 'Onion Skin', checked: snap.onion, onClick: () => engine.setOnion(!snap.onion) },
          { kind: 'sep' },
          { kind: 'item', label: 'Full-screen Preview', onClick: onOpenFullscreenPreview },
          { kind: 'item', label: theme === 'dark' ? 'Light Theme' : 'Dark Theme', onClick: onToggleTheme },
        ];
      case 'Frame':
        return [
          { kind: 'item', label: 'Add Blank Frame', onClick: () => engine.addBlankFrame() },
          { kind: 'item', label: 'Duplicate Frame', onClick: () => engine.dupFrame() },
          { kind: 'item', label: 'Copy Frame', onClick: () => engine.copyFrame() },
          { kind: 'item', label: 'Paste Frame After', disabled: !snap.hasFrameClipboard, onClick: () => engine.pasteFrame() },
          { kind: 'sep' },
          { kind: 'item', label: 'Move Frame Left', disabled: snap.frameIndex <= 0, onClick: () => engine.moveFrame(-1) },
          { kind: 'item', label: 'Move Frame Right', disabled: snap.frameIndex >= snap.frameCount - 1, onClick: () => engine.moveFrame(1) },
          { kind: 'sep' },
          { kind: 'item', label: 'First Frame', onClick: () => engine.selectFrame(0) },
          { kind: 'item', label: 'Previous Frame', onClick: () => engine.stepFrame(-1) },
          { kind: 'item', label: 'Next Frame', onClick: () => engine.stepFrame(1) },
          { kind: 'item', label: 'Last Frame', onClick: () => engine.selectFrame(Math.max(0, snap.frameCount - 1)) },
          { kind: 'sep' },
          { kind: 'item', label: snap.playing ? 'Pause Playback' : 'Play Animation', shortcut: 'Space', onClick: () => engine.togglePlay() },
          { kind: 'item', label: 'Loop Playback', checked: snap.loop, onClick: () => engine.setLoop(!snap.loop) },
          { kind: 'sep' },
          { kind: 'item', label: 'Delete Frame', disabled: snap.frameCount <= 1, danger: true, onClick: () => engine.deleteFrame() },
        ];
      case 'Object':
        return [
          { kind: 'item', label: 'Bring to Front', disabled: !snap.hasSelection, onClick: () => engine.reorderSelection('front') },
          { kind: 'item', label: 'Bring Forward', disabled: !snap.hasSelection, onClick: () => engine.reorderSelection('forward') },
          { kind: 'item', label: 'Send Backward', disabled: !snap.hasSelection, onClick: () => engine.reorderSelection('backward') },
          { kind: 'item', label: 'Send to Back', disabled: !snap.hasSelection, onClick: () => engine.reorderSelection('back') },
          { kind: 'sep' },
          { kind: 'item', label: 'Group', disabled: !snap.hasSelection || !snap.selection?.isTempGroup, onClick: () => engine.groupSelection() },
          { kind: 'item', label: 'Ungroup', disabled: !snap.hasSelection || !snap.selection?.isGroup, onClick: () => engine.ungroupSelection() },
          { kind: 'sep' },
          { kind: 'item', label: 'Flip Horizontal', disabled: !snap.hasSelection, onClick: () => engine.flipSelection('h') },
          { kind: 'item', label: 'Flip Vertical', disabled: !snap.hasSelection, onClick: () => engine.flipSelection('v') },
          { kind: 'item', label: 'Rotate +90°', disabled: !snap.hasSelection, onClick: () => engine.rotateSelectionBy(90) },
          { kind: 'item', label: 'Rotate −90°', disabled: !snap.hasSelection, onClick: () => engine.rotateSelectionBy(-90) },
          { kind: 'sep' },
          { kind: 'item', label: 'Align Left', disabled: !snap.hasSelection, onClick: () => engine.alignSelection('left') },
          { kind: 'item', label: 'Align Center Horizontally', disabled: !snap.hasSelection, onClick: () => engine.alignSelection('centerX') },
          { kind: 'item', label: 'Align Right', disabled: !snap.hasSelection, onClick: () => engine.alignSelection('right') },
          { kind: 'item', label: 'Align Top', disabled: !snap.hasSelection, onClick: () => engine.alignSelection('top') },
          { kind: 'item', label: 'Align Center Vertically', disabled: !snap.hasSelection, onClick: () => engine.alignSelection('centerY') },
          { kind: 'item', label: 'Align Bottom', disabled: !snap.hasSelection, onClick: () => engine.alignSelection('bottom') },
          { kind: 'sep' },
          {
            kind: 'item',
            label: snap.selection?.locked ? 'Unlock Selected Object' : 'Lock Selected Object',
            disabled: !snap.hasSelection,
            onClick: () => engine.setSelectionLocked(!snap.selection?.locked),
          },
          {
            kind: 'item',
            label: `Unlock All Objects on Layer${snap.lockedObjectCount ? ` (${snap.lockedObjectCount})` : ''}`,
            disabled: snap.lockedObjectCount === 0,
            onClick: () => engine.unlockAllObjectsOnLayer(),
          },
          { kind: 'sep' },
          { kind: 'item', label: 'Save Selection to My Assets', disabled: !snap.hasSelection, onClick: () => void engine.saveSelectionAsAsset() },
        ];
      case 'Effects':
        return [
          { kind: 'item', label: 'Frame FX (Blur, Glow, Color)…', onClick: () => onSelectDrawer('fx') },
          { kind: 'item', label: 'Camera Moves & Shake…', onClick: () => onSelectDrawer('camera') },
          { kind: 'item', label: 'Loop Tween Region…', onClick: () => onSelectDrawer('loop') },
          { kind: 'sep' },
          { kind: 'item', label: 'Character Studio…', onClick: () => onSelectDrawer('character') },
          { kind: 'item', label: 'Stick Rig IK…', onClick: () => onSelectDrawer('rig') },
          { kind: 'item', label: 'Animation Templates…', onClick: () => onSelectDrawer('templates') },
          { kind: 'item', label: 'My Assets Library…', onClick: () => onSelectDrawer('assets') },
          { kind: 'sep' },
          { kind: 'item', label: 'Script Studio…', onClick: () => onSelectDrawer('script') },
          { kind: 'item', label: 'AI Studio Bridge…', onClick: () => onSelectDrawer('ai') },
        ];
      case 'Audio':
        return [
          { kind: 'item', label: 'Main Sound Track…', onClick: () => onSelectDrawer('sound') },
          { kind: 'item', label: 'Multi-Track Audio Mixer…', onClick: () => onSelectDrawer('multiaud') },
          { kind: 'item', label: 'Lip Sync Dialogue…', onClick: () => onSelectDrawer('lipsync') },
          { kind: 'item', label: 'Quick SFX Library…', onClick: () => onSelectDrawer('sfx') },
        ];
      case 'Window':
        return [
          { kind: 'label', label: 'Panels' },
          { kind: 'item', label: 'Layers & Properties Inspector', checked: inspectorOpen, onClick: onToggleInspector },
          { kind: 'item', label: 'Frame Thumbnails Strip', checked: showThumbnails, onClick: onToggleThumbnails },
          { kind: 'item', label: 'Studio Hub…', onClick: onOpenStudio },
          { kind: 'sep' },
          { kind: 'label', label: 'Workspace Layout' },
          { kind: 'item', label: 'Minimal Layout', checked: uiMode === 'minimal', onClick: () => onSetUiMode('minimal') },
          { kind: 'item', label: 'Classic Layout', checked: uiMode === 'classic', onClick: () => onSetUiMode('classic') },
          { kind: 'item', label: 'Desk Layout', checked: uiMode === 'desktop', onClick: () => onSetUiMode('desktop') },
        ];
      case 'Help':
        return [
          { kind: 'item', label: 'Help & Studio Guide', onClick: onOpenHelp },
          { kind: 'item', label: 'Keyboard Shortcuts', shortcut: '?', onClick: onOpenShortcuts },
          { kind: 'item', label: 'Desktop, Mobile & Live Updates', onClick: onOpenDesktopApp },
        ];
    }
  };

  const activeAnchorRef = useRef<HTMLElement | null>(null);
  if (openMenu) {
    activeAnchorRef.current = btnRefs.current[openMenu] ?? null;
  }

  const statusTitle =
    snap.saveStatus === 'saved'
      ? 'Saved offline in browser'
      : snap.saveStatus === 'saving'
        ? 'Saving changes…'
        : 'Unsaved changes';

  return (
    <div className="h-[26px] px-1.5 flex items-center justify-between gap-2 bg-slate-100 dark:bg-[#181a20] border-b border-slate-300 dark:border-white/10 text-[11px] select-none shrink-0 z-30 relative">
      {/* Left: Brand dot + Menus */}
      <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto no-scrollbar">
        <div
          className="w-4 h-4 mr-1 rounded bg-[#e8472f] flex items-center justify-center text-white font-extrabold text-[10px] shrink-0"
          title="Tween Studio — Desk Workspace"
        >
          T
        </div>
        {MENU_KEYS.map((key) => {
          const isOpen = openMenu === key;
          return (
            <button
              key={key}
              ref={(el) => {
                btnRefs.current[key] = el;
              }}
              type="button"
              onClick={() => {
                setLayoutOpen(false);
                setOpenMenu(isOpen ? null : key);
              }}
              onMouseEnter={() => {
                if (openMenu && openMenu !== key) setOpenMenu(key);
              }}
              className={`h-[22px] px-2 rounded-sm font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                isOpen
                  ? 'bg-[#e8472f] text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/90 dark:hover:bg-white/10'
              }`}
            >
              {key}
            </button>
          );
        })}
      </div>

      {/* Right: Project name + save indicator + Theme + Layout switcher */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div
          className="hidden sm:flex items-center gap-1 h-[20px] px-1.5 rounded-sm bg-white/70 dark:bg-black/25 border border-slate-300/80 dark:border-white/10 max-w-[160px]"
          title={snap.diskFileName ? `${statusTitle} · ${snap.diskFileName}` : statusTitle}
        >
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => engine.renameProject(nameDraft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                engine.renameProject(nameDraft);
                (e.target as HTMLInputElement).blur();
              }
            }}
            aria-label="Project name"
            className="w-full min-w-[60px] bg-transparent text-[11px] font-medium text-slate-800 dark:text-slate-100 outline-none truncate"
          />
          {snap.saveStatus === 'saving' ? (
            <Loader2 className="w-3 h-3 text-amber-500 animate-spin shrink-0" />
          ) : snap.saveStatus === 'saved' ? (
            <Check className="w-3 h-3 text-emerald-500 shrink-0" />
          ) : (
            <span className="text-[10px] font-bold text-rose-500 shrink-0">*</span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          title="Switch light / dark theme"
          aria-label="Switch theme"
          className="w-[22px] h-[20px] inline-flex items-center justify-center rounded-sm text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          {theme === 'dark' ? <Sun className="w-3 h-3 text-amber-400" /> : <Moon className="w-3 h-3" />}
        </button>

        <button
          ref={layoutBtnRef}
          type="button"
          onClick={() => {
            setOpenMenu(null);
            setLayoutOpen((v) => !v);
          }}
          title="Switch interface layout (Minimal, Classic, Desk)"
          className="h-[20px] px-1.5 inline-flex items-center gap-1 rounded-sm bg-white/80 dark:bg-white/[0.06] border border-slate-300/80 dark:border-white/10 text-[10.5px] font-semibold text-slate-700 dark:text-slate-100 hover:border-[#e8472f] cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Desk</span>
          <ChevronDown className="w-2.5 h-2.5 opacity-70" />
        </button>
      </div>

      {/* Menu Popover */}
      {openMenu && (
        <ViewportPopover
          anchorRef={activeAnchorRef}
          innerRef={menuPopRef}
          placement="bottom"
          align="start"
          gap={2}
          widthPx={248}
          className="rounded-md bg-white dark:bg-[#1e2028] border border-slate-300 dark:border-white/15 shadow-xl py-1"
        >
          {buildMenu(openMenu).map((entry, idx) => {
            if (entry.kind === 'sep') {
              return <div key={`sep-${idx}`} className="my-1 border-t border-slate-200 dark:border-white/10" />;
            }
            if (entry.kind === 'label') {
              return (
                <div
                  key={`lbl-${idx}`}
                  className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400"
                >
                  {entry.label}
                </div>
              );
            }
            return (
              <button
                key={`${entry.label}-${idx}`}
                type="button"
                disabled={entry.disabled}
                onClick={() => {
                  setOpenMenu(null);
                  entry.onClick?.();
                }}
                className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 text-left text-[11.5px] cursor-pointer disabled:opacity-35 disabled:pointer-events-none transition-colors ${
                  entry.danger
                    ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35'
                    : 'text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-3.5 h-3.5 inline-flex items-center justify-center shrink-0">
                    {entry.checked && <Check className="w-3 h-3" />}
                  </span>
                  <span className="truncate">{entry.label}</span>
                </span>
                {entry.shortcut && (
                  <span className="text-[10px] font-mono opacity-60 shrink-0">{entry.shortcut}</span>
                )}
              </button>
            );
          })}
        </ViewportPopover>
      )}

      {/* Layout Switcher Popover */}
      {layoutOpen && (
        <ViewportPopover
          anchorRef={layoutBtnRef}
          innerRef={layoutPopRef}
          placement="bottom"
          align="end"
          gap={2}
          widthPx={156}
          className="rounded-md bg-white dark:bg-[#1e2028] border border-slate-300 dark:border-white/15 shadow-xl py-1"
        >
          {(
            [
              { id: 'minimal', label: 'Minimal' },
              { id: 'classic', label: 'Classic' },
              { id: 'desktop', label: 'Desk' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setLayoutOpen(false);
                onSetUiMode(opt.id);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-[11.5px] text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white cursor-pointer"
            >
              <span className="w-3.5 inline-flex justify-center">
                {uiMode === opt.id && <Check className="w-3 h-3" />}
              </span>
              <span>{opt.label}</span>
            </button>
          ))}
        </ViewportPopover>
      )}

      {/* Hidden File Inputs (mirrors TopBar so Import & Open fallback work in Desk mode) */}
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length) void engine.importImages(files);
          e.target.value = '';
        }}
      />
      <input
        ref={vidInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void engine.importVideoFile(file);
          e.target.value = '';
        }}
      />
      <input
        ref={jsonInputRef}
        type="file"
        accept=".tween.json,.json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            engine.importProjectJson(file).catch((err: Error) => engine.toast(err.message));
          }
          e.target.value = '';
        }}
      />

      {/* New Project Modal */}
      {newOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-wheel-scope="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            onClick={() => setNewOpen(false)}
          >
            <div
              ref={newModalDrag.panelRef}
              style={newModalDrag.panelStyle}
              data-wheel-body="true"
              className="w-full max-w-xs max-h-[90dvh] overflow-y-auto studio-scroll rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 p-4 shadow-2xl will-change-transform"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                {...newModalDrag.dragHandleProps}
                className="flex items-center justify-between gap-2 mb-3 -mx-1 px-1 pb-2 border-b border-slate-200 dark:border-slate-800 cursor-grab active:cursor-grabbing select-none touch-none"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <GripHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">New Project</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setNewOpen(false)}
                  aria-label="Close"
                  className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-[#2a2e38] text-slate-500 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    engine.newProject(newName.trim() || 'Untitled');
                    setNewOpen(false);
                  }
                }}
                placeholder="Project name"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-sm text-slate-900 dark:text-white outline-none focus:border-[#e8472f] mb-3"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewOpen(false)}
                  className="h-8 px-3 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.newProject(newName.trim() || 'Untitled');
                    setNewOpen(false);
                  }}
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold bg-[#e8472f] hover:bg-[#d13b24] text-white cursor-pointer"
                >
                  Create
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
