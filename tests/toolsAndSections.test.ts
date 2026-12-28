import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sampleBSplinePoints, traceBSplinePath } from '../src/engine/bspline.ts';
import {
  buildColorFamilyMask,
  nearRuler,
  projectOnRuler,
  rulerVec,
  seedNear,
  wholeLayerMask,
  type RulerState,
} from '../src/engine/drawingTools.ts';
import {
  EASE_MAP,
  cleanFx,
  cloneFx,
  colorFxActive,
  composeChild,
  evalCubicBezier,
  fxActive,
  hitNode,
  nodeBounds,
  nodeContainedInPoly,
  nodeContainedInRect,
  nodeIntersectsPoly,
  pointInPoly,
  scaleNode,
} from '../src/engine/nodeUtils.ts';
import {
  applyCharJointDrag,
  applyStickJointDrag,
  computeCharJoints,
  computeStickJoints,
} from '../src/engine/ikSolver.ts';
import {
  CHAR_DEF,
  CHAR_POSES,
  CHAR_PROPS,
  POSE0,
  SCRIPT_PRESETS,
  charWalkPose,
  compileScript,
  lerpPose,
  tolerantParseScript,
} from '../src/engine/character.ts';
import { TEMPLATES, buildTemplate, stageFit } from '../src/engine/templates.ts';
import { SFX_CATALOG } from '../src/engine/sfxLibrary.ts';
import {
  buildFrameWaveformData,
  encodeWavMono,
  estFrameMB,
  fitSize,
  importCap,
  projectMemMB,
} from '../src/engine/mediaAndExport.ts';
import { normalizeAudioMimeType } from '../src/utils/audioPrep.ts';
import { buildGIF, buildZip, dataURLtoBlob } from '../src/utils/encoders.ts';
import {
  AI_BRIDGE_DEMOS,
  getAiBridgeDemos,
  parseAndValidateAiBundle,
  tolerantParseAiBundle,
} from '../src/engine/aiBridge.ts';
import { makeUniqueProjId, validateFullBackupPayload } from '../src/engine/projectStorage.ts';
import { getHarmonyColors, hexRGB, isValidHex, shadeHex } from '../src/utils/color.ts';
import {
  BACKGROUND_TEMPLATES,
  computeImageFitRect,
  drawBackgroundTemplate,
} from '../src/engine/backgroundTemplates.ts';
import type { BSplineNode, FrameData, RigState, SceneNode } from '../src/types/studio.ts';

