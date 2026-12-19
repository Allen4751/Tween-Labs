import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Crosshair, Eye, RotateCcw } from 'lucide-react';
import type { EasingId, EngineSnapshot, FrameFx } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { TEMPLATES, renderTemplatePreview, type AnimTemplate, type TemplateCategory } from '../../engine/templates';
import { TOTAL_CUTOUT_COUNT } from '../../engine/skitCutoutLibrary';
import { SkitCutoutBrowser } from './SkitCutoutBrowser';
import { DrawerFrame } from './DrawerFrame';
import { TouchSafeSlider } from './TouchSafeSlider';

interface DrawerProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

const FX_PRESETS: { label: string; patch: FrameFx }[] = [
  { label: 'Normal', patch: { op: 100, bri: 100, con: 100, sat: 100, hue: 0, blur: 0, rot: 0, zoom: 100, fh: 0, fv: 0, inv: 0 } },
  { label: 'Noir B&W', patch: { op: 100, bri: 105, con: 135, sat: 0, hue: 0, blur: 0, rot: 0, zoom: 100, fh: 0, fv: 0, inv: 0 } },
  { label: 'Warm', patch: { op: 100, bri: 108, con: 108, sat: 135, hue: -14, blur: 0, rot: 0, zoom: 100, fh: 0, fv: 0, inv: 0 } },
  { label: 'Cool', patch: { op: 100, bri: 100, con: 110, sat: 120, hue: 18, blur: 0, rot: 0, zoom: 100, fh: 0, fv: 0, inv: 0 } },
  { label: 'Dreamy', patch: { op: 95, bri: 112, con: 94, sat: 118, hue: 0, blur: 3, rot: 0, zoom: 100, fh: 0, fv: 0, inv: 0 } },
  { label: 'Punch', patch: { op: 100, bri: 104, con: 130, sat: 155, hue: 0, blur: 0, rot: 0, zoom: 100, fh: 0, fv: 0, inv: 0 } },
  { label: 'Invert', patch: { op: 100, bri: 100, con: 100, sat: 100, hue: 0, blur: 0, rot: 0, zoom: 100, fh: 0, fv: 0, inv: 1 } },
];

