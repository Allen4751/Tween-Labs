import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getHarmonyColors, hsvToRgb, normalizeHex, rgbToHex, rgbToHsv } from '../src/utils/color.ts';
import { computeAudioFadeGain, computeExportDimensions } from '../src/engine/mediaAndExport.ts';
import { computeClampedPopoverBox } from '../src/utils/popoverClamp.ts';
import {
  SHADOW_PRESETS,
  angleDistToShadowOffset,
  computeCastShadowBounds,
  computeConvexHull,
  computeGroundContactFromHull,
  interpolateShadowSpec,
  normalizeShadowSpec,
  shadowOffsetToAngleDist,
} from '../src/engine/shadowUtils.ts';
import { formatRulerLabel, pickRulerStep } from '../src/components/desktop/rulerMath.ts';
import { PANEL_SIZE_LIMITS, clampPanelSize } from '../src/utils/panelSizes.ts';
import { clampPanelOffset } from '../src/hooks/useDraggablePanel.ts';

describe('color conversion helpers', () => {
  it('converts clamped RGB values to lowercase hex', () => {
    assert.equal(rgbToHex(232, 71, 47), '#e8472f');
    assert.equal(rgbToHex(-10, 300, 127.6), '#00ff80');
  });

  it('normalizes 3-digit and 6-digit hex inputs and rejects invalid strings', () => {
    assert.equal(normalizeHex('abc'), '#aabbcc');
    assert.equal(normalizeHex('#0F8'), '#00ff88');
    assert.equal(normalizeHex(' #1B1F2A '), '#1b1f2a');
    assert.equal(normalizeHex('#12345'), null);
    assert.equal(normalizeHex('not-a-color'), null);
  });

  it('roundtrips HSV and RGB across primaries, black, and white', () => {
    const samples: [number, number, number][] = [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [255, 255, 255],
      [0, 0, 0],
      [232, 71, 47],
    ];
    for (const [r, g, b] of samples) {
      const hsv = rgbToHsv(r, g, b);
      const back = hsvToRgb(hsv.h, hsv.s, hsv.v);
      assert.ok(Math.abs(back[0] - r) <= 1, `R mismatch for ${r},${g},${b}: got ${back[0]}`);
      assert.ok(Math.abs(back[1] - g) <= 1, `G mismatch for ${r},${g},${b}: got ${back[1]}`);
      assert.ok(Math.abs(back[2] - b) <= 1, `B mismatch for ${r},${g},${b}: got ${back[2]}`);
    }
  });

  it('computes accurate hue angles for complementary, triadic, and analogous harmonies', () => {
    const comp = getHarmonyColors({ h: 30, s: 0.8, v: 0.9 }, 'complementary');
    assert.deepEqual(comp.map((c) => c.h), [30, 210]);

    const triad = getHarmonyColors({ h: 0, s: 1, v: 1 }, 'triadic');
    assert.deepEqual(triad.map((c) => c.h), [0, 120, 240]);

    const analog = getHarmonyColors({ h: 10, s: 0.5, v: 0.8 }, 'analogous');
    assert.deepEqual(analog.map((c) => c.h), [10, 340, 40]);
  });
});

describe('export dimension and audio fade helpers', () => {
  it('scales export dimensions to even pixel sizes and clamps extreme scales', () => {
    assert.deepEqual(computeExportDimensions(960, 540, 1), { width: 960, height: 540 });
    assert.deepEqual(computeExportDimensions(1280, 720, 0.5), { width: 640, height: 360 });
    assert.deepEqual(computeExportDimensions(101, 101, 1), { width: 102, height: 102 });
    assert.deepEqual(computeExportDimensions(1000, 500, 5), { width: 2000, height: 1000 });
  });

  it('computes smooth linear fade-in and fade-out gain envelopes', () => {
    assert.equal(computeAudioFadeGain(0, 4, 1, 1), 0);
    assert.equal(computeAudioFadeGain(0.5, 4, 1, 1), 0.5);
    assert.equal(computeAudioFadeGain(2, 4, 1, 1), 1);
    assert.equal(computeAudioFadeGain(3.5, 4, 1, 1), 0.5);
    assert.equal(computeAudioFadeGain(4, 4, 1, 1), 0);
    assert.equal(computeAudioFadeGain(1, 0, 1, 1), 0);
  });
});

