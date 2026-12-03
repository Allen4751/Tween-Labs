import React, { useEffect, useState } from 'react';
import { AudioWaveform, Bookmark, Plus, Trash2, User, Volume2 } from 'lucide-react';
import type { EngineSnapshot, SavedAsset } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { deleteSavedAsset, listSavedAssets } from '../../engine/bubbleAndAssets';
import { SFX_CATALOG, type SfxPreset, previewSfxPreset } from '../../engine/sfxLibrary';
import { DrawerFrame } from './DrawerFrame';

interface DrawerProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

export const AssetsDrawer: React.FC<DrawerProps & { onOpenCharacterStudio?: () => void }> = ({
  engine,
  snap,
  onClose,
  onOpenCharacterStudio,
}) => {
  const [items, setItems] = useState<SavedAsset[]>([]);
  const [filter, setFilter] = useState<'all' | 'character' | 'object'>('all');
  const [query, setQuery] = useState('');

  const refresh = () => {
    void listSavedAssets().then(setItems);
  };

  useEffect(() => {
    refresh();
  }, []);

  const filtered = items.filter((a) => {
    if (filter !== 'all' && a.kind !== filter) return false;
    if (query.trim() && !a.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return true;
  });

  return (
    <DrawerFrame
      title="My Assets & Cast Library"
      subtitle="Reusable characters, props & objects saved across projects"
      onClose={onClose}
      widthClass="sm:w-[440px]"
    >
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'character', 'object'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold capitalize cursor-pointer ${
                filter === k
                  ? 'bg-[#e8472f] text-white border-[#e8472f]'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-slate-600 dark:text-slate-300'
              }`}
            >
              {k === 'all' ? `All (${items.length})` : `${k}s`}
            </button>
          ))}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved…"
            className="flex-1 min-w-[110px] h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] outline-none focus:border-[#e8472f]"
          />
        </div>

        {snap.hasSelection && (
          <button
            type="button"
            onClick={() => void engine.saveSelectionAsAsset().then(refresh)}
            className="w-full h-8 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Save Current Selection ({snap.selection?.objectName || 'Object'})</span>
          </button>
        )}

        {filtered.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500 dark:text-slate-400 space-y-1">
            <div className="font-semibold text-slate-700 dark:text-slate-200">No saved assets yet</div>
            <p className="text-[11px]">
              Select any object on stage and click <strong>Save Asset</strong>, or save your custom cast member from <strong>Character Studio</strong>.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {filtered.map((a) => (
              <div
                key={a.id}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141519] flex flex-col gap-1.5"
              >
                <div className="h-24 rounded-lg bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden p-1">
                  <img src={a.thumbUrl} alt={a.name} className="max-h-full max-w-full object-contain" />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-slate-900 dark:text-white truncate">{a.name}</span>
                  <span className="text-[9px] uppercase font-bold px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                    {a.kind}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {a.kind === 'character' && a.look && onOpenCharacterStudio ? (
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          localStorage.setItem('tw-char', JSON.stringify(a.look));
                          if (a.pose) localStorage.setItem('tw-char-pose', JSON.stringify(a.pose));
                        } catch {
                          // ignore
                        }
                        onOpenCharacterStudio();
                      }}
                      className="flex-1 h-7 px-2 rounded-md bg-[#e8472f] hover:bg-[#d13b24] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <User className="w-3 h-3" />
                      <span>Load Rig</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void engine.insertSavedAsset(a)}
                      className="flex-1 h-7 px-2 rounded-md bg-[#e8472f] hover:bg-[#d13b24] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Insert</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteSavedAsset(a.id).then(refresh)}
                    title="Delete asset"
                    className="h-7 w-7 rounded-md border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DrawerFrame>
  );
};

export const SfxDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const [cat, setCat] = useState<'All' | SfxPreset['category']>('All');

  const categories: ('All' | SfxPreset['category'])[] = ['All', 'Motion', 'Comedy', 'UI / Pop', 'Impacts'];
  const visible = cat === 'All' ? SFX_CATALOG : SFX_CATALOG.filter((s) => s.category === cat);

  return (
    <DrawerFrame
      title="Built-In Cartoon SFX Library"
      subtitle={`Instant synthesized sound effects placed at Frame ${snap.frameIndex + 1}`}
      onClose={onClose}
      widthClass="sm:w-[420px]"
    >
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap gap-1">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                cat === c
                  ? 'bg-[#e8472f] text-white border-[#e8472f]'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-slate-600 dark:text-slate-300'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          {visible.map((sfx) => (
            <div
              key={sfx.id}
              className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#141519]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <AudioWaveform className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">{sfx.name}</div>
                  <div className="text-[10px] text-slate-500">
                    {sfx.category} · {sfx.durationSec.toFixed(2)}s
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void previewSfxPreset(sfx.id)}
                  title="Preview SFX"
                  className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] hover:bg-slate-100 dark:hover:bg-[#2a2e38] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => void engine.addSfxAtCurrentFrame(sfx.id)}
                  className="h-7 px-2.5 rounded-md bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add F{snap.frameIndex + 1}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DrawerFrame>
  );
};