function makeNoopCtx(): CanvasRenderingContext2D {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const target: Record<string | symbol, unknown> = {
    canvas: { width: 960, height: 540 },
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => ({}),
    measureText: (txt: string) => ({ width: String(txt || '').length * 8 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
  };
  return new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      return noop;
    },
    set(obj, prop, value) {
      obj[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

function makeMockCanvas(w: number, h: number): HTMLCanvasElement {
  return {
    width: w,
    height: h,
    getContext: () => makeNoopCtx(),
  } as unknown as HTMLCanvasElement;
}

function makePixelCanvas(
  w: number,
  h: number,
  paint: (x: number, y: number) => [number, number, number, number],
): HTMLCanvasElement {
  const buf = makeRgbaGrid(w, h, paint);
  const ctx = {
    canvas: { width: w, height: h },
    getImageData: (sx: number, sy: number, sw: number, sh: number) => {
      const out = new Uint8ClampedArray(Math.max(0, sw * sh * 4));
      for (let yy = 0; yy < sh; yy++) {
        for (let xx = 0; xx < sw; xx++) {
          const px = sx + xx;
          const py = sy + yy;
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          const si = (py * w + px) * 4;
          const di = (yy * sw + xx) * 4;
          out[di] = buf[si];
          out[di + 1] = buf[si + 1];
          out[di + 2] = buf[si + 2];
          out[di + 3] = buf[si + 3];
        }
      }
      return { data: out, width: sw, height: sh };
    },
  } as unknown as CanvasRenderingContext2D;
  return { width: w, height: h, getContext: () => ctx } as unknown as HTMLCanvasElement;
}

function withMockDocument<T>(fn: () => T): T {
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? makeMockCanvas(4, 4) : {}),
  };
  try {
    return fn();
  } finally {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
  }
}

function makeMockNode(overrides: Partial<SceneNode> = {}): SceneNode {
  return {
    id: 'n1',
    name: 'Test Node',
    bmp: makeMockCanvas(100, 50),
    w: 100,
    h: 50,
    cx: 200,
    cy: 150,
    sx: 1,
    sy: 1,
    rot: 0,
    alpha: 1,
    ...overrides,
  };
}

function makeRgbaGrid(w: number, h: number, paint: (x: number, y: number) => [number, number, number, number]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = paint(x, y);
      const i = (y * w + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = a;
    }
  }
  return d;
}

describe('B-spline curve tool math', () => {
  it('samples open clamped splines accurately across node counts', () => {
    const linePts = sampleBSplinePoints([{ x: 0, y: 0 }, { x: 100, y: 50 }], false);
    assert.deepEqual(linePts, [{ x: 0, y: 0 }, { x: 100, y: 50 }]);

    const quadNodes: BSplineNode[] = [{ x: 0, y: 0 }, { x: 50, y: 100 }, { x: 100, y: 0 }];
    const quadPts = sampleBSplinePoints(quadNodes, false, 10);
    assert.equal(quadPts.length, 11);
    assert.deepEqual(quadPts[0], { x: 0, y: 0 });
    assert.deepEqual(quadPts[quadPts.length - 1], { x: 100, y: 0 });
    assert.ok(quadPts[5].y > 45);

    const manyNodes: BSplineNode[] = [
      { x: 0, y: 0 },
      { x: 30, y: 80 },
      { x: 80, y: 90 },
      { x: 130, y: 20 },
      { x: 180, y: 60 },
      { x: 240, y: 0 },
    ];
    const sampled = sampleBSplinePoints(manyNodes, false, 12);
    assert.ok(sampled.length > 20);
    assert.deepEqual(sampled[0], { x: 0, y: 0 });
    assert.deepEqual(sampled[sampled.length - 1], { x: 240, y: 0 });
    for (const p of sampled) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    }
  });

  it('handles periodic closed loops and sharp corner splits', () => {
    const square: BSplineNode[] = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    const loopPts = sampleBSplinePoints(square, true, 8);
    assert.ok(loopPts.length > 24);
    assert.ok(Math.hypot(loopPts[0].x - loopPts[loopPts.length - 1].x, loopPts[0].y - loopPts[loopPts.length - 1].y) < 0.01);

    const withCorner: BSplineNode[] = [
      { x: 0, y: 0 },
      { x: 50, y: 60, corner: true },
      { x: 100, y: 0 },
      { x: 50, y: -40 },
    ];
    const cornerPts = sampleBSplinePoints(withCorner, true, 8);
    assert.ok(cornerPts.some((p) => Math.hypot(p.x - 50, p.y - 60) < 0.01));
  });

  it('traces expected canvas commands for open, closed, and corner splines', () => {
    const ops: string[] = [];
    const mockCtx = {
      beginPath: () => ops.push('beginPath'),
      moveTo: () => ops.push('moveTo'),
      lineTo: () => ops.push('lineTo'),
      quadraticCurveTo: () => ops.push('quadraticCurveTo'),
      bezierCurveTo: () => ops.push('bezierCurveTo'),
      closePath: () => ops.push('closePath'),
    } as unknown as CanvasRenderingContext2D;

    assert.equal(traceBSplinePath(mockCtx, [{ x: 5, y: 5 }], false), false);

    ops.length = 0;
    const ok = traceBSplinePath(mockCtx, [{ x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 80 }, { x: 0, y: 80 }], true);
    assert.equal(ok, true);
    assert.equal(ops[0], 'beginPath');
    assert.ok(ops.includes('bezierCurveTo'));
    assert.equal(ops[ops.length - 1], 'closePath');
  });
});

