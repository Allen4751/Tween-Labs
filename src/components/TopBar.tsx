import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  ImagePlus,
  Keyboard,
  Maximize2,
  Moon,
  Redo2,
  Sun,
  Trash2,
  Undo2,
  Video,
} from 'lucide-react';
import type { EngineSnapshot, ThemeMode } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenProjects: () => void;
  onOpenCanvasSize: () => void;
  onOpenShortcuts: () => void;
  onOpenHelp: () => void;
  onRequestClearAll: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  engine,
  snap,
  theme,
  onToggleTheme,
  onOpenProjects,
  onOpenCanvasSize,
  onOpenShortcuts,
  onOpenHelp,
  onRequestClearAll,
}) => {
  const [nameDraft, setNameDraft] = useState(snap.projectName);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportPos, setExportPos] = useState<{ top: number; left: number }>({ top: 48, left: 8 });
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('Untitled');

  const exportRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const vidInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameDraft(snap.projectName);
  }, [snap.projectName]);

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
    if (!newOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [newOpen]);

  const statusColor =
    snap.saveStatus === 'saved'
      ? 'bg-emerald-500'
      : snap.saveStatus === 'saving'
        ? 'bg-amber-400 animate-pulse'
        : 'bg-rose-500';
  const statusTitle =
    snap.saveStatus === 'saved'
      ? 'Saved to browser'
      : snap.saveStatus === 'saving'
        ? 'Saving…'
        : 'Unsaved changes';

  const btnCls =
    'inline-flex items-center gap-1.5 h-8 px-2 lg:px-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#22252d] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#2a2e38] active:scale-[0.98] transition cursor-pointer disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0';

  return (
    <header className="h-11 sm:h-12 px-2 sm:px-3 flex items-center gap-1.5 bg-white dark:bg-[#1c1e24] border-b border-slate-200 dark:border-slate-800 shrink-0 select-none">
      {/* Scrollable Workspace Controls */}
      <div className="flex-1 min-w-0 flex items-center gap-1 sm:gap-1.5 overflow-x-auto overflow-y-hidden studio-scroll">
        {/* Brand */}
        <div className="flex items-center gap-2 pr-0.5 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-[#e8472f] flex items-center justify-center text-white font-extrabold text-sm shadow-sm">
            T
          </div>
          <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white hidden sm:inline whitespace-nowrap">
            Tween Studio
          </span>
        </div>

        {/* Project Name + Save Indicator */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 rounded-lg px-2 h-8 shrink-0">
          <span className={`w-2 h-2 rounded-full ${statusColor}`} title={statusTitle} />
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
            className="w-20 sm:w-36 bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none"
          />
        </div>

        <button type="button" onClick={onOpenProjects} className={btnCls} title="Project library">
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Projects</span>
        </button>

        {/* New Project popover */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setNewName('Untitled');
              setNewOpen((v) => !v);
            }}
            className={btnCls}
            title="New project"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">New</span>
          </button>
          {newOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setNewOpen(false)}>
              <div
                className="w-full max-w-xs rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 p-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">New Project</h3>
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-sm text-slate-900 dark:text-white outline-none mb-3"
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
                    className="inline-flex items-center h-8 px-3 rounded-lg text-xs font-semibold bg-[#e8472f] hover:bg-[#d13b24] text-white cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 shrink-0" />

        {/* Undo / Redo */}
        <button
          type="button"
          disabled={!snap.canUndo}
          onClick={() => engine.undo()}
          className={btnCls}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={!snap.canRedo}
          onClick={() => engine.redo()}
          className={btnCls}
          title="Redo (Ctrl+Y)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 shrink-0" />

        {/* Import Image / Sequence & Video */}
        <button type="button" onClick={() => imgInputRef.current?.click()} className={btnCls} title="Import image or sequence">
          <ImagePlus className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Image</span>
        </button>
        <button type="button" onClick={() => vidInputRef.current?.click()} className={btnCls} title="Import video frames">
          <Video className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Video</span>
        </button>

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
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              engine.importProjectJson(file).catch((err: Error) => engine.toast(err.message));
            }
            e.target.value = '';
          }}
        />

        {/* Canvas Dimensions Button */}
        <button type="button" onClick={onOpenCanvasSize} className={btnCls} title="Canvas size & paper background">
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="font-mono-num text-[11px]">{snap.width}×{snap.height}</span>
        </button>

        <div className="flex-1 min-w-[4px]" />

        <button type="button" onClick={onToggleTheme} className={btnCls} title="Switch dark / light theme">
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
        <button type="button" onClick={onOpenShortcuts} className={btnCls} title="Keyboard shortcuts (?)">
          <Keyboard className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={onOpenHelp} className={btnCls} title="Studio guide">
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRequestClearAll}
          className={`${btnCls} text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30`}
          title="Clear all saved projects in browser"
          aria-label="Clear all saved projects"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Clear</span>
        </button>
      </div>

      {/* Pinned Primary Actions (Always visible on mobile & desktop without scrolling) */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 pl-1.5 border-l border-slate-200 dark:border-slate-800">
        <PWAInstallButton />

        {/* Export dropdown */}
        <div ref={exportRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!exportOpen && exportRef.current) {
                const r = exportRef.current.getBoundingClientRect();
                const menuW = 224;
                setExportPos({
                  top: r.bottom + 6,
                  left: Math.min(window.innerWidth - menuW - 8, Math.max(8, r.right - menuW)),
                });
              }
              setExportOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg text-xs font-semibold bg-[#e8472f] hover:bg-[#d13b24] text-white shadow-sm cursor-pointer transition whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Export</span>
          </button>
          {exportOpen && (
            <div
              ref={exportMenuRef}
              style={{ top: exportPos.top, left: exportPos.left }}
              className="fixed z-50 w-56 rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 flex flex-col gap-0.5"
            >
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
                  void engine.exportProjectJson();
                }}
                className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
              >
                Save Project File (.json)
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  jsonInputRef.current?.click();
                }}
                className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a2e38] cursor-pointer"
              >
                Open Project File (.json)
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
