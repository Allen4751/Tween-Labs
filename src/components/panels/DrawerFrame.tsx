import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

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
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ignoreOutside) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (boxRef.current && boxRef.current.contains(target)) return;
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
  }, [onClose, ignoreOutside]);

  const useSheet = mobileSheet && !ignoreOutside;

  return (
    <>
      <div
        ref={boxRef}
        data-wheel-scope="true"
        className={`fixed inset-x-2 sm:inset-x-auto sm:right-3 group-data-[inspector=open]/app:md:right-[16.75rem] group-data-[inspector=open]/app:lg:right-[18.75rem] group-data-[inspector=open]/app:xl:right-[20.75rem] ${
          useSheet
            ? 'top-[52px] sm:top-auto bottom-2 sm:bottom-[calc(var(--timeline-h,140px)+8px)] max-h-[calc(100dvh-60px)] sm:max-h-[calc(100dvh-var(--timeline-h,140px)-62px)]'
            : 'bottom-[calc(var(--timeline-h,140px)+8px)] max-h-[calc(100dvh-var(--timeline-h,140px)-62px)]'
        } z-40 w-auto ${widthClass} max-w-[calc(100vw-1rem)] sm:max-w-[calc(100vw-5.75rem)] group-data-[inspector=open]/app:md:max-w-[calc(100vw-22.5rem)] group-data-[inspector=open]/app:lg:max-w-[calc(100vw-24.5rem)] group-data-[inspector=open]/app:xl:max-w-[calc(100vw-26.5rem)] flex flex-col rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700/90 shadow-2xl overflow-hidden`}
      >
        <div className="px-3.5 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 gap-2 bg-slate-50/70 dark:bg-[#141519]/50">
          <div className="min-w-0">
            <h3 className="text-xs font-bold tracking-wide text-slate-900 dark:text-white truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>}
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