describe('drawing tools, selection masks, and ruler guide', () => {
  it('projects points onto ruler guides and applies zoom-scaled hit tolerance', () => {
    const ruler: RulerState = { on: true, x1: 0, y1: 100, x2: 200, y2: 100 };
    const vec = rulerVec(ruler);
    assert.equal(vec.L, 200);
    assert.equal(vec.ux, 1);
    assert.equal(vec.uy, 0);

    assert.deepEqual(projectOnRuler(ruler, { x: 75, y: 112 }), { x: 75, y: 100 });
    assert.equal(nearRuler(ruler, { x: 75, y: 115 }, 1), true);
    assert.equal(nearRuler(ruler, { x: 75, y: 115 }, 2), false);
    assert.equal(nearRuler(ruler, { x: 75, y: 135 }, 0.5), true);

    const zeroRuler: RulerState = { on: true, x1: 50, y1: 50, x2: 50, y2: 50 };
    assert.equal(rulerVec(zeroRuler).L, 1);
  });

  it('builds color-family flood masks, whole-layer masks, and finds nearest opaque seed', () => {
    const W = 8;
    const H = 8;
    const data = makeRgbaGrid(W, H, (x, y) => {
      if (x >= 1 && x <= 3 && y >= 1 && y <= 3) return [240, 40, 40, 255];
      if (x >= 5 && x <= 6 && y >= 5 && y <= 6) return [30, 120, 250, 255];
      return [0, 0, 0, 0];
    });

    assert.equal(buildColorFamilyMask(data, [0], W, H), null);

    const redSeed = 2 * W + 2;
    const redMask = buildColorFamilyMask(data, [redSeed], W, H);
    assert.ok(redMask);
    assert.equal(redMask.x0, 1);
    assert.equal(redMask.y0, 1);
    assert.equal(redMask.x1, 3);
    assert.equal(redMask.y1, 3);
    assert.equal(redMask.mask[6 * W + 6], 0);

    const multiMask = buildColorFamilyMask(data, [1 * W + 1, 6 * W + 6], W, H);
    assert.ok(multiMask);
    assert.equal(multiMask.exact, true);
    assert.equal(multiMask.mask[1 * W + 1], 1);
    assert.equal(multiMask.mask[6 * W + 6], 1);
    assert.equal(multiMask.mask[2 * W + 2], 0);

    const full = wholeLayerMask(data, W, H);
    assert.ok(full);
    assert.equal(full.x0, 1);
    assert.equal(full.x1, 6);
    assert.equal(full.y0, 1);
    assert.equal(full.y1, 6);

    const empty = new Uint8ClampedArray(W * H * 4);
    assert.equal(wholeLayerMask(empty, W, H), null);

    assert.equal(seedNear(data, 0, 0, 2, W, H), 1 * W + 1);
    assert.equal(seedNear(data, 0, 7, 1, W, H), -1);
  });
});

