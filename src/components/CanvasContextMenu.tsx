import React, { useEffect, useRef } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Bookmark,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Crosshair,
  FlipHorizontal,
  FlipHorizontal2,
  FlipVertical2,
  Grid3x3,
  Group,
  Layers,
  Lock,
  LockOpen,
  Maximize,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  Sun,
  Trash2,
  Undo2,
  Ungroup,
} from 'lucide-react';
import type { EngineSnapshot } from '../types/studio';
import type { StudioEngine } from '../engine/studioEngine';
import { DEFAULT_SHADOW_SPEC } from '../engine/shadowUtils';
import { ViewportPopover } from './ViewportPopover';

export type CanvasContextTarget =
  | { kind: 'object'; objectId: string; name: string; x: number; y: number }
  | { kind: 'locked'; objectId: string; name: string; x: number; y: number }
  | { kind: 'canvas'; x: number; y: number };

interface CanvasContextMenuProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  target: CanvasContextTarget;
  onClose: () => void;
}

export const CanvasContextMenu: React.FC<CanvasContextMenuProps> = ({
  engine,
  snap,
  target,
  onClose,
}) => {
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (popRef.current?.contains(e.target as Node)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onScrollOrResize = () => onClose();
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [onClose]);

  const itemCls =
    'w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-[#e8472f] hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors';
  const miniBtn =
    'h-7 flex-1 inline-flex items-center justify-center rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-[#e8472f] hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer transition-colors';
  const sep = <div className="my-1 border-t border-slate-200 dark:border-white/10" />;

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  const anchorRect = { left: target.x, right: target.x + 1, top: target.y, bottom: target.y + 1 };
  const sel = snap.selection;

  return (
    <ViewportPopover
      anchorRect={anchorRect}
      innerRef={popRef}
      placement="bottom"
      align="start"
      gap={2}
      pad={8}
      widthPx={236}
      className="rounded-xl bg-white/98 dark:bg-[#1c1e24]/98 backdrop-blur-md border border-slate-200 dark:border-white/15 shadow-2xl p-1.5 select-none"
    >
      {/* Case 1: Right-clicked a locked object */}
      {target.kind === 'locked' && (
        <div className="flex flex-col gap-0.5">
          <div className="px-2.5 py-1 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
            <Lock className="w-3 h-3 shrink-0" />
            <span className="truncate">{target.name || 'Locked Object'}</span>
          </div>
          {sep}
          <button
            type="button"
            onClick={() => run(() => engine.toggleObjectLocked(target.objectId))}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <LockOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Unlock Object</span>
            </span>
          </button>
          {snap.lockedObjectCount > 1 && (
            <button
              type="button"
              onClick={() => run(() => engine.unlockAllObjectsOnLayer())}
              className={itemCls}
            >
              <span className="inline-flex items-center gap-2">
                <LockOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Unlock All on Layer ({snap.lockedObjectCount})</span>
              </span>
            </button>
          )}
          {sep}
          <button
            type="button"
            disabled={!snap.hasClipboard}
            onClick={() => run(() => engine.pasteSelection())}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
              <span>Paste</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">Ctrl+V</span>
          </button>
        </div>
      )}

      {/* Case 2: Right-clicked an unlocked object */}
      {target.kind === 'object' && (
        <div className="flex flex-col gap-0.5">
          <div className="px-2.5 py-1 flex items-center justify-between gap-2 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span className="truncate">{sel?.objectName || target.name || 'Object'}</span>
            {sel?.shadow?.enabled && <Sun className="w-3 h-3 text-[#e8472f] shrink-0" />}
          </div>

          <button
            type="button"
            onClick={() => run(() => engine.setSelectionLocked(!sel?.locked))}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              {sel?.locked ? <LockOpen className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
              <span>{sel?.locked ? 'Unlock Object' : 'Lock Object'}</span>
            </span>
          </button>
          {snap.lockedObjectCount > 0 && (
            <button
              type="button"
              onClick={() => run(() => engine.unlockAllObjectsOnLayer())}
              className={itemCls}
            >
              <span className="inline-flex items-center gap-2">
                <LockOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Unlock All ({snap.lockedObjectCount})</span>
              </span>
            </button>
          )}

          {sep}

          {/* Clipboard */}
          <button type="button" onClick={() => run(() => engine.cutSelection())} className={itemCls}>
            <span className="inline-flex items-center gap-2">
              <Scissors className="w-3.5 h-3.5 shrink-0" />
              <span>Cut</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">Ctrl+X</span>
          </button>
          <button type="button" onClick={() => run(() => engine.copySelection())} className={itemCls}>
            <span className="inline-flex items-center gap-2">
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span>Copy</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">Ctrl+C</span>
          </button>
          <button type="button" onClick={() => run(() => engine.duplicateSelection())} className={itemCls}>
            <span className="inline-flex items-center gap-2">
              <CopyPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Duplicate</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">Ctrl+D</span>
          </button>
          <button
            type="button"
            disabled={!snap.hasClipboard}
            onClick={() => run(() => engine.pasteSelection())}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
              <span>Paste</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">Ctrl+V</span>
          </button>

          {sep}

          {/* Layering Order Quick Row */}
          <div className="px-1 py-0.5 flex items-center gap-1" role="group" aria-label="Arrange order">
            <button type="button" onClick={() => run(() => engine.reorderSelection('front'))} title="Bring to Front" className={miniBtn}>
              <ArrowUpToLine className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => run(() => engine.reorderSelection('forward'))} title="Bring Forward" className={miniBtn}>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => run(() => engine.reorderSelection('backward'))} title="Send Backward" className={miniBtn}>
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => run(() => engine.reorderSelection('back'))} title="Send to Back" className={miniBtn}>
              <ArrowDownToLine className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Transform Quick Row */}
          <div className="px-1 py-0.5 flex items-center gap-1" role="group" aria-label="Transform">
            <button type="button" onClick={() => run(() => engine.flipSelection('h'))} title="Flip Horizontal" className={miniBtn}>
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => run(() => engine.flipSelection('v'))} title="Flip Vertical" className={miniBtn}>
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => run(() => engine.rotateSelectionBy(-90))} title="Rotate −90°" className={miniBtn}>
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => run(() => engine.rotateSelectionBy(90))} title="Rotate +90°" className={miniBtn}>
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => run(() => engine.alignSelection('centerX'))} title="Center Horizontally" className={miniBtn}>
              <AlignCenterHorizontal className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => run(() => engine.alignSelection('centerY'))} title="Center Vertically" className={miniBtn}>
              <AlignCenterVertical className="w-3.5 h-3.5" />
            </button>
          </div>

          {(sel?.isTempGroup || sel?.isGroup) && (
            <>
              {sep}
              {sel.isTempGroup && (
                <button type="button" onClick={() => run(() => engine.groupSelection())} className={itemCls}>
                  <span className="inline-flex items-center gap-2">
                    <Group className="w-3.5 h-3.5 shrink-0" />
                    <span>Group Objects</span>
                  </span>
                </button>
              )}
              {sel.isGroup && (
                <button type="button" onClick={() => run(() => engine.ungroupSelection())} className={itemCls}>
                  <span className="inline-flex items-center gap-2">
                    <Ungroup className="w-3.5 h-3.5 shrink-0" />
                    <span>Ungroup</span>
                  </span>
                </button>
              )}
            </>
          )}

          {sep}

          {/* Shadow Actions */}
          <button
            type="button"
            onClick={() =>
              run(() =>
                sel?.shadow?.enabled
                  ? engine.clearSelectionShadow()
                  : engine.setSelectionShadow({ ...DEFAULT_SHADOW_SPEC, enabled: true }, true),
              )
            }
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <Sun className="w-3.5 h-3.5 shrink-0" />
              <span>{sel?.shadow?.enabled ? 'Remove Shadow' : 'Add Drop Shadow'}</span>
            </span>
          </button>
          {sel?.shadow?.enabled && (
            <button type="button" onClick={() => run(() => engine.copySelectionShadow())} className={itemCls}>
              <span className="inline-flex items-center gap-2">
                <ClipboardCopy className="w-3.5 h-3.5 shrink-0" />
                <span>Copy Shadow</span>
              </span>
            </button>
          )}
          {snap.hasShadowClipboard && (
            <button type="button" onClick={() => run(() => engine.pasteSelectionShadow())} className={itemCls}>
              <span className="inline-flex items-center gap-2">
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>Paste Shadow</span>
              </span>
            </button>
          )}

          <button type="button" onClick={() => run(() => void engine.saveSelectionAsAsset())} className={itemCls}>
            <span className="inline-flex items-center gap-2">
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span>Save to My Assets</span>
            </span>
          </button>

          {sep}

          <button
            type="button"
            onClick={() => run(() => engine.deleteSelection())}
            className="w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete</span>
            </span>
            <span className="text-[10px] font-mono opacity-65">Del</span>
          </button>
        </div>
      )}

      {/* Case 3: Right-clicked empty canvas */}
      {target.kind === 'canvas' && (
        <div className="flex flex-col gap-0.5">
          <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Canvas · Frame {snap.frameIndex + 1}
          </div>
          <button
            type="button"
            disabled={!snap.hasClipboard}
            onClick={() => run(() => engine.pasteSelection())}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
              <span>Paste</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">Ctrl+V</span>
          </button>
          <button
            type="button"
            disabled={!snap.canUndo}
            onClick={() => run(() => engine.undo())}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span>Undo</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">Ctrl+Z</span>
          </button>
          <button
            type="button"
            disabled={!snap.canRedo}
            onClick={() => run(() => engine.redo())}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <Redo2 className="w-3.5 h-3.5 shrink-0" />
              <span>Redo</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">Ctrl+Y</span>
          </button>

          {sep}

          <button type="button" onClick={() => run(() => engine.addBlankFrame())} className={itemCls}>
            <span className="inline-flex items-center gap-2">
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Add Blank Frame</span>
            </span>
          </button>
          <button type="button" onClick={() => run(() => engine.dupFrame())} className={itemCls}>
            <span className="inline-flex items-center gap-2">
              <CopyPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Duplicate Frame</span>
            </span>
          </button>

          {sep}

          <button type="button" onClick={() => run(() => engine.fitZoom(true))} className={itemCls}>
            <span className="inline-flex items-center gap-2">
              <Maximize className="w-3.5 h-3.5 shrink-0" />
              <span>Fit Canvas</span>
            </span>
            <span className="text-[10px] font-mono opacity-60">0</span>
          </button>
          <div className="px-1 py-0.5 flex items-center gap-1" role="group" aria-label="Canvas guides">
            <button
              type="button"
              onClick={() => run(() => engine.cycleGridMode())}
              title="Cycle Grid"
              className={`${miniBtn} ${snap.gridMode !== 'off' ? 'bg-[#e8472f]/15 text-[#e8472f]' : ''}`}
            >
              <Grid3x3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => run(() => engine.toggleSafeGuides())}
              title="Safe Guides"
              className={`${miniBtn} ${snap.safeGuides ? 'bg-[#e8472f]/15 text-[#e8472f]' : ''}`}
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => run(() => engine.setOnion(!snap.onion))}
              title="Onion Skin"
              className={`${miniBtn} ${snap.onion ? 'bg-[#e8472f]/15 text-[#e8472f]' : ''}`}
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => run(() => engine.toggleRuler())}
              title="Straightedge Ruler"
              className={`${miniBtn} ${snap.rulerOn ? 'bg-[#e8472f]/15 text-[#e8472f]' : ''}`}
            >
              <Ruler className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => run(() => engine.toggleSymmetry())}
              title="Mirror / Symmetry"
              className={`${miniBtn} ${snap.symmetryOn ? 'bg-[#e8472f]/15 text-[#e8472f]' : ''}`}
            >
              <FlipHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          {snap.lockedObjectCount > 0 && (
            <>
              {sep}
              <button
                type="button"
                onClick={() => run(() => engine.unlockAllObjectsOnLayer())}
                className={itemCls}
              >
                <span className="inline-flex items-center gap-2">
                  <LockOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>Unlock All Objects ({snap.lockedObjectCount})</span>
                </span>
              </button>
            </>
          )}

          {sep}

          <button
            type="button"
            onClick={() => run(() => engine.clearActiveLayer())}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Clear Active Layer</span>
          </button>
        </div>
      )}
    </ViewportPopover>
  );
};
