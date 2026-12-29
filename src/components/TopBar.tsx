import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  FilePlus2,
  FolderOpen,
  GripHorizontal,
  HelpCircle,
  ImagePlus,
  Keyboard,
  Loader2,
  Maximize2,
  Menu,
  Monitor,
  Moon,
  MoreVertical,
  Layers,
  LayoutGrid,
  PanelLeft,
  Redo2,
  Save,
  Share2,
  Sun,
  Trash2,
  Undo2,
  Video,
  X,
} from 'lucide-react';
import type { EngineSnapshot, ThemeMode } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { PWAInstallButton } from './PWAInstallButton';
import { ViewportPopover } from './ViewportPopover';
import { useDraggablePanel } from '../hooks/useDraggablePanel';

interface TopBarProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  theme: ThemeMode;
  uiMode?: 'minimal' | 'classic' | 'desktop';
  onSetUiMode?: (mode: 'minimal' | 'classic' | 'desktop') => void;
  onToggleTheme: () => void;
  onOpenProjects: () => void;
  onOpenCanvasSize: () => void;
  onOpenShortcuts: () => void;
  onOpenHelp: () => void;
  onOpenDesktopApp: () => void;
  onRequestClearAll: () => void;
  onOpenExportSettings: () => void;
  onOpenFullscreenPreview: () => void;
  onOpenStudio?: () => void;
  mediaTriggerRef?: React.MutableRefObject<{ image: () => void; video: () => void } | null>;
}