describe('scene node geometry, FX sanitization, and easing curves', () => {
  it('evaluates all easing curves accurately at endpoints and midpoints', () => {
    for (const [id, fn] of Object.entries(EASE_MAP)) {
      assert.ok(Math.abs(fn(0)) < 1e-4, `${id}(0) should be ~0`);
      assert.ok(Math.abs(fn(1) - 1) < 1e-4, `${id}(1) should be ~1`);
      assert.ok(Number.isFinite(fn(0.5)), `${id}(0.5) should be finite`);
    }
    assert.ok(EASE_MAP.in(0.25) < EASE_MAP.linear(0.25));
    assert.ok(EASE_MAP.out(0.25) > EASE_MAP.linear(0.25));
    assert.equal(evalCubicBezier(-0.5, 0.42, 0, 0.58, 1), 0);
    assert.equal(evalCubicBezier(1.5, 0.42, 0, 0.58, 1), 1);
    assert.ok(Math.abs(evalCubicBezier(0.5, 0.42, 0, 0.58, 1) - 0.5) < 0.01);
  });

  it('sanitizes frame FX values and detects active color vs transform effects', () => {
    assert.equal(cleanFx(null), null);
    assert.equal(cleanFx({ bri: 100, con: 100, sat: 100, hue: 0, blur: 0, op: 100, rot: 0, zoom: 100 }), null);

    const clamped = cleanFx({ bri: 999, con: -50, sat: 600, hue: 400, blur: 99, op: 0, rot: -300, zoom: 5, fh: 1 });
    assert.ok(clamped);
    assert.equal(clamped.bri, 300);
    assert.equal(clamped.con, 0);
    assert.equal(clamped.sat, 400);
    assert.equal(clamped.hue, 180);
    assert.equal(clamped.blur, 20);
    assert.equal(clamped.op, 5);
    assert.equal(clamped.rot, -180);
    assert.equal(clamped.zoom, 25);
    assert.equal(clamped.fh, 1);
    assert.equal(colorFxActive(clamped), true);
    assert.equal(fxActive(clamped), true);

    const flipOnly = cleanFx({ fh: 1 });
    assert.equal(colorFxActive(flipOnly), false);
    assert.equal(fxActive(flipOnly), true);

    const copy = cloneFx(flipOnly);
    assert.deepEqual(copy, flipOnly);
    assert.notEqual(copy, flipOnly);
  });

  it('computes rotated/outlined bounds, group child transforms, polygon hits, and node scaling', () => {
    const base = makeMockNode({ w: 100, h: 40, cx: 200, cy: 100 });
    assert.deepEqual(nodeBounds(base), { x0: 150, y0: 80, x1: 250, y1: 120 });

    const rot90 = makeMockNode({ w: 100, h: 40, cx: 200, cy: 100, rot: Math.PI / 2 });
    const b90 = nodeBounds(rot90);
    assert.ok(Math.abs(b90.x0 - 180) < 0.01 && Math.abs(b90.x1 - 220) < 0.01);
    assert.ok(Math.abs(b90.y0 - 50) < 0.01 && Math.abs(b90.y1 - 150) < 0.01);

    const outlined = makeMockNode({ w: 100, h: 40, cx: 200, cy: 100, outline: { color: '#000000', width: 5 } });
    assert.deepEqual(nodeBounds(outlined), { x0: 143, y0: 73, x1: 257, y1: 127 });

    const child = makeMockNode({ cx: 20, cy: 0, sx: 1, sy: 1, rot: 0, alpha: 0.5 });
    const composed = composeChild({ cx: 100, cy: 100, sx: 2, sy: 2, rot: Math.PI / 2, bx: 0, by: 0, alpha: 0.8 }, child);
    assert.ok(Math.abs(composed.cx - 100) < 0.01);
    assert.ok(Math.abs(composed.cy - 140) < 0.01);
    assert.ok(Math.abs(composed.alpha! - 0.4) < 0.001);

    const lShape = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 30 },
      { x: 30, y: 30 },
      { x: 30, y: 100 },
      { x: 0, y: 100 },
    ];
    assert.equal(pointInPoly({ x: 15, y: 80 }, lShape), true);
    assert.equal(pointInPoly({ x: 80, y: 80 }, lShape), false);

    const scalable = makeMockNode({ cx: 100, cy: 50, sx: 2, sy: 3, kids: [child] });
    scaleNode(scalable, 0.5, 2, 10, -20);
    assert.equal(scalable.cx, 60);
    assert.equal(scalable.cy, 80);
    assert.equal(scalable.sx, 1);
    assert.equal(scalable.sy, 6);
    assert.equal(scalable.kids, null);
  });

  it('performs pixel-accurate hit testing and CorelDRAW-style marquee/lasso containment', () => {
    // 40x40 bitmap where ONLY the central 10x10 region (x:15..24, y:15..24) is opaque
    const padded = makePixelCanvas(40, 40, (x, y) =>
      x >= 15 && x < 25 && y >= 15 && y < 25 ? [232, 71, 47, 255] : [0, 0, 0, 0],
    );
    const node = makeMockNode({ bmp: padded, w: 40, h: 40, cx: 100, cy: 100, sx: 1, sy: 1, rot: 0 });

    // Hit center opaque pixel, miss transparent padded corner
    assert.equal(hitNode(node, { x: 100, y: 100 }, 2), true);
    assert.equal(hitNode(node, { x: 82, y: 82 }, 1), false);

    // Full wrap around visible 10x10 box (95..105) succeeds even though empty bitmap spans 80..120
    assert.equal(nodeContainedInRect(node, 94, 94, 106, 106), true);
    // Partial overlap only wraps left half -> false for containment, true for intersection
    assert.equal(nodeContainedInRect(node, 90, 90, 100, 110), false);
    const halfPoly = [
      { x: 90, y: 90 },
      { x: 100, y: 90 },
      { x: 100, y: 110 },
      { x: 90, y: 110 },
    ];
    assert.equal(nodeContainedInPoly(node, halfPoly), false);
    assert.equal(nodeIntersectsPoly(node, halfPoly), true);

    const wrapPoly = [
      { x: 93, y: 93 },
      { x: 107, y: 93 },
      { x: 107, y: 107 },
      { x: 93, y: 107 },
    ];
    assert.equal(nodeContainedInPoly(node, wrapPoly), true);
  });
});

