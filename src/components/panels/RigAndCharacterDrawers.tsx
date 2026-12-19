import React, { useEffect, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import type { EngineSnapshot, RigState } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { DrawerFrame } from './DrawerFrame';
import { TouchSafeSlider } from './TouchSafeSlider';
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
        className="w-20 h-28 sm:w-28 sm:h-36 rounded-xl border border-slate-200 dark:border-slate-700 bg-white shrink-0"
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
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRig((p) => ({ ...p, f: p.f * -1 }))}
            className="flex-1 min-w-[92px] h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1c1e24] font-medium cursor-pointer whitespace-nowrap"
          >
            Facing: {rig.f > 0 ? 'Right' : 'Left'}
          </button>
          <button
            type="button"
            onClick={() => engine.rigPlace(rig)}
            className="flex-1 min-w-[84px] h-7 px-2 rounded-md bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer whitespace-nowrap"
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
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