describe('viewport popover clamping', () => {
  it('keeps side-right color menus fully inside narrow 320x568 phones', () => {
    const box = computeClampedPopoverBox({
      anchor: { left: 8, right: 44, top: 440, bottom: 472 },
      popW: 236,
      popH: 520,
      vw: 320,
      vh: 568,
      placement: 'side-right',
      gap: 8,
      pad: 8,
    });
    assert.ok(box.left >= 8);
    assert.ok(box.left + Math.min(236, box.maxWidth) <= 320 - 8);
    assert.ok(box.top >= 8);
    assert.ok(box.top + Math.min(520, box.maxHeight) <= 568 - 8);
  });

  it('clamps tall bottom menus on short 568x320 landscape phones', () => {
    const box = computeClampedPopoverBox({
      anchor: { left: 500, right: 540, top: 12, bottom: 44 },
      popW: 256,
      popH: 480,
      vw: 568,
      vh: 320,
      placement: 'bottom',
      align: 'end',
      gap: 6,
      pad: 8,
    });
    assert.ok(box.left >= 8);
    assert.ok(box.left + Math.min(256, box.maxWidth) <= 568 - 8);
    assert.ok(box.top >= 8);
    assert.ok(box.top + box.maxHeight <= 320 - 8);
  });

  it('flips top popovers below when anchor is near the top edge', () => {
    const box = computeClampedPopoverBox({
      anchor: { left: 10, right: 80, top: 20, bottom: 52 },
      popW: 288,
      popH: 300,
      vw: 320,
      vh: 640,
      placement: 'top',
      align: 'start',
      gap: 8,
      pad: 8,
    });
    assert.equal(box.top, 60);
    assert.ok(box.left >= 8);
    assert.ok(box.left + Math.min(288, box.maxWidth) <= 320 - 8);
    assert.ok(box.top + Math.min(300, box.maxHeight) <= 640 - 8);
  });

  it('shrinks width when menu exceeds very narrow screen width', () => {
    const box = computeClampedPopoverBox({
      anchor: { left: 200, right: 230, top: 500, bottom: 530 },
      popW: 360,
      popH: 200,
      vw: 280,
      vh: 600,
      placement: 'top',
      align: 'end',
      gap: 8,
      pad: 8,
    });
    assert.equal(box.maxWidth, 264);
    assert.equal(box.left, 8);
    assert.ok(box.top >= 8 && box.top + 200 <= 592);
  });

  it('opens movable dock popovers to the left when dragged to the right edge', () => {
    const box = computeClampedPopoverBox({
      anchor: { left: 310, right: 362, top: 200, bottom: 380 },
      popW: 240,
      popH: 220,
      vw: 375,
      vh: 667,
      placement: 'side-left',
      gap: 10,
      pad: 8,
    });
    assert.ok(box.left >= 8);
    assert.ok(box.left + 240 <= 310 - 10 + 1);
    assert.ok(box.top >= 8 && box.top + 220 <= 667 - 8);
  });
});

