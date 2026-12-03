export interface SfxPreset {
  id: string;
  name: string;
  category: 'Motion' | 'Comedy' | 'UI / Pop' | 'Impacts';
  durationSec: number;
}

export const SFX_CATALOG: SfxPreset[] = [
  { id: 'pop', name: 'Bubble Pop', category: 'UI / Pop', durationSec: 0.14 },
  { id: 'whoosh', name: 'Fast Whoosh', category: 'Motion', durationSec: 0.38 },
  { id: 'boing', name: 'Cartoon Boing', category: 'Comedy', durationSec: 0.55 },
  { id: 'footstep', name: 'Soft Footstep', category: 'Motion', durationSec: 0.12 },
  { id: 'knock', name: 'Wood Knock', category: 'Impacts', durationSec: 0.18 },
  { id: 'chime', name: 'Magic Chime', category: 'UI / Pop', durationSec: 0.65 },
  { id: 'zap', name: 'Cartoon Zap', category: 'Comedy', durationSec: 0.28 },
  { id: 'sparkle', name: 'Twinkle Sparkle', category: 'UI / Pop', durationSec: 0.6 },
];

function encodeWavBlob(buf: AudioBuffer): Blob {
  const numChannels = 1;
  const sampleRate = buf.sampleRate;
  const samples = buf.getChannelData(0);
  const dataBytes = samples.length * 2;
  const ab = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(ab);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);
  let pos = 44;
  for (let i = 0; i < samples.length; i++, pos += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([ab], { type: 'audio/wav' });
}

export async function synthesizeSfxBlob(id: string): Promise<{ blob: Blob; label: string }> {
  const preset = SFX_CATALOG.find((s) => s.id === id) || SFX_CATALOG[0];
  const sr = 22050;
  const len = Math.max(1024, Math.floor(sr * preset.durationSec));
  const off = new OfflineAudioContext(1, len, sr);
  const dst = off.destination;

  if (preset.id === 'pop') {
    const osc = off.createOscillator();
    const g = off.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, 0);
    osc.frequency.exponentialRampToValueAtTime(980, 0.05);
    osc.frequency.exponentialRampToValueAtTime(220, 0.12);
    g.gain.setValueAtTime(0.01, 0);
    g.gain.linearRampToValueAtTime(0.7, 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, 0.13);
    osc.connect(g).connect(dst);
    osc.start(0);
    osc.stop(0.13);
  } else if (preset.id === 'whoosh') {
    const nBuf = off.createBuffer(1, len, sr);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const src = off.createBufferSource();
    src.buffer = nBuf;
    const flt = off.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 2.6;
    flt.frequency.setValueAtTime(260, 0);
    flt.frequency.exponentialRampToValueAtTime(2400, 0.16);
    flt.frequency.exponentialRampToValueAtTime(320, 0.36);
    const g = off.createGain();
    g.gain.setValueAtTime(0.001, 0);
    g.gain.linearRampToValueAtTime(0.65, 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, 0.37);
    src.connect(flt).connect(g).connect(dst);
    src.start(0);
  } else if (preset.id === 'boing') {
    const osc = off.createOscillator();
    const lfo = off.createOscillator();
    const lfoG = off.createGain();
    const g = off.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, 0);
    osc.frequency.exponentialRampToValueAtTime(420, 0.16);
    osc.frequency.exponentialRampToValueAtTime(260, 0.52);
    lfo.frequency.value = 26;
    lfoG.gain.setValueAtTime(65, 0);
    lfoG.gain.exponentialRampToValueAtTime(6, 0.52);
    lfo.connect(lfoG).connect(osc.frequency);
    g.gain.setValueAtTime(0.01, 0);
    g.gain.linearRampToValueAtTime(0.6, 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, 0.54);
    osc.connect(g).connect(dst);
    lfo.start(0);
    osc.start(0);
    lfo.stop(0.54);
    osc.stop(0.54);
  } else if (preset.id === 'footstep') {
    const nBuf = off.createBuffer(1, len, sr);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const src = off.createBufferSource();
    src.buffer = nBuf;
    const lp = off.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, 0);
    const g = off.createGain();
    g.gain.setValueAtTime(0.75, 0);
    g.gain.exponentialRampToValueAtTime(0.001, 0.1);
    src.connect(lp).connect(g).connect(dst);
    src.start(0);
  } else if (preset.id === 'knock') {
    [0, 0.08].forEach((t) => {
      const osc = off.createOscillator();
      const g = off.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290, t);
      osc.frequency.exponentialRampToValueAtTime(135, t + 0.06);
      g.gain.setValueAtTime(0.65, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(g).connect(dst);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  } else if (preset.id === 'chime') {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const t = idx * 0.07;
      const osc = off.createOscillator();
      const g = off.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, Math.min(0.64, t + 0.45));
      osc.connect(g).connect(dst);
      osc.start(t);
      osc.stop(0.64);
    });
  } else if (preset.id === 'zap') {
    const osc = off.createOscillator();
    const g = off.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, 0);
    osc.frequency.exponentialRampToValueAtTime(120, 0.25);
    g.gain.setValueAtTime(0.45, 0);
    g.gain.exponentialRampToValueAtTime(0.001, 0.27);
    osc.connect(g).connect(dst);
    osc.start(0);
    osc.stop(0.27);
  } else {
    [880, 1174.66, 1396.91, 1760, 2093].forEach((freq, idx) => {
      const t = idx * 0.065;
      const osc = off.createOscillator();
      const g = off.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, Math.min(0.58, t + 0.34));
      osc.connect(g).connect(dst);
      osc.start(t);
      osc.stop(0.59);
    });
  }

  const rendered = await off.startRendering();
  return { blob: encodeWavBlob(rendered), label: `${preset.name}.wav` };
}

export async function previewSfxPreset(id: string): Promise<void> {
  const { blob } = await synthesizeSfxBlob(id);
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.onended = () => URL.revokeObjectURL(url);
  try {
    await audio.play();
  } catch {
    URL.revokeObjectURL(url);
  }
}