export const FxDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const fx = snap.currentFrameFx;
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    engine.setFxPreviewActive(!showOriginal);
    return () => {
      engine.setFxPreviewActive(false);
    };
  }, [engine, showOriginal]);

  useEffect(() => {
    const cv = previewRef.current;
    if (!cv) return;
    engine.renderFxPreview(cv, snap.frameIndex, !showOriginal);
  }, [engine, snap.frameIndex, snap.frameCount, snap.width, snap.height, snap.paperBg, snap.memMb, snap.resumeSeq, fx, showOriginal]);

  const slider = (key: keyof FrameFx, label: string, min: number, max: number, unit: string) => (
    <div key={key} className="space-y-0.5">
      <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span className="font-medium">{label}</span>
        <span className="font-mono-num text-slate-900 dark:text-slate-100">
          {fx[key]}
          {unit}
        </span>
      </div>
      <TouchSafeSlider
        min={min}
        max={max}
        value={fx[key]}
        ariaLabel={label}
        onChange={(v) => engine.setFrameFx({ [key]: v })}
      />
    </div>
  );

  const previewSticky = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={snap.frameIndex <= 0}
            onClick={() => engine.stepFrame(-1)}
            aria-label="Previous frame"
            className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a2e38] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 font-mono-num text-[11px] font-semibold text-slate-800 dark:text-slate-100">
            Frame {snap.frameIndex + 1} / {snap.frameCount}
          </span>
          <button
            type="button"
            disabled={snap.frameIndex >= snap.frameCount - 1}
            onClick={() => engine.stepFrame(1)}
            aria-label="Next frame"
            className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a2e38] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowOriginal((v) => !v)}
          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md border text-[11px] font-semibold cursor-pointer transition ${
            showOriginal
              ? 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-300'
              : 'bg-white dark:bg-[#22252d] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a2e38]'
          }`}
          title="Compare frame before and after effects"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{showOriginal ? 'Original' : 'Live FX'}</span>
        </button>
      </div>

      <div
        className={`relative w-full aspect-video max-h-36 sm:max-h-44 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 flex items-center justify-center ${
          snap.paperBg === 'checker'
            ? 'canvas-checker'
            : snap.paperBg === 'slate'
              ? 'bg-[#1e2430]'
              : snap.paperBg === 'cream'
                ? 'bg-[#faf3e3]'
                : 'bg-white'
        }`}
      >
        <canvas ref={previewRef} width={480} height={270} className="w-full h-full object-contain block" />
        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-semibold pointer-events-none">
          {showOriginal ? 'Before (Original)' : 'After (Preview)'}
        </span>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto overflow-y-hidden pb-0.5 studio-scroll">
        {FX_PRESETS.map((p) => {
          const isMatch =
            fx.op === p.patch.op &&
            fx.bri === p.patch.bri &&
            fx.con === p.patch.con &&
            fx.sat === p.patch.sat &&
            fx.hue === p.patch.hue &&
            fx.blur === p.patch.blur &&
            fx.inv === p.patch.inv;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setShowOriginal(false);
                engine.setFrameFx(p.patch);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition ${
                isMatch
                  ? 'bg-[#e8472f] border-[#e8472f] text-white'
                  : 'bg-white dark:bg-[#22252d] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#e8472f]'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <DrawerFrame
      title="Frame Effects"
      subtitle={`Frame ${snap.frameIndex + 1} · Real-time filter & transform preview`}
      onClose={onClose}
      widthClass="sm:w-[430px]"
      stickyTop={previewSticky}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
        {slider('op', 'Opacity', 5, 100, '%')}
        {slider('bri', 'Brightness', 0, 250, '%')}
        {slider('con', 'Contrast', 0, 250, '%')}
        {slider('sat', 'Saturation', 0, 300, '%')}
        {slider('hue', 'Hue Shift', -180, 180, '°')}
        {slider('blur', 'Blur', 0, 20, 'px')}
        {slider('rot', 'Rotate Frame', -180, 180, '°')}
        {slider('zoom', 'Zoom Frame', 25, 250, '%')}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={!!fx.fh}
            onChange={(e) => engine.setFrameFx({ fh: e.target.checked ? 1 : 0 })}
            className="accent-[#e8472f]"
          />
          <span>Flip H</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={!!fx.fv}
            onChange={(e) => engine.setFrameFx({ fv: e.target.checked ? 1 : 0 })}
            className="accent-[#e8472f]"
          />
          <span>Flip V</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={!!fx.inv}
            onChange={(e) => engine.setFrameFx({ inv: e.target.checked ? 1 : 0 })}
            className="accent-[#e8472f]"
          />
          <span>Invert</span>
        </label>
      </div>

      <div className="flex items-center gap-2 pt-2">
        <button
          type="button"
          onClick={() => {
            setShowOriginal(false);
            engine.resetFrameFx();
          }}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] hover:bg-slate-50 dark:hover:bg-[#2a2e38] font-medium cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
        <button
          type="button"
          onClick={() => engine.applyFxToAllFrames()}
          className="flex-1 h-8 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
        >
          Apply to All Frames
        </button>
      </div>
    </DrawerFrame>
  );
};

export const CameraDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const cur = snap.currentFrameCam || engine.camFor(snap.frameIndex);
  const [x, setX] = useState(Math.round(cur.x));
  const [y, setY] = useState(Math.round(cur.y));
  const [z, setZ] = useState(Number(cur.z.toFixed(2)));
  const [ease, setEase] = useState((snap.currentFrameCam?.e as EasingId) || 'inout');

  useEffect(() => {
    const c = snap.currentFrameCam || engine.camFor(snap.frameIndex);
    setX(Math.round(c.x));
    setY(Math.round(c.y));
    setZ(Number(c.z.toFixed(2)));
    if (snap.currentFrameCam?.e) setEase(snap.currentFrameCam.e as EasingId);
  }, [snap.frameIndex, snap.currentFrameCam, engine]);

  useEffect(() => {
    engine.onCamPickSample = (c) => {
      setX(Math.round(c.x));
      setY(Math.round(c.y));
      setZ(Number(c.z.toFixed(2)));
    };
    return () => {
      engine.onCamPickSample = undefined;
    };
  }, [engine]);

  const apply = (nx = x, ny = y, nz = z, ne = ease) => {
    engine.setCamKey({ x: nx, y: ny, z: nz, e: ne });
  };

  return (
    <DrawerFrame
      title="Camera Keyframes & Parallax"
      subtitle="Set zoom & pan keys; layers move according to Depth %"
      onClose={onClose}
      widthClass="sm:w-[410px]"
      ignoreOutside={snap.pickingMode === 'cam'}
    >
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-slate-500">Keys:</span>
        {snap.camKeysFrames.length === 0 ? (
          <span className="text-slate-400">None yet</span>
        ) : (
          snap.camKeysFrames.map((fn) => (
            <button
              key={fn}
              type="button"
              onClick={() => engine.selectFrame(fn - 1)}
              className={`px-2 py-0.5 rounded font-mono-num text-[11px] cursor-pointer ${
                fn - 1 === snap.frameIndex
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-[#2a2e38] text-slate-700 dark:text-slate-200'
              }`}
            >
              F{fn}
            </button>
          ))
        )}
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <span>Zoom</span>
          <span className="font-mono-num">{z.toFixed(2)}×</span>
        </div>
        <TouchSafeSlider
          min={0.5}
          max={4}
          step={0.05}
          value={z}
          ariaLabel="Camera zoom"
          onChange={(nz) => {
            setZ(nz);
            apply(x, y, nz, ease);
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1">
          <span>Center X</span>
          <input
            type="number"
            value={x}
            onChange={(e) => {
              const nx = Number(e.target.value);
              setX(nx);
              apply(nx, y, z, ease);
            }}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num"
          />
        </label>
        <label className="block space-y-1">
          <span>Center Y</span>
          <input
            type="number"
            value={y}
            onChange={(e) => {
              const ny = Number(e.target.value);
              setY(ny);
              apply(x, ny, z, ease);
            }}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num"
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span>Easing into Keyframe</span>
        <select
          value={ease}
          onChange={(e) => {
            const ne = e.target.value as EasingId;
            setEase(ne);
            apply(x, y, z, ne);
          }}
          className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]"
        >
          <option value="inout">Ease In-Out</option>
          <option value="linear">Linear</option>
          <option value="in">Ease In</option>
          <option value="out">Ease Out</option>
        </select>
      </label>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => engine.setPickingMode('cam')}
          className={`flex-1 inline-flex items-center justify-center gap-1 h-8 rounded-lg border cursor-pointer font-medium ${
            snap.pickingMode === 'cam'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#2a2e38]'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>Drag on Stage</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setX(snap.width / 2);
            setY(snap.height / 2);
            setZ(1);
            engine.setCamKey(null);
          }}
          className="h-8 px-3 rounded-lg border border-rose-300 dark:border-rose-900 text-rose-600 cursor-pointer"
        >
          Clear Key
        </button>
      </div>
    </DrawerFrame>
  );
};

