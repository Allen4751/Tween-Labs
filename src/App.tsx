import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Layers, Loader2, SlidersHorizontal, WifiOff } from 'lucide-react';
import { StudioEngine } from './engine/studioEngine';
import type { Point, ProjectMeta, ThemeMode, VideoImportInfo } from './types/studio';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  applyLiveAppUpdate,
  dismissAppUpdateBanner,
  getAppUpdateStatus,
  subscribeAppUpdateStatus,
} from './utils/appUpdates';
import { subscribeDesktopMenuActions } from './utils/desktopBridge';
import { installGlobalWheelScroll } from './utils/wheelScroll';
import { TopBar } from './components/TopBar';
import { ToolRail } from './components/ToolRail';
import { MobileFloatingTools } from './components/MobileFloatingTools';
import { CanvasStage } from './components/CanvasStage';
import { RightInspector, type InspectorTab } from './components/RightInspector';
import { TimelineDock, type ActiveDrawer } from './components/TimelineDock';
import { StudioHubModal } from './components/panels/StudioHubModal';
import { LipSyncDrawer, MultiAudioDrawer, SoundDrawer } from './components/panels/SoundAndAudioDrawers';
import { CameraDrawer, FxDrawer, LoopTweenDrawer, TemplatesDrawer } from './components/panels/AnimationToolDrawers';
import { StickRigDrawer } from './components/panels/RigAndCharacterDrawers';
import { CharacterStudioDrawer } from './components/panels/CharacterStudioDrawer';
import { ScriptStudioDrawer } from './components/panels/ScriptStudioDrawer';
import { AiBridgeDrawer } from './components/panels/AiBridgeDrawer';
import { AssetsDrawer, SfxDrawer } from './components/panels/LibraryAndSfxDrawers';
import {
  CanvasSizeModal,
  ClearAllProjectsModal,
  DesktopAppModal,
  HelpModal,
  ProjectsModal,
  ShortcutsModal,
  SpeechBubbleModal,
  TextToolModal,
  VideoImportModal,
} from './components/panels/WorkspaceModals';
import { ExportSettingsModal, FullscreenPreviewModal } from './components/panels/ExportAndPreviewModals';
import { DesktopMenuBar } from './components/desktop/DesktopMenuBar';
import { DesktopStandardBar } from './components/desktop/DesktopStandardBar';
import { DesktopPropertyBar } from './components/desktop/DesktopPropertyBar';
import { DesktopToolbox } from './components/desktop/DesktopToolbox';
import { DesktopRulers } from './components/desktop/DesktopRulers';
import { DesktopColorDock } from './components/desktop/DesktopColorDock';
import { DesktopPageBar } from './components/desktop/DesktopPageBar';
import { ResizeHandle } from './components/ResizeHandle';
import {
  DEFAULT_PANEL_SIZES,
  PANEL_SIZE_LIMITS,
  loadPanelSizes,
  savePanelSizes,
  type PanelSizes,
} from './utils/panelSizes';

import { StartScreen, type StartProjectConfig } from './components/StartScreen';

export type UiMode = 'minimal' | 'classic' | 'desktop';