describe('shadow math and tween interpolation', () => {
  it('roundtrips shadow XY offsets with clockwise angle and distance', () => {
    const cases: [number, number][] = [
      [10, 0],
      [0, 12],
      [-15, 0],
      [0, -20],
      [12, 16],
    ];
    for (const [ox, oy] of cases) {
      const { angleDeg, distance } = shadowOffsetToAngleDist(ox, oy);
      const back = angleDistToShadowOffset(angleDeg, distance);
      assert.ok(Math.abs(back.offsetX - ox) <= 1, `offsetX mismatch for ${ox},${oy}: got ${back.offsetX}`);
      assert.ok(Math.abs(back.offsetY - oy) <= 1, `offsetY mismatch for ${ox},${oy}: got ${back.offsetY}`);
    }
  });

  it('normalizes and clamps out-of-range shadow values safely', () => {
    const norm = normalizeShadowSpec({
      kind: 'cast',
      color: 'F00',
      opacity: 140,
      blur: -12,
      offsetX: 999,
      offsetY: -999,
      scaleY: 5,
      skewX: -9,
    });
    assert.ok(norm);
    assert.equal(norm.kind, 'cast');
    assert.equal(norm.color, '#ff0000');
    assert.equal(norm.opacity, 100);
    assert.equal(norm.blur, 0);
    assert.equal(norm.offsetX, 200);
    assert.equal(norm.offsetY, -200);
    assert.equal(norm.scaleY, 2.5);
    assert.equal(norm.skewX, -4);
  });

  it('interpolates shadow specs smoothly for object tweening', () => {
    const a = normalizeShadowSpec({ kind: 'drop', color: '#0f172a', opacity: 20, blur: 0, offsetX: 0, offsetY: 10 });
    const b = normalizeShadowSpec({ kind: 'drop', color: '#0f172a', opacity: 60, blur: 20, offsetX: 20, offsetY: 30 });
    const mid = interpolateShadowSpec(a, b, 0.5);
    assert.ok(mid);
    assert.equal(mid.opacity, 40);
    assert.equal(mid.blur, 10);
    assert.equal(mid.offsetX, 10);
    assert.equal(mid.offsetY, 20);

    const fadeIn = interpolateShadowSpec(null, b, 0.5);
    assert.ok(fadeIn);
    assert.equal(fadeIn.opacity, 30);

    const fadeOut = interpolateShadowSpec(b, null, 0.25);
    assert.ok(fadeOut);
    assert.equal(fadeOut.opacity, 45);
  });

  it('ships valid normalized shadow presets including a pinned Sharp Cast preset', () => {
    assert.ok(SHADOW_PRESETS.length >= 5);
    assert.ok(SHADOW_PRESETS.some((p) => p.spec.kind === 'drop'));
    assert.ok(SHADOW_PRESETS.some((p) => p.spec.kind === 'cast'));
    const sharpCast = SHADOW_PRESETS.find((p) => p.id === 'sharp-cast');
    assert.ok(sharpCast, 'Sharp Cast preset should exist');
    assert.equal(sharpCast.spec.kind, 'cast');
    assert.equal(sharpCast.spec.blur, 0);
    assert.equal(sharpCast.spec.offsetX, 0);
    assert.equal(sharpCast.spec.offsetY, 0);
    for (const p of SHADOW_PRESETS) {
      const n = normalizeShadowSpec(p.spec);
      assert.deepEqual(n, p.spec, `Preset ${p.id} should already be normalized`);
    }
  });

  it('anchors cast shadows to exact rotated visible hull pixels without padding gaps', () => {
    // 16-point circle of radius 40 (even inside a huge padded bitmap, hull ignores empty margin)
    const circlePts = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      return { x: Math.cos(a) * 40, y: Math.sin(a) * 40 };
    });
    circlePts.push({ x: 0, y: 0 }, { x: 10, y: -5 }); // interior points removed by hull
    const hull = computeConvexHull(circlePts);
    assert.equal(hull.length, 16);

    const rot45 = computeGroundContactFromHull(hull, 200, 150, 1, 1, Math.PI / 4);
    assert.ok(Math.abs(rot45.bottomY - 190) < 1.5, `Expected circle bottom ~190, got ${rot45.bottomY}`);
    assert.ok(Math.abs(rot45.contactX - 200) < 1.5, `Expected circle contactX ~200, got ${rot45.contactX}`);

    // Forward cast shadow leans right and stays pinned at bottomY
    const fwd = computeCastShadowBounds(hull, 200, 150, 1, 1, 0, rot45.contactX, rot45.bottomY, 0, 0, 1.0, 0.5);
    assert.ok(Math.abs(fwd.y0 - rot45.bottomY) < 1.5);
    assert.ok(fwd.y1 > rot45.bottomY + 35);
    assert.ok(fwd.x1 > 240);

    // Backward cast shadow (negative scaleY) projects upward behind the object
    const back = computeCastShadowBounds(hull, 200, 150, 1, 1, 0, rot45.contactX, rot45.bottomY, 0, 0, -0.5, -0.5);
    assert.ok(Math.abs(back.y1 - rot45.bottomY) < 1.5);
    assert.ok(back.y0 < rot45.bottomY - 35);
    assert.ok(back.x0 < 160);
  });
});

