import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Dices, PersonStanding, Play, RotateCcw, Save, Sparkles } from 'lucide-react';
import type { CharacterLook, CharacterPose, EngineSnapshot } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import {
  CHAR_ACCESSORIES,
  CHAR_EYES,
  CHAR_HAIRSTYLES,
  CHAR_MOUTHS,
  CHAR_OUTFITS,
  CHAR_POSES,
  CHAR_PRESETS,
  CHAR_PROPS,
  CHAR_SKIN_TONES,
  POSE0,
  drawChar,
  normalizeCharacterLook,
  renderChar,
} from '../../engine/character';
import { DrawerFrame } from './DrawerFrame';
import { TouchSafeSlider } from './TouchSafeSlider';

interface Props {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

type Tab = 'look' | 'pose' | 'animate';

const RANDOM_LOOKS: Partial<CharacterLook>[] = [
  { skin: '#e8b48c', hair: '#3b2a20', shirt: '#2563eb', pants: '#2e3a4e', shoes: '#f8fafc', accent: '#f59e0b', outfit: 'tee', hairstyle: 'sweep' },
  { skin: '#7c4a2d', hair: '#17141c', shirt: '#f59e0b', pants: '#26324a', shoes: '#ffffff', accent: '#0f766e', outfit: 'hoodie', hairstyle: 'bun' },
  { skin: '#f2c9a4', hair: '#b45309', shirt: '#0f766e', pants: '#334155', shoes: '#f8fafc', accent: '#facc15', outfit: 'sweater', hairstyle: 'curly' },
  { skin: '#c98a5e', hair: '#211a24', shirt: '#db2777', pants: '#312e81', shoes: '#ffffff', accent: '#fde68a', outfit: 'jacket', hairstyle: 'long' },
  { skin: '#5f3a26', hair: '#120f16', shirt: '#f8fafc', pants: '#7c2d12', shoes: '#dc2626', accent: '#2563eb', outfit: 'tee', hairstyle: 'crop', accessory: 'cap' },
  { skin: '#a96b42', hair: '#241a14', shirt: '#334155', pants: '#111827', shoes: '#e2e8f0', accent: '#38bdf8', outfit: 'hoodie', hairstyle: 'buzz', facialHair: 'beard' },
];

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const PresetThumb: React.FC<{ look: Partial<CharacterLook>; name: string; active: boolean; onClick: () => void }> = ({
  look,
  name,
  active,
  onClick,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return;
    g.clearRect(0, 0, cv.width, cv.height);
    const grad = g.createLinearGradient(0, 0, 0, cv.height);
    grad.addColorStop(0, '#e0f2fe');
    grad.addColorStop(1, '#fef3c7');
    g.fillStyle = grad;
    g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(15,23,42,0.16)';
    g.beginPath();
    g.ellipse(cv.width / 2, cv.height - 9, 22, 4, 0, 0, Math.PI * 2);
    g.fill();
    drawChar(g, normalizeCharacterLook(look), { ...POSE0, view: 'front', t: 0, aA: [9, 7], aB: [9, 7], lA: [5, 1], lB: [5, 1] }, cv.width / 2, cv.height - 10, 0.235);
  }, [look]);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border overflow-hidden text-left cursor-pointer transition ${
        active ? 'border-[#e8472f] ring-2 ring-[#e8472f]/25' : 'border-slate-200 dark:border-slate-700 hover:border-[#e8472f]/60'
      } bg-white dark:bg-[#22252d]`}
    >
      <canvas ref={ref} width={84} height={104} className="w-full h-[76px] object-cover block" />
      <span className="block px-2 py-1 text-[11px] font-semibold truncate">{name}</span>
    </button>
  );
};