describe('stick rig and character IK solver', () => {
  const baseRig: RigState = {
    x: 400,
    gy: 460,
    f: 1,
    lift: 0,
    lean: 0,
    hd: 0,
    thN: 0.1,
    knN: -0.2,
    thF: -0.1,
    knF: -0.2,
    uaN: 0.3,
    elN: 0.5,
    uaF: -0.2,
    elF: 0.4,
    legLen: 56,
    torsoLen: 72,
    armLen: 46,
    headSize: 22,
  };

  it('computes and drags all stick rig joints accurately without NaNs', () => {
    const pins = computeStickJoints(baseRig);
    assert.deepEqual(pins.map((p) => p.id), ['hip', 'head', 'handF', 'footF', 'handN', 'footN']);
    for (const p of pins) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));

    const movedHip = applyStickJointDrag(baseRig, 'hip', { x: 460, y: 310 });
    assert.equal(movedHip.x, 460);
    assert.ok(movedHip.gy > baseRig.gy - 200);

    const leaned = applyStickJointDrag(baseRig, 'head', { x: 455, y: 210 });
    assert.ok(leaned.lean > 0);

    const handBefore = pins.find((p) => p.id === 'handN')!;
    const handTarget = { x: handBefore.x + 18, y: handBefore.y - 12 };
    const afterHand = applyStickJointDrag(baseRig, 'handN', handTarget);
    const handAfter = computeStickJoints(afterHand).find((p) => p.id === 'handN')!;
    assert.ok(Math.hypot(handAfter.x - handTarget.x, handAfter.y - handTarget.y) < 12);

    const footTarget = { x: baseRig.x + 28, y: baseRig.gy - 25 };
    const afterFoot = applyStickJointDrag(baseRig, 'footN', footTarget);
    const footAfter = computeStickJoints(afterFoot).find((p) => p.id === 'footN')!;
    assert.ok(Math.hypot(footAfter.x - footTarget.x, footAfter.y - footTarget.y) < 16);
  });

  it('computes and drags character IK pins in both side and front views', () => {
    withMockDocument(() => {
      for (const view of ['side', 'front'] as const) {
        const pose = { ...POSE0, view, dir: 1 as const };
        const pins = computeCharJoints(CHAR_DEF, pose, 480, 440, 0.8);
        assert.equal(pins.length, 6);
        for (const p of pins) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));

        const rootMoved = applyCharJointDrag(CHAR_DEF, pose, 480, 440, 0.8, 'hip', { x: 520, y: 310 });
        assert.ok(Number.isFinite(rootMoved.x) && Number.isFinite(rootMoved.y));

        const headDrag = applyCharJointDrag(CHAR_DEF, pose, 480, 440, 0.8, 'head', { x: 530, y: 180 });
        assert.ok(headDrag.pose.t >= -30 && headDrag.pose.t <= 35);

        const handPin = pins.find((p) => p.id === 'handN')!;
        const armRes = applyCharJointDrag(CHAR_DEF, pose, 480, 440, 0.8, 'handN', { x: handPin.x + 15, y: handPin.y - 10 });
        assert.ok(Number.isFinite(armRes.pose.aA[0]) && Number.isFinite(armRes.pose.aA[1]));

        const footPin = pins.find((p) => p.id === 'footN')!;
        const legRes = applyCharJointDrag(CHAR_DEF, pose, 480, 440, 0.8, 'footN', { x: footPin.x + 12, y: footPin.y - 10 });
        assert.ok(Number.isFinite(legRes.pose.lA[0]) && Number.isFinite(legRes.pose.lA[1]));
      }
    });
  });
});