describe('desktop ruler tick math', () => {
  it('picks readable major and minor tick intervals across zoom levels', () => {
    for (const z of [0.12, 0.25, 0.5, 0.68, 1, 2, 4, 8]) {
      const { major, minor } = pickRulerStep(z);
      assert.ok(major * z >= 48, `major ticks too cramped at zoom ${z}: ${major * z}px`);
      assert.ok(minor > 0 && major % minor === 0, `minor step must evenly divide major at zoom ${z}`);
    }
    assert.deepEqual(pickRulerStep(0.12), { major: 500, minor: 100 });
    assert.deepEqual(pickRulerStep(1), { major: 50, minor: 10 });
    assert.deepEqual(pickRulerStep(4), { major: 20, minor: 5 });
    assert.equal(formatRulerLabel(-0), '0');
    assert.equal(formatRulerLabel(99.6), '100');
  });
});

describe('resizable panel size clamping', () => {
  it('clamps sidebar and frame timeline sizes to safe bounds', () => {
    assert.equal(clampPanelSize(10, PANEL_SIZE_LIMITS.inspectorW.min, PANEL_SIZE_LIMITS.inspectorW.max), 210);
    assert.equal(clampPanelSize(999, PANEL_SIZE_LIMITS.inspectorW.min, PANEL_SIZE_LIMITS.inspectorW.max), 560);
    assert.equal(clampPanelSize(312.6, PANEL_SIZE_LIMITS.inspectorW.min, PANEL_SIZE_LIMITS.inspectorW.max), 313);
    assert.equal(clampPanelSize(Number.NaN, PANEL_SIZE_LIMITS.frameHeight.min, PANEL_SIZE_LIMITS.frameHeight.max), 42);
    assert.equal(clampPanelSize(240, PANEL_SIZE_LIMITS.frameHeight.min, PANEL_SIZE_LIMITS.frameHeight.max), 180);
  });
});

describe('draggable modal and drawer clamping', () => {
  it('keeps dragged panels reachable inside desktop and narrow mobile viewports', () => {
    const base = { left: 400, top: 150, width: 380, height: 420 };
    const farUp = clampPanelOffset(base, { x: 0, y: -999 }, 1280, 720);
    assert.equal(base.top + farUp.y, 8);

    const farDown = clampPanelOffset(base, { x: 0, y: 999 }, 1280, 720);
    assert.ok(base.top + farDown.y <= 720 - 8 - 44);

    const mobileBase = { left: 8, top: 80, width: 304, height: 400 };
    const mobileLeft = clampPanelOffset(mobileBase, { x: -500, y: 0 }, 320, 568);
    assert.ok(mobileBase.left + mobileLeft.x + mobileBase.width >= 8 + 96);

    const mobileRight = clampPanelOffset(mobileBase, { x: 500, y: 0 }, 320, 568);
    assert.ok(mobileBase.left + mobileRight.x <= 320 - 8 - 96);
  });
});


