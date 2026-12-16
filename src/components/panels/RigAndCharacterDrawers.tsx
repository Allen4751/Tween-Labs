import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, Crosshair, Trash2 } from 'lucide-react';
import type { CharacterLook, CharacterPose, EngineSnapshot, RigState, SavedPose } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { DrawerFrame } from './DrawerFrame';
import { SkitCutoutBrowser } from './SkitCutoutBrowser';
import { TouchSafeSlider } from './TouchSafeSlider';
import {
  CHAR_DEF,
  CHAR_EYES,
  CHAR_MOUTHS,
  CHAR_POSES,
  CHAR_PRESETS,
  CHAR_PROPS,
  POSE0,
  drawChar,
  propCanvas,
} from '../../engine/character';
import { stick } from '../../engine/templates';

interface DrawerProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

const DEFAULT_RIG: RigState = {
  x: 480,
  gy: 460,
  f: 1,
  lean: 0,
  hd: 0,
  thN: 0.08,
  knN: -0.05,
  thF: -0.08,
  knF: -0.05,
  uaN: 0.15,
  elN: 0.2,
  uaF: -0.15,
  elF: 0.2,
  lift: 0,
  legLen: 58,
  armLen: 42,
  torsoLen: 72,
  headSize: 20,
};

const RIG_PRESETS: Record<string, Partial<RigState>> = {
  Stand: { lean: 0, hd: 0, thN: 0.08, knN: -0.05, thF: -0.08, knF: -0.05, uaN: 0.15, elN: 0.2, uaF: -0.15, elF: 0.2, lift: 0 },
  Walk: { lean: 0.06, thN: 0.45, knN: -0.1, thF: -0.45, knF: -0.7, uaN: -0.45, elN: 0.4, uaF: 0.45, elF: 0.4, lift: 0 },
  Run: { lean: 0.35, thN: 0.85, knN: -0.25, thF: -0.7, knF: -1.1, uaN: -0.85, elN: 1.1, uaF: 0.85, elF: 1.1, lift: 12 },
  Wave: { lean: 0.02, thN: 0.06, knN: 0, thF: -0.06, knF: 0, uaN: 2.35, elN: 0.5, uaF: 0.1, elF: 0.2, lift: 0 },
  Crouch: { lean: 0.4, thN: 0.9, knN: -1.2, thF: 0.8, knF: -1.1, uaN: -0.5, elN: 0.4, uaF: -0.4, elF: 0.4, lift: 0 },
  Jump: { lean: 0.1, hd: -0.2, thN: 0.45, knN: -0.8, thF: -0.2, knF: -0.9, uaN: 2.5, elN: 0.2, uaF: 2.4, elF: 0.2, lift: 90 },
  Sit: { lean: -0.05, thN: 1.55, knN: -1.55, thF: 1.45, knF: -1.45, uaN: 0.45, elN: 0.65, uaF: 0.35, elF: 0.65, lift: 0 },
  Kick: { lean: -0.25, thN: 1.45, knN: 0, thF: -0.1, knF: 0, uaN: -0.6, elN: 0.5, uaF: 0.9, elF: 0.3, lift: 0 },
};

