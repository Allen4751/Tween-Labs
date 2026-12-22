import React from 'react';
import { createPortal } from 'react-dom';
import {
  AudioWaveform,
  Bookmark,
  Bot,
  Camera,
  Film,
  GripHorizontal,
  Maximize2,
  Mic,
  PlaySquare,
  RefreshCw,
  Sliders,
  Sparkles,
  Users,
  Video,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type { ActiveDrawer } from '../TimelineDock';
import { useDraggablePanel } from '../../hooks/useDraggablePanel';

interface StudioHubModalProps {
  activeDrawer: ActiveDrawer;
  onSelectDrawer: (drawer: ActiveDrawer) => void;
  onOpenCanvasSize: () => void;
  onOpenPreview: () => void;
  onClose: () => void;
  uiMode?: 'minimal' | 'classic' | 'desktop';
  onSetUiMode?: (mode: 'minimal' | 'classic' | 'desktop') => void;
}

const STUDIO_ITEMS: {
  id: Exclude<ActiveDrawer, null>;
  label: string;
  desc: string;
  icon: React.ReactNode;
  group: 'animate' | 'audio';
}[] = [
  { id: 'character', label: 'Character', desc: 'Talking avatar & lip presets', icon: <Sparkles className="w-5 h-5 text-[#e8472f]" />, group: 'animate' },
  { id: 'rig', label: 'Stick Rig', desc: 'Poseable IK figure', icon: <Users className="w-5 h-5 text-sky-500" />, group: 'animate' },
  { id: 'fx', label: 'Effects', desc: 'Blur, glow & color grade', icon: <Wand2 className="w-5 h-5 text-purple-500" />, group: 'animate' },
  { id: 'camera', label: 'Camera', desc: 'Pan, zoom & shake keys', icon: <Camera className="w-5 h-5 text-emerald-500" />, group: 'animate' },
  { id: 'loop', label: 'Loop Tween', desc: 'Auto-loop motion region', icon: <RefreshCw className="w-5 h-5 text-cyan-500" />, group: 'animate' },
  { id: 'templates', label: 'Templates', desc: 'Starter animation cycles', icon: <Film className="w-5 h-5 text-amber-500" />, group: 'animate' },
  { id: 'assets', label: 'My Assets', desc: 'Saved props & artwork', icon: <Bookmark className="w-5 h-5 text-blue-500" />, group: 'animate' },
  { id: 'script', label: 'Script Studio', desc: 'Scene & dialogue builder', icon: <Video className="w-5 h-5 text-rose-500" />, group: 'animate' },
  { id: 'ai', label: 'AI Studio', desc: 'Story & helper tools', icon: <Bot className="w-5 h-5 text-[#e8472f]" />, group: 'animate' },
  { id: 'lipsync', label: 'Lip Sync', desc: 'Match mouth to speech', icon: <Mic className="w-5 h-5 text-pink-500" />, group: 'audio' },
  { id: 'sound', label: 'Sound', desc: 'Main track trim & fade', icon: <Volume2 className="w-5 h-5 text-sky-500" />, group: 'audio' },
  { id: 'multiaud', label: 'Tracks', desc: 'Multi-track mixer & solo', icon: <Sliders className="w-5 h-5 text-indigo-500" />, group: 'audio' },
  { id: 'sfx', label: 'SFX', desc: 'Quick sound effects', icon: <AudioWaveform className="w-5 h-5 text-amber-500" />, group: 'audio' },
];

export const StudioHubModal: React.FC<StudioHubModalProps> = ({
  activeDrawer,
  onSelectDrawer,
  onOpenCanvasSize,
  onOpenPreview,
  onClose,
  uiMode,
  onSetUiMode,
}) => {
  const { panelRef, panelStyle, dragHandleProps, dragging } = useDraggablePanel();
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-wheel-scope="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        style={panelStyle}
        data-wheel-body="true"
        data-floating-dock="true"
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-md max-h-[85dvh] overflow-y-auto studio-scroll rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1f2128] border border-slate-200 dark:border-white/10 p-4 safe-bottom space-y-4 ${
          dragging ? 'shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-[#e8472f]/40' : 'shadow-2xl'
        }`}
      >
        <div
          {...dragHandleProps}
          className="flex items-center justify-between gap-2 touch-none select-none cursor-grab active:cursor-grabbing -mx-1 px-1 py-0.5 rounded-lg"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">Studio</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Characters, effects, audio &amp; workspace layout</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Studio"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/[0.08] flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {uiMode && onSetUiMode && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-100/90 dark:bg-white/[0.05]">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Interface Layout</span>
            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#141519]">
              <button
                type="button"
                onClick={() => onSetUiMode('minimal')}
                className={`px-3 h-7 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                  uiMode === 'minimal'
                    ? 'bg-white dark:bg-[#e8472f] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Minimal
              </button>
              <button
                type="button"
                onClick={() => onSetUiMode('classic')}
                className={`px-2.5 h-7 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                  uiMode === 'classic'
                    ? 'bg-white dark:bg-[#e8472f] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Classic
              </button>
              <button
                type="button"
                onClick={() => onSetUiMode('desktop')}
                className={`px-2.5 h-7 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                  uiMode === 'desktop'
                    ? 'bg-white dark:bg-[#e8472f] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Desk
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPreview();
            }}
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/10 text-left cursor-pointer transition"
          >
            <PlaySquare className="w-5 h-5 text-[#e8472f] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">Preview</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Full-screen playback</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCanvasSize();
            }}
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/10 text-left cursor-pointer transition"
          >
            <Maximize2 className="w-5 h-5 text-blue-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">Canvas</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Size, presets &amp; FPS</div>
            </div>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {STUDIO_ITEMS.map((item) => {
            const active = activeDrawer === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onClose();
                  onSelectDrawer(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl text-center cursor-pointer transition border ${
                  active
                    ? 'bg-[#e8472f]/12 border-[#e8472f]/40 text-[#e8472f]'
                    : 'bg-slate-50 dark:bg-white/[0.04] border-transparent hover:bg-slate-100 dark:hover:bg-white/[0.09] text-slate-800 dark:text-slate-100'
                }`}
              >
                {item.icon}
                <span className="text-[11px] font-semibold leading-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
};
