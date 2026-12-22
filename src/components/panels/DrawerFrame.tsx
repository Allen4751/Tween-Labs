import React, { useEffect } from 'react';
import { GripHorizontal, X } from 'lucide-react';
import { useDraggablePanel } from '../../hooks/useDraggablePanel';

interface DrawerFrameProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  widthClass?: string;
  ignoreOutside?: boolean;
  mobileSheet?: boolean;
  stickyTop?: React.ReactNode;
  children: React.ReactNode;
}

export const DrawerFrame: React.FC<DrawerFrameProps> = ({
  title,
  subtitle,
  onClose,
  widthClass = 'sm:w-[410px]',
  ignoreOutside = false,
  mobileSheet = false,
  stickyTop,
  children,
}) => {
  const persistKey = `tw-drawer-pos-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
  const { panelRef, panelStyle, dragHandleProps, dragging } = useDraggablePanel({ persistKey });

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ignoreOutside) return;
      if (document.body.dataset.dockDragging === '1') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current && panelRef.current.contains(target)) return;
      if (target.closest('[data-drawer-btn]')) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, ignoreOutside, panelRef]);

  const useSheet = mobileSheet && !ignoreOutside;

  return (
    <>
      <div
        ref={panelRef}
        style={panelStyle}
        data-wheel-scope="true"
        data-floating-dock="true"
        className={`fixed inset-x-2 sm:inset-x-auto sm:right-3 group-data-[inspector=open]/app:md:right-[16.75rem] group-data-[inspector=open]/app:lg:right-[18.75rem] group-data-[inspector=open]/app:xl:right-[20.75rem] ${
          useSheet
            ? 'top-[52px] sm:top-auto bottom-2 sm:bottom-[calc(var(--timeline-h,140px)+8px)] max-h-[calc(100dvh-60px)] sm:max-h-[calc(100dvh-var(--timeline-h,140px)-62px)]'
            : 'bottom-[calc(var(--timeline-h,140px)+8px)] max-h-[calc(100dvh-var(--timeline-h,140px)-62px)]'
        } z-40 w-auto ${widthClass} max-w-[calc(100vw-1rem)] sm:max-w-[calc(100vw-5.75rem)] group-data-[inspector=open]/app:md:max-w-[calc(100vw-22.5rem)] group-data-[inspector=open]/app:lg:max-w-[calc(100vw-24.5rem)] group-data-[inspector=open]/app:xl:max-w-[calc(100vw-26.5rem)] flex flex-col rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700/90 overflow-hidden ${
          dragging ? 'shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-[#e8472f]/40' : 'shadow-2xl'
        }`}
      >
        <div
          {...dragHandleProps}
          className="px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 gap-2 bg-slate-50/80 dark:bg-[#141519]/65 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold tracking-wide text-slate-900 dark:text-white truncate">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="p-1.5 sm:p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#2a2e38] text-slate-500 cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {stickyTop && (
          <div className="shrink-0 max-h-[42%] overflow-y-auto studio-scroll px-3 sm:px-4 py-2 sm:py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#141519]/75 text-xs">
            {stickyTop}
          </div>
        )}
        <div data-wheel-body="true" className="flex-1 min-h-0 p-3 sm:p-4 overflow-y-auto overscroll-contain studio-scroll space-y-3 text-xs">
          {children}
        </div>
      </div>
    </>
  );
};