export const StickRigDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const [rig, setRig] = useState<RigState>(() => Object.assign({}, DEFAULT_RIG, { x: Math.round(snap.width / 2), gy: Math.round(snap.height * 0.85) }));
  const [poseA, setPoseA] = useState<RigState | null>(null);
  const [poseB, setPoseB] = useState<RigState | null>(null);
  const [tweenN, setTweenN] = useState(8);
  const prevRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = prevRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, cv.width, cv.height);
    const T = rig.legLen;
    const th: [number, number] = [rig.thN, rig.thF];
    const sh: [number, number] = [rig.thN + rig.knN, rig.thF + rig.knF];
    const d = Math.max(Math.cos(th[0]) * T + Math.cos(sh[0]) * T, Math.cos(th[1]) * T + Math.cos(sh[1]) * T);
    const gy = 215;
    g.strokeStyle = '#e2e8f0';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(20, gy + 2);
    g.lineTo(cv.width - 20, gy + 2);
    g.stroke();
    stick(g, {
      x: cv.width / 2,
      gy,
      f: rig.f,
      lean: rig.lean,
      hd: rig.hd,
      th,
      sh,
      ua: [rig.uaN, rig.uaF],
      fa: [rig.uaN + rig.elN, rig.uaF + rig.elF],
      hy: gy - d - rig.lift * 0.6,
      legLen: rig.legLen * 0.75,
      armLen: rig.armLen * 0.75,
      torsoLen: rig.torsoLen * 0.75,
      headSize: rig.headSize * 0.75,
    });
  }, [rig]);

  useEffect(() => {
    if (snap.rigOverlayKind === 'stick') {
      engine.syncCanvasRigStick(rig);
    }
  }, [engine, rig, snap.rigOverlayKind]);

  const slider = (k: keyof RigState, label: string, min: number, max: number, step = 0.05) => (
    <div key={k} className="space-y-0.5">
      <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span>{label}</span>
        <span className="font-mono-num">{Number(rig[k]).toFixed(step >= 1 ? 0 : 2)}</span>
      </div>
      <TouchSafeSlider
        min={min}
        max={max}
        step={step}
        value={rig[k]}
        ariaLabel={label}
        onChange={(v) => setRig((prev) => ({ ...prev, [k]: v }))}
      />
    </div>
  );

  const stickyPreview = (
    <div className="flex gap-2.5 sm:gap-3 items-center">
      <canvas
        ref={prevRef}
        width={170}
        height={235}
        className="w-24 h-32 sm:w-28 sm:h-36 rounded-xl border border-slate-200 dark:border-slate-700 bg-white shrink-0"
      />
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex flex-wrap gap-1">
          {Object.keys(RIG_PRESETS).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setRig((prev) => ({ ...prev, ...RIG_PRESETS[name] }))}
              className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] hover:border-[#e8472f] text-[11px] font-medium cursor-pointer"
            >
              {name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRig((p) => ({ ...p, f: p.f * -1 }))}
            className="flex-1 h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] font-medium cursor-pointer"
          >
            Facing: {rig.f > 0 ? 'Right' : 'Left'}
          </button>
          <button
            type="button"
            onClick={() => engine.rigPlace(rig)}
            className="flex-1 h-7 rounded-md bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
          >
            Place Pose
          </button>
        </div>
        <button
          type="button"
          onClick={() => engine.startCanvasRigStick(rig, (updated) => setRig(updated))}
          className={`w-full h-7 rounded-md border font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            snap.rigOverlayKind === 'stick'
              ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-300'
              : 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-300 hover:bg-blue-500/20'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>{snap.rigOverlayKind === 'stick' ? 'Active on Canvas (Drag Pins)' : 'Pose Directly on Canvas (IK)'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <DrawerFrame
      title="Stick Figure Rig"
      subtitle="Pose sliders, presets & A-to-B motion tween"
      onClose={onClose}
      widthClass="sm:w-[440px]"
      stickyTop={stickyPreview}
    >
      <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1.5">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setPoseA(Object.assign({}, rig))}
            className={`flex-1 h-7 rounded border text-[11px] font-semibold cursor-pointer ${
              poseA ? 'border-emerald-500 text-emerald-600' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            Set Key A {poseA ? '✓' : ''}
          </button>
          <button
            type="button"
            onClick={() => setPoseB(Object.assign({}, rig))}
            className={`flex-1 h-7 rounded border text-[11px] font-semibold cursor-pointer ${
              poseB ? 'border-emerald-500 text-emerald-600' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            Set Key B {poseB ? '✓' : ''}
          </button>
        </div>
        <div className="flex gap-1.5">
          <input
            type="number"
            min={1}
            max={60}
            value={tweenN}
            onChange={(e) => setTweenN(Math.max(1, Number(e.target.value)))}
            className="w-14 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num text-center"
          />
          <button
            type="button"
            disabled={!poseA || !poseB}
            onClick={() => poseA && poseB && engine.rigTween(poseA, poseB, tweenN)}
            className="flex-1 h-7 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-semibold cursor-pointer"
          >
            Tween A → B
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {slider('x', 'Stage X', 40, snap.width - 40, 1)}
          {slider('gy', 'Ground Y', 100, snap.height - 20, 1)}
          {slider('lean', 'Torso Lean', -1.2, 1.2)}
          {slider('hd', 'Head Tilt', -0.8, 0.8)}
          {slider('lift', 'Jump Lift', 0, 180, 1)}
          {slider('thN', 'Near Thigh', -1.8, 1.8)}
          {slider('knN', 'Near Knee', -2.2, 0.2)}
          {slider('thF', 'Far Thigh', -1.8, 1.8)}
          {slider('knF', 'Far Knee', -2.2, 0.2)}
          {slider('uaN', 'Near Arm', -2.8, 2.8)}
          {slider('elN', 'Near Elbow', -0.2, 2.2)}
          {slider('uaF', 'Far Arm', -2.8, 2.8)}
          {slider('elF', 'Far Elbow', -0.2, 2.2)}
          {slider('torsoLen', 'Torso Size', 35, 110, 1)}
          {slider('legLen', 'Leg Size', 30, 95, 1)}
          {slider('headSize', 'Head Size', 10, 36, 1)}
        </div>
    </DrawerFrame>
  );
};

export const CharacterStudioDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const [look, setLook] = useState<CharacterLook>(() => {
    try {
      const s = localStorage.getItem('tw-char');
      return s ? Object.assign({}, CHAR_DEF, JSON.parse(s)) : Object.assign({}, CHAR_DEF);
    } catch {
      return Object.assign({}, CHAR_DEF);
    }
  });
  const [pose, setPose] = useState<CharacterPose>(() => {
    try {
      const saved = localStorage.getItem('tw-char-pose');
      if (saved) {
        localStorage.removeItem('tw-char-pose');
        return Object.assign({}, POSE0, JSON.parse(saved));
      }
    } catch {
      // ignore
    }
    return Object.assign({}, POSE0);
  });
  const [customPoses, setCustomPoses] = useState<SavedPose[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('tw-poses') || '[]') as SavedPose[];
    } catch {
      return [];
    }
  });
  const [tab, setTab] = useState<'pose' | 'look' | 'cutouts' | 'animate'>('pose');
  const [cx, setCx] = useState(Math.round(snap.width / 2));
  const [cy, setCy] = useState(Math.round(snap.height * 0.84));
  const [sc, setSc] = useState(0.76);
  const [propKind, setPropKind] = useState('');
  const [propPg, setPropPg] = useState(0);
  const [poseName, setPoseName] = useState('');
  const [castName, setCastName] = useState('Hero');

  // Tween / Walk / Scene state
  const [keyA, setKeyA] = useState<{ po: CharacterPose; x: number; y: number; s: number } | null>(null);
  const [keyB, setKeyB] = useState<{ po: CharacterPose; x: number; y: number; s: number } | null>(null);
  const [tweenN, setTweenN] = useState(10);
  const [ease, setEase] = useState('inout');
  const [walkX1, setWalkX1] = useState(() => Math.round(snap.width * 0.15));
  const [walkX2, setWalkX2] = useState(() => Math.round(snap.width * 0.85));
  const [walkN, setWalkN] = useState(18);
  const [walkRun, setWalkRun] = useState(false);

  const prevRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem('tw-char', JSON.stringify(look));
    } catch {
      // ignore
    }
  }, [look]);

  useEffect(() => {
    try {
      localStorage.setItem('tw-poses', JSON.stringify(customPoses));
    } catch {
      // ignore
    }
  }, [customPoses]);

  useEffect(() => {
    const cv = prevRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, cv.width, cv.height);
    const info = drawChar(g, look, pose, cv.width / 2, cv.height - 24, 0.54);
    if (propKind) {
      const pc = propCanvas(propKind === 'radioon' ? 'radio' : propKind, { on: propKind === 'radioon', pg: propPg });
      const px = cv.width / 2 + info.head[0] * 0.54 + 34;
      const py = cv.height - 24 + info.head[1] * 0.54 - 36;
      g.drawImage(pc, px - 26, py - 26, 52, 52);
    }
  }, [look, pose, propKind, propPg]);

  useEffect(() => {
    if (snap.rigOverlayKind === 'char') {
      engine.syncCanvasRigChar(look, pose, cx, cy, sc);
    }
  }, [engine, look, pose, cx, cy, sc, snap.rigOverlayKind]);

  const applyNamedPose = (name: string) => {
    const def = CHAR_POSES[name];
    if (def) setPose(Object.assign({}, POSE0, def));
  };

  const stickyCharPreview = (
    <div className="flex gap-2.5 sm:gap-3 items-center">
      <canvas ref={prevRef} width={150} height={210} className="w-24 h-32 sm:w-28 sm:h-36 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 shrink-0" />
      <div className="flex-1 min-w-0 space-y-2 text-xs">
        <div className="flex gap-1 bg-slate-200/70 dark:bg-[#22252d] p-0.5 rounded-lg">
          {(['pose', 'look', 'cutouts', 'animate'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`flex-1 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                tab === t ? 'bg-white dark:bg-[#141519] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              {t === 'cutouts' ? 'Cutouts' : t}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <label className="block">
            <span className="text-[10px] text-slate-500">X</span>
            <input type="number" value={cx} onChange={(e) => setCx(Number(e.target.value))} className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num" />
          </label>
          <label className="block">
            <span className="text-[10px] text-slate-500">Y</span>
            <input type="number" value={cy} onChange={(e) => setCy(Number(e.target.value))} className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num" />
          </label>
          <label className="block">
            <span className="text-[10px] text-slate-500">Scale</span>
            <input type="number" step={0.05} min={0.2} max={2.5} value={sc} onChange={(e) => setSc(Number(e.target.value))} className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num" />
          </label>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => engine.charPlace(look, pose, cx, cy, sc, propKind ? { k: propKind, on: propKind === 'radioon', pg: propPg } : null)}
            className="flex-1 h-8 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
          >
            Place on Frame {snap.frameIndex + 1}
          </button>
          <button
            type="button"
            onClick={() =>
              engine.startCanvasRigChar(look, pose, cx, cy, sc, (p, nx, ny) => {
                setPose(p);
                setCx(nx);
                setCy(ny);
              })
            }
            title="Pose joint pins directly on canvas with IK"
            className={`h-8 px-2.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
              snap.rigOverlayKind === 'char'
                ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-300'
                : 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-300 hover:bg-blue-500/20'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>IK Pose</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <DrawerFrame
      title="Character Studio"
      subtitle="Full 2D rig, expressions, props, walks & night-room scene"
      onClose={onClose}
      widthClass="sm:w-[480px]"
      stickyTop={stickyCharPreview}
    >
      <div className="space-y-3 text-xs">
        {tab === 'pose' && (
          <>
            <div className="flex flex-wrap gap-1">
              {Object.keys(CHAR_POSES).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => applyNamedPose(name)}
                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] text-[11px] cursor-pointer"
                >
                  {name}
                </button>
              ))}
              {customPoses.map((cp, idx) => (
                <span key={cp.n + idx} className="inline-flex items-center rounded-md border border-blue-400/50 bg-blue-500/10 text-[11px]">
                  <button type="button" onClick={() => setPose(Object.assign({}, cp.p))} className="px-2 py-1 font-medium cursor-pointer">
                    {cp.n}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomPoses((arr) => arr.filter((_, k) => k !== idx))}
                    className="pr-1.5 text-rose-500 cursor-pointer"
                    title="Delete saved pose"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-slate-500">View</span>
                <select
                  value={pose.view}
                  onChange={(e) => setPose((p) => ({ ...p, view: e.target.value as 'side' | 'front' }))}
                  className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]"
                >
                  <option value="side">Side</option>
                  <option value="front">Front</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-500">Eyes</span>
                <select
                  value={pose.eyes}
                  onChange={(e) => setPose((p) => ({ ...p, eyes: e.target.value }))}
                  className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]"
                >
                  {CHAR_EYES.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-500">Mouth</span>
                <select
                  value={pose.mouth}
                  onChange={(e) => setPose((p) => ({ ...p, mouth: e.target.value }))}
                  className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]"
                >
                  {CHAR_MOUTHS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-slate-500">Prop / Emotion Overlay</span>
                <select
                  value={propKind}
                  onChange={(e) => setPropKind(e.target.value)}
                  className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]"
                >
                  <option value="">None</option>
                  {Object.entries(CHAR_PROPS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-500">Facing Direction</span>
                <button
                  type="button"
                  onClick={() => setPose((p) => ({ ...p, dir: p.dir * -1 }))}
                  className="w-full h-7 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] cursor-pointer"
                >
                  {pose.dir > 0 ? 'Facing Right' : 'Facing Left'}
                </button>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {[
                { label: 'Torso Lean', val: pose.t, min: -25, max: 35, fn: (v: number) => setPose((p) => ({ ...p, t: v })) },
                { label: 'Head Tilt', val: pose.hd, min: -30, max: 30, fn: (v: number) => setPose((p) => ({ ...p, hd: v })) },
                { label: 'Near Arm', val: pose.aA[0], min: -90, max: 165, fn: (v: number) => setPose((p) => ({ ...p, aA: [v, p.aA[1]] })) },
                { label: 'Near Elbow', val: pose.aA[1], min: -30, max: 140, fn: (v: number) => setPose((p) => ({ ...p, aA: [p.aA[0], v] })) },
                { label: 'Far Arm', val: pose.aB[0], min: -90, max: 165, fn: (v: number) => setPose((p) => ({ ...p, aB: [v, p.aB[1]] })) },
                { label: 'Far Elbow', val: pose.aB[1], min: -30, max: 140, fn: (v: number) => setPose((p) => ({ ...p, aB: [p.aB[0], v] })) },
                { label: 'Brow Angle', val: pose.brow, min: -1, max: 1, step: 0.1, fn: (v: number) => setPose((p) => ({ ...p, brow: v })) },
                { label: 'Jump Height', val: pose.air, min: 0, max: 120, fn: (v: number) => setPose((p) => ({ ...p, air: v })) },
              ].map((s) => (
                <div key={s.label} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>{s.label}</span>
                    <span className="font-mono-num">{s.val}</span>
                  </div>
                  <TouchSafeSlider min={s.min} max={s.max} step={s.step || 1} value={s.val} ariaLabel={s.label} onChange={s.fn} />
                </div>
              ))}
            </div>

            {propKind === 'bookopen' && (
              <div className="flex gap-1.5">
                {[0, 1, 2].map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setPropPg(pg)}
                    className={`flex-1 h-7 rounded border cursor-pointer ${propPg === pg ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
                  >
                    Page State {pg}
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-1.5 pt-1">
              <input
                value={poseName}
                onChange={(e) => setPoseName(e.target.value)}
                placeholder="Save custom pose name…"
                className="flex-1 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!poseName.trim()) return;
                  setCustomPoses((arr) => [...arr, { n: poseName.trim(), p: Object.assign({}, pose) }]);
                  setPoseName('');
                }}
                className="h-7 px-3 rounded bg-blue-600 text-white font-semibold cursor-pointer"
              >
                Save Pose
              </button>
            </div>
          </>
        )}

        {tab === 'look' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-500">Character Presets</span>
              <div className="grid grid-cols-4 gap-1.5">
                {CHAR_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => setLook(Object.assign({}, CHAR_DEF, preset.look))}
                    className="h-7 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] hover:border-[#e8472f] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: preset.look.shirt || CHAR_DEF.shirt }}
                    />
                    <span className="truncate">{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  ['skin', 'Skin'],
                  ['hair', 'Hair'],
                  ['shirt', 'Shirt'],
                  ['pants', 'Pants'],
                  ['shoes', 'Shoes'],
                  ['frame', 'Glasses'],
                ] as [keyof CharacterLook, string][]
              ).map(([k, lbl]) => (
                <label key={k} className="flex items-center justify-between p-1.5 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
                  <span>{lbl}</span>
                  <input
                    type="color"
                    value={String(look[k])}
                    onChange={(e) => setLook((prev) => ({ ...prev, [k]: e.target.value }))}
                    className="w-6 h-5 cursor-pointer bg-transparent"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-slate-500">Hairstyle</span>
                <select
                  value={look.hairstyle}
                  onChange={(e) => setLook((p) => ({ ...p, hairstyle: e.target.value as CharacterLook['hairstyle'] }))}
                  className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]"
                >
                  <option value="tuft">Tuft</option>
                  <option value="short">Short Crop</option>
                  <option value="none">Bald / None</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!look.glasses}
                  onChange={(e) => setLook((p) => ({ ...p, glasses: e.target.checked ? 1 : 0 }))}
                  className="accent-[#e8472f]"
                />
                <span>Wear Glasses</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {(
                [
                  ['h', 'Height', 0.7, 1.3],
                  ['bw', 'Build Width', 0.8, 1.7],
                  ['belly', 'Belly', 0.5, 1.6],
                  ['hs', 'Head Scale', 0.8, 1.5],
                  ['al', 'Arm Length', 0.7, 1.3],
                  ['ll', 'Leg Length', 0.7, 1.3],
                  ['chin', 'Chin', 0.5, 1.5],
                  ['nose', 'Nose', 0.6, 1.6],
                ] as [keyof CharacterLook, string, number, number][]
              ).map(([k, lbl, mn, mx]) => (
                <div key={k} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>{lbl}</span>
                    <span className="font-mono-num">{Number(look[k]).toFixed(2)}</span>
                  </div>
                  <TouchSafeSlider
                    min={mn}
                    max={mx}
                    step={0.05}
                    value={Number(look[k])}
                    ariaLabel={lbl}
                    onChange={(v) => setLook((p) => ({ ...p, [k]: v }))}
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setLook(Object.assign({}, CHAR_DEF))}
              className="w-full h-7 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38] cursor-pointer"
            >
              Reset Default Look
            </button>
            <div className="flex gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
              <input
                value={castName}
                onChange={(e) => setCastName(e.target.value)}
                placeholder="Character name…"
                className="flex-1 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]"
              />
              <button
                type="button"
                onClick={() => {
                  const thumb = prevRef.current?.toDataURL('image/png') || '';
                  void engine.saveCharacterAsAsset(castName.trim() || 'Character', look, pose, thumb);
                }}
                className="h-7 px-3 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Bookmark className="w-3 h-3" />
                <span>Save to Assets</span>
              </button>
            </div>
          </div>
        )}

        {tab === 'cutouts' && <SkitCutoutBrowser engine={engine} snap={snap} />}

        {tab === 'animate' && (
          <div className="space-y-3">
            {/* Keyframe Tween */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-900 dark:text-white">Pose-to-Pose Tween</div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setKeyA({ po: Object.assign({}, pose), x: cx, y: cy, s: sc })}
                  className={`flex-1 h-7 rounded border font-semibold cursor-pointer ${keyA ? 'border-emerald-500 text-emerald-600' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  Set Key A {keyA ? '✓' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setKeyB({ po: Object.assign({}, pose), x: cx, y: cy, s: sc })}
                  className={`flex-1 h-7 rounded border font-semibold cursor-pointer ${keyB ? 'border-emerald-500 text-emerald-600' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  Set Key B {keyB ? '✓' : ''}
                </button>
              </div>
              <div className="flex gap-1.5">
                <input type="number" min={1} max={60} value={tweenN} onChange={(e) => setTweenN(Number(e.target.value))} className="w-14 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num text-center" />
                <select value={ease} onChange={(e) => setEase(e.target.value)} className="flex-1 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d]">
                  <option value="inout">Ease In-Out</option>
                  <option value="linear">Linear</option>
                  <option value="in">Ease In</option>
                  <option value="out">Ease Out</option>
                </select>
                <button
                  type="button"
                  disabled={!keyA || !keyB}
                  onClick={() => keyA && keyB && engine.charTween(look, keyA, keyB, tweenN, ease)}
                  className="h-7 px-3 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-semibold cursor-pointer"
                >
                  Tween
                </button>
              </div>
            </div>

            {/* Walk Generator */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-900 dark:text-white">Walk / Run Path Generator</div>
              <div className="grid grid-cols-3 gap-1.5">
                <label className="block">
                  <span className="text-[10px] text-slate-500">From X</span>
                  <input type="number" value={walkX1} onChange={(e) => setWalkX1(Number(e.target.value))} className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num" />
                </label>
                <label className="block">
                  <span className="text-[10px] text-slate-500">To X</span>
                  <input type="number" value={walkX2} onChange={(e) => setWalkX2(Number(e.target.value))} className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num" />
                </label>
                <label className="block">
                  <span className="text-[10px] text-slate-500">Frames</span>
                  <input type="number" min={4} max={120} value={walkN} onChange={(e) => setWalkN(Number(e.target.value))} className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num" />
                </label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={walkRun} onChange={(e) => setWalkRun(e.target.checked)} className="accent-[#e8472f]" />
                  <span>Run cycle</span>
                </label>
                <button
                  type="button"
                  onClick={() => engine.charWalk(look, pose, walkX1, walkX2, cy, sc, walkN, walkRun)}
                  className="h-7 px-3 rounded bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
                >
                  Generate Walk
                </button>
              </div>
            </div>

            {/* Full Night-Room Scene */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="font-bold text-slate-900 dark:text-white">Full Night-Room Scene</div>
              <p className="text-[11px] text-slate-500">
                Inserts the illustrated night room with your character walking in, switching on the radio, sitting down, and reading a book.
              </p>
              <button
                type="button"
                disabled={!!snap.exportState}
                onClick={() => void engine.charBuildNightScene(look, 2)}
                className="w-full h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                {snap.exportState ? snap.exportState.label + '…' : 'Build Full Night-Room Scene'}
              </button>
            </div>
          </div>
        )}
      </div>
    </DrawerFrame>
  );
};