export default function App() {
  const engineRef = useRef<StudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new StudioEngine();
  }
  const engine = engineRef.current;

  const snap = useSyncExternalStore(engine.subscribe, engine.getSnapshot);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('tw-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>(null);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [canvasSizeOpen, setCanvasSizeOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [desktopModalOpen, setDesktopModalOpen] = useState(false);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [studioHubOpen, setStudioHubOpen] = useState(false);
  const [showStartScreen, setShowStartScreen] = useState(true);
  const [hasEnteredWorkspace, setHasEnteredWorkspace] = useState(false);
  const [savedProjects, setSavedProjects] = useState<ProjectMeta[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const showStartScreenRef = useRef(true);
  const hasEnteredRef = useRef(false);
  showStartScreenRef.current = showStartScreen;
  hasEnteredRef.current = hasEnteredWorkspace;
  const [uiMode, setUiMode] = useState<UiMode>(() => {
    try {
      const saved = localStorage.getItem('tw-ui-mode');
      if (saved === 'minimal' || saved === 'classic' || saved === 'desktop') return saved;
    } catch {
      // ignore storage errors
    }
    return typeof window !== 'undefined' && window.innerWidth < 768 ? 'minimal' : 'classic';
  });
  const [deskShowThumbnails, setDeskShowThumbnails] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tw-desk-thumbs') === '1';
    } catch {
      return false;
    }
  });
  const [panelSizes, setPanelSizes] = useState<PanelSizes>(() => loadPanelSizes());
  const updatePanelSize = <K extends keyof PanelSizes>(key: K, val: number) => {
    setPanelSizes((prev) => (prev[key] === val ? prev : { ...prev, [key]: val }));
  };
  const commitPanelSize = <K extends keyof PanelSizes>(key: K, val: number) => {
    setPanelSizes((prev) => {
      const next = { ...prev, [key]: val };
      savePanelSizes(next);
      return next;
    });
  };
  const [maxFrameHeight, setMaxFrameHeight] = useState(() =>
    typeof window === 'undefined'
      ? PANEL_SIZE_LIMITS.frameHeight.max
      : Math.max(
          PANEL_SIZE_LIMITS.frameHeight.min,
          Math.min(PANEL_SIZE_LIMITS.frameHeight.max, Math.floor(window.innerHeight * 0.28)),
        ),
  );
  useEffect(() => {
    const syncMaxFrame = () => {
      const next = Math.max(
        PANEL_SIZE_LIMITS.frameHeight.min,
        Math.min(PANEL_SIZE_LIMITS.frameHeight.max, Math.floor(window.innerHeight * 0.28)),
      );
      setMaxFrameHeight((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('resize', syncMaxFrame);
    return () => window.removeEventListener('resize', syncMaxFrame);
  }, []);
  const effectiveFrameHeight = Math.min(panelSizes.frameHeight, maxFrameHeight);
  const [inspectorOpen, setInspectorOpen] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem('tw-ui-mode');
      const mode: UiMode =
        saved === 'minimal' || saved === 'classic' || saved === 'desktop'
          ? saved
          : window.innerWidth < 768
            ? 'minimal'
            : 'classic';
      return (mode === 'classic' || mode === 'desktop') && window.innerWidth >= 768;
    } catch {
      return window.innerWidth >= 768;
    }
  });
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 768 ? 'split' : 'layers'
  );
  const [textModalPos, setTextModalPos] = useState<Point | null>(null);
  const [bubbleModalPos, setBubbleModalPos] = useState<Point | null>(null);
  const [videoPrompt, setVideoPrompt] = useState<{
    info: VideoImportInfo;
    resolve: (c: { fps: number; audio: boolean; start: number; dur: number } | null) => void;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const timelineWrapRef = useRef<HTMLDivElement>(null);
  const mediaTriggerRef = useRef<{ image: () => void; video: () => void } | null>(null);
  const isOnline = useOnlineStatus();
  const [offlineDismissed, setOfflineDismissed] = useState(false);
  const updateStatus = useSyncExternalStore(subscribeAppUpdateStatus, getAppUpdateStatus);

  useEffect(() => {
    if (showStartScreen) return;
    const tl = timelineWrapRef.current;
    const root = rootRef.current;
    if (!tl || !root) return;
    const syncHeight = () => {
      const h = Math.round(tl.getBoundingClientRect().height);
      if (h > 0) root.style.setProperty('--timeline-h', `${h}px`);
    };
    syncHeight();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncHeight);
      return () => window.removeEventListener('resize', syncHeight);
    }
    const ro = new ResizeObserver(syncHeight);
    ro.observe(tl);
    return () => ro.disconnect();
  }, [showStartScreen]);

  useEffect(() => {
    if (isOnline) setOfflineDismissed(false);
  }, [isOnline]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#141519' : '#ffffff');
    try {
      localStorage.setItem('tw-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const syncThemeFromStorage = () => {
      try {
        const stored = localStorage.getItem('tw-theme') === 'light' ? 'light' : 'dark';
        setTheme((prev) => (prev === stored ? prev : stored));
        const root = document.documentElement;
        if (stored === 'dark') root.classList.add('dark');
        else root.classList.remove('dark');
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', stored === 'dark' ? '#141519' : '#ffffff');
      } catch {
        // ignore
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        engine.pauseForBackground();
      } else {
        syncThemeFromStorage();
        engine.resumeFromBackground();
      }
    };

    const onPageHide = () => {
      engine.pauseForBackground();
    };

    const onPageShow = () => {
      syncThemeFromStorage();
      engine.resumeFromBackground();
    };

    const onBlur = () => {
      engine.resetTransientInputs();
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'tw-theme') syncThemeFromStorage();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('blur', onBlur);
    window.addEventListener('storage', onStorage);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('storage', onStorage);
    };
  }, [engine]);

  useEffect(() => {
    engine.onToast = (msg) => {
      setToastMsg(msg);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToastMsg(null), 2600);
    };
    engine.onTextRequest = (pos) => {
      setTextModalPos(pos);
    };
    engine.onBubbleRequest = (pos) => {
      setBubbleModalPos(pos);
    };
    engine.onVideoDialog = (info) => {
      return new Promise((resolve) => {
        setVideoPrompt({ info, resolve });
      });
    };
    let mounted = true;
    setLoadingProjects(true);
    void engine
      .listSavedProjectsReadOnly()
      .then((list) => {
        if (mounted) setSavedProjects(list);
      })
      .catch(() => {
        if (mounted) setSavedProjects([]);
      })
      .finally(() => {
        if (mounted) setLoadingProjects(false);
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (showStartScreenRef.current) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === '?' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        setShortcutsOpen((v) => !v);
        return;
      }
      engine.handleKeyDown(e);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (showStartScreenRef.current) return;
      engine.handleKeyUp(e);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasEnteredRef.current && engine.saveStatus !== 'saved') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    const unsubDesktopMenu = subscribeDesktopMenuActions((action) => {
      switch (action) {
        case 'new':
          void engine.listSavedProjectsReadOnly().then(setSavedProjects).catch(() => {});
          setShowStartScreen(true);
          break;
        case 'open':
          void engine.openDiskProject();
          break;
        case 'save':
          void engine.saveDiskProject(false);
          break;
        case 'save-as':
          void engine.saveDiskProject(true);
          break;
        case 'export-png':
          engine.exportPng();
          break;
        case 'export-gif':
          void engine.exportGif();
          break;
        case 'export-mp4':
          void engine.exportVideo('mp4');
          break;
        case 'export-zip':
          void engine.exportPngZip();
          break;
        case 'undo':
          engine.undo();
          break;
        case 'redo':
          engine.redo();
          break;
        case 'play-toggle':
          engine.togglePlay();
          break;
        case 'shortcuts':
          setShortcutsOpen(true);
          break;
        case 'help':
          setHelpOpen(true);
          break;
      }
    });
    const unsubWheel = installGlobalWheelScroll();
    return () => {
      mounted = false;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('beforeunload', onBeforeUnload);
      unsubDesktopMenu();
      unsubWheel();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [engine]);

  useEffect(() => {
    if (!inspectorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && typeof window !== 'undefined' && window.innerWidth < 768) {
        setInspectorOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [inspectorOpen]);

  const handleSetUiMode = (next: UiMode) => {
    setUiMode(next);
    try {
      localStorage.setItem('tw-ui-mode', next);
    } catch {
      // ignore storage errors
    }
    if (next === 'minimal') {
      setInspectorOpen(false);
    } else if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setInspectorOpen(true);
    }
  };

  const toggleDeskThumbnails = () => {
    setDeskShowThumbnails((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tw-desk-thumbs', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const openInspectorTab = (tab: InspectorTab) => {
    setInspectorTab(tab);
    setInspectorOpen(true);
  };

  const isDesktop = uiMode === 'desktop';

  const scheduleFitZoom = () => {
    requestAnimationFrame(() => requestAnimationFrame(() => engine.fitZoom()));
  };

  const handleStartCreate = async (config: StartProjectConfig) => {
    handleSetUiMode(config.uiMode);
    await engine.createConfiguredProject({
      name: config.name,
      width: config.width,
      height: config.height,
      fps: config.fps,
      paperBg: config.paperBg,
      bgTemplateId: config.bgTemplateId,
      bgImageDataUrl: config.bgImageDataUrl,
      bgFit: config.bgFit,
      lockBackground: config.lockBackground,
    });
    setHasEnteredWorkspace(true);
    setShowStartScreen(false);
    scheduleFitZoom();
  };

  const handleStartOpenSaved = async (id: string): Promise<boolean> => {
    const ok = await engine.loadProj(id);
    if (ok) {
      setHasEnteredWorkspace(true);
      setShowStartScreen(false);
      scheduleFitZoom();
    }
    return ok;
  };

  const handleStartOpenFile = async (file: File) => {
    await engine.importProjectJson(file);
    setHasEnteredWorkspace(true);
    setShowStartScreen(false);
    scheduleFitZoom();
  };

  const handleStartDeleteSaved = async (id: string) => {
    await engine.deleteProject(id, false);
    const list = await engine.listSavedProjectsReadOnly().catch(() => []);
    setSavedProjects(list);
  };

  if (showStartScreen) {
    return (
      <>
        <StartScreen
          theme={theme}
          defaultUiMode={uiMode}
          savedProjects={savedProjects}
          loadingProjects={loadingProjects}
          canReturnToStudio={hasEnteredWorkspace}
          onReturnToStudio={() => setShowStartScreen(false)}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onCreateProject={handleStartCreate}
          onOpenProject={handleStartOpenSaved}
          onOpenProjectFile={handleStartOpenFile}
          onDeleteProject={handleStartDeleteSaved}
        />
        {toastMsg && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900/95 dark:bg-white/95 text-white dark:text-slate-900 text-xs font-semibold shadow-xl pointer-events-none max-w-[calc(100vw-2rem)] text-center">
            {toastMsg}
          </div>
        )}
      </>
    );
  }

  return (
    <div
      ref={rootRef}
      data-inspector={inspectorOpen ? 'open' : 'closed'}
      data-ui-mode={uiMode}
      className="group/app h-[100dvh] w-full flex flex-col bg-slate-50 dark:bg-[#141519] text-slate-900 dark:text-slate-100 overflow-hidden"
    >
      {isDesktop ? (
        <div className="shrink-0 flex flex-col">
          <DesktopMenuBar
            engine={engine}
            snap={snap}
            theme={theme}
            uiMode={uiMode}
            inspectorOpen={inspectorOpen}
            showThumbnails={deskShowThumbnails}
            onSetUiMode={handleSetUiMode}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onToggleInspector={() => setInspectorOpen((v) => !v)}
            onToggleThumbnails={toggleDeskThumbnails}
            onSelectDrawer={setActiveDrawer}
            onOpenProjects={() => setProjectsOpen(true)}
            onOpenCanvasSize={() => setCanvasSizeOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onOpenHelp={() => setHelpOpen(true)}
            onOpenDesktopApp={() => setDesktopModalOpen(true)}
            onRequestClearAll={() => setClearAllOpen(true)}
            onOpenExportSettings={() => setExportModalOpen(true)}
            onOpenFullscreenPreview={() => setPreviewOpen(true)}
            onOpenStudio={() => setStudioHubOpen(true)}
            mediaTriggerRef={mediaTriggerRef}
          />
          <DesktopStandardBar
            engine={engine}
            snap={snap}
            inspectorOpen={inspectorOpen}
            onToggleInspector={() => setInspectorOpen((v) => !v)}
            onOpenProjects={() => setProjectsOpen(true)}
            onOpenExportSettings={() => setExportModalOpen(true)}
            onOpenFullscreenPreview={() => setPreviewOpen(true)}
            onOpenStudio={() => setStudioHubOpen(true)}
            onImportImage={() => mediaTriggerRef.current?.image()}
            onImportVideo={() => mediaTriggerRef.current?.video()}
          />
          <DesktopPropertyBar
            engine={engine}
            snap={snap}
            onOpenCanvasSize={() => setCanvasSizeOpen(true)}
          />
        </div>
      ) : (
        <TopBar
          engine={engine}
          snap={snap}
          theme={theme}
          uiMode={uiMode}
          onSetUiMode={handleSetUiMode}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenProjects={() => setProjectsOpen(true)}
          onOpenCanvasSize={() => setCanvasSizeOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
          onOpenDesktopApp={() => setDesktopModalOpen(true)}
          onRequestClearAll={() => setClearAllOpen(true)}
          onOpenExportSettings={() => setExportModalOpen(true)}
          onOpenFullscreenPreview={() => setPreviewOpen(true)}
          onOpenStudio={() => setStudioHubOpen(true)}
          mediaTriggerRef={mediaTriggerRef}
        />
      )}

      <main className="flex-1 min-h-0 flex relative overflow-hidden">
        {uiMode === 'classic' && (
          <>
            <ToolRail engine={engine} snap={snap} uiMode={uiMode} widthPx={panelSizes.toolRailW} />
            <ResizeHandle
              axis="horizontal"
              value={panelSizes.toolRailW}
              min={PANEL_SIZE_LIMITS.toolRailW.min}
              max={PANEL_SIZE_LIMITS.toolRailW.max}
              defaultValue={DEFAULT_PANEL_SIZES.toolRailW}
              onChange={(v) => updatePanelSize('toolRailW', v)}
              onCommit={(v) => commitPanelSize('toolRailW', v)}
              label="Resize left tool rail"
            />
          </>
        )}
        {isDesktop && (
          <>
            <DesktopToolbox engine={engine} snap={snap} widthPx={panelSizes.deskToolW} />
            <ResizeHandle
              axis="horizontal"
              value={panelSizes.deskToolW}
              min={PANEL_SIZE_LIMITS.deskToolW.min}
              max={PANEL_SIZE_LIMITS.deskToolW.max}
              defaultValue={DEFAULT_PANEL_SIZES.deskToolW}
              onChange={(v) => updatePanelSize('deskToolW', v)}
              onCommit={(v) => commitPanelSize('deskToolW', v)}
              label="Resize left toolbox"
            />
          </>
        )}

        {isDesktop ? (
          <DesktopRulers engine={engine}>
            <CanvasStage
              engine={engine}
              snap={snap}
              uiMode={uiMode}
              inspectorOpen={inspectorOpen}
              onOpenInspectorProps={() => openInspectorTab(typeof window !== 'undefined' && window.innerWidth >= 768 ? 'split' : 'properties')}
            />
          </DesktopRulers>
        ) : (
          <CanvasStage
            engine={engine}
            snap={snap}
            uiMode={uiMode}
            inspectorOpen={inspectorOpen}
            onOpenInspectorProps={() => openInspectorTab(typeof window !== 'undefined' && window.innerWidth >= 768 ? 'split' : 'properties')}
          />
        )}

        {uiMode === 'minimal' && (
          <MobileFloatingTools
            engine={engine}
            snap={snap}
            onOpenProps={() => openInspectorTab('properties')}
            onLongPressHint={(msg) => engine.toast(msg)}
          />
        )}

        {/* Classic / Desk Desktop (md+) In-Flow Closeable & Resizable Inspector */}
        {inspectorOpen && (uiMode === 'classic' || isDesktop) && (
          <div className="hidden md:flex h-full shrink-0 items-stretch">
            <ResizeHandle
              axis="horizontal"
              invert
              value={panelSizes.inspectorW}
              min={PANEL_SIZE_LIMITS.inspectorW.min}
              max={PANEL_SIZE_LIMITS.inspectorW.max}
              defaultValue={DEFAULT_PANEL_SIZES.inspectorW}
              onChange={(v) => updatePanelSize('inspectorW', v)}
              onCommit={(v) => commitPanelSize('inspectorW', v)}
              label="Resize inspector sidebar"
            />
            <RightInspector
              engine={engine}
              snap={snap}
              activeTab={inspectorTab}
              widthPx={panelSizes.inspectorW}
              onChangeTab={setInspectorTab}
              onClose={() => setInspectorOpen(false)}
            />
          </div>
        )}

        {/* Desk Right Vertical Resizable Color Palette Dock */}
        {isDesktop && (
          <>
            <ResizeHandle
              axis="horizontal"
              invert
              value={panelSizes.deskColorW}
              min={PANEL_SIZE_LIMITS.deskColorW.min}
              max={PANEL_SIZE_LIMITS.deskColorW.max}
              defaultValue={DEFAULT_PANEL_SIZES.deskColorW}
              onChange={(v) => updatePanelSize('deskColorW', v)}
              onCommit={(v) => commitPanelSize('deskColorW', v)}
              label="Resize color palette dock"
            />
            <DesktopColorDock engine={engine} snap={snap} widthPx={panelSizes.deskColorW} />
          </>
        )}

        {/* Non-Blocking Resizable Slide-Over Inspector (always on Minimal, and < md on Classic / Desk) */}
        {inspectorOpen && (
          <div
            className={`${uiMode === 'minimal' ? 'flex' : 'flex md:hidden'} absolute right-0 top-0 bottom-0 z-30 shadow-2xl pointer-events-auto items-stretch`}
          >
            <ResizeHandle
              axis="horizontal"
              invert
              value={panelSizes.inspectorW}
              min={PANEL_SIZE_LIMITS.inspectorW.min}
              max={PANEL_SIZE_LIMITS.inspectorW.max}
              defaultValue={DEFAULT_PANEL_SIZES.inspectorW}
              onChange={(v) => updatePanelSize('inspectorW', v)}
              onCommit={(v) => commitPanelSize('inspectorW', v)}
              label="Resize inspector sidebar"
            />
            <RightInspector
              engine={engine}
              snap={snap}
              activeTab={inspectorTab === 'split' ? 'properties' : inspectorTab}
              widthPx={panelSizes.inspectorW}
              onChangeTab={setInspectorTab}
              onClose={() => setInspectorOpen(false)}
            />
          </div>
        )}

        {/* Classic Mode Reopen Controls when Inspector is closed */}
        {!inspectorOpen && uiMode === 'classic' && (
          <div className="flex absolute right-2 bottom-2.5 z-20 items-center gap-1 sm:gap-1.5">
            {snap.hasSelection && (
              <button
                type="button"
                onClick={() => openInspectorTab('properties')}
                title="Open Object Properties"
                aria-label="Open Object Properties"
                className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 px-2 sm:px-3 rounded-xl bg-white/95 dark:bg-[#1c1e24]/95 border border-[#e8472f]/40 shadow-md backdrop-blur-md text-[11px] sm:text-xs font-semibold text-[#e8472f] cursor-pointer hover:bg-[#e8472f]/10 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden min-[380px]:inline">Props</span>
                <span className="hidden sm:inline -ml-1">erties</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openInspectorTab('layers')}
              title="Open Layers"
              aria-label="Open Layers"
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 px-2 sm:px-3 rounded-xl bg-white/95 dark:bg-[#1c1e24]/95 border border-slate-200 dark:border-slate-700/80 shadow-md backdrop-blur-md text-[11px] sm:text-xs font-semibold cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition"
            >
              <Layers className="w-3.5 h-3.5 text-[#e8472f] shrink-0" />
              <span className="hidden min-[380px]:inline">Layers</span>
            </button>
          </div>
        )}
      </main>

      <div ref={timelineWrapRef} className="shrink-0 relative max-h-[45dvh]">
        <ResizeHandle
          axis="vertical"
          invert
          value={isDesktop && !deskShowThumbnails ? PANEL_SIZE_LIMITS.frameHeight.min : effectiveFrameHeight}
          min={PANEL_SIZE_LIMITS.frameHeight.min}
          max={maxFrameHeight}
          defaultValue={DEFAULT_PANEL_SIZES.frameHeight}
          onChange={(v) => {
            if (isDesktop && !deskShowThumbnails && v > PANEL_SIZE_LIMITS.frameHeight.min + 12) {
              setDeskShowThumbnails(true);
              try {
                localStorage.setItem('tw-desk-thumbs', '1');
              } catch {
                // ignore
              }
            }
            updatePanelSize('frameHeight', v);
          }}
          onCommit={(v) => commitPanelSize('frameHeight', v)}
          label="Resize bottom frames bar"
        />
        {isDesktop ? (
          <>
            {deskShowThumbnails && (
              <TimelineDock
                engine={engine}
                snap={snap}
                uiMode="classic"
                frameHeight={effectiveFrameHeight}
                activeDrawer={activeDrawer}
                onToggleDrawer={setActiveDrawer}
                onOpenLayers={() => openInspectorTab('layers')}
                onImportImage={() => mediaTriggerRef.current?.image()}
                onImportVideo={() => mediaTriggerRef.current?.video()}
                onLongPressHint={(msg) => engine.toast(msg)}
              />
            )}
            <DesktopPageBar
              engine={engine}
              snap={snap}
              showThumbnails={deskShowThumbnails}
              inspectorOpen={inspectorOpen}
              onToggleThumbnails={toggleDeskThumbnails}
              onToggleInspector={() => setInspectorOpen((v) => !v)}
            />
          </>
        ) : (
          <TimelineDock
            engine={engine}
            snap={snap}
            uiMode={uiMode}
            frameHeight={effectiveFrameHeight}
            activeDrawer={activeDrawer}
            onToggleDrawer={setActiveDrawer}
            onOpenLayers={() => openInspectorTab('layers')}
            onImportImage={() => mediaTriggerRef.current?.image()}
            onImportVideo={() => mediaTriggerRef.current?.video()}
            onLongPressHint={(msg) => engine.toast(msg)}
          />
        )}
      </div>

      {/* Studio Drawers */}
      {activeDrawer === 'sound' && <SoundDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'multiaud' && <MultiAudioDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'lipsync' && <LipSyncDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'fx' && <FxDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'camera' && <CameraDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'loop' && <LoopTweenDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'templates' && <TemplatesDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'character' && <CharacterStudioDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'rig' && <StickRigDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'script' && <ScriptStudioDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'ai' && <AiBridgeDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'assets' && <AssetsDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}
      {activeDrawer === 'sfx' && <SfxDrawer engine={engine} snap={snap} onClose={() => setActiveDrawer(null)} />}

      {/* Modals */}
      {projectsOpen && (
        <ProjectsModal
          engine={engine}
          snap={snap}
          onClose={() => setProjectsOpen(false)}
          onOpenStartScreen={() => {
            void engine.listSavedProjectsReadOnly().then(setSavedProjects).catch(() => {});
            setShowStartScreen(true);
          }}
        />
      )}
      {canvasSizeOpen && <CanvasSizeModal engine={engine} snap={snap} onClose={() => setCanvasSizeOpen(false)} />}
      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
      {desktopModalOpen && (
        <DesktopAppModal
          engine={engine}
          snap={snap}
          onClose={() => setDesktopModalOpen(false)}
          onFallbackOpenFile={() => engine.onOpenFileFallback?.()}
        />
      )}
      {clearAllOpen && <ClearAllProjectsModal engine={engine} onClose={() => setClearAllOpen(false)} />}
      {exportModalOpen && <ExportSettingsModal engine={engine} snap={snap} onClose={() => setExportModalOpen(false)} />}
      {previewOpen && <FullscreenPreviewModal engine={engine} snap={snap} onClose={() => setPreviewOpen(false)} />}
      {studioHubOpen && (
        <StudioHubModal
          activeDrawer={activeDrawer}
          uiMode={uiMode}
          onSetUiMode={handleSetUiMode}
          onSelectDrawer={(d) => setActiveDrawer(d)}
          onOpenCanvasSize={() => setCanvasSizeOpen(true)}
          onOpenPreview={() => setPreviewOpen(true)}
          onClose={() => setStudioHubOpen(false)}
        />
      )}
      {textModalPos && (
        <TextToolModal
          engine={engine}
          snap={snap}
          pos={textModalPos}
          onClose={() => setTextModalPos(null)}
        />
      )}
      {bubbleModalPos && (
        <SpeechBubbleModal
          engine={engine}
          pos={bubbleModalPos}
          onClose={() => setBubbleModalPos(null)}
        />
      )}
      {videoPrompt && (
        <VideoImportModal
          info={videoPrompt.info}
          onResolve={(choice) => {
            videoPrompt.resolve(choice);
            setVideoPrompt(null);
          }}
        />
      )}

      {/* Export Progress Banner */}
      {snap.exportState && (
        <div className="fixed bottom-[calc(var(--timeline-h,140px)+12px)] left-1/2 -translate-x-1/2 z-50 w-[min(22rem,calc(100vw-1.5rem))] p-3 rounded-xl bg-white dark:bg-[#1c1e24] border border-slate-200 dark:border-slate-700 shadow-2xl space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white truncate">{snap.exportState.label}</div>
              {snap.exportState.detail && (
                <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  {snap.exportState.detail}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono-num font-bold text-[#e8472f]">{snap.exportState.pct}%</span>
              <button
                type="button"
                onClick={() => engine.cancelExport()}
                className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#141519] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-rose-500 hover:text-rose-500 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#e8472f] transition-[width] duration-150"
              style={{ width: `${snap.exportState.pct}%` }}
            />
          </div>
        </div>
      )}

      {/* App Update Banner: shows "Installing updates..." while downloading, then "Reload" when ready */}
      {(updateStatus === 'installing' || updateStatus === 'ready') && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-xl border border-slate-700 dark:border-slate-200 max-w-[calc(100vw-1.5rem)]">
          {updateStatus === 'installing' ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e8472f] shrink-0" />
              <span className="truncate">Installing updates…</span>
            </>
          ) : (
            <>
              <span className="truncate">Updates installed — reload to apply</span>
              <button
                type="button"
                onClick={() => {
                  void engine.saveNow().finally(() => applyLiveAppUpdate());
                }}
                className="px-2.5 py-0.5 rounded-md bg-[#e8472f] hover:bg-[#d13b24] text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={() => dismissAppUpdateBanner()}
                aria-label="Dismiss update notice"
                className="px-1 hover:opacity-75 cursor-pointer font-bold"
              >
                ×
              </button>
            </>
          )}
        </div>
      )}

      {/* Offline Mode Banner (shown only when disconnected) */}
      {!isOnline && !offlineDismissed && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold shadow-lg max-w-[calc(100vw-1.5rem)]">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Offline Mode · Local saves active</span>
          <button
            type="button"
            onClick={() => setOfflineDismissed(true)}
            aria-label="Dismiss offline notice"
            className="ml-0.5 hover:opacity-80 cursor-pointer font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && !snap.exportState && (
        <div className="fixed bottom-[calc(var(--timeline-h,140px)+12px)] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900/95 dark:bg-white/95 text-white dark:text-slate-900 text-xs font-semibold shadow-xl pointer-events-none max-w-[calc(100vw-2rem)] text-center">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