describe('character animation, script compiler, and templates', () => {
  it('generates smooth alternating walk cycle poses and interpolates poses cleanly', () => {
    const pStart = charWalkPose(0, false);
    const pHalf = charWalkPose(Math.PI, false);
    const pQuarter = charWalkPose(Math.PI / 2, false);
    const pThreeQuarter = charWalkPose((Math.PI * 3) / 2, false);
    assert.ok(Math.abs(pStart.lA![0] + pHalf.lA![0]) < 1, 'Walk legs should mirror across half-cycle');
    assert.ok(Math.abs(pQuarter.lA![0] + pThreeQuarter.lA![0]) < 1, 'Stride peak should mirror across half-cycle');
    assert.ok(Math.abs(pQuarter.lA![0] - pQuarter.lB![0]) > 40, 'Left and right legs should swing opposite');

    const runPose = charWalkPose(Math.PI / 2, true);
    assert.ok(Math.abs(runPose.lA![0]) > Math.abs(pQuarter.lA![0]), 'Run cycle should have wider stride than walk');

    const mid = lerpPose(
      { ...POSE0, t: 0, aA: [0, 0], mouth: 'closed' },
      { ...POSE0, t: 20, aA: [60, 40], mouth: 'smile' },
      0.5,
    );
    assert.equal(mid.t, 10);
    assert.deepEqual(mid.aA, [30, 20]);
    assert.equal(mid.mouth, 'smile');
    assert.ok(Object.keys(CHAR_POSES).length >= 5);
    assert.ok(Object.keys(CHAR_PROPS).length >= 4);
  });

  it('parses fenced scripts and compiles all built-in script presets without crashing', () => {
    const fenced = '```json\n{"fps":12,"actions":[{"do":"enter","from":"left"}]}\n```';
    assert.equal(tolerantParseScript(fenced).fps, 12);
    assert.throws(() => tolerantParseScript('no json here'));

    withMockDocument(() => {
      assert.ok(SCRIPT_PRESETS.length >= 3);
      for (const preset of SCRIPT_PRESETS) {
        const compiled = compileScript(preset.script as Parameters<typeof compileScript>[0], CHAR_DEF);
        assert.ok(compiled.shots.length > 0, `Preset "${preset.name}" should produce shots`);
        assert.ok(compiled.fps >= 6 && compiled.fps <= 30);
      }
    });
  });

  it('ships unique animation templates with valid stage fitting and clean draw execution', () => {
    withMockDocument(() => {
      const ids = new Set<string>();
      assert.ok(TEMPLATES.length >= 8);
      for (const t of TEMPLATES) {
        assert.ok(!ids.has(t.id), `Duplicate template id: ${t.id}`);
        ids.add(t.id);
        assert.ok(t.fps > 0 && t.n > 0, `Template "${t.id}" must have positive fps and frame count`);
        assert.ok(t.layers.length >= 1, `Template "${t.id}" must define at least one layer`);
        assert.ok(t.pv >= 0 && t.pv < t.n, `Template "${t.id}" preview index out of range`);

        const mockLayers = t.layers.map(() => makeNoopCtx());
        t.draw(0, mockLayers);
        t.draw(t.pv, mockLayers);
        t.draw(t.n - 1, mockLayers);
      }

      for (const [w, h] of [[960, 540], [1080, 1920], [800, 800]]) {
        const fit = stageFit(w, h);
        assert.ok(fit.s > 0 && Number.isFinite(fit.tx) && Number.isFinite(fit.ty));
        assert.ok(fit.tx >= -0.01 && fit.ty >= -0.01);
      }

      const built = buildTemplate(TEMPLATES[0], 960, 540);
      assert.equal(built.length, TEMPLATES[0].n);
      assert.equal(built[0].layers.length, TEMPLATES[0].layers.length);
      assert.equal(built[0].meta.length, TEMPLATES[0].layers.length);
    });
  });
});

