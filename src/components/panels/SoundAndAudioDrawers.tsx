import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Maximize2, Music, Play, Plus, Square, Trash2, Volume2, VolumeX } from 'lucide-react';
import type { EngineSnapshot, WaveformStyle } from '../../types/studio';
import type { StudioEngine } from '../../engine/studioEngine';
import { MOUTHS, drawMouth } from '../../engine/templates';
import { DrawerFrame } from './DrawerFrame';
import { TouchSafeSlider } from './TouchSafeSlider';

interface DrawerProps {
  engine: StudioEngine;
  snap: EngineSnapshot;
  onClose: () => void;
}

const WAVE_STYLES: { id: WaveformStyle; label: string }[] = [
  { id: 'bars', label: 'Bars' },
  { id: 'line', label: 'Line' },
  { id: 'mirrored', label: 'Mirror' },
];

export const SoundDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const startSec = Math.max(0, (snap.audStartFrame - 1) / Math.max(1, snap.fps));
  const activeAudioDur = Math.max(0, snap.audioDuration - snap.audTrimSec);
  const audioEndSec = startSec + activeAudioDur;
  const audioLonger = snap.hasAudio && audioEndSec > snap.totalDurationSec + 0.05;
  const isPreviewingMain = snap.previewingAudioId === 'main';

  return (
    <DrawerFrame
      title="Soundtrack Settings"
      subtitle={snap.hasAudio ? snap.audioName : 'No main audio loaded'}
      onClose={onClose}
      widthClass="sm:w-[400px]"
    >
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void engine.setAudioFile(f);
          e.target.value = '';
        }}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
        >
          <Music className="w-3.5 h-3.5" />
          <span>{snap.hasAudio ? 'Replace Audio' : 'Load Audio File'}</span>
        </button>
        {snap.hasAudio && (
          <>
            <button
              type="button"
              onClick={() => engine.togglePreviewMainAudio()}
              title={isPreviewingMain ? 'Stop preview' : 'Preview main audio'}
              className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border cursor-pointer transition ${
                isPreviewingMain
                  ? 'bg-sky-500 text-white border-sky-500'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
              }`}
            >
              {isPreviewingMain ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
            <button
              type="button"
              onClick={() => engine.clearAudio()}
              title="Remove main audio"
              className="h-8 px-2.5 rounded-lg border border-rose-300 dark:border-rose-900/70 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              Remove
            </button>
          </>
        )}
      </div>

      <div className="space-y-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => engine.toggleMainAudioMute()}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
              snap.audMuted ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'
            }`}
            title={snap.audMuted ? 'Unmute main soundtrack' : 'Mute main soundtrack'}
          >
            {snap.audMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-sky-500" />}
            <span>{snap.audMuted ? 'Muted' : 'Volume'}</span>
          </button>
          <span className="font-mono-num text-xs">{snap.audMuted ? '0%' : `${snap.audVolPct}%`}</span>
        </div>
        <TouchSafeSlider
          min={0}
          max={100}
          value={snap.audMuted ? 0 : snap.audVolPct}
          ariaLabel="Soundtrack volume"
          onChange={(v) => engine.setAudioVol(v)}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span>Start Frame</span>
            <span className="font-mono-num text-[10px] text-slate-400">{startSec.toFixed(2)}s</span>
          </div>
          <input
            type="number"
            min={1}
            max={999}
            value={snap.audStartFrame}
            onChange={(e) => engine.setAudioStartFrame(Number(e.target.value))}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num"
          />
        </label>
        <label className="block space-y-1">
          <span className="block text-slate-600 dark:text-slate-300">Skip Start (sec)</span>
          <input
            type="number"
            min={0}
            step={0.1}
            value={snap.audTrimSec}
            onChange={(e) => engine.setAudioTrim(Number(e.target.value))}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] font-mono-num"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => engine.toggleAudioScrub()}
          className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
            snap.audioScrubOn
              ? 'border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-slate-600 dark:text-slate-300'
          }`}
        >
          {snap.audioScrubOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span>Scrub: {snap.audioScrubOn ? 'On' : 'Off'}</span>
        </button>

        <div className="flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519]">
          {WAVE_STYLES.map((ws) => (
            <button
              key={ws.id}
              type="button"
              onClick={() => engine.setWaveformStyle(ws.id)}
              className={`flex-1 h-7 rounded-md text-[11px] font-semibold cursor-pointer transition ${
                snap.waveformStyle === ws.id
                  ? 'bg-white dark:bg-[#252934] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {ws.label}
            </button>
          ))}
        </div>
      </div>

      {snap.hasAudio && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2 text-[11px]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>
              Audio <strong className="font-mono-num text-slate-800 dark:text-white">{snap.audioDuration.toFixed(2)}s</strong>
            </span>
            <span>
              Timeline <strong className="font-mono-num text-slate-800 dark:text-white">{snap.totalDurationSec.toFixed(2)}s</strong>
            </span>
          </div>
          {audioLonger && (
            <button
              type="button"
              onClick={() => engine.fitFramesToAudio()}
              className="w-full inline-flex items-center justify-center gap-1.5 h-7 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Match Timeline to Audio ({audioEndSec.toFixed(1)}s)</span>
            </button>
          )}
        </div>
      )}
    </DrawerFrame>
  );
};

