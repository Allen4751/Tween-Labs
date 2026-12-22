import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  GripHorizontal,
  Lightbulb,
  Search,
  X,
} from 'lucide-react';
import {
  DOC_SECTIONS,
  DOC_VERSION,
  buildDocumentationHtml,
  buildDocumentationMarkdown,
  type DocBlock,
  type DocSection,
} from '../../data/documentation';
import { triggerDownload } from '../../utils/encoders';
import { useDraggablePanel } from '../../hooks/useDraggablePanel';

interface DocumentationModalProps {
  onClose: () => void;
}

function sectionText(sec: DocSection): string {
  const parts = [sec.title, sec.badge, sec.summary];
  for (const b of sec.blocks) {
    if (b.type === 'p' || b.type === 'h3') parts.push(b.text);
    else if (b.type === 'bullets') parts.push(...b.items);
    else if (b.type === 'steps') b.items.forEach((s) => parts.push(s.title, s.detail));
    else if (b.type === 'table') {
      parts.push(...b.table.headers);
      b.table.rows.forEach((r) => parts.push(...r));
    } else if (b.type === 'tip') parts.push(b.title, b.text);
    else if (b.type === 'code') parts.push(b.caption || '', b.code);
  }
  return parts.join(' ').toLowerCase();
}

const BlockRenderer: React.FC<{ block: DocBlock }> = ({ block }) => {
  switch (block.type) {
    case 'p':
      return <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed">{block.text}</p>;
    case 'h3':
      return (
        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-200/80 dark:border-slate-800 first:border-t-0 first:pt-0">
          {block.text}
        </h3>
      );
    case 'bullets':
      return (
        <ul className="space-y-1.5 pl-4 list-disc text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed">
          {block.items.map((item, idx) => {
            const colonIdx = item.indexOf(': ');
            const dashIdx = item.indexOf(' — ');
            const splitAt =
              colonIdx > 0 && colonIdx < 42 ? colonIdx : dashIdx > 0 && dashIdx < 42 ? dashIdx : -1;
            if (splitAt > 0) {
              return (
                <li key={idx}>
                  <strong className="font-semibold text-slate-900 dark:text-white">{item.slice(0, splitAt)}</strong>
                  {item.slice(splitAt)}
                </li>
              );
            }
            return <li key={idx}>{item}</li>;
          })}
        </ul>
      );
    case 'steps':
      return (
        <ol className="space-y-2">
          {block.items.map((st, idx) => (
            <li
              key={idx}
              className="flex gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#141519] border border-slate-200 dark:border-slate-800"
            >
              <span className="w-5 h-5 rounded-full bg-[#e8472f] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <div className="min-w-0 space-y-0.5">
                <div className="font-semibold text-xs sm:text-[13px] text-slate-900 dark:text-white">{st.title}</div>
                <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{st.detail}</div>
              </div>
            </li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <>
          {/* Mobile stacked layout: zero horizontal scroll trapping */}
          <div className="sm:hidden rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {block.table.rows.map((row, rIdx) => (
              <div key={rIdx} className="p-2.5 bg-white dark:bg-[#1c1e24]/60 space-y-1.5 text-xs">
                <div className="font-bold text-slate-900 dark:text-white leading-snug">
                  {row[0]}
                </div>
                {row.slice(1).map((cell, cIdx) => (
                  <div key={cIdx} className="flex flex-col gap-0.5 leading-relaxed">
                    {block.table.headers[cIdx + 1] && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {block.table.headers[cIdx + 1]}
                      </span>
                    )}
                    <span className="text-slate-600 dark:text-slate-300 break-words">{cell}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Tablet / Desktop table layout */}
          <div className="hidden sm:block overflow-x-auto overflow-y-hidden touch-pan-x touch-pan-y rounded-xl border border-slate-200 dark:border-slate-800 studio-scroll">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 dark:bg-[#141519] border-b border-slate-200 dark:border-slate-800">
                  {block.table.headers.map((h) => (
                    <th key={h} className="px-3 py-2 font-bold text-slate-900 dark:text-white">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {block.table.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="bg-white dark:bg-[#1c1e24]/60">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-3 py-2 align-top leading-relaxed ${
                          cIdx === 0
                            ? 'font-semibold text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    case 'tip':
      return (
        <div className="flex gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs leading-relaxed">
          <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="font-bold text-slate-900 dark:text-white">{block.title}</div>
            <div className="text-slate-700 dark:text-slate-200">{block.text}</div>
          </div>
        </div>
      );
    case 'code':
      return (
        <div className="space-y-1">
          {block.caption && (
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{block.caption}</div>
          )}
          <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 border border-slate-800 whitespace-pre-wrap break-words sm:whitespace-pre overflow-x-auto overflow-y-hidden touch-pan-x touch-pan-y font-mono-num text-[11px] leading-relaxed studio-scroll">
            <code>{block.code}</code>
          </pre>
        </div>
      );
  }
};

export const DocumentationModal: React.FC<DocumentationModalProps> = ({ onClose }) => {
  const { panelRef, panelStyle, dragHandleProps, dragging } = useDraggablePanel();
  const [activeId, setActiveId] = useState<string>(DOC_SECTIONS[0].id);
  const [query, setQuery] = useState('');
  const [downloadedNotice, setDownloadedNotice] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const indexed = useMemo(
    () => DOC_SECTIONS.map((sec) => ({ sec, text: sectionText(sec) })),
    [],
  );

  const trimmed = query.trim().toLowerCase();
  const matchedSections = useMemo(() => {
    if (!trimmed) return DOC_SECTIONS;
    return indexed.filter((item) => item.text.includes(trimmed)).map((item) => item.sec);
  }, [indexed, trimmed]);

  const activeIndex = Math.max(
    0,
    DOC_SECTIONS.findIndex((s) => s.id === activeId),
  );
  const activeSection = DOC_SECTIONS[activeIndex] || DOC_SECTIONS[0];

  const selectSection = (id: string) => {
    setActiveId(id);
    if (contentRef.current) contentRef.current.scrollTop = 0;
  };

  const handleDownloadHtml = () => {
    const html = buildDocumentationHtml();
    triggerDownload(
      'Tween-Studio-Documentation.html',
      new Blob([html], { type: 'text/html;charset=utf-8' }),
    );
    setDownloadedNotice('Downloaded HTML Manual');
    setTimeout(() => setDownloadedNotice(null), 2600);
  };

  const handleDownloadMarkdown = () => {
    const md = buildDocumentationMarkdown();
    triggerDownload(
      'Tween-Studio-Documentation.md',
      new Blob([md], { type: 'text/markdown;charset=utf-8' }),
    );
    setDownloadedNotice('Downloaded Markdown (.md)');
    setTimeout(() => setDownloadedNotice(null), 2600);
  };

  return (
    <div
      data-wheel-scope="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        style={panelStyle}
        data-floating-dock="true"
        className={`w-full max-w-4xl h-[92dvh] sm:h-[86dvh] flex flex-col rounded-2xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 overflow-hidden text-xs ${
          dragging ? 'shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-[#e8472f]/40' : 'shadow-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header + Download Documentation Actions */}
        <div
          {...dragHandleProps}
          className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/70 dark:bg-[#141519]/60 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
            <div className="w-8 h-8 rounded-lg bg-[#e8472f]/15 text-[#e8472f] flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Tween Studio Documentation
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {downloadedNotice || DOC_VERSION}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={handleDownloadHtml}
              title="Download full offline HTML manual (supports Save as PDF)"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white text-xs font-semibold shadow-sm cursor-pointer transition whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Download</span>
              <span className="hidden sm:inline">Download Guide (.html)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              title="Download Markdown documentation (.md)"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a2e38] text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>.md</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close documentation"
              className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-[#2a2e38] text-slate-500 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Mobile Section Strip */}
        <div className="px-3.5 sm:px-4 py-2 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documentation (e.g. onion skin, IK rig, tween, lip sync, export)…"
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-xs text-slate-900 dark:text-white outline-none focus:border-[#e8472f]"
            />
          </div>

          {!trimmed && (
            <div className="md:hidden flex items-center gap-1 overflow-x-auto overflow-y-hidden touch-pan-x pb-0.5 studio-scroll">
              {DOC_SECTIONS.map((sec) => {
                const active = sec.id === activeSection.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => selectSection(sec.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition ${
                      active
                        ? 'bg-[#e8472f] border-[#e8472f] text-white'
                        : 'bg-slate-50 dark:bg-[#141519] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sec.shortTitle}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Main Body: Desktop TOC Sidebar + Reading Pane */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {!trimmed && (
            <nav
              aria-label="Documentation chapters"
              className="hidden md:flex w-56 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#141519]/40 p-2.5 flex-col gap-1 overflow-y-auto studio-scroll"
            >
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Chapters ({DOC_SECTIONS.length})
              </div>
              {DOC_SECTIONS.map((sec) => {
                const active = sec.id === activeSection.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => selectSection(sec.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition ${
                      active
                        ? 'bg-[#e8472f]/12 text-[#e8472f] font-bold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#22252d] font-medium'
                    }`}
                  >
                    <span className="truncate text-xs">{sec.shortTitle}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 shrink-0">
                      {sec.badge}
                    </span>
                  </button>
                );
              })}
            </nav>
          )}

          <div ref={contentRef} data-wheel-body="true" className="flex-1 min-w-0 overflow-y-auto overscroll-y-contain touch-pan-y p-3.5 sm:p-5 space-y-4 studio-scroll">
            {trimmed ? (
              matchedSections.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                  <div className="font-bold text-slate-800 dark:text-white">No matching sections found</div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Try keywords like &ldquo;tween&rdquo;, &ldquo;layer&rdquo;, &ldquo;rig&rdquo;, &ldquo;audio&rdquo;, or &ldquo;export&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="h-7 px-3 rounded-lg bg-[#e8472f] text-white font-semibold cursor-pointer"
                  >
                    Clear Search
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Showing {matchedSections.length} matching {matchedSections.length === 1 ? 'chapter' : 'chapters'}
                  </div>
                  {matchedSections.map((sec) => (
                    <article
                      key={sec.id}
                      className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#141519]/40 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                          {sec.title}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            setQuery('');
                            selectSection(sec.id);
                          }}
                          className="text-[11px] font-semibold text-[#e8472f] hover:underline cursor-pointer"
                        >
                          Open Chapter
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{sec.summary}</p>
                      <div className="space-y-3">
                        {sec.blocks.map((block, idx) => (
                          <BlockRenderer key={idx} block={block} />
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : (
              <>
                <div className="space-y-1.5">
                  <span className="inline-block px-2 py-0.5 rounded bg-[#e8472f]/12 text-[#e8472f] text-[10px] font-bold uppercase tracking-wider">
                    {activeSection.badge}
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    {activeSection.title}
                  </h2>
                  <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {activeSection.summary}
                  </p>
                </div>

                <div className="space-y-3">
                  {activeSection.blocks.map((block, idx) => (
                    <BlockRenderer key={idx} block={block} />
                  ))}
                </div>

                {/* Prev / Next Chapter Footer */}
                <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => selectSection(DOC_SECTIONS[activeIndex - 1].id)}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#22252d] text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:pointer-events-none cursor-pointer font-medium"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                  <span className="text-[11px] font-mono-num text-slate-400">
                    {activeIndex + 1} / {DOC_SECTIONS.length}
                  </span>
                  <button
                    type="button"
                    disabled={activeIndex >= DOC_SECTIONS.length - 1}
                    onClick={() => selectSection(DOC_SECTIONS[activeIndex + 1].id)}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#e8472f] hover:bg-[#d13b24] text-white disabled:opacity-40 disabled:pointer-events-none cursor-pointer font-semibold"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