describe('audio prep, waveforms, SFX catalog, and binary encoders', () => {
  it('normalizes audio MIME types from headers and file extensions', () => {
    assert.equal(normalizeAudioMimeType('audio/x-wav; charset=binary'), 'audio/wav');
    assert.equal(normalizeAudioMimeType('audio/opus'), 'audio/ogg');
    assert.equal(normalizeAudioMimeType('audio/x-m4a'), 'audio/mp4');
    assert.equal(normalizeAudioMimeType('', 'voice_note.opus'), 'audio/ogg');
    assert.equal(normalizeAudioMimeType('', 'track.mp3'), 'audio/mpeg');
    assert.equal(normalizeAudioMimeType('', 'clip.webm'), 'audio/webm');
    assert.equal(normalizeAudioMimeType('', 'unknown.bin'), 'audio/wav');
  });

  it('encodes valid mono PCM16 WAV blobs and aligns timeline waveform amplitudes', async () => {
    const samples = new Float32Array([-2, -0.5, 0, 0.5, 2]);
    const wav = encodeWavMono(samples, 22050);
    assert.equal(wav.type, 'audio/wav');
    assert.equal(wav.size, 44 + samples.length * 2);

    const view = new DataView(await wav.arrayBuffer());
    assert.equal(String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3)), 'RIFF');
    assert.equal(String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11)), 'WAVE');
    assert.equal(view.getUint16(22, true), 1);
    assert.equal(view.getUint32(24, true), 22050);
    assert.equal(view.getInt16(44, true), -32768);
    assert.equal(view.getInt16(44 + 8, true), 32767);

    const frames = [{ layers: [], meta: [], hold: 2, fx: null }, { layers: [], meta: [], hold: 2, fx: null }] as FrameData[];
    const env = new Float32Array([0.2, 0.2, 0.8, 0.8]);
    const wave = buildFrameWaveformData({
      frames,
      fps: 2,
      samplesPerFrame: 2,
      mainEnvelope: env,
      mainEnvelopeRate: 2,
      mainDuration: 2,
      mainVol: 0.5,
      mainStartFrame: 1,
      mainTrim: 0,
      extraTracks: [],
    });
    assert.equal(wave.length, 4);
    assert.ok(Math.abs(wave[0] - 0.1) < 1e-3);
    assert.ok(Math.abs(wave[2] - 0.4) < 1e-3);

    const sfxIds = new Set(SFX_CATALOG.map((s) => s.id));
    assert.equal(sfxIds.size, SFX_CATALOG.length);
    for (const sfx of SFX_CATALOG) assert.ok(sfx.durationSec > 0);
  });

  it('computes safe memory estimates, GIF89a, ZIP, and dataURL conversion', async () => {
    assert.deepEqual(fitSize(1920, 1080, 960, 540), { w: 960, h: 540 });
    assert.deepEqual(fitSize(400, 200, 960, 540), { w: 400, h: 200 });
    assert.ok(estFrameMB(1024, 1024, 1) === 4);

    const frames: FrameData[] = [{ layers: [makeMockCanvas(1024, 1024) as never], meta: [], hold: 1, fx: null }];
    assert.equal(projectMemMB(frames, 1024, 1024), 4);
    const prevWin = (globalThis as { window?: unknown }).window;
    const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    try {
      (globalThis as { window?: unknown }).window = { innerWidth: 1280, matchMedia: () => ({ matches: false }) };
      Object.defineProperty(globalThis, 'navigator', { value: { deviceMemory: 8 }, configurable: true });
      const cap = importCap(frames, 1024, 1024);
      assert.ok(cap.cap >= 8 && cap.cap <= 300);
    } finally {
      (globalThis as { window?: unknown }).window = prevWin;
      if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
    }

    assert.equal(buildGIF([], 4, 4, new Uint8Array(768), []).length, 0);
    const pal = new Uint8Array(768);
    pal[3] = 255;
    const gif = buildGIF([new Uint8Array([0, 1, 1, 0]), new Uint8Array([1, 0])], 2, 2, pal, [10, 10]);
    assert.equal(String.fromCharCode(...gif.slice(0, 6)), 'GIF89a');
    assert.equal(gif[gif.length - 1], 0x3b);

    const zip = buildZip([
      { name: 'frame_0001.png', data: new Uint8Array([137, 80, 78, 71]) },
      { name: 'frame_0002.png', data: new Uint8Array([1, 2, 3, 4]) },
    ]);
    const zv = new DataView(await zip.arrayBuffer());
    assert.equal(zv.getUint32(0, true), 0x04034b50);
    assert.equal(zv.getUint32(zv.byteLength - 22, true), 0x06054b50);
    assert.equal(zv.getUint16(zv.byteLength - 14, true), 2);

    const blob = dataURLtoBlob('data:text/plain;base64,aGVsbG8=');
    assert.ok(blob);
    assert.equal(await blob.text(), 'hello');
    assert.equal(blob.type, 'text/plain');
    assert.equal(dataURLtoBlob('not-a-data-url'), null);
  });
});