export const CharacterStudioDrawer: React.FC<Props> = ({ engine, snap, onClose }) => {
  const [tab, setTab] = useState<Tab>('look');
  const [name, setName] = useState(() => loadStored('tw-character-name', 'Alex'));
  const [look, setLook] = useState<CharacterLook>(() => normalizeCharacterLook(loadStored('tw-character-look', CHAR_PRESETS[0].look)));
  const [pose, setPose] = useState<CharacterPose>(() => ({ ...POSE0, ...loadStored('tw-character-pose', {}) }));
  const [scale, setScale] = useState(0.92);
  const [x, setX] = useState(() => Math.round(snap.width / 2));
  const [y, setY] = useState(() => Math.round(snap.height * 0.88));
  const [poseA, setPoseA] = useState<{ po: CharacterPose; x: number; y: number; s: number } | null>(null);
  const [poseB, setPoseB] = useState<{ po: CharacterPose; x: number; y: number; s: number } | null>(null);
  const [frames, setFrames] = useState(16);
  const [ease, setEase] = useState('inout');
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem('tw-character-name', JSON.stringify(name));
      localStorage.setItem('tw-character-look', JSON.stringify(look));
      localStorage.setItem('tw-character-pose', JSON.stringify(pose));
    } catch {
      // storage is best-effort
    }
  }, [name, look, pose]);

  useEffect(() => {
    const cv = previewRef.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return;
    const grad = g.createLinearGradient(0, 0, 0, cv.height);
    grad.addColorStop(0, '#bae6fd');
    grad.addColorStop(0.72, '#e0f2fe');
    grad.addColorStop(1, '#fef3c7');
    g.fillStyle = grad;
    g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (const [cx, cy, rx] of [[58, 48, 34], [292, 38, 42], [238, 76, 26]] as const) {
      g.beginPath();
      g.ellipse(cx, cy, rx, rx * 0.34, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(15,23,42,0.18)';
    g.beginPath();
    g.ellipse(cv.width / 2, cv.height - 24, 72, 11, 0, 0, Math.PI * 2);
    g.fill();
    drawChar(g, look, pose, cv.width / 2, cv.height - 24, 0.86);
  }, [look, pose]);

  useEffect(() => {
    if (snap.rigOverlayKind === 'char') engine.syncCanvasRigChar(look, pose, x, y, scale);
  }, [engine, look, pose, x, y, scale, snap.rigOverlayKind]);

  const patchLook = (patch: Partial<CharacterLook>) => setLook((prev) => normalizeCharacterLook({ ...prev, ...patch }));
  const patchPose = (patch: Partial<CharacterPose>) => setPose((prev) => ({ ...prev, ...patch }));

  const activePreset = useMemo(
    () => CHAR_PRESETS.findIndex((p) => JSON.stringify(normalizeCharacterLook(p.look)) === JSON.stringify(look)),
    [look],
  );

  const place = () => {
    const prop = pose.prop && pose.prop !== 'none' && pose.prop !== 'book' && pose.prop !== 'bookopen'
      ? { k: pose.prop, on: pose.prop === 'radioon', pg: pose.pg }
      : null;
    engine.charPlace(look, pose, x, y, scale, prop);
  };

  const saveAsset = async () => {
    const rendered = renderChar(look, pose, 1.15);
    await engine.saveCharacterAsAsset(name.trim() || 'Character', look, pose, rendered.bmp.toDataURL('image/png'));
  };

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const chip = (active: boolean) =>
    `px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
      active
        ? 'bg-[#e8472f] border-[#e8472f] text-white'
        : 'bg-white dark:bg-[#22252d] border-slate-200 dark:border-slate-700 hover:border-[#e8472f]/60'
    }`;

  const colorRow = (label: string, key: 'hair' | 'shirt' | 'pants' | 'shoes' | 'accent' | 'eyeColor' | 'frame') => (
    <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] px-2 py-1.5">
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-1.5">
        <span className="font-mono text-[10px] uppercase text-slate-500">{String(look[key] || '')}</span>
        <input
          type="color"
          aria-label={label}
          value={String(look[key] || '#000000')}
          onChange={(e) => patchLook({ [key]: e.target.value } as Partial<CharacterLook>)}
          className="w-7 h-7 rounded cursor-pointer bg-transparent border border-slate-200 dark:border-slate-700"
        />
      </span>
    </label>
  );

  const slider = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (v: number) => void,
    format?: (v: number) => string,
  ) => (
    <div className="space-y-0.5">
      <div className="flex justify-between text-[11px]">
        <span className="text-slate-600 dark:text-slate-300">{label}</span>
        <span className="font-mono">{format ? format(value) : value.toFixed(step < 1 ? 2 : 0)}</span>
      </div>
      <TouchSafeSlider value={value} min={min} max={max} step={step} ariaLabel={label} onChange={onChange} />
    </div>
  );

  const sticky = (
    <div className="space-y-2">
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
        <canvas ref={previewRef} width={360} height={300} className="w-full h-[218px] block object-cover" aria-label={`Preview of ${name}`} />
        <div className="absolute left-2 top-2 rounded-lg bg-black/55 text-white px-2 py-1 text-[11px] font-semibold backdrop-blur">
          {name || 'Character'} · {pose.view === 'front' ? 'Front' : pose.dir < 0 ? 'Facing left' : 'Facing right'}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Character Studio sections">
        {([
          ['look', 'Look'],
          ['pose', 'Pose'],
          ['animate', 'Animate'],
        ] as [Tab, string][]).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={chip(tab === id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" onClick={place} className="h-9 rounded-xl bg-[#e8472f] hover:bg-[#d13b24] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
          <PersonStanding className="w-4 h-4" /> Place on frame
        </button>
        <button
          type="button"
          onClick={() => engine.startCanvasRigChar(look, pose, x, y, scale, (nextPose, nextX, nextY) => {
            setPose(nextPose);
            setX(nextX);
            setY(nextY);
          })}
          className={`h-9 rounded-xl border font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            snap.rigOverlayKind === 'char'
              ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
              : 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300'
          }`}
        >
          <Crosshair className="w-4 h-4" /> Pose on canvas
        </button>
      </div>
    </div>
  );

  return (
    <DrawerFrame
      title="Character Studio"
      subtitle="Build, pose and animate a cast member"
      onClose={onClose}
      widthClass="sm:w-[460px]"
      mobileSheet
      stickyTop={sticky}
    >
      {tab === 'look' && (
        <div className="space-y-3">
          <div className="flex gap-1.5">
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 40))}
              aria-label="Character name"
              placeholder="Character name"
              className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-semibold"
            />
            <button
              type="button"
              title="Randomize look"
              aria-label="Randomize look"
              onClick={() => patchLook(RANDOM_LOOKS[Math.floor(Math.random() * RANDOM_LOOKS.length)])}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] inline-flex items-center justify-center cursor-pointer"
            >
              <Dices className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Reset look"
              aria-label="Reset look"
              onClick={() => { setLook(normalizeCharacterLook(CHAR_PRESETS[0].look)); setName('Alex'); }}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div>
            <h4 className="font-bold mb-1.5">Cast presets</h4>
            <div className="grid grid-cols-4 gap-1.5">
              {CHAR_PRESETS.map((preset, i) => (
                <PresetThumb
                  key={preset.name}
                  name={preset.name}
                  look={preset.look}
                  active={activePreset === i}
                  onClick={() => { setLook(normalizeCharacterLook(preset.look)); setName(preset.name); }}
                />
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-bold mb-1.5">Skin tone</h4>
            <div className="flex flex-wrap gap-1.5">
              {CHAR_SKIN_TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  aria-label={`Skin tone ${tone}`}
                  aria-pressed={look.skin === tone}
                  onClick={() => patchLook({ skin: tone })}
                  className={`w-8 h-8 rounded-full border-2 cursor-pointer ${look.skin === tone ? 'border-[#e8472f] ring-2 ring-[#e8472f]/25' : 'border-white shadow'}`}
                  style={{ backgroundColor: tone }}
                />
              ))}
              <input type="color" aria-label="Custom skin tone" value={look.skin} onChange={(e) => patchLook({ skin: e.target.value })} className="w-8 h-8 rounded-full cursor-pointer bg-transparent" />
            </div>
          </div>

          <div>
            <h4 className="font-bold mb-1.5">Hairstyle</h4>
            <div className="flex flex-wrap gap-1.5">
              {CHAR_HAIRSTYLES.map((h) => (
                <button key={h.id} type="button" aria-pressed={look.hairstyle === h.id} onClick={() => patchLook({ hairstyle: h.id })} className={chip(look.hairstyle === h.id)}>{h.label}</button>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-bold mb-1.5">Outfit</h4>
            <div className="flex flex-wrap gap-1.5">
              {CHAR_OUTFITS.map((o) => (
                <button key={o.id} type="button" aria-pressed={look.outfit === o.id} onClick={() => patchLook({ outfit: o.id })} className={chip(look.outfit === o.id)}>{o.label}</button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {colorRow('Hair', 'hair')}
            {colorRow('Top', 'shirt')}
            {colorRow('Pants', 'pants')}
            {colorRow('Shoes', 'shoes')}
            {colorRow('Accent', 'accent')}
            {colorRow('Eyes', 'eyeColor')}
          </div>

          <div>
            <h4 className="font-bold mb-1.5">Accessory</h4>
            <div className="flex flex-wrap gap-1.5">
              {CHAR_ACCESSORIES.map((a) => (
                <button key={a.id} type="button" aria-pressed={look.accessory === a.id} onClick={() => patchLook({ accessory: a.id })} className={chip(look.accessory === a.id)}>{a.label}</button>
              ))}
              <button type="button" aria-pressed={!!look.glasses} onClick={() => patchLook({ glasses: look.glasses ? 0 : 1 })} className={chip(!!look.glasses)}>Glasses</button>
            </div>
            {!!look.glasses && <div className="mt-1.5">{colorRow('Glasses frame', 'frame')}</div>}
          </div>

          <div>
            <h4 className="font-bold mb-1.5">Facial hair</h4>
            <div className="flex flex-wrap gap-1.5">
              {(['none', 'beard', 'mustache', 'goatee'] as const).map((id) => (
                <button key={id} type="button" aria-pressed={look.facialHair === id} onClick={() => patchLook({ facialHair: id })} className={chip(look.facialHair === id)}>
                  {id === 'none' ? 'Clean shaven' : id[0].toUpperCase() + id.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <h4 className="font-bold">Proportions</h4>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {slider('Height', look.h, 0.86, 1.14, 0.01, (v) => patchLook({ h: v }))}
              {slider('Build', look.bw, 0.82, 1.24, 0.01, (v) => patchLook({ bw: v }))}
              {slider('Head size', look.hs, 0.86, 1.12, 0.01, (v) => patchLook({ hs: v }))}
              {slider('Belly', look.belly, 0.76, 1.28, 0.01, (v) => patchLook({ belly: v }))}
              {slider('Arm length', look.al, 0.86, 1.14, 0.01, (v) => patchLook({ al: v }))}
              {slider('Leg length', look.ll, 0.86, 1.14, 0.01, (v) => patchLook({ ll: v }))}
              {slider('Arm thickness', look.at, 0.8, 1.24, 0.01, (v) => patchLook({ at: v }))}
              {slider('Leg thickness', look.lt, 0.8, 1.24, 0.01, (v) => patchLook({ lt: v }))}
              {slider('Chin / jaw', look.chin, 0.76, 1.16, 0.01, (v) => patchLook({ chin: v }))}
              {slider('Nose', look.nose, 0.76, 1.2, 0.01, (v) => patchLook({ nose: v }))}
            </div>
          </div>

          <button type="button" onClick={() => void saveAsset()} className="w-full h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Save className="w-4 h-4" /> Save character to My Assets
          </button>
        </div>
      )}

      {tab === 'pose' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            <button type="button" onClick={() => patchPose({ view: 'side', dir: -1 })} className={chip(pose.view === 'side' && pose.dir < 0)}>◀ Side</button>
            <button type="button" onClick={() => patchPose({ view: 'front' })} className={chip(pose.view === 'front')}>Front</button>
            <button type="button" onClick={() => patchPose({ view: 'side', dir: 1 })} className={chip(pose.view === 'side' && pose.dir > 0)}>Side ▶</button>
          </div>

          <div>
            <h4 className="font-bold mb-1.5">Pose library</h4>
            <div className="grid grid-cols-2 gap-1.5">
              {Object.entries(CHAR_POSES).map(([label, preset]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setPose({ ...POSE0, ...preset, dir: preset.dir ?? pose.dir })}
                  className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-left font-medium hover:border-[#e8472f]/60 cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1">
              <span className="font-bold">Eyes</span>
              <select value={pose.eyes} onChange={(e) => patchPose({ eyes: e.target.value })} className="w-full h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d]">
                {CHAR_EYES.map((eye) => <option key={eye} value={eye}>{eye}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">Mouth</span>
              <select value={pose.mouth} onChange={(e) => patchPose({ mouth: e.target.value })} className="w-full h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d]">
                {CHAR_MOUTHS.map((mouth) => <option key={mouth} value={mouth}>{mouth}</option>)}
              </select>
            </label>
            <label className="space-y-1 col-span-2">
              <span className="font-bold">Prop / emote</span>
              <select value={pose.prop} onChange={(e) => patchPose({ prop: e.target.value })} className="w-full h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d]">
                <option value="none">None</option>
                {Object.entries(CHAR_PROPS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <h4 className="font-bold">Body & face</h4>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {slider('Torso lean', pose.t, -24, 32, 1, (v) => patchPose({ t: v }), (v) => `${v}°`)}
              {slider('Head tilt', pose.hd, -32, 32, 1, (v) => patchPose({ hd: v }), (v) => `${v}°`)}
              {slider('Brows', pose.brow, -1, 1, 0.05, (v) => patchPose({ brow: v }))}
              {slider('Air / jump', pose.air, 0, 90, 1, (v) => patchPose({ air: v }))}
              {slider('Look left–right', pose.lx, -1, 1, 0.05, (v) => patchPose({ lx: v }))}
              {slider('Look up–down', pose.ly, -1, 1, 0.05, (v) => patchPose({ ly: v }))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <h4 className="font-bold">Limbs</h4>
            <p className="text-slate-500 dark:text-slate-400">Tip: “Pose on canvas” lets you drag hands and feet directly with IK.</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {slider('Near arm', pose.aA[0], -90, 165, 1, (v) => patchPose({ aA: [v, pose.aA[1]] }), (v) => `${v}°`)}
              {slider('Near elbow', pose.aA[1], -20, 140, 1, (v) => patchPose({ aA: [pose.aA[0], v] }), (v) => `${v}°`)}
              {slider('Far arm', pose.aB[0], -90, 165, 1, (v) => patchPose({ aB: [v, pose.aB[1]] }), (v) => `${v}°`)}
              {slider('Far elbow', pose.aB[1], -20, 140, 1, (v) => patchPose({ aB: [pose.aB[0], v] }), (v) => `${v}°`)}
              {slider('Near leg', pose.lA[0], -85, 95, 1, (v) => patchPose({ lA: [v, pose.lA[1]] }), (v) => `${v}°`)}
              {slider('Near knee', pose.lA[1], 0, 130, 1, (v) => patchPose({ lA: [pose.lA[0], v] }), (v) => `${v}°`)}
              {slider('Far leg', pose.lB[0], -85, 95, 1, (v) => patchPose({ lB: [v, pose.lB[1]] }), (v) => `${v}°`)}
              {slider('Far knee', pose.lB[1], 0, 130, 1, (v) => patchPose({ lB: [pose.lB[0], v] }), (v) => `${v}°`)}
            </div>
          </div>
        </div>
      )}

      {tab === 'animate' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <h4 className="font-bold">Placement</h4>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {slider('Stage X', x, 0, snap.width, 1, setX)}
              {slider('Ground Y', y, 0, snap.height, 1, setY)}
              {slider('Character scale', scale, 0.35, 1.8, 0.01, setScale)}
              {slider('Frames', frames, 4, 96, 1, setFrames)}
            </div>
            <label className="block space-y-1">
              <span className="font-bold">Tween easing</span>
              <select value={ease} onChange={(e) => setEase(e.target.value)} className="w-full h-9 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d]">
                <option value="inout">Ease in-out</option>
                <option value="linear">Linear</option>
                <option value="in">Ease in</option>
                <option value="out">Ease out</option>
              </select>
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <h4 className="font-bold inline-flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-[#e8472f]" /> Pose-to-pose tween</h4>
            <p className="text-slate-500 dark:text-slate-400">Set key A, change the pose or placement, set key B, then build the in-betweens.</p>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => setPoseA({ po: { ...pose }, x, y, s: scale })} className={chip(!!poseA)}>Set key A {poseA ? '✓' : ''}</button>
              <button type="button" onClick={() => setPoseB({ po: { ...pose }, x, y, s: scale })} className={chip(!!poseB)}>Set key B {poseB ? '✓' : ''}</button>
            </div>
            <button
              type="button"
              disabled={!poseA || !poseB || busy}
              onClick={() => poseA && poseB && void run(() => engine.charTween(look, poseA, poseB, frames, ease))}
              className="w-full h-9 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4" /> Build {frames + 1}-frame tween
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <h4 className="font-bold">Walk / run cycle</h4>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => engine.charWalk(look, pose, Math.round(snap.width * 0.16), Math.round(snap.width * 0.84), y, scale, frames, false))}
                className="h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold cursor-pointer"
              >
                Walk across
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => engine.charWalk(look, pose, Math.round(snap.width * 0.12), Math.round(snap.width * 0.88), y, scale, frames, true))}
                className="h-9 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white font-bold cursor-pointer"
              >
                Run across
              </button>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => engine.charBuildNightScene(look, 1))}
              className="w-full h-9 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
            >
              Build night-room scene with {name || 'character'}
            </button>
          </div>
        </div>
      )}
    </DrawerFrame>
  );
};