export const LoopTweenDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const [box, setBox] = useState({ x: 80, y: 80, w: 300, h: 300 });
  const [n, setN] = useState(12);
  const [dx, setDx] = useState(180);
  const [dy, setDy] = useState(0);
  const [rotDeg, setRotDeg] = useState(0);
  const [scalePct, setScalePct] = useState(100);
  const [opFrom, setOpFrom] = useState(100);
  const [opTo, setOpTo] = useState(100);
  const [ease, setEase] = useState<EasingId>('inout');

  useEffect(() => {
    engine.onLoopPickResult = (x, y, w, h) => setBox({ x, y, w, h });
    return () => {
      engine.onLoopPickResult = undefined;
    };
  }, [engine]);

  return (
    <DrawerFrame
      title="Loop Tween Generator"
      subtitle="Animate any drawn region across frames"
      onClose={onClose}
      widthClass="sm:w-[410px]"
      ignoreOutside={snap.pickingMode === 'loop'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
        <span className="font-mono-num">
          Region: {box.x},{box.y} ({box.w}×{box.h})
        </span>
        <button
          type="button"
          onClick={() => engine.setPickingMode('loop')}
          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md border text-xs font-medium cursor-pointer ${
            snap.pickingMode === 'loop'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white dark:bg-[#22252d] border-slate-200 dark:border-slate-700'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>Drag Box</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-slate-500">Frames</span>
          <input type="number" min={1} max={120} value={n} onChange={(e) => setN(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block">
          <span className="text-slate-500">Easing</span>
          <select value={ease} onChange={(e) => setEase(e.target.value as EasingId)} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
            <option value="inout">Ease In-Out</option>
            <option value="linear">Linear</option>
            <option value="in">Ease In</option>
            <option value="out">Ease Out</option>
            <option value="back">Overshoot</option>
            <option value="bounce">Bounce</option>
          </select>
        </label>
        <label className="block">
          <span className="text-slate-500">Move X (px)</span>
          <input type="number" value={dx} onChange={(e) => setDx(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block">
          <span className="text-slate-500">Move Y (px)</span>
          <input type="number" value={dy} onChange={(e) => setDy(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block">
          <span className="text-slate-500">Rotate (°)</span>
          <input type="number" value={rotDeg} onChange={(e) => setRotDeg(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block">
          <span className="text-slate-500">End Scale (%)</span>
          <input type="number" min={10} max={400} value={scalePct} onChange={(e) => setScalePct(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block">
          <span className="text-slate-500">Opacity From %</span>
          <input type="number" min={0} max={100} value={opFrom} onChange={(e) => setOpFrom(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
        <label className="block">
          <span className="text-slate-500">Opacity To %</span>
          <input type="number" min={0} max={100} value={opTo} onChange={(e) => setOpTo(Number(e.target.value))} className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num" />
        </label>
      </div>

      <button
        type="button"
        onClick={() => engine.applyLoopTween({ ...box, n, dx, dy, rotDeg, scalePct, opFrom, opTo, ease })}
        className="w-full h-9 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
      >
        Generate Tween Frames
      </button>
    </DrawerFrame>
  );
};

const TemplateThumb: React.FC<{ t: AnimTemplate; w: number; h: number }> = ({ t, w, h }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) renderTemplatePreview(t, ref.current, w, h);
  }, [t, w, h]);
  return <canvas ref={ref} width={160} height={90} className="w-full aspect-video rounded-lg border border-slate-200 dark:border-slate-700 bg-white" />;
};

type TemplateFilter = 'Cutout Cast' | 'All' | TemplateCategory;

const TEMPLATE_CATS: TemplateFilter[] = [
  'Cutout Cast',
  'All',
  'Characters',
  'Buildings & Scenes',
  'Vehicles',
  'FX & Motion',
  'Stick & Faces',
];

export const TemplatesDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const [replaceAll, setReplaceAll] = useState(false);
  const [cat, setCat] = useState<TemplateFilter>('Cutout Cast');
  const filtered = cat === 'All' || cat === 'Cutout Cast' ? TEMPLATES : TEMPLATES.filter((t) => t.category === cat);

  return (
    <DrawerFrame
      title="Templates & Cutout Cast"
      subtitle={`${TOTAL_CUTOUT_COUNT} transparent cutouts + ${TEMPLATES.length} animated scenes, vehicles & FX`}
      onClose={onClose}
      widthClass="sm:w-[460px]"
      stickyTop={
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1">
            {TEMPLATE_CATS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition ${
                  cat === c
                    ? 'bg-[#e8472f] border-[#e8472f] text-white'
                    : 'bg-white dark:bg-[#1c1e24] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#e8472f]'
                }`}
              >
                {c === 'Cutout Cast' ? `Cutout Cast (${TOTAL_CUTOUT_COUNT})` : c}
              </button>
            ))}
          </div>
          {cat !== 'Cutout Cast' && (
            <label className="flex items-center gap-2 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={replaceAll}
                onChange={(e) => setReplaceAll(e.target.checked)}
                className="accent-[#e8472f]"
              />
              <span>Replace entire timeline instead of inserting after current frame</span>
            </label>
          )}
        </div>
      }
    >
      {cat === 'Cutout Cast' ? (
        <SkitCutoutBrowser engine={engine} snap={snap} />
      ) : (
        <div className="grid grid-cols-1 gap-2.5">
          {filtered.map((t) => (
            <div
              key={t.id}
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="flex flex-col sm:flex-row gap-2.5 items-start">
                <div className="w-full sm:w-28 shrink-0">
                  <TemplateThumb t={t} w={snap.width} h={snap.height} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="font-bold text-slate-900 dark:text-white truncate">{t.title}</div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#22252d] text-slate-600 dark:text-slate-300 shrink-0">
                      {t.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">{t.desc}</p>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {t.n} {t.n === 1 ? 'frame' : 'frames'} · {t.fps} FPS · {t.layers.length} {t.layers.length === 1 ? 'layer' : 'layers'}
                  </div>
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => engine.insertTemplate(t, replaceAll)}
                  className="flex-1 h-7 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
                >
                  {replaceAll ? 'Load Full Template' : 'Insert Animation'}
                </button>
                {t.subjectLayer !== undefined && (
                  <button
                    type="button"
                    onClick={() => engine.insertTemplateAsObject(t)}
                    title="Drop subject onto current frame as a movable object"
                    className="h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#22252d] hover:border-[#e8472f] font-semibold cursor-pointer shrink-0"
                  >
                    + Drop Object
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </DrawerFrame>
  );
};