describe('AI Bridge parser and project backup validation', () => {
  it('parses messy AI JSON with fences, comments, trailing commas, and smart quotes', () => {
    const raw = `Sure! Here is your animation:
\`\`\`json
{
  // comment here
  “summary”: “Bounce test”,
  "commands": [
    /* block comment */
    { "op": "set_canvas", "fps": 12, },
  ],
}
\`\`\``;
    const parsed = tolerantParseAiBundle(raw) as { summary: string; commands: unknown[] };
    assert.equal(parsed.summary, 'Bounce test');
    assert.equal(parsed.commands.length, 1);

    const scriptWrapped = parseAndValidateAiBundle('{"fps":12,"actions":[{"do":"enter","from":"left"}]}');
    assert.equal(scriptWrapped.ok, true);
    assert.equal(scriptWrapped.commands[0].op, 'run_script');
    assert.ok(scriptWrapped.warnings.length > 0);

    assert.equal(parseAndValidateAiBundle('').ok, false);
    assert.equal(parseAndValidateAiBundle('{"commands":[]}').ok, false);
  });

  it('validates every built-in AI Bridge demo bundle cleanly', () => {
    assert.ok(AI_BRIDGE_DEMOS.length >= 2);
    for (const demo of getAiBridgeDemos(960, 540)) {
      const res = parseAndValidateAiBundle(JSON.stringify(demo.bundle));
      assert.equal(res.ok, true, `Demo "${demo.name}" failed validation: ${res.errors.join('; ')}`);
      assert.equal(res.errors.length, 0);
      assert.ok(res.previewLines.length === res.commands.length);
    }
  });

  it('validates full backup payloads and creates unique project IDs', () => {
    const valid = {
      backup: true,
      items: [{ meta: { id: 'p1', name: 'One' }, proj: { frames: [{ layers: [] }] } }],
    };
    assert.equal(validateFullBackupPayload(valid).length, 1);
    assert.throws(() => validateFullBackupPayload({ items: [] }));
    assert.throws(() => validateFullBackupPayload({ backup: true, items: [{ meta: { id: '' }, proj: { frames: [{}] } }] }));
    assert.throws(() => validateFullBackupPayload({ backup: true, items: [{ meta: { id: 'p1' }, proj: { frames: [] } }] }));

    const ids = new Set(Array.from({ length: 50 }, () => makeUniqueProjId()));
    assert.equal(ids.size, 50);
  });
});

describe('color studio utilities', () => {
  it('handles hex parsing, shading, validation, and split/tetradic harmonies', () => {
    assert.deepEqual(hexRGB('#e8472f'), [232, 71, 47]);
    assert.deepEqual(hexRGB('bad'), [27, 31, 42]);
    assert.equal(isValidHex('#12abEF'), true);
    assert.equal(isValidHex('#123'), false);
    assert.equal(shadeHex('#808080', 0.5), '#404040');
    assert.equal(shadeHex('#ffffff', 2), '#ffffff');

    assert.deepEqual(getHarmonyColors({ h: 20, s: 80, v: 90 }, 'split').map((c) => c.h), [20, 170, 230]);
    assert.deepEqual(getHarmonyColors({ h: 20, s: 80, v: 90 }, 'tetradic').map((c) => c.h), [20, 110, 200, 290]);
  });
});

describe('startup background templates and image fit math', () => {
  it('computes cover, contain, and stretch rects accurately across aspect ratios', () => {
    // 16:9 image into 1:1 square
    const cover = computeImageFitRect(1600, 900, 720, 720, 'cover');
    assert.equal(Math.round(cover.h), 720);
    assert.equal(Math.round(cover.w), 1280);
    assert.equal(Math.round(cover.x), -280);
    assert.equal(Math.round(cover.y), 0);

    const contain = computeImageFitRect(1600, 900, 720, 720, 'contain');
    assert.equal(Math.round(contain.w), 720);
    assert.equal(Math.round(contain.h), 405);
    assert.equal(Math.round(contain.x), 0);
    assert.ok(Math.abs(contain.y - 157.5) < 0.01);

    const stretch = computeImageFitRect(1600, 900, 540, 960, 'stretch');
    assert.deepEqual(stretch, { x: 0, y: 0, w: 540, h: 960 });
  });

  it('ships unique background templates and draws cleanly on landscape, portrait, and square canvases', () => {
    const ids = new Set<string>();
    assert.ok(BACKGROUND_TEMPLATES.length >= 8);
    assert.ok(BACKGROUND_TEMPLATES.some((t) => t.id === 'cozy-room'));
    assert.ok(BACKGROUND_TEMPLATES.some((t) => t.id === 'night-room' && Boolean(t.imageSrc)));
    assert.ok(BACKGROUND_TEMPLATES.some((t) => t.id === 'none'));

    const mockImg = { naturalWidth: 1600, naturalHeight: 900, width: 1600, height: 900 } as HTMLImageElement;
    for (const tpl of BACKGROUND_TEMPLATES) {
      assert.ok(!ids.has(tpl.id), `Duplicate background template id: ${tpl.id}`);
      ids.add(tpl.id);
      assert.ok(tpl.name.length > 0 && tpl.description.length > 0);
      for (const [w, h] of [[960, 540], [540, 960], [720, 720]]) {
        const ctx = makeNoopCtx();
        drawBackgroundTemplate(ctx, tpl.id, w, h, tpl.id === 'night-room' ? mockImg : null);
      }
    }
  });
});

