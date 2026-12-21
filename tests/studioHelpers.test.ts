import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getHarmonyColors, hsvToRgb, normalizeHex, rgbToHex, rgbToHsv } from '../src/utils/color.ts';
import { computeAudioFadeGain, computeExportDimensions } from '../src/engine/mediaAndExport.ts';
import { computeClampedPopoverBox } from '../src/utils/popoverClamp.ts';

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

