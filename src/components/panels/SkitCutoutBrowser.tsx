import React, { useMemo, useState } from 'react';
import { FlipHorizontal2, Plus, Search, Sparkles } from 'lucide-react';
import type { EngineSnapshot } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import {
  SKIT_CUTOUT_PACKS,
  TOTAL_CUTOUT_COUNT,
  type CutoutKind,
  type SkitCutoutItem,
} from '../../engine/skitCutoutLibrary';

interface SkitCutoutBrowserProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
}

const SECTION_TITLES: Record<CutoutKind, string> = {
  pose: 'Full-Body Poses',
  head: 'Expression Heads',
  hand: 'Gesture Hands',
  prop: 'Skit Props',
  mouth: 'Lip-Sync Mouths',
  fx: 'Comic Reaction FX',
};

const SECTION_ORDER: CutoutKind[] = ['pose', 'head', 'hand', 'prop', 'mouth', 'fx'];

export const SkitCutoutBrowser: React.FC<SkitCutoutBrowserProps> = ({ engine, snap }) => {
  const [packId, setPackId] = useState<string>(SKIT_CUTOUT_PACKS[0].id);
  const [query, setQuery] = useState('');
  const [flipX, setFlipX] = useState(false);

  const activePack = useMemo(
    () => SKIT_CUTOUT_PACKS.find((p) => p.id === packId) || SKIT_CUTOUT_PACKS[0],
    [packId],
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const matches: { packName: string; item: SkitCutoutItem }[] = [];
    for (const pack of SKIT_CUTOUT_PACKS) {
      for (const item of pack.items) {
        if (
          item.label.toLowerCase().includes(q) ||
          pack.name.toLowerCase().includes(q) ||
          pack.role.toLowerCase().includes(q) ||
          item.kind.toLowerCase().includes(q)
        ) {
          matches.push({ packName: pack.name, item });
        }
      }
    }
    return matches;
  }, [query]);

  const handleDrop = (packName: string, item: SkitCutoutItem) => {
    const shortOwner = packName.split(' ')[0];
    void engine.insertCutoutSprite(item.src, `${shortOwner} · ${item.label}`, {
      targetHeightRatio: item.defaultHeightRatio,
      flipX,
    });
  };

  const renderCard = (packName: string, item: SkitCutoutItem) => (
    <button
      key={item.id}
      type="button"
      onClick={() => handleDrop(packName, item)}
      title={`Drop "${item.label}" onto Frame ${snap.frameIndex + 1} (Transparent PNG)`}
      className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] transition overflow-hidden flex flex-col cursor-pointer"
    >
      <div
        className={`relative w-full ${
          item.kind === 'pose' ? 'h-32' : 'h-24'
        } canvas-checker flex items-center justify-center p-1.5 overflow-hidden border-b border-slate-200/80 dark:border-slate-800`}
      >
        <img
          src={item.src}
          alt={item.label}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={`max-h-full max-w-full object-contain transition-transform duration-150 group-hover:scale-105 ${
            flipX ? '-scale-x-100' : ''
          }`}
        />
        <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#e8472f] text-white text-[10px] font-semibold shadow-sm">
          <Plus className="w-3 h-3" />
          <span>F{snap.frameIndex + 1}</span>
        </span>
      </div>
      <div className="px-2 py-1.5 min-w-0">
        <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
          {item.label}
        </div>
        {searchResults && (
          <div className="text-[10px] text-slate-500 truncate">{packName}</div>
        )}
      </div>
    </button>
  );

  return (
    <div className="space-y-3 text-xs">
      <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#141519]/80 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
            <Sparkles className="w-3.5 h-3.5 text-[#e8472f]" />
            <span>Skit Cast &amp; Cutout Packs ({TOTAL_CUTOUT_COUNT})</span>
          </div>
          <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
            Transparent PNG · No Background
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search poses, shocked, phone, coffee, mouths…"
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] text-xs outline-none focus:border-[#e8472f]"
            />
          </div>
          <button
            type="button"
            onClick={() => setFlipX((v) => !v)}
            title="Flip horizontally before dropping onto canvas"
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-[11px] font-semibold shrink-0 cursor-pointer transition ${
              flipX
                ? 'bg-[#e8472f] border-[#e8472f] text-white'
                : 'bg-white dark:bg-[#1c1e24] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#e8472f]'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            <span>{flipX ? 'Flipped' : 'Flip'}</span>
          </button>
        </div>

        {!searchResults && (
          <div className="flex flex-wrap gap-1">
            {SKIT_CUTOUT_PACKS.map((p) => {
              const active = p.id === activePack.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPackId(p.id)}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                    active
                      ? 'bg-[#e8472f] border-[#e8472f] text-white shadow-sm'
                      : 'bg-white dark:bg-[#1c1e24] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#e8472f]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full border border-white/40 shrink-0"
                    style={{ backgroundColor: p.accent }}
                  />
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {searchResults ? (
        searchResults.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500">
            No cutouts match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {searchResults.map(({ packName, item }) => renderCard(packName, item))}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-0.5 text-[11px] text-slate-500">
            <span>
              <strong className="text-slate-800 dark:text-slate-100">{activePack.name}</strong> · {activePack.role}
            </span>
            <span>Click any cutout to drop on Frame {snap.frameIndex + 1}</span>
          </div>

          {SECTION_ORDER.map((kind) => {
            const list = activePack.items.filter((it) => it.kind === kind);
            if (!list.length) return null;
            return (
              <div key={kind} className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-0.5">
                  {SECTION_TITLES[kind]} ({list.length})
                </div>
                <div className={`grid gap-2 ${kind === 'pose' ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
                  {list.map((item) => renderCard(activePack.name, item))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
