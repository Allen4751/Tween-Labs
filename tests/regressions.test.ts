import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GEMINI_MAX_BODY_BYTES,
  isAllowedGeminiOrigin,
  resetGeminiRateLimitsForTests,
  validateGeminiRequest,
} from '../server/geminiGuard.ts';
import {
  CHAR_PRESETS,
  CHARACTER_DIMS,
  normalizeCharacterLook,
} from '../src/engine/character.ts';
import { serializeProject } from '../src/engine/projectStorage.ts';

test('Gemini guard only reflects allowlisted origins', () => {
  resetGeminiRateLimitsForTests();
  assert.equal(isAllowedGeminiOrigin('https://tweenlab.netlify.app'), true);
  assert.equal(isAllowedGeminiOrigin('https://evil.example'), false);

  const blocked = validateGeminiRequest({
    method: 'POST',
    action: 'animate',
    origin: 'https://evil.example',
    ip: '203.0.113.10',
  });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.status, 403);
  assert.equal(blocked.headers['Access-Control-Allow-Origin'], undefined);

  const allowed = validateGeminiRequest({
    method: 'POST',
    action: 'animate',
    origin: 'https://tweenlab.netlify.app',
    ip: '203.0.113.11',
  });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.headers['Access-Control-Allow-Origin'], 'https://tweenlab.netlify.app');
});

test('Gemini guard rate-limits expensive actions and rejects oversized bodies', () => {
  resetGeminiRateLimitsForTests();
  const env = { GEMINI_RATE_LIMIT_PER_MINUTE: '2' };
  for (let i = 0; i < 2; i++) {
    assert.equal(
      validateGeminiRequest({
        method: 'POST',
        action: 'tts',
        origin: 'https://tweenlab.netlify.app',
        ip: '203.0.113.20',
        env,
      }).ok,
      true,
    );
  }
  const limited = validateGeminiRequest({
    method: 'POST',
    action: 'tts',
    origin: 'https://tweenlab.netlify.app',
    ip: '203.0.113.20',
    env,
  });
  assert.equal(limited.ok, false);
  if (!limited.ok) {
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers['Retry-After']) > 0);
  }

  const oversized = validateGeminiRequest({
    method: 'POST',
    action: 'animate',
    origin: 'https://tweenlab.netlify.app',
    ip: '203.0.113.21',
    contentLength: GEMINI_MAX_BODY_BYTES + 1,
  });
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.status, 413);
});

test('bundled desktop/mobile shell can identify itself without a web origin', () => {
  resetGeminiRateLimitsForTests();
  const result = validateGeminiRequest({
    method: 'POST',
    action: 'status',
    origin: 'null',
    ip: '203.0.113.30',
    appClientHeader: 'tween-studio',
  });
  assert.equal(result.ok, true);
});

test('character looks normalize legacy values and clamp proportions', () => {
  const look = normalizeCharacterLook({
    hairstyle: 'tuft',
    outfit: 'invalid' as never,
    accessory: 'invalid' as never,
    skin: 'not-a-color',
    hs: 99,
    bw: -4,
  });
  assert.equal(look.hairstyle, 'sweep');
  assert.equal(look.outfit, 'tee');
  assert.equal(look.accessory, 'none');
  assert.match(look.skin, /^#[0-9a-f]{6}$/i);
  assert.ok(look.hs <= 1.18);
  assert.ok(look.bw >= 0.78);
  assert.equal(normalizeCharacterLook({ hairstyle: 'short' }).hairstyle, 'crop');
});

test('character presets are valid and proportions are adult-stylized, not chibi', () => {
  assert.ok(CHAR_PRESETS.length >= 8);
  for (const preset of CHAR_PRESETS) {
    const look = normalizeCharacterLook(preset.look);
    assert.ok(look.hs >= 0.86 && look.hs <= 1.12, preset.name);
    assert.ok(look.bw >= 0.82 && look.bw <= 1.24, preset.name);
  }
  const leg = CHARACTER_DIMS.thigh + CHARACTER_DIMS.shin;
  const body = leg + CHARACTER_DIMS.torso;
  // Head is roughly 62 local units; total figure is about five heads tall.
  assert.ok(body / 62 > 3.8);
  assert.ok(CHARACTER_DIMS.upperArm + CHARACTER_DIMS.forearm > CHARACTER_DIMS.torso);
});

test('project serialization persists main and extra-track mute state', () => {
  const ser = serializeProject(
    {
      projId: 'test',
      projName: 'Muted',
      W: 960,
      H: 540,
      fps: 12,
      fi: 0,
      li: 0,
      loop: true,
      onion: false,
      onionN: 2,
      audStartFrame: 1,
      audVol: 0.8,
      audMuted: true,
      audTrim: 0,
      audName: 'main.mp3',
      paperBg: 'white',
      frames: [],
    },
    {
      audData: null,
      extraAudios: [
        { name: 'voice.mp3', vol: 0.7, muted: true, offset: 0, trim: 0, trimEnd: 0, data: 'data:audio/mpeg;base64,' },
      ],
    },
  );
  assert.equal(ser.audMuted, true);
  assert.equal(ser.extraAudios?.[0].muted, true);
});