export const MultiAudioDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <DrawerFrame
      title="Audio Track Mixer"
      subtitle="Layer voiceovers, music & SFX synced to frames"
      onClose={onClose}
      widthClass="sm:w-[400px]"
    >
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void engine.addExtraAudio(f);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Add Audio Track</span>
      </button>

      {snap.extraTracks.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400 text-center py-4">
          No extra tracks yet. Add sound effects or use Mic Rec on the timeline bar.
        </p>
      ) : (
        <div className="space-y-2.5">
          {snap.extraTracks.map((tr) => {
            const isPreviewing = snap.previewingAudioId === tr.id;
            const durText = Number.isFinite(tr.duration) && tr.duration > 0 ? `${tr.duration.toFixed(2)}s` : '—';
            const isMuted = Boolean(tr.muted);
            return (
              <div
                key={tr.id}
                className={`p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800 space-y-2 transition ${
                  isMuted ? 'opacity-65' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => engine.togglePreviewExtraAudio(tr.id)}
                      title={isPreviewing ? 'Stop preview' : 'Preview track'}
                      className={`w-8 h-8 rounded-md inline-flex items-center justify-center shrink-0 cursor-pointer transition ${
                        isPreviewing
                          ? 'bg-sky-500 text-white'
                          : 'bg-white dark:bg-[#22252d] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isPreviewing ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                    </button>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate text-xs">{tr.name}</div>
                      <div className="text-[10px] font-mono-num text-slate-400">{durText}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => engine.toggleExtraAudioSolo(tr.id)}
                      title={tr.solo ? 'Unsolo track' : 'Solo track'}
                      className={`h-7 px-1.5 rounded-md text-[10px] font-bold cursor-pointer transition ${
                        tr.solo
                          ? 'bg-amber-500 text-white'
                          : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      S
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.toggleExtraAudioMute(tr.id)}
                      title={isMuted ? 'Unmute track' : 'Mute track'}
                      className={`p-1.5 rounded-md cursor-pointer ${
                        isMuted ? 'text-rose-500 bg-rose-500/10' : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => engine.removeExtraAudio(tr.id)}
                      title="Remove track"
                      className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-12 text-slate-500 text-[11px]">Volume</span>
                  <TouchSafeSlider
                    min={0}
                    max={100}
                    value={isMuted ? 0 : Math.round(tr.vol * 100)}
                    ariaLabel={`${tr.name} volume`}
                    onChange={(v) => {
                      if (v > 0 && isMuted) engine.toggleExtraAudioMute(tr.id);
                      engine.updateExtraAudio(tr.id, { vol: v / 100 });
                    }}
                    className="flex-1"
                  />
                  <span className="font-mono-num w-8 text-right text-[11px]">{isMuted ? '0%' : `${Math.round(tr.vol * 100)}%`}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Offset (s)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={tr.offset}
                      onChange={(e) => engine.updateExtraAudio(tr.id, { offset: Number(e.target.value) })}
                      className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Trim In (s)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={tr.trim}
                      onChange={(e) => engine.updateExtraAudio(tr.id, { trim: Number(e.target.value) })}
                      className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Trim End (s)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={tr.trimEnd}
                      onChange={(e) => engine.updateExtraAudio(tr.id, { trimEnd: Number(e.target.value) })}
                      className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Fade In (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={tr.fadeIn || 0}
                      onChange={(e) => engine.setExtraAudioFade(tr.id, { fadeIn: Number(e.target.value) })}
                      className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500">Fade Out (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={tr.fadeOut || 0}
                      onChange={(e) => engine.setExtraAudioFade(tr.id, { fadeOut: Number(e.target.value) })}
                      className="w-full h-7 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] font-mono-num"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DrawerFrame>
  );
};

export const LipSyncDrawer: React.FC<DrawerProps> = ({ engine, snap, onClose }) => {
  const [size, setSize] = useState(110);
  const [sens, setSens] = useState(1.2);
  const [col, setCol] = useState('#1b1f2a');
  const prevRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = prevRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, cv.width, cv.height);
    const keys = Object.keys(MOUTHS);
    const cw = cv.width / keys.length;
    keys.forEach((k, i) => {
      drawMouth(g, k, cw * i + cw / 2, 24, 34, col);
      g.fillStyle = '#64748b';
      g.font = '600 10px sans-serif';
      g.textAlign = 'center';
      g.fillText(MOUTHS[k].name, cw * i + cw / 2, 52);
    });
  }, [col]);

  return (
    <DrawerFrame
      title="Auto Lip Sync"
      subtitle="Generate 7 mouth visemes on Mouth layer from main audio"
      onClose={onClose}
      widthClass="sm:w-[390px]"
      ignoreOutside={snap.pickingMode === 'lip'}
    >
      <canvas ref={prevRef} width={340} height={60} className="w-full rounded-lg border border-slate-200 dark:border-slate-700" />

      <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800">
        <span>
          Position: <strong className="font-mono-num">{snap.lipPos.x}, {snap.lipPos.y}</strong>
        </span>
        <button
          type="button"
          onClick={() => engine.setPickingMode('lip')}
          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md border text-xs font-medium cursor-pointer ${
            snap.pickingMode === 'lip'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white dark:bg-[#22252d] border-slate-200 dark:border-slate-700'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>Pick on Canvas</span>
        </button>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <span>Mouth Size</span>
          <span className="font-mono-num">{size}px</span>
        </div>
        <TouchSafeSlider min={30} max={280} value={size} ariaLabel="Mouth size" onChange={setSize} />
      </div>

      <div className="space-y-1">
        <div className="flex justify-between">
          <span>Audio Sensitivity</span>
          <span className="font-mono-num">{sens.toFixed(1)}×</span>
        </div>
        <TouchSafeSlider min={0.5} max={2.5} step={0.1} value={sens} ariaLabel="Audio sensitivity" onChange={setSens} />
      </div>

      <label className="flex items-center justify-between">
        <span>Mouth Line Color</span>
        <input type="color" value={col} onChange={(e) => setCol(e.target.value)} className="w-10 h-7 rounded cursor-pointer" />
      </label>

      <button
        type="button"
        disabled={!snap.hasAudio}
        onClick={() => engine.runLipSync(size, sens, col)}
        className="w-full h-9 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] disabled:opacity-40 text-white font-semibold cursor-pointer"
      >
        {snap.hasAudio ? 'Generate Lip Sync Frames' : 'Load Main Audio First'}
      </button>
    </DrawerFrame>
  );
};
