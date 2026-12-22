import React, { useEffect, useRef } from 'react';
import type { StudioEngine } from '../../engine/studioEngine';
import type { Point } from '../../types/studio';
import { formatRulerLabel, pickRulerStep } from './rulerMath';

interface DesktopRulersProps {
  engine: StudioEngine;
  children: React.ReactNode;
}

const RULER_SIZE = 22;

function getRulerColors() {
  const dark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  return dark
    ? {
        bg: '#1a1c22',
        span: '#242731',
        border: 'rgba(255,255,255,0.1)',
        tick: 'rgba(203,213,225,0.55)',
        minor: 'rgba(148,163,184,0.28)',
        text: '#cbd5e1',
        marker: '#e8472f',
      }
    : {
        bg: '#f1f5f9',
        span: '#ffffff',
        border: '#cbd5e1',
        tick: '#64748b',
        minor: '#94a3b8',
        text: '#334155',
        marker: '#e8472f',
      };
}

export const DesktopRulers: React.FC<DesktopRulersProps> = ({ engine, children }) => {
  const topRef = useRef<HTMLCanvasElement>(null);
  const leftRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef<Point | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const draw = () => {
      rafRef.current = null;
      const metrics = engine.getViewportMetrics();
      const { panX, panY, zoom, W, H } = metrics;
      const { major, minor } = pickRulerStep(zoom);
      const colors = getRulerColors();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const hover = hoverRef.current;

      // Horizontal (top) ruler
      const topCanvas = topRef.current;
      if (topCanvas) {
        const w = topCanvas.clientWidth;
        const h = topCanvas.clientHeight;
        if (w > 0 && h > 0) {
          if (topCanvas.width !== Math.round(w * dpr) || topCanvas.height !== Math.round(h * dpr)) {
            topCanvas.width = Math.round(w * dpr);
            topCanvas.height = Math.round(h * dpr);
          }
          const ctx = topCanvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = colors.bg;
            ctx.fillRect(0, 0, w, h);

            // Highlight active canvas bounds [0..W]
            const x0 = panX;
            const x1 = panX + W * zoom;
            const sx0 = Math.max(0, x0);
            const sx1 = Math.min(w, x1);
            if (sx1 > sx0) {
              ctx.fillStyle = colors.span;
              ctx.fillRect(sx0, 0, sx1 - sx0, h);
            }

            // Bottom hairline
            ctx.fillStyle = colors.border;
            ctx.fillRect(0, h - 1, w, 1);

            const startVal = Math.floor((0 - panX) / (zoom * minor)) * minor;
            const endVal = Math.ceil((w - panX) / (zoom * minor)) * minor;

            ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';

            for (let v = startVal; v <= endVal; v += minor) {
              const px = Math.round(panX + v * zoom) + 0.5;
              if (px < -1 || px > w + 1) continue;
              const isMajor = Math.abs(v % major) < 0.001 || Math.abs(major - Math.abs(v % major)) < 0.001;
              if (isMajor) {
                ctx.strokeStyle = colors.tick;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(px, h - 11);
                ctx.lineTo(px, h - 1);
                ctx.stroke();
                ctx.fillStyle = colors.text;
                ctx.fillText(formatRulerLabel(v), px + 3, 2);
              } else {
                ctx.strokeStyle = colors.minor;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(px, h - 5);
                ctx.lineTo(px, h - 1);
                ctx.stroke();
              }
            }

            // Live cursor hairline
            if (hover && Number.isFinite(hover.x)) {
              const hx = Math.round(panX + hover.x * zoom) + 0.5;
              if (hx >= 0 && hx <= w) {
                ctx.strokeStyle = colors.marker;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(hx, 0);
                ctx.lineTo(hx, h);
                ctx.stroke();
              }
            }
          }
        }
      }

      // Vertical (left) ruler
      const leftCanvas = leftRef.current;
      if (leftCanvas) {
        const w = leftCanvas.clientWidth;
        const h = leftCanvas.clientHeight;
        if (w > 0 && h > 0) {
          if (leftCanvas.width !== Math.round(w * dpr) || leftCanvas.height !== Math.round(h * dpr)) {
            leftCanvas.width = Math.round(w * dpr);
            leftCanvas.height = Math.round(h * dpr);
          }
          const ctx = leftCanvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = colors.bg;
            ctx.fillRect(0, 0, w, h);

            // Highlight active canvas bounds [0..H]
            const y0 = panY;
            const y1 = panY + H * zoom;
            const sy0 = Math.max(0, y0);
            const sy1 = Math.min(h, y1);
            if (sy1 > sy0) {
              ctx.fillStyle = colors.span;
              ctx.fillRect(0, sy0, w, sy1 - sy0);
            }

            // Right hairline
            ctx.fillStyle = colors.border;
            ctx.fillRect(w - 1, 0, 1, h);

            const startVal = Math.floor((0 - panY) / (zoom * minor)) * minor;
            const endVal = Math.ceil((h - panY) / (zoom * minor)) * minor;

            ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';

            for (let v = startVal; v <= endVal; v += minor) {
              const py = Math.round(panY + v * zoom) + 0.5;
              if (py < -1 || py > h + 1) continue;
              const isMajor = Math.abs(v % major) < 0.001 || Math.abs(major - Math.abs(v % major)) < 0.001;
              if (isMajor) {
                ctx.strokeStyle = colors.tick;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(w - 11, py);
                ctx.lineTo(w - 1, py);
                ctx.stroke();

                ctx.save();
                ctx.translate(2, py + 3);
                ctx.rotate(Math.PI / 2);
                ctx.fillStyle = colors.text;
                ctx.fillText(formatRulerLabel(v), 0, -9);
                ctx.restore();
              } else {
                ctx.strokeStyle = colors.minor;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(w - 5, py);
                ctx.lineTo(w - 1, py);
                ctx.stroke();
              }
            }

            // Live cursor hairline
            if (hover && Number.isFinite(hover.y)) {
              const hy = Math.round(panY + hover.y * zoom) + 0.5;
              if (hy >= 0 && hy <= h) {
                ctx.strokeStyle = colors.marker;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(0, hy);
                ctx.lineTo(w, hy);
                ctx.stroke();
              }
            }
          }
        }
      }
    };

    const schedule = () => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(draw);
    };

    schedule();
    const unsubVp = engine.subscribeViewport(schedule);
    const unsubHover = engine.subscribeHover((pt) => {
      hoverRef.current = pt;
      schedule();
    });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (ro && topRef.current) ro.observe(topRef.current);
    if (ro && leftRef.current) ro.observe(leftRef.current);

    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(schedule)
        : null;
    if (mo) {
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }

    return () => {
      unsubVp();
      unsubHover();
      ro?.disconnect();
      mo?.disconnect();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [engine]);

  return (
    <div
      className="flex-1 min-w-0 min-h-0 grid overflow-hidden relative"
      style={{
        gridTemplateColumns: `${RULER_SIZE}px minmax(0, 1fr)`,
        gridTemplateRows: `${RULER_SIZE}px minmax(0, 1fr)`,
      }}
    >
      {/* Top-left origin corner */}
      <button
        type="button"
        onClick={() => engine.fitZoom(true)}
        title="Canvas units: pixels (click to Fit canvas)"
        aria-label="Fit canvas"
        className="w-full h-full flex items-center justify-center text-[9px] font-mono font-semibold select-none cursor-pointer bg-slate-100 dark:bg-[#1a1c22] text-slate-500 dark:text-slate-400 hover:text-[#e8472f] border-r border-b border-slate-300 dark:border-white/10 transition-colors"
      >
        px
      </button>

      {/* Top horizontal ruler */}
      <div
        onDoubleClick={() => engine.fitZoom(true)}
        title="Horizontal ruler (double-click to Fit canvas)"
        className="w-full h-full overflow-hidden bg-slate-100 dark:bg-[#1a1c22] select-none"
      >
        <canvas ref={topRef} className="w-full h-full block" />
      </div>

      {/* Left vertical ruler */}
      <div
        onDoubleClick={() => engine.fitZoom(true)}
        title="Vertical ruler (double-click to Fit canvas)"
        className="w-full h-full overflow-hidden bg-slate-100 dark:bg-[#1a1c22] select-none"
      >
        <canvas ref={leftRef} className="w-full h-full block" />
      </div>

      {/* Canvas stage container */}
      <div className="min-w-0 min-h-0 flex relative overflow-hidden">{children}</div>
    </div>
  );
};
