import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ClipboardPaste,
  Copy,
  Download,
  FileImage,
  FilePlus2,
  FlipHorizontal,
  FolderOpen,
  Grid3x3,
  ImagePlus,
  Layers,
  Magnet,
  Maximize,
  PanelRight,
  PlaySquare,
  Redo2,
  Ruler,
  Save,
  Scissors,
  Trash2,
  Undo2,
  Video,
  Crosshair,
} from 'lucide-react';
import type { EngineSnapshot } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { ViewportPopover } from '../ViewportPopover';

interface DesktopStandardBarProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onOpenProjects: () => void;
  onOpenExportSettings: () => void;
  onOpenFullscreenPreview: () => void;
  onOpenStudio: () => void;
  onImportImage: () => void;
  onImportVideo: () => void;
}

const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.5, 2];

export const DesktopStandardBar: React.FC<DesktopStandardBarProps> = ({
  engine,
  snap,
  inspectorOpen,
  onToggleInspector,
  onOpenProjects,
  onOpenExportSettings,
  onOpenFullscreenPreview,
  onOpenStudio,
  onImportImage,
  onImportVideo,
}) => {
  const [zoomOpen, setZoomOpen] = useState(false);
  const zoomBtnRef = useRef<HTMLButtonElement>(null);
  const zoomPopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!zoomOpen) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (zoomBtnRef.current?.contains(t) || zoomPopRef.current?.contains(t)) return;
      setZoomOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [zoomOpen]);

  const iconBtn =
    'w-[26px] h-[24px] inline-flex items-center justify-center rounded-sm text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 active:bg-slate-300/70 dark:active:bg-white/15 disabled:opacity-30 disabled:pointer-events-none cursor-pointer shrink-0 transition-colors';
  const toggleBtn = (on: boolean) =>
    `w-[26px] h-[24px] inline-flex items-center justify-center rounded-sm cursor-pointer shrink-0 transition-colors ${
      on
        ? 'bg-[#e8472f]/15 text-[#e8472f] ring-1 ring-inset ring-[#e8472f]/40'
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
    }`;
  const sep = <div className="w-px h-4 mx-1 bg-slate-300 dark:bg-white/15 shrink-0" />;

  const zoomPct = Math.round(snap.zoom * 100);

  return (
    <div
      role="toolbar"
      aria-label="Standard toolbar"
      className="h-[32px] px-1.5 flex items-center gap-0.5 bg-slate-50 dark:bg-[#1e2027] border-b border-slate-300 dark:border-white/10 overflow-x-auto no-scrollbar select-none shrink-0 z-20"
    >
      {/* File actions */}
      <button type="button" onClick={() => engine.newProject('Untitled')} title="New project" className={iconBtn}>
        <FilePlus2 className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={onOpenProjects} title="Projects library" className={iconBtn}>
        <FolderOpen className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => void engine.saveDiskProject(false)} title="Save project (Ctrl+S)" className={iconBtn}>
        <Save className="w-3.5 h-3.5" />
      </button>

      {sep}

      {/* History */}
      <button type="button" disabled={!snap.canUndo} onClick={() => engine.undo()} title="Undo (Ctrl+Z)" className={iconBtn}>
        <Undo2 className="w-3.5 h-3.5" />
      </button>
      <button type="button" disabled={!snap.canRedo} onClick={() => engine.redo()} title="Redo (Ctrl+Y)" className={iconBtn}>
        <Redo2 className="w-3.5 h-3.5" />
      </button>

      {sep}

      {/* Clipboard */}
      <button type="button" disabled={!snap.hasSelection} onClick={() => engine.cutSelection()} title="Cut (Ctrl+X)" className={iconBtn}>
        <Scissors className="w-3.5 h-3.5" />
      </button>
      <button type="button" disabled={!snap.hasSelection} onClick={() => engine.copySelection()} title="Copy (Ctrl+C)" className={iconBtn}>
        <Copy className="w-3.5 h-3.5" />
      </button>
      <button type="button" disabled={!snap.hasClipboard} onClick={() => engine.pasteSelection()} title="Paste (Ctrl+V)" className={iconBtn}>
        <ClipboardPaste className="w-3.5 h-3.5" />
      </button>
      <button type="button" disabled={!snap.hasSelection} onClick={() => engine.deleteSelection()} title="Delete selection (Del)" className={iconBtn}>
        <Trash2 className="w-3.5 h-3.5" />
      </button>

      {sep}

      {/* Media & Export */}
      <button type="button" onClick={onImportImage} title="Import image or sequence" className={iconBtn}>
        <ImagePlus className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={onImportVideo} title="Import video frames" className={iconBtn}>
        <Video className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={() => engine.exportPng()} title="Quick export current frame (.png)" className={iconBtn}>
        <FileImage className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onOpenExportSettings}
        title="Export settings (GIF, MP4, WebM, ZIP, Sprite Sheet)"
        className="h-[24px] px-2 inline-flex items-center gap-1 rounded-sm text-[11px] font-semibold bg-[#e8472f] hover:bg-[#d13b24] text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-3 h-3" />
        <span>Export</span>
      </button>

      {sep}

      {/* Zoom Dropdown */}
      <button
        ref={zoomBtnRef}
        type="button"
        onClick={() => setZoomOpen((v) => !v)}
        title="Canvas zoom level"
        className="h-[24px] w-[62px] px-1.5 inline-flex items-center justify-between rounded-sm bg-white dark:bg-[#141519] border border-slate-300 dark:border-white/15 text-[11px] font-mono-num text-slate-800 dark:text-slate-100 hover:border-[#e8472f] cursor-pointer shrink-0"
      >
        <span>{zoomPct}%</span>
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>
      <button type="button" onClick={() => engine.fitZoom(true)} title="Fit canvas to window (0)" className={iconBtn}>
        <Maximize className="w-3.5 h-3.5" />
      </button>

      {sep}

      {/* Canvas Aids */}
      <button
        type="button"
        onClick={() => engine.cycleGridMode()}
        title={`Grid: ${snap.gridMode === 'off' ? 'Off' : snap.gridMode === 'grid' ? 'Square' : 'Thirds'}`}
        className={toggleBtn(snap.gridMode !== 'off')}
      >
        <Grid3x3 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => engine.toggleSafeGuides()}
        title="Toggle safe guides"
        className={toggleBtn(snap.safeGuides)}
      >
        <Crosshair className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => engine.toggleRuler()}
        title="Toggle straightedge ruler"
        className={toggleBtn(snap.rulerOn)}
      >
        <Ruler className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => engine.toggleSnapGuides()}
        title="Toggle snap guides"
        className={toggleBtn(snap.snapGuidesOn)}
      >
        <Magnet className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => engine.setOnion(!snap.onion)}
        title="Toggle onion skin"
        className={toggleBtn(snap.onion)}
      >
        <Layers className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => engine.toggleSymmetry()}
        title="Toggle mirror / symmetry guide"
        className={toggleBtn(snap.symmetryOn)}
      >
        <FlipHorizontal className="w-3.5 h-3.5" />
      </button>

      <div className="flex-1 min-w-[8px]" />

      {/* Right actions */}
      <button
        type="button"
        onClick={onOpenFullscreenPreview}
        title="Full-screen preview"
        className="h-[24px] px-2 inline-flex items-center gap-1 rounded-sm text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
      >
        <PlaySquare className="w-3.5 h-3.5 text-[#e8472f]" />
        <span className="hidden xl:inline">Preview</span>
      </button>
      <button
        type="button"
        onClick={onOpenStudio}
        title="Open Studio Hub (Characters, Rig, FX, Audio, Camera)"
        className="h-[24px] px-2 inline-flex items-center gap-1 rounded-sm text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Layers className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Studio</span>
      </button>
      <button
        type="button"
        onClick={onToggleInspector}
        title={inspectorOpen ? 'Hide inspector dock' : 'Show layers & properties inspector'}
        className={toggleBtn(inspectorOpen)}
      >
        <PanelRight className="w-3.5 h-3.5" />
      </button>

      {zoomOpen && (
        <ViewportPopover
          anchorRef={zoomBtnRef}
          innerRef={zoomPopRef}
          placement="bottom"
          align="start"
          gap={2}
          widthPx={110}
          className="rounded-md bg-white dark:bg-[#1e2028] border border-slate-300 dark:border-white/15 shadow-xl py-1"
        >
          {ZOOM_PRESETS.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => {
                setZoomOpen(false);
                engine.setZoomExact(z);
              }}
              className={`w-full px-3 py-1 text-left text-[11.5px] font-mono-num cursor-pointer hover:bg-[#e8472f] hover:text-white ${
                Math.abs(snap.zoom - z) < 0.02
                  ? 'font-bold text-[#e8472f]'
                  : 'text-slate-800 dark:text-slate-100'
              }`}
            >
              {Math.round(z * 100)}%
            </button>
          ))}
          <div className="my-1 border-t border-slate-200 dark:border-white/10" />
          <button
            type="button"
            onClick={() => {
              setZoomOpen(false);
              engine.fitZoom(true);
            }}
            className="w-full px-3 py-1 text-left text-[11.5px] text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white cursor-pointer"
          >
            Fit Page
          </button>
        </ViewportPopover>
      )}
    </div>
  );
};