export const TopBar: React.FC<TopBarProps> = ({
  engine,
  snap,
  theme,
  uiMode = 'classic',
  onSetUiMode,
  onToggleTheme,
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
  const isMinimal = uiMode === 'minimal';
  const [nameDraft, setNameDraft] = useState(snap.projectName);
  const [exportOpen, setExportOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('Untitled');
  const newModalDrag = useDraggablePanel();

  const exportRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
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
    if (!exportOpen) return;
    const onDoc = (e: PointerEvent) => {
      const t = e.target as Node;
      if (exportRef.current?.contains(t) || exportMenuRef.current?.contains(t)) return;
      setExportOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    const onResize = () => setExportOpen(false);
    document.addEventListener('pointerdown', onDoc, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDoc, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [exportOpen]);

  useEffect(() => {
    if (!moreOpen) return;
    const onDoc = (e: PointerEvent) => {
      const t = e.target as Node;
      if (moreRef.current?.contains(t) || moreMenuRef.current?.contains(t)) return;
      setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    const onResize = () => setMoreOpen(false);
    document.addEventListener('pointerdown', onDoc, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDoc, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [moreOpen]);

  useEffect(() => {
    if (!newOpen) return;
    newModalDrag.resetPosition();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [newOpen, newModalDrag.resetPosition]);

  const baseStatus =
    snap.saveStatus === 'saved'
      ? 'Saved offline in browser'
      : snap.saveStatus === 'saving'
        ? 'Saving changes…'
        : 'Unsaved changes';
  const statusTitle = snap.diskFileName ? `${baseStatus} · Disk file: ${snap.diskFileName}` : baseStatus;

  const btnCls =
    'inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border border-transparent bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] active:scale-[0.98] transition cursor-pointer disabled:opacity-35 disabled:pointer-events-none whitespace-nowrap shrink-0';

  const menuItemCls =
    'w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer transition';

  return (
    <header className="safe-top min-h-12 px-1.5 sm:px-3.5 flex items-center justify-between gap-1 sm:gap-2 bg-white/95 dark:bg-[#1a1c22]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 shrink-0 select-none z-20 relative">
      {/* Left Zone: Minimal Projects + Title | Classic Brand + Title + Undo/Redo + Desktop Tools */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
        {isMinimal ? (
          <button
            type="button"
            onClick={onOpenProjects}
            title="Projects library"
            aria-label="Projects library"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <FolderOpen className="w-[19px] h-[19px]" />
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-[#e8472f] flex items-center justify-center text-white font-extrabold text-sm shadow-sm">
              T
            </div>
            <span className="hidden sm:inline font-bold text-sm tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Tween Studio
            </span>
          </div>
        )}

        {/* Project Name + Save State (compact in Minimal so it never hits centered Studio on 320px screens) */}
        <div
          className={`flex items-center gap-1 rounded-lg h-8 min-w-[36px] flex-1 focus-within:border-[#e8472f]/70 transition-colors ${
            isMinimal
              ? 'bg-transparent px-0.5 max-w-[68px] min-[380px]:max-w-[110px] sm:max-w-[160px] md:max-w-[200px]'
              : 'bg-slate-100/90 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 px-2 max-w-[112px] min-[380px]:max-w-[140px] sm:max-w-[165px] md:max-w-[180px]'
          }`}
          title={statusTitle}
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
            className="w-full min-w-0 bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none truncate"
          />
          <span className="shrink-0 flex items-center" aria-label={statusTitle}>
            {snap.saveStatus === 'saving' ? (
              <Loader2 className="w-3 h-3 text-amber-500 animate-spin" />
            ) : snap.saveStatus === 'saved' ? (
              <Check className="w-3 h-3 text-emerald-500" />
            ) : (
              <span className="text-[10px] font-bold text-rose-500">*</span>
            )}
          </span>
        </div>

        {/* Classic Undo / Redo (in Minimal these live ergonomically in the bottom thumb bar) */}
        {!isMinimal && (
          <div
            className="inline-flex items-center h-8 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] overflow-hidden shrink-0"
            role="group"
            aria-label="History controls"
          >
            <button
              type="button"
              disabled={!snap.canUndo}
              onClick={() => engine.undo()}
              className="inline-flex items-center justify-center w-8 h-full text-slate-700 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] active:bg-slate-200/70 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200/80 dark:bg-white/10 shrink-0" />
            <button
              type="button"
              disabled={!snap.canRedo}
              onClick={() => engine.redo()}
              className="inline-flex items-center justify-center w-8 h-full text-slate-700 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] active:bg-slate-200/70 disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition"
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Classic Desktop Secondary Workspace Actions */}
        {!isMinimal && (
          <div className="hidden lg:flex items-center gap-1.5 pl-1 border-l border-slate-200 dark:border-slate-800 shrink-0">
            <button type="button" onClick={onOpenProjects} className={btnCls} title="Project library">
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Projects</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNewName('Untitled');
                setNewOpen(true);
              }}
              className={btnCls}
              title="New project"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>New</span>
            </button>

            <button type="button" onClick={() => imgInputRef.current?.click()} className={btnCls} title="Import image or sequence">
              <ImagePlus className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Image</span>
            </button>

            <button type="button" onClick={() => vidInputRef.current?.click()} className={btnCls} title="Import video frames">
              <Video className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Video</span>
            </button>

            <button type="button" onClick={onOpenCanvasSize} className={btnCls} title="Canvas size & paper background">
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="font-mono-num text-[11px]">{snap.width}×{snap.height}</span>
            </button>
          </div>
        )}
      </div>

      {/* Hidden File Inputs */}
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

      {/* Centered Studio Hub Button (Minimal mode on any screen size) */}
      {isMinimal && onOpenStudio && (
        <button
          type="button"
          onClick={onOpenStudio}
          title="Studio — Characters, Rig, FX, Audio, Camera & Layout"
          aria-label="Open Studio tools"
          className="absolute left-1/2 -translate-x-1/2 inline-flex flex-col items-center justify-center gap-0.5 px-2.5 h-10 rounded-xl text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          <Layers className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-semibold leading-none">Studio</span>
        </button>
      )}

      {/* Right Zone: Utilities, Layout Switch, Overflow & Export */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {/* Classic Desktop Utility Buttons */}
        {!isMinimal && (
          <div className="hidden lg:flex items-center gap-1">
            {onSetUiMode && (
              <div className="inline-flex items-center h-8 p-0.5 rounded-lg bg-slate-100/90 dark:bg-white/[0.06] shrink-0">
                <button
                  type="button"
                  onClick={() => onSetUiMode('minimal')}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] font-medium cursor-pointer transition whitespace-nowrap text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  title="Minimal layout (clean floating movable bars)"
                >
                  <LayoutGrid className="w-3 h-3 shrink-0" />
                  <span>Minimal</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetUiMode('classic')}
                  className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] font-medium cursor-pointer transition whitespace-nowrap ${
                    uiMode === 'classic'
                      ? 'bg-white dark:bg-[#e8472f] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Classic studio layout"
                >
                  <PanelLeft className="w-3 h-3 shrink-0" />
                  <span>Classic</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetUiMode('desktop')}
                  className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] font-medium cursor-pointer transition whitespace-nowrap ${
                    uiMode === 'desktop'
                      ? 'bg-white dark:bg-[#e8472f] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Desk layout (menu bar, rulers, swatch dock & page tabs)"
                >
                  <Monitor className="w-3 h-3 shrink-0" />
                  <span>Desk</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] cursor-pointer transition"
              title="Switch dark / light theme"
              aria-label="Switch theme"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] cursor-pointer transition"
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenDesktopApp}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-white/[0.12] cursor-pointer transition"
              title="Desktop, Mobile & Live Git Updates"
              aria-label="Desktop & Mobile App"
            >
              <Monitor className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRequestClearAll}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100/80 dark:bg-white/[0.06] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 cursor-pointer transition"
              title="Clear all saved projects in browser"
              aria-label="Clear all saved projects"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Classic Help Button (in Minimal it sits neatly inside the ⋮ menu) */}
        {!isMinimal && (
          <button
            type="button"
            onClick={onOpenHelp}
            title="Documentation & Studio Guide"
            aria-label="Help & Documentation"
            className="hidden md:inline-flex items-center justify-center gap-1 w-auto h-8 px-2.5 rounded-lg text-xs font-semibold bg-slate-100/80 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 hover:bg-[#e8472f]/10 hover:text-[#e8472f] dark:hover:text-[#ff7a61] cursor-pointer transition whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#e8472f]" />
            <span>Help</span>
          </button>
        )}

        {/* Overflow Menu (always shown in Minimal, shown < lg in Classic) */}
        <div ref={moreRef} className={`relative shrink-0 ${isMinimal ? 'order-last' : 'lg:hidden order-last sm:order-none'}`}>
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-label="More options"
            title="Layout, Projects, Import, Canvas Size, Help & Settings"
            className={`inline-flex items-center justify-center text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.12] cursor-pointer transition ${
              isMinimal
                ? 'w-9 h-9 rounded-xl bg-transparent'
                : 'w-8 h-8 rounded-lg bg-slate-100/80 dark:bg-white/[0.06]'
            }`}
          >
            {isMinimal ? <MoreVertical className="w-[19px] h-[19px]" /> : <Menu className="w-4 h-4" />}
          </button>

          {moreOpen && (
            <ViewportPopover
              anchorRef={moreRef}
              innerRef={moreMenuRef}
              placement="bottom"
              align="end"
              widthPx={236}
              className="rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 flex flex-col gap-0.5"
            >
              {onSetUiMode && (
                <>
                  <div className="px-2 py-1.5 space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Interface Layout
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#141519]">
                      <button
                        type="button"
                        onClick={() => {
                          onSetUiMode('minimal');
                          setMoreOpen(false);
                        }}
                        className={`inline-flex items-center justify-center gap-1 h-7 rounded-md text-[10.5px] font-semibold cursor-pointer transition ${
                          uiMode === 'minimal'
                            ? 'bg-[#e8472f] text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <LayoutGrid className="w-3 h-3 shrink-0" />
                        <span>Minimal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetUiMode('classic');
                          setMoreOpen(false);
                        }}
                        className={`inline-flex items-center justify-center gap-1 h-7 rounded-md text-[10.5px] font-semibold cursor-pointer transition ${
                          uiMode === 'classic'
                            ? 'bg-[#e8472f] text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <PanelLeft className="w-3 h-3 shrink-0" />
                        <span>Classic</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetUiMode('desktop');
                          setMoreOpen(false);
                        }}
                        className={`inline-flex items-center justify-center gap-1 h-7 rounded-md text-[10.5px] font-semibold cursor-pointer transition ${
                          uiMode === 'desktop'
                            ? 'bg-[#e8472f] text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Monitor className="w-3 h-3 shrink-0" />
                        <span>Desk</span>
                      </button>
                    </div>
                  </div>
                  <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenProjects();
                }}
                className={menuItemCls}
              >
                <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
                <span>Projects Library</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setNewName('Untitled');
                  setNewOpen(true);
                }}
                className={menuItemCls}
              >
                <FilePlus2 className="w-3.5 h-3.5 text-slate-500" />
                <span>New Project</span>
              </button>
              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  imgInputRef.current?.click();
                }}
                className={menuItemCls}
              >
                <ImagePlus className="w-3.5 h-3.5 text-slate-500" />
                <span>Import Image / Sequence</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  vidInputRef.current?.click();
                }}
                className={menuItemCls}
              >
                <Video className="w-3.5 h-3.5 text-slate-500" />
                <span>Import Video Frames</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenCanvasSize();
                }}
                className={menuItemCls}
              >
                <Maximize2 className="w-3.5 h-3.5 text-slate-500" />
                <span className="flex-1">Canvas &amp; Paper</span>
                <span className="font-mono-num text-[10px] text-slate-400">{snap.width}×{snap.height}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenFullscreenPreview();
                }}
                className={`${menuItemCls} ${!isMinimal ? 'sm:hidden' : ''}`}
              >
                <Video className="w-3.5 h-3.5 text-slate-500" />
                <span className="flex-1">Full-screen Preview</span>
              </button>
              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onToggleTheme();
                }}
                className={menuItemCls}
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenShortcuts();
                }}
                className={menuItemCls}
              >
                <Keyboard className="w-3.5 h-3.5 text-slate-500" />
                <span>Keyboard Shortcuts</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenHelp();
                }}
                className={menuItemCls}
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#e8472f]" />
                <span>Help &amp; Guide</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenDesktopApp();
                }}
                className={menuItemCls}
              >
                <Monitor className="w-3.5 h-3.5 text-slate-500" />
                <span>Desktop, Mobile &amp; Live Updates</span>
              </button>
              <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onRequestClearAll();
                }}
                className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Projects</span>
              </button>
            </ViewportPopover>
          )}
        </div>

        {!isMinimal && (
          <div className="hidden sm:block shrink-0">
            <PWAInstallButton compactMobile />
          </div>
        )}

        {!isMinimal && (
          <button
            type="button"
            onClick={onOpenFullscreenPreview}
            title="Full-screen animation preview"
            aria-label="Full-screen animation preview"
            className="hidden sm:inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.12] cursor-pointer transition shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">Preview</span>
          </button>
        )}

        {/* Export Dropdown */}
        <div ref={exportRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setExportOpen((v) => !v)}
            title="Export & Share"
            aria-label="Export & Share"
            className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
              isMinimal
                ? 'w-9 h-9 rounded-xl bg-transparent text-[#e8472f] hover:bg-[#e8472f]/10'
                : 'h-8 w-8 sm:w-auto sm:px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white shadow-sm'
            }`}
          >
            {isMinimal ? (
              <Share2 className="w-[19px] h-[19px]" />
            ) : (
              <>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Export</span>
              </>
            )}
          </button>
          {exportOpen && (
            <ViewportPopover
              anchorRef={exportRef}
              innerRef={exportMenuRef}
              placement="bottom"
              align="end"
              widthPx={224}
              className="rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 flex flex-col gap-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onOpenExportSettings();
                }}
                className="flex items-center justify-between text-left px-3 py-2 rounded-lg text-xs font-semibold text-[#e8472f] hover:bg-[#e8472f]/10 cursor-pointer"
              >
                <span>Export Settings…</span>
                <Maximize2 className="w-3 h-3 shrink-0" />
              </button>
              <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  engine.exportPng();
                }}
                className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
              >
                Current Frame (.png)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void engine.exportGif();
                }}
                className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer whitespace-nowrap"
              >
                Animated GIF (.gif)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void engine.exportVideo('mp4');
                }}
                className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer whitespace-nowrap"
              >
                Video MP4 + Audio (.mp4)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void engine.exportVideo('webm');
                }}
                className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer whitespace-nowrap"
              >
                Video WebM + Audio (.webm)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void engine.exportPngZip();
                }}
                className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer whitespace-nowrap"
              >
                PNG Sequence (.zip)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void engine.exportSpriteSheet();
                }}
                className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer whitespace-nowrap"
              >
                Sprite Sheet Grid (.png)
              </button>
              <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void engine.saveDiskProject(false);
                }}
                className="flex items-center justify-between gap-2 text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Save className="w-3.5 h-3.5 text-[#e8472f] shrink-0" />
                  <span className="truncate">{snap.diskFileName ? `Save (${snap.diskFileName})` : 'Save Project File'}</span>
                </span>
                <span className="text-[10px] font-mono-num text-slate-400 shrink-0">Ctrl+S</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void engine.saveDiskProject(true);
                }}
                className="flex items-center justify-between gap-2 text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
              >
                <span>Save Project As…</span>
                <span className="text-[10px] font-mono-num text-slate-400 shrink-0">Ctrl+Shift+S</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  void engine.openDiskProject();
                }}
                className="flex items-center justify-between gap-2 text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
              >
                <span>Open Project File…</span>
                <span className="text-[10px] font-mono-num text-slate-400 shrink-0">Ctrl+O</span>
              </button>
            </ViewportPopover>
          )}
        </div>
      </div>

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
              className="w-full max-w-xs max-h-[90dvh] overflow-y-auto studio-scroll rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 p-4 shadow-2xl will-change-transform"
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
                <button type="button" onClick={() => setNewOpen(false)} className={btnCls}>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.newProject(newName.trim() || 'Untitled');
                    setNewOpen(false);
                  }}
                  className="inline-flex items-center h-8 px-3.5 rounded-lg text-xs font-semibold bg-[#e8472f] hover:bg-[#d13b24] text-white cursor-pointer"
                >
                  Create
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </header>
  );
};
