import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, ExternalLink, GripHorizontal, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useDraggablePanel } from '../hooks/useDraggablePanel';

export const PWAInstallButton: React.FC<{ compactMobile?: boolean }> = ({ compactMobile = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const modalDrag = useDraggablePanel();

  useEffect(() => {
    if (!showGuide) return;
    modalDrag.resetPosition();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showGuide, modalDrag.resetPosition]);

  if (isInstalled) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const renderLabel = () =>
    compactMobile ? (
      <span className="hidden sm:inline">Install App</span>
    ) : (
      <>
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install App</span>
      </>
    );

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install Tween Studio as an offline app"
        aria-label="Install App"
        className={`inline-flex items-center justify-center gap-1.5 h-8 ${compactMobile ? 'w-8 sm:w-auto sm:px-2.5' : 'px-2.5'} rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer transition whitespace-nowrap shrink-0`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        {renderLabel()}
      </button>
    );
  }

  const guideModal =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-wheel-scope="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
            onClick={() => setShowGuide(false)}
          >
            <div
              ref={modalDrag.panelRef}
              style={modalDrag.panelStyle}
              data-wheel-body="true"
              className="w-full max-w-sm max-h-[90dvh] overflow-y-auto studio-scroll rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 p-4 shadow-2xl space-y-3 will-change-transform"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                {...modalDrag.dragHandleProps}
                className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 cursor-grab active:cursor-grabbing select-none touch-none"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <GripHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {isIOS ? 'Install Offline on iPhone / iPad' : 'Install Tween Studio Offline'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close"
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a2e38] text-slate-500 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isInIframe && (
                <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200 space-y-2 leading-relaxed">
                  <p>
                    Browsers block 1-click app install while inside an embedded preview frame. Open Tween Studio in its own browser tab to trigger direct installation:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white font-semibold cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>Open Tab</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                      <span>{copiedUrl ? 'Copied!' : 'Copy Link'}</span>
                    </button>
                  </div>
                </div>
              )}

              {isIOS ? (
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                      1
                    </span>
                    <span>
                      In <strong>Safari</strong>, tap the{' '}
                      <Share className="inline w-3.5 h-3.5 mx-0.5 text-blue-500" />{' '}
                      <strong>Share</strong> button in the browser toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                      2
                    </span>
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                      3
                    </span>
                    <span>
                      Open <strong>TweenStudio</strong> from your home screen — it runs fullscreen and offline.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                      1
                    </span>
                    <span>
                      {isAndroid ? (
                        <>
                          In <strong>Chrome / Edge / Samsung Internet</strong>, tap the{' '}
                          <MoreVertical className="inline w-3.5 h-3.5 mx-0.5 text-slate-500" />{' '}
                          browser menu.
                        </>
                      ) : (
                        <>
                          In <strong>Chrome or Edge</strong>, click the install icon in the address bar or open the{' '}
                          <MoreVertical className="inline w-3.5 h-3.5 mx-0.5 text-slate-500" />{' '}
                          browser menu.
                        </>
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                      2
                    </span>
                    <span>
                      Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                      3
                    </span>
                    <span>
                      All drawings, keyframes, and audio tracks save offline automatically on your device.
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full h-8 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white text-xs font-semibold cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        title="Install Tween Studio for offline use"
        aria-label="Install App"
        className={`inline-flex items-center justify-center gap-1.5 h-8 ${compactMobile ? 'w-8 sm:w-auto sm:px-2.5' : 'px-2.5'} rounded-lg text-xs font-semibold border border-blue-500/45 bg-blue-500/12 text-blue-600 dark:text-blue-300 hover:bg-blue-500/20 cursor-pointer transition whitespace-nowrap shrink-0`}
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        {renderLabel()}
      </button>

      {guideModal}
    </>
  );
};
