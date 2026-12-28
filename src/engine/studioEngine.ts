import type {
  AudioTrackClip,
  BgFitMode,
  BrushId,
  BSplineNode,
  CameraKey,
  CharacterLook,
  CharacterPose,
  CurveAnchor,
  EasingId,
  EngineSnapshot,
  ExportProgressState,
  FloatingSelection,
  FrameData,
  FrameFx,
  FrameGroup,
  GridMode,
  LayerBlendMode,
  LayerCanvas,
  LayerMeta,
  LayerObjectSummary,
  ObjectShadowSpec,
  PaperBgMode,
  PlaybackRange,
  Point,
  ProjectMeta,
  RigState,
  SavedAsset,
  SceneNode,
  SelectionPropsSnapshot,
  ShapeSpec,
  SpeechBubbleSpec,
  TextSpec,
  ToolId,
  VideoImportInfo,
  WaveformStyle,
} from '../types/studio';
import { clamp, isValidHex } from '../utils/color';
import {
  clearLinkedDiskFile,
  detectDesktopMode,
  getLinkedDiskFileName,
  hasNativeFfmpeg,
  openProjectFromDisk,
  saveExportBlob,
  saveProjectToDisk,
  syncDesktopWindowTitle,
  transcodeVideoWithNativeFfmpeg,
} from '../utils/desktopBridge';
import { dataURLtoBlob, readText, readURL } from '../utils/encoders';
import { IDB } from '../utils/storage';
import {
  type RenderedChar,
  CHAR_DEF,
  CHAR_EASE,
  CHAR_POSES,
  CHAR_PRESETS,
  CHAR_PROPS,
  POSE0,
  charInfo,
  charWalkPose,
  compileScript,
  drawChar,
  lerp,
  lerpPose,
  propCanvas,
  releaseCharScratch,
  renderChar,
} from './character';
import { renderSpeechBubbleToCanvas, saveCharacterAssetToIDB, saveObjectAssetToIDB } from './bubbleAndAssets';
import {
  type JointId,
  type RigJointPin,
  applyCharJointDrag,
  applyStickJointDrag,
  computeCharJoints,
  computeStickJoints,
} from './ikSolver';
import { synthesizeSfxBlob } from './sfxLibrary';
import { type AiCommand, type AiCommandBundle, parseAndValidateAiBundle } from './aiBridge';
import {
  type RulerState,
  brushSeg,
  buildColorFamilyMask,
  floodFillCanvas,
  nearRuler,
  paintDot,
  paintSeg,
  paintShape,
  projectOnRuler,
  renderShapeToBitmap,
  renderTextToBitmap,
  seedNear,
  wholeLayerMask,
} from './drawingTools';
import {
  buildFrameWaveformData,
  computeVisemes,
  decodeAudioAndPeaks,
  decodeBlobEnvelope,
  estimateFramesBytes,
  exportGifFromFrames,
  exportPngZipFromFrames,
  exportSpriteSheetFromFrames,
  exportVideoFromFrames,
  fitSize,
  importCap,
  isSmallScreen,
  makeFrameThumb,
  memBudget,
  projectMemMB,
  shrinkAudioBlob,
} from './mediaAndExport';
import { NIGHT_ROOM_BG } from './nightRoomAsset';
import {
  type BackgroundTemplateId,
  computeImageFitRect,
  drawBackgroundTemplate,
  loadImageElement,
} from './backgroundTemplates';
import {
  EASE_MAP,
  FX_DEF,
  adjustThickness,
  cleanFx,
  cloneCanvas,
  cloneFrame,
  cloneFx,
  cloneLayer,
  cloneMetaList,
  cloneNode,
  cloneShapeSpec,
  clearNodeShadowCache,
  colorFxActive,
  composeChild,
  disposeCanvas,
  disposeFrame,
  disposeLayer,
  evalCubicBezier,
  fxActive,
  getNodeRenderBitmap,
  hitNode,
  makeCanvas,
  makeGroupNode,
  nextOid,
  nodeBounds,
  nodeContainedInPoly,
  nodeContainedInRect,
  objsOf,
  paintNode,
  paintNodeShadow,
  pointInPoly,
  recolorCanvas,
  scaleNode,
  snapObjs,
  snapObjsDeep,
  trimBitmap,
} from './nodeUtils';
import {
  DEFAULT_SHADOW_SPEC,
  cloneShadowSpec,
  interpolateShadowSpec,
  normalizeShadowSpec,
} from './shadowUtils';
import {
  type SerializedProject,
  deserializeFrames,
  exportFullBackupJson,
  importFullBackupPayload,
  loadImg,
  makeUniqueProjId,
  saveProjectToIDB,
  serializeProject,
} from './projectStorage';
import { traceBSplinePath } from './bspline';
import { type AnimTemplate, buildTemplate, drawMouth, stageFit, stick } from './templates';

const BASE_SWATCHES = ['#000000', '#ffffff', '#e8472f', '#f4a236', '#2e9e66', '#2d6cdf', '#7b4fe0'];
const BASE_SWATCH_SET = new Set(BASE_SWATCHES.map((s) => s.toLowerCase()));
const PT_MAP: Record<ToolId, string> = {
  sel: 'v',
  pen: 'b',
  eraser: 'e',
  curve: 'c',
  bspline: 'p',
  line: 'l',
  rect: 'r',
  ellipse: 'o',
  text: 't',
  bubble: 'q',
  fill: 'g',
  pick: 'i',
  lasso: 's',
  marq: 'm',
  hand: 'h',
};

type UndoEntry =
  | { kind: 'layer'; f: number; l: number; d: ImageData; b?: SceneNode[]; bytes?: number }
  | { kind: 'objs'; f: number; l: number; b: SceneNode[]; a?: SceneNode[]; bytes?: number }
  | { kind: 'struct'; frames: FrameData[]; frameGroups?: FrameGroup[]; fi: number; li: number; bytes?: number };

interface DragState {
  mode: string;
  p0: Point;
  last: Point;
  rawLast?: Point;
  pts: Point[];
  a0: number;
  ruled?: boolean;
  cx0?: number;
  cy0?: number;
  start?: { cx: number; cy: number; sx: number; sy: number; rot: number; alpha?: number; w?: number; h?: number; shadow?: ObjectShadowSpec | null };
  startShape?: ShapeSpec | null;
  preObjs?: SceneNode[] | null;
  s?: Point;
  h?: string;
  fromSel?: boolean;
}

export class StudioEngine {
  W = 960;
  H = 540;
  paperBg: PaperBgMode = 'white';
  private lastNonCheckerBg: PaperBgMode = 'white';

  frames: FrameData[] = [];
  fi = 0;
  li = 1;
  fps = 12;
  loop = true;
  playing = false;
  pausedSession = false;

  tool: ToolId = 'pen';
  prevTool: ToolId = 'pen';
  private lastDrawTool: ToolId = 'pen';
  private lastDrawColor = '#000000';
  color = '#000000';
  fillColor = '#e8472f';
  recent: string[] = [];
  penState = { size: 6, alpha: 1, brush: 'round' as BrushId, smooth: 0.35, press: true };
  eraState = { size: 18, alpha: 1, brush: 'round' as BrushId, smooth: 0.35, press: false };
  fillShape = false;
  outlineShape = true;
  penOutlineOn = false;
  penOutlineColor = '#000000';
  penOutlineWidth = 3;
  objMode = true;
  safeGuides = false;
  gridMode: GridMode = 'off';
  soloLi: number | null = null;
  fxPreviewActive = false;
  exportState: ExportProgressState | null = null;
  private exportCancelled = false;
  symmetryOn = false;
  symmetryPos: Point | null = null;
  symmetryAngle = 0;
  private symmetryDrag: { mode: 'move' | 'rot'; p0: Point; startPos: Point; startAngle: number } | null = null;
  private symmetryHover: 'move' | 'rot' | null = null;
  snapGuidesOn = true;
  private activeSnapLines: { x?: number; y?: number } = {};
  playbackRange: PlaybackRange | null = null;
  frameGroups: FrameGroup[] = [];
  thumbFrameIdx = 0;
  addFrameDragMode = false;
  private dragAddSession: { baseIdx: number; insertStart: number; addedCount: number } | null = null;
  private groupRepeatTracker: { groupId: string; remaining: number } | null = null;
  audioScrubOn = true;
  private scrubAudioCtx: AudioContext | null = null;
  motionArcOn = false;
  tweenCurveCtrl: Point | null = null;
  curveAnchors: CurveAnchor[] = [];
  private curveDraggingHandle = false;
  bsplineNodes: BSplineNode[] = [];
  private bsplineRedoNodes: BSplineNode[] = [];
  bsplineClosed = false;
  bsplineNextCorner = false;
  private bsplineSelectedIdx: number | null = null;
  private bsplineDragIdx: number | null = null;
  private bsplineDragStart: Point | null = null;
  private bsplineDragMoved = false;
  private bsplineHoverIdx: number | null = null;
  private touchedEraseIds = new Set<string>();
  private eraserMaskC: HTMLCanvasElement | null = null;
  private eraserBaseL: HTMLCanvasElement | null = null;
  private eraserBaseObjs: Map<string, HTMLCanvasElement> | null = null;
  rigOverlay:
    | null
    | { kind: 'stick'; rig: RigState; autoStamp: boolean; onSync?: (rig: RigState) => void }
    | {
        kind: 'char';
        look: CharacterLook;
        pose: CharacterPose;
        x: number;
        y: number;
        sc: number;
        autoStamp: boolean;
        onSync?: (pose: CharacterPose, x: number, y: number) => void;
      } = null;
  private rigDragJoint: JointId | null = null;

  onion = false;
  onionN = 2;
  onionPrevN = 2;
  onionNextN = 2;
  onionPrevColor = '#e8472f';
  onionNextColor = '#2563eb';
  onionOp = 0.28;
  fillTol = 44;
  fillGapClose = 0;
  playbackSpeed = 1;
  private frameClip: FrameData | null = null;

  ruler: RulerState = { on: false, x1: 0, y1: 270, x2: 960, y2: 270 };
  private rulerInitialized = false;
  private rulerHover: 0 | 1 | 2 | null = null;
  rulerDrag: { handle: 0 | 1 | 2; p0: Point; r0: RulerState } | null = null;
  rulerAnchor: Point | null = null;
  private lastDoubleFinishTs = 0;
  private lastDotUndoTs = 0;
  private lastDotPt: Point | null = null;
  private lastFastClickTs = 0;
  private lastFastClickPt: Point | null = null;
  private lastFastClickTool: ToolId | null = null;
  private lastClickWasFastDbl = false;
  private readonly FAST_DBL_MS = 220;
  private uiCssW = 0;
  private uiCssH = 0;
  private uiDpr = 1;
  dropFrameIdx: number | null = null;
  dragGhost: { x: number; y: number; name: string } | null = null;
  private dropFrameHoverTs = 0;
  private dropFrameOriginIdx: number | null = null;
  private dropFrameSwitched = false;
  private onionProbeC: HTMLCanvasElement | null = null;

  zoom = 1;
  panX = 0;
  panY = 0;
  spaceDown = false;
  shiftDown = false;
  ctrlDown = false;
  panStart: { sx: number; sy: number; px: number; py: number } | null = null;

  drag: DragState | null = null;
  private rightCarryState: {
    anchor: Point;
    p0: Point;
    last: Point;
    rawLast?: Point;
    pts: Point[];
    rulerAnchor?: Point;
    samples: { x: number; y: number; w: number }[];
  } | null = null;
  private penDragSamples: { x: number; y: number; w: number }[] = [];
  hoverPt: Point | null = null;
  floatSel: FloatingSelection | null = null;
  selClip: FloatingSelection | null = null;
  shadowClip: ObjectShadowSpec | null = null;
  pickingMode: null | 'pivot' | 'cam' | 'loop' | 'lip' | 'text' | 'bubble' = null;
  camDrag = false;
  camS0: Point | null = null;
  camK0: { x: number; y: number } | null = null;

  layMulti = new Set<number>();
  layMultiMode = false;
  frameSel = new Set<number>();
  frameSelMode = false;

  projId = 'p1';
  projName = 'Bouncing ball';
  saveStatus: 'saved' | 'saving' | 'unsaved' = 'saved';
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private undoStack: UndoEntry[] = [];
  private redoStack: UndoEntry[] = [];
  private lastObjSnapshot: { c: LayerCanvas; objs: SceneNode[] } | null = null;
  private floatDirty = false;
  private suppressUndo = false;

  // Audio
  audEl: HTMLAudioElement | null = null;
  audBlob: Blob | null = null;
  audUrl = '';
  audName = '';
  audDuration = 0;
  audBuf: AudioBuffer | null = null;
  audPeaks: Float32Array | null = null;
  audEnvelope: Float32Array | null = null;
  audEnvelopeRate = 240;
  waveformStyle: WaveformStyle = 'mirrored';
  audioAnalysisVersion = 0;
  private frameWaveCache: { key: string; samplesPerFrame: number; data: Float32Array } | null = null;
  audVol = 1;
  audMuted = false;
  audStartFrame = 1;
  audTrim = 0;
  previewingAudioId: string | null = null;
  private previewAudioEl: HTMLAudioElement | null = null;
  private audDelayTimer: ReturnType<typeof setTimeout> | null = null;
  private audEndTimer: ReturnType<typeof setTimeout> | null = null;
  extraTracks: AudioTrackClip[] = [];
  private recStream: MediaStream | null = null;
  private recMedia: MediaRecorder | null = null;
  private recChunks: BlobPart[] = [];
  private recTimer: ReturnType<typeof setInterval> | null = null;
  recording = false;
  recordingPending = false;
  lipPos: Point = { x: 480, y: 270 };

  // DOM canvases
  private viewEl: HTMLDivElement | null = null;
  private stageEl: HTMLDivElement | null = null;
  private paperC: HTMLCanvasElement | null = null;
  private compC: HTMLCanvasElement | null = null;
  private onionC: HTMLCanvasElement | null = null;
  private liveC: HTMLCanvasElement | null = null;
  private uiC: HTMLCanvasElement | null = null;
  private waveC: HTMLCanvasElement | null = null;
  private fxScratchC: HTMLCanvasElement | null = null;
  private onionScratchC: HTMLCanvasElement | null = null;

  // Playback RAF
  private rafId: number | null = null;
  private playStartTime = 0;
  private pauseFrame = 0;
  private tickHold = 0;
  private tickIndex = 0;
  private pointers = new Map<number, Point>();
  private pinchStart: {
    d: number;
    z: number;
    sx: number;
    sy: number;
    rLeft: number;
    rTop: number;
    latestD: number;
    latestCx: number;
    latestCy: number;
  } | null = null;
  private pinchRafId: number | null = null;
  private zoomAnim: {
    targetZoom: number;
    targetPanX: number;
    targetPanY: number;
    anchorVx: number;
    anchorVy: number;
    anchorStageX: number;
    anchorStageY: number;
    mode: 'anchor' | 'direct';
    speed: number;
  } | null = null;
  private zoomRafId: number | null = null;
  private zoomLastTs = 0;
  private txUiRafId: number | null = null;
  private lastTxUiTs = 0;
  private zoomEmitTimer: number | null = null;
  private zoomHudEl: HTMLElement | null = null;
  private resumeSeq = 0;
  private saveFailWarned = false;

  // Subscribers & Callbacks
  private listeners = new Set<() => void>();
  private cachedSnap: EngineSnapshot | null = null;
  onToast: (msg: string) => void = () => {};
  onTextRequest: (pos: Point) => void = () => {};
  onBubbleRequest: (pos: Point) => void = () => {};
  onVideoDialog: (info: VideoImportInfo, file: File) => Promise<{ fps: number; audio: boolean; start: number; dur: number } | null> = async () => null;
  onCamPickSample?: (cam: CameraKey) => void;
  onLoopPickResult?: (x: number, y: number, w: number, h: number) => void;
  onOpenFileFallback?: () => void;
  private viewportListeners = new Set<() => void>();
  private hoverListeners = new Set<(pt: Point | null) => void>();

  subscribeViewport(fn: () => void): () => void {
    this.viewportListeners.add(fn);
    return () => {
      this.viewportListeners.delete(fn);
    };
  }

  subscribeHover(fn: (pt: Point | null) => void): () => void {
    this.hoverListeners.add(fn);
    return () => {
      this.hoverListeners.delete(fn);
    };
  }

  getViewportMetrics(): { panX: number; panY: number; zoom: number; W: number; H: number } {
    return { panX: this.panX, panY: this.panY, zoom: this.zoom, W: this.W, H: this.H };
  }

  setZoomExact(z: number, smooth = true): void {
    if (!this.viewEl) return;
    const targetZoom = clamp(z, 0.12, 8);
    const factor = targetZoom / Math.max(0.01, this.zoomAnim ? this.zoomAnim.targetZoom : this.zoom);
    this.zoomStep(factor, undefined, undefined, smooth, 14);
  }

  clearActiveLayer(): void {
    this.commitFloat();
    const L = this.curL();
    const f = this.curF();
    if (f.meta[this.li]?.locked) {
      this.toast('Layer is locked');
      return;
    }
    const g = L.getContext('2d')!;
    const prevImg = g.getImageData(0, 0, this.W, this.H);
    const prevObjs = snapObjs(L);
    const keptLocked = (L._objs || []).filter((o) => o.locked);
    g.clearRect(0, 0, this.W, this.H);
    L._objs = keptLocked;
    L._d = 1;
    this.pushUndo({ kind: 'layer', f: this.fi, l: this.li, d: prevImg, b: prevObjs });
    this.render();
    this.dirty();
    this.emit();
    this.toast(keptLocked.length ? `Layer cleared (${keptLocked.length} locked kept)` : 'Layer cleared');
  }

  inspectContextAt(
    clientX: number,
    clientY: number,
  ):
    | { kind: 'object'; objectId: string; name: string; locked: false }
    | { kind: 'locked'; objectId: string; name: string; locked: true }
    | { kind: 'canvas' } {
    if (!this.viewEl) return { kind: 'canvas' };
    const p = this.toStage(clientX, clientY);
    if (this.floatSel && this.hitHandle(p, this.floatSel, 'mouse')) {
      return {
        kind: 'object',
        objectId: this.floatSel.objectId,
        name: this.floatSel.objectName,
        locked: false,
      };
    }
    const f = this.curF();
    const L = f?.layers[this.li];
    const a = L?._objs;
    if (a && a.length) {
      const tol = 3.5 / this.zoom;
      for (let i = a.length - 1; i >= 0; i--) {
        const obj = a[i];
        if (!hitNode(obj, p, tol)) continue;
        if (obj.locked) {
          return { kind: 'locked', objectId: obj.id, name: obj.name, locked: true };
        }
        this.selectObjectById(obj.id);
        return { kind: 'object', objectId: obj.id, name: obj.name, locked: false };
      }
    }
    return { kind: 'canvas' };
  }

  readonly filterSupported: boolean;

  constructor() {
    try {
      this.objMode = true;
      const ws = localStorage.getItem('tw-wave-style');
      if (ws === 'bars' || ws === 'line' || ws === 'mirrored') {
        this.waveformStyle = ws;
      }
      const rec = localStorage.getItem('tw-recent');
      if (rec) {
        const parsed = JSON.parse(rec);
        if (Array.isArray(parsed)) {
          const seen = new Set<string>();
          this.recent = parsed
            .map((x) => (typeof x === 'string' ? x.trim().toLowerCase() : ''))
            .filter((x) => {
              if (!isValidHex(x) || BASE_SWATCH_SET.has(x) || seen.has(x)) return false;
              seen.add(x);
              return true;
            })
            .slice(0, 12);
        }
      }
    } catch {
      this.objMode = true;
    }
    const probe = document.createElement('canvas').getContext('2d');
    this.filterSupported = !!(probe && 'filter' in probe);
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private emit(): void {
    this.cachedSnap = null;
    syncDesktopWindowTitle(this.projName, this.saveStatus);
    this.listeners.forEach((fn) => fn());
  }

  getSnapshot = (): EngineSnapshot => {
    if (this.cachedSnap) return this.cachedSnap;
    const f = this.curF();
    const meta = f ? f.meta : [];
    const curMeta = meta[this.li] || { name: 'Layer', visible: true, opacity: 1, depth: 1 };
    const st = this.curToolState();
    let selSnap: SelectionPropsSnapshot | null = null;
    if (this.floatSel) {
      const fs = this.floatSel;
      const sh = fs.shape;
      const siblingLen = fs.frame.layers[fs.li]?._objs?.length ?? 0;
      const zi = fs.zi == null ? siblingLen : clamp(fs.zi, 0, siblingLen);
      const outSpec = fs.outline;
      selSnap = {
        objectName: fs.objectName || 'Object',
        x: Math.round(fs.cx),
        y: Math.round(fs.cy),
        w: Math.round(fs.w * Math.abs(fs.sx)),
        h: Math.round(fs.h * Math.abs(fs.sy)),
        rotDeg: Math.round(((fs.rot || 0) * 180) / Math.PI),
        alphaPct: Math.round((fs.alpha == null ? 1 : fs.alpha) * 100),
        isGroup: !!(fs.kids && fs.kids.length),
        isTempGroup: !!fs.temp,
        kidCount: fs.kids ? fs.kids.length : 0,
        hasShape: !!sh,
        shapeType: sh ? sh.t : null,
        shapeClosed: sh ? this.isClosedVectorShape(sh) : false,
        shapeEditable: !!sh,
        shapeSize: sh ? sh.size : 6,
        shapeFill: sh ? !!sh.fill : false,
        shapeStroke: sh ? sh.stroke !== false : true,
        shapeColor: sh ? sh.color : '#000000',
        shapeFillColor: sh ? sh.fillColor || sh.color : this.fillColor,
        hasText: !!fs.textSpec,
        textColor: fs.textSpec ? fs.textSpec.color : '#000000',
        hasOutline: fs.textSpec
          ? (fs.textSpec.outlineWidth || 0) > 0
          : !!(outSpec && outSpec.width > 0),
        outlineColor: fs.textSpec
          ? fs.textSpec.outlineColor || '#000000'
          : outSpec
            ? outSpec.color
            : this.penOutlineColor,
        outlineWidth: fs.textSpec
          ? fs.textSpec.outlineWidth || 0
          : outSpec
            ? outSpec.width
            : this.penOutlineWidth,
        locked: !!fs.locked,
        shadow: fs.shadow ? cloneShadowSpec(fs.shadow) : null,
        hasPivot: !!fs.pivot,
        zIndex: zi,
        zCount: siblingLen + 1,
      };
    }
    const totalTicks = this.getEffectiveTotalTicks();
    const camKeys: number[] = [];
    this.frames.forEach((fr, idx) => {
      if (fr.cam) camKeys.push(idx + 1);
    });
    this.cachedSnap = {
      width: this.W,
      height: this.H,
      paperBg: this.paperBg,
      projectId: this.projId,
      projectName: this.projName,
      saveStatus: this.saveStatus,
      tool: this.tool,
      color: this.color,
      fillColor: this.fillColor,
      recentColors: [...this.recent],
      brush: st.brush,
      size: st.size,
      alphaPct: Math.round(st.alpha * 100),
      smooth: Math.round(st.smooth * 100),
      pressureOn: st.press,
      fillShape: this.fillShape,
      outlineShape: this.outlineShape,
      penOutlineOn: this.penOutlineOn,
      penOutlineColor: this.penOutlineColor,
      penOutlineWidth: this.penOutlineWidth,
      objMode: this.objMode,
      rulerOn: this.ruler.on,
      safeGuides: this.safeGuides,
      onion: this.onion,
      onionN: this.onionN,
      onionPrevN: this.onionPrevN,
      onionNextN: this.onionNextN,
      onionPrevColor: this.onionPrevColor,
      onionNextColor: this.onionNextColor,
      onionOpacityPct: Math.round(this.onionOp * 100),
      fillTol: this.fillTol,
      fillGapClose: this.fillGapClose,
      loop: this.loop,
      fps: this.fps,
      playbackSpeed: this.playbackSpeed,
      playing: this.playing,
      sessionPaused: this.pausedSession,
      recording: this.recording,
      recordingPending: this.recordingPending,
      zoom: this.zoom,
      canUndo: this.undoStack.length > 0 || this.bsplineNodes.length > 0 || this.curveAnchors.length > 0,
      canRedo: this.redoStack.length > 0 || (this.tool === 'bspline' && this.bsplineRedoNodes.length > 0),
      frameIndex: this.fi,
      frameCount: this.frames.length,
      frameHold: f ? f.hold || 1 : 1,
      layerIndex: this.li,
      layers: meta.map((m) => Object.assign({}, m)),
      layerOpacityPct: Math.round((curMeta.opacity == null ? 1 : curMeta.opacity) * 100),
      layerDepthPct: Math.round((curMeta.depth == null ? 1 : curMeta.depth) * 100),
      multiLayerIndices: Array.from(this.layMulti).sort((a, b) => a - b),
      layMultiMode: this.layMultiMode,
      selectedFramesCount: this.frameSel.size,
      frameSelectMode: this.frameSelMode,
      selectedFrameIndices: Array.from(this.frameSel).sort((a, b) => a - b),
      hasAudio: !!this.audEl,
      audioName: this.audName,
      audioDuration: this.audDuration || this.audBuf?.duration || 0,
      audVolPct: Math.round(this.audVol * 100),
      audMuted: this.audMuted,
      audStartFrame: this.audStartFrame,
      audTrimSec: this.audTrim,
      previewingAudioId: this.previewingAudioId,
      extraTracks: this.extraTracks.map((t) => ({
        id: t.id,
        name: t.name,
        vol: t.vol,
        muted: !!t.muted,
        solo: !!t.solo,
        fadeIn: t.fadeIn || 0,
        fadeOut: t.fadeOut || 0,
        offset: t.offset,
        trim: t.trim,
        trimEnd: t.trimEnd,
        duration: Number.isFinite(t.el.duration) && t.el.duration > 0 ? t.el.duration : t.duration || 0,
      })),
      totalDurationSec: totalTicks / Math.max(1, this.fps),
      hasSelection: !!this.floatSel,
      selection: selSnap,
      layerObjects: (() => {
        const L = f?.layers[this.li];
        const list: LayerObjectSummary[] = [];
        const raw = L?._objs || [];
        const fsHere = this.floatSel && this.floatSel.frame === f && this.floatSel.li === this.li ? this.floatSel : null;
        const zi = fsHere ? (fsHere.zi == null ? raw.length : clamp(fsHere.zi, 0, raw.length)) : -1;
        let insertedFloat = false;
        const pushFloat = () => {
          if (!fsHere || insertedFloat) return;
          insertedFloat = true;
          list.push({
            id: fsHere.objectId,
            name: fsHere.objectName || 'Object',
            kind: fsHere.kids?.length ? 'group' : fsHere.textSpec ? 'text' : fsHere.shape ? 'shape' : 'art',
            locked: !!fsHere.locked,
            hasShadow: !!(fsHere.shadow && fsHere.shadow.enabled && fsHere.shadow.opacity > 0),
            shadowKind: fsHere.shadow?.kind,
            selected: true,
          });
        };
        raw.forEach((o, idx) => {
          if (fsHere && idx === zi) pushFloat();
          if (fsHere && fsHere.objectId === o.id) return;
          list.push({
            id: o.id,
            name: o.name || 'Object',
            kind: o.kids?.length ? 'group' : o.textSpec ? 'text' : o.shape ? 'shape' : 'art',
            locked: !!o.locked,
            hasShadow: !!(o.shadow && o.shadow.enabled && o.shadow.opacity > 0),
            shadowKind: o.shadow?.kind,
            selected: false,
          });
        });
        pushFloat();
        // Present top-to-bottom like a standard layer/object stack
        return list.reverse();
      })(),
      lockedObjectCount: (f?.layers[this.li]?._objs || []).reduce((cnt, o) => cnt + (o.locked ? 1 : 0), 0),
      hasShadowClipboard: !!this.shadowClip,
      hasClipboard: !!this.selClip,
      hasFrameClipboard: !!this.frameClip,
      memMb: projectMemMB(this.frames, this.W, this.H, this.totalUndoBytes()),
      camKeysFrames: camKeys,
      currentFrameCam: f && f.cam ? Object.assign({}, f.cam) : null,
      currentFrameFx: f && f.fx ? Object.assign({}, FX_DEF, f.fx) : Object.assign({}, FX_DEF),
      filterSupported: this.filterSupported,
      lipPos: Object.assign({}, this.lipPos),
      estimatedTotalTimeSec: totalTicks / Math.max(1, this.fps),
      pickingMode: this.pickingMode,
      symmetryOn: this.symmetryOn,
      symmetryX: Math.round(this.getSymmetryAxis().cx),
      symmetryY: Math.round(this.getSymmetryAxis().cy),
      symmetryAngleDeg: Math.round(((this.symmetryAngle * 180) / Math.PI + 360) % 180),
      snapGuidesOn: this.snapGuidesOn,
      layerBlendMode: curMeta.blendMode || 'source-over',
      loopIn: this.playbackRange ? this.playbackRange.startFrame : null,
      loopOut: this.playbackRange ? this.playbackRange.endFrame : null,
      playbackRange: this.playbackRange ? { ...this.playbackRange } : null,
      waveformStyle: this.waveformStyle,
      audioAnalysisVersion: this.audioAnalysisVersion,
      audioScrubOn: this.audioScrubOn,
      motionArcOn: this.motionArcOn,
      curveAnchorCount: this.curveAnchors.length,
      bsplineNodeCount: this.bsplineNodes.length,
      bsplineClosed: this.bsplineClosed,
      bsplineNextCorner: this.bsplineNextCorner,
      bsplineCanRedo: this.bsplineRedoNodes.length > 0,
      bsplineSelectedCorner: (() => {
        if (this.bsplineNodes.length === 0) return null;
        const idx =
          this.bsplineSelectedIdx != null && this.bsplineSelectedIdx < this.bsplineNodes.length
            ? this.bsplineSelectedIdx
            : this.bsplineNodes.length - 1;
        return !!this.bsplineNodes[idx]?.corner;
      })(),
      rigOverlayKind: this.rigOverlay ? this.rigOverlay.kind : null,
      rigOverlayAutoStamp: this.rigOverlay ? this.rigOverlay.autoStamp : false,
      gridMode: this.gridMode,
      soloLayerIndex: this.soloLi,
      exportState: this.exportState ? Object.assign({}, this.exportState) : null,
      frameGroups: this.frameGroups.map((g) => ({ ...g })),
      thumbnailFrameIndex: clamp(this.thumbFrameIdx, 0, Math.max(0, this.frames.length - 1)),
      addFrameDragMode: this.addFrameDragMode,
      resumeSeq: this.resumeSeq,
      dropFrameIdx: this.dropFrameIdx,
      dragGhost: this.dragGhost ? { ...this.dragGhost } : null,
      diskFileName: getLinkedDiskFileName(),
      desktopMode: detectDesktopMode(),
    };
    return this.cachedSnap;
  };

  toast(msg: string): void {
    this.onToast(msg);
  }

  curF(): FrameData {
    return this.frames[this.fi];
  }

  curL(): LayerCanvas {
    return this.curF().layers[this.li];
  }

  curToolState() {
    return this.tool === 'eraser' ? this.eraState : this.penState;
  }

  private resizeCanvasStack(): void {
    [this.paperC, this.compC, this.onionC, this.liveC].forEach((c) => {
      if (!c) return;
      c.width = this.W;
      c.height = this.H;
    });
    this.syncUiCanvasSize();
    this.releaseScratchCanvases();
    if (this.stageEl) {
      this.stageEl.style.width = `${this.W}px`;
      this.stageEl.style.height = `${this.H}px`;
    }
    this.drawPaper();
  }

  syncUiCanvasSize(): { w: number; h: number; dpr: number } {
    const fallback = { w: this.W, h: this.H, dpr: 1 };
    if (!this.uiC || !this.viewEl) return fallback;
    const w = Math.max(1, Math.round(this.viewEl.clientWidth));
    const h = Math.max(1, Math.round(this.viewEl.clientHeight));
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.uiC.width !== pw || this.uiC.height !== ph || this.uiCssW !== w || this.uiCssH !== h || this.uiDpr !== dpr) {
      this.uiC.width = pw;
      this.uiC.height = ph;
      this.uiCssW = w;
      this.uiCssH = h;
      this.uiDpr = dpr;
    }
    return { w, h, dpr };
  }

  private ensureScratch(slot: 'fx' | 'onion', w: number, h: number): HTMLCanvasElement {
    let c = slot === 'fx' ? this.fxScratchC : this.onionScratchC;
    if (!c) {
      c = document.createElement('canvas');
      if (slot === 'fx') this.fxScratchC = c;
      else this.onionScratchC = c;
    }
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    } else {
      c.getContext('2d')!.clearRect(0, 0, w, h);
    }
    return c;
  }

  private releaseScratchCanvases(): void {
    if (this.fxScratchC) {
      disposeCanvas(this.fxScratchC);
      this.fxScratchC = null;
    }
    if (this.onionScratchC) {
      disposeCanvas(this.onionScratchC);
      this.onionScratchC = null;
    }
    if (this.onionProbeC) {
      disposeCanvas(this.onionProbeC);
      this.onionProbeC = null;
    }
  }

  attachCanvases(els: {
    view: HTMLDivElement;
    stage: HTMLDivElement;
    paper: HTMLCanvasElement;
    comp: HTMLCanvasElement;
    onionC: HTMLCanvasElement;
    live: HTMLCanvasElement;
    uiC: HTMLCanvasElement;
    wave: HTMLCanvasElement | null;
  }): void {
    this.viewEl = els.view;
    this.stageEl = els.stage;
    this.paperC = els.paper;
    this.compC = els.comp;
    this.onionC = els.onionC;
    this.liveC = els.live;
    this.uiC = els.uiC;
    this.waveC = els.wave;
    this.resizeCanvasStack();
    this.applyTx();
    this.render();
    this.drawWave();
  }

  setWaveCanvas(c: HTMLCanvasElement | null): void {
    this.waveC = c;
    this.drawWave();
  }

  setZoomHudEl(el: HTMLElement | null): void {
    this.zoomHudEl = el;
    if (el) el.textContent = `${Math.round(this.zoom * 100)}%`;
  }

  async init(): Promise<void> {
    const id = await IDB.getK<string>('last');
    if (id && (await this.loadProj(id))) {
      this.toast(`Restored "${this.projName}"`);
    } else {
      this.seed();
    }
    this.fitZoom();
    this.render();
    this.emit();
  }

  // ---------- Paper & Stage Rendering ----------
  drawPaper(): void {
    if (!this.paperC) return;
    const g = this.paperC.getContext('2d')!;
    if (this.paperBg === 'cream') {
      g.fillStyle = '#faf3e3';
      g.fillRect(0, 0, this.W, this.H);
    } else if (this.paperBg === 'slate') {
      g.fillStyle = '#1e2430';
      g.fillRect(0, 0, this.W, this.H);
    } else if (this.paperBg === 'checker') {
      const sz = 16;
      for (let y = 0; y < this.H; y += sz) {
        for (let x = 0; x < this.W; x += sz) {
          g.fillStyle = ((x / sz + y / sz) & 1) === 0 ? '#ffffff' : '#e6eaf0';
          g.fillRect(x, y, sz, sz);
        }
      }
    } else {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, this.W, this.H);
    }
  }

  applyTx(immediateUi = true, skipUiDraw = false): void {
    if (!this.stageEl) return;
    const px = Math.round(this.panX * 1000) / 1000;
    const py = Math.round(this.panY * 1000) / 1000;
    const z = Math.round(this.zoom * 100000) / 100000;
    this.stageEl.style.transform = `translate3d(${px}px,${py}px,0) scale(${z})`;
    if (this.zoomHudEl) {
      this.zoomHudEl.textContent = `${Math.round(this.zoom * 100)}%`;
    }
    this.viewportListeners.forEach((fn) => fn());
    if (skipUiDraw) {
      if (this.txUiRafId !== null) {
        cancelAnimationFrame(this.txUiRafId);
        this.txUiRafId = null;
      }
      return;
    }
    if (immediateUi) {
      if (this.txUiRafId !== null) {
        cancelAnimationFrame(this.txUiRafId);
        this.txUiRafId = null;
      }
      this.lastTxUiTs = performance.now();
      this.drawUI();
    } else if (this.txUiRafId === null) {
      this.txUiRafId = requestAnimationFrame((now) => {
        this.txUiRafId = null;
        if (now - this.lastTxUiTs >= 64) {
          this.lastTxUiTs = now;
          this.drawUI();
        }
      });
    }
  }

  private scheduleZoomSettleEmit(): void {
    if (this.zoomEmitTimer !== null) {
      clearTimeout(this.zoomEmitTimer);
    }
    this.zoomEmitTimer = window.setTimeout(() => {
      this.zoomEmitTimer = null;
      this.applyTx(true);
      this.emit();
    }, 140);
  }

  panBy(dx: number, dy: number): void {
    this.cancelZoomAnim(false);
    this.panX += dx;
    this.panY += dy;
    this.applyTx(false, true);
    this.scheduleZoomSettleEmit();
  }

  cancelZoomAnim(emitFinal = false): void {
    if (this.zoomRafId !== null) {
      cancelAnimationFrame(this.zoomRafId);
      this.zoomRafId = null;
    }
    if (this.pinchRafId !== null) {
      cancelAnimationFrame(this.pinchRafId);
      this.pinchRafId = null;
    }
    this.zoomAnim = null;
    this.zoomLastTs = 0;
    if (this.zoomEmitTimer !== null) {
      clearTimeout(this.zoomEmitTimer);
      this.zoomEmitTimer = null;
    }
    if (emitFinal) {
      this.applyTx(true);
      this.emit();
    }
  }

  private startZoomAnim(): void {
    if (this.zoomRafId !== null) return;
    this.zoomLastTs = performance.now();
    const step = (now: number) => {
      const anim = this.zoomAnim;
      if (!anim) {
        this.zoomRafId = null;
        this.zoomLastTs = 0;
        return;
      }
      const rawDt = (now - this.zoomLastTs) / 1000;
      const dt = Math.min(0.04, Math.max(0.002, rawDt || 1 / 60));
      this.zoomLastTs = now;
      const alpha = 1 - Math.exp(-dt * anim.speed);
      const oldZoom = this.zoom;
      const oldPanX = this.panX;
      const oldPanY = this.panY;
      const { targetZoom, targetPanX, targetPanY } = anim;

      const zoomDiff = Math.abs(targetZoom - oldZoom) / Math.max(0.05, oldZoom);
      const panDiff = Math.max(Math.abs(targetPanX - oldPanX), Math.abs(targetPanY - oldPanY));
      if (zoomDiff < 0.0004 && panDiff < 0.15) {
        this.zoom = targetZoom;
        this.panX = targetPanX;
        this.panY = targetPanY;
        this.zoomAnim = null;
        this.zoomRafId = null;
        this.zoomLastTs = 0;
        if (this.zoomEmitTimer !== null) {
          clearTimeout(this.zoomEmitTimer);
          this.zoomEmitTimer = null;
        }
        this.applyTx(true);
        this.emit();
        return;
      }

      const nextZoom =
        Math.abs(targetZoom - oldZoom) > 1e-6
          ? Math.exp(Math.log(oldZoom) + (Math.log(targetZoom) - Math.log(oldZoom)) * alpha)
          : targetZoom;
      this.zoom = nextZoom;

      if (anim.mode === 'anchor') {
        this.panX = anim.anchorVx - anim.anchorStageX * nextZoom;
        this.panY = anim.anchorVy - anim.anchorStageY * nextZoom;
      } else {
        this.panX = oldPanX + (targetPanX - oldPanX) * alpha;
        this.panY = oldPanY + (targetPanY - oldPanY) * alpha;
      }

      this.applyTx(true);
      this.zoomRafId = requestAnimationFrame(step);
    };
    this.zoomRafId = requestAnimationFrame(step);
  }

  fitZoom(smooth = false): void {
    if (!this.viewEl) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const r = this.viewEl.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return;
    const pad = window.innerWidth <= 900 ? 16 : 48;
    const s = Math.min((r.width - pad) / this.W, (r.height - pad) / this.H, 1.5);
    const targetZoom = clamp(s, 0.12, 4);
    const targetPanX = Math.round((r.width - this.W * targetZoom) / 2);
    const targetPanY = Math.round((r.height - this.H * targetZoom) / 2);
    if (!smooth) {
      this.cancelZoomAnim(false);
      this.zoom = targetZoom;
      this.panX = targetPanX;
      this.panY = targetPanY;
      this.applyTx(true);
      this.emit();
      return;
    }
    const dz = targetZoom - this.zoom;
    if (Math.abs(dz) > 1e-4) {
      const anchorStageX = (this.panX - targetPanX) / dz;
      const anchorStageY = (this.panY - targetPanY) / dz;
      this.zoomAnim = {
        targetZoom,
        targetPanX,
        targetPanY,
        anchorVx: this.panX + anchorStageX * this.zoom,
        anchorVy: this.panY + anchorStageY * this.zoom,
        anchorStageX,
        anchorStageY,
        mode: 'anchor',
        speed: 11,
      };
    } else {
      this.zoomAnim = {
        targetZoom,
        targetPanX,
        targetPanY,
        anchorVx: 0,
        anchorVy: 0,
        anchorStageX: 0,
        anchorStageY: 0,
        mode: 'direct',
        speed: 11,
      };
    }
    this.startZoomAnim();
  }

  resetTransientInputs(): void {
    this.cancelZoomAnim(false);
    this.pointers.clear();
    this.pinchStart = null;
    this.panStart = null;
    this.drag = null;
    this.rightCarryState = null;
    this.penDragSamples = [];
    this.rigDragJoint = null;
    this.rulerDrag = null;
    this.symmetryDrag = null;
    this.symmetryHover = null;
    this.camDrag = false;
    this.camS0 = null;
    this.camK0 = null;
    this.curveDraggingHandle = false;
    this.bsplineDragIdx = null;
    this.bsplineDragStart = null;
    this.bsplineDragMoved = false;
    this.bsplineHoverIdx = null;
    this.rulerAnchor = null;
    this.activeSnapLines = {};
    if (this.dropFrameSwitched && this.dropFrameOriginIdx != null) {
      this.fi = clamp(this.dropFrameOriginIdx, 0, Math.max(0, this.frames.length - 1));
    }
    this.dropFrameIdx = null;
    this.dragGhost = null;
    this.dropFrameOriginIdx = null;
    this.dropFrameSwitched = false;
    this.hoverPt = null;
    this.spaceDown = false;
    this.shiftDown = false;
    this.ctrlDown = false;
    if (this.liveC) {
      this.liveC.style.opacity = '1';
      this.liveC.getContext('2d')?.clearRect(0, 0, this.W, this.H);
    }
    if (this.viewEl) this.viewEl.style.cursor = '';
    this.drawUI();
  }

  pauseForBackground(): void {
    if (this.playing) this.stop();
    if (this.recording) this.stopRecording();
    this.resetTransientInputs();
    if (this.saveTimer || this.saveStatus === 'unsaved') {
      void this.saveNow();
    }
  }

  handleCanvasContextRestored(): void {
    this.resizeCanvasStack();
    this.applyTx();
    this.render();
    this.drawWave();
    this.resumeSeq++;
    this.emit();
  }

  resumeFromBackground(): void {
    this.resetTransientInputs();
    if (this.scrubAudioCtx) {
      if (this.scrubAudioCtx.state === 'closed') {
        this.scrubAudioCtx = null;
      } else if (
        this.scrubAudioCtx.state === 'suspended' ||
        (this.scrubAudioCtx.state as string) === 'interrupted'
      ) {
        void this.scrubAudioCtx.resume().catch(() => {});
      }
    }

    const stackDrifted = [this.paperC, this.compC, this.onionC, this.liveC].some(
      (c) => c && (c.width !== this.W || c.height !== this.H),
    );
    if (stackDrifted) {
      this.resizeCanvasStack();
    } else {
      this.syncUiCanvasSize();
      this.drawPaper();
    }

    if (this.viewEl) {
      const r = this.viewEl.getBoundingClientRect();
      if (r.width >= 40 && r.height >= 40) {
        const sw = this.W * this.zoom;
        const sh = this.H * this.zoom;
        const invalidTx =
          !Number.isFinite(this.zoom) ||
          !Number.isFinite(this.panX) ||
          !Number.isFinite(this.panY) ||
          this.zoom < 0.08 ||
          this.zoom > 8 ||
          this.panX + sw < 24 ||
          this.panX > r.width - 24 ||
          this.panY + sh < 24 ||
          this.panY > r.height - 24;
        if (invalidTx) {
          this.fitZoom();
        } else {
          this.applyTx();
        }
      }
    }

    this.render();
    this.drawWave();
    this.resumeSeq++;
    this.emit();
  }

  zoomStep(factor: number, cx?: number, cy?: number, smooth = true, speed = 11): void {
    if (!this.viewEl) return;
    const r = this.viewEl.getBoundingClientRect();
    const x = cx ?? r.left + r.width / 2;
    const y = cy ?? r.top + r.height / 2;
    const vx = x - r.left;
    const vy = y - r.top;
    const baseZoom = this.zoomAnim ? this.zoomAnim.targetZoom : this.zoom;
    const targetZoom = clamp(baseZoom * factor, 0.12, 8);
    // Anchor on the exact stage point currently visible under (vx, vy) so pan never jumps
    const anchorStageX = (vx - this.panX) / this.zoom;
    const anchorStageY = (vy - this.panY) / this.zoom;
    const targetPanX = vx - anchorStageX * targetZoom;
    const targetPanY = vy - anchorStageY * targetZoom;
    if (!smooth) {
      this.cancelZoomAnim(false);
      this.zoom = targetZoom;
      this.panX = targetPanX;
      this.panY = targetPanY;
      this.applyTx(false, true);
      this.scheduleZoomSettleEmit();
      return;
    }
    this.zoomAnim = {
      targetZoom,
      targetPanX,
      targetPanY,
      anchorVx: vx,
      anchorVy: vy,
      anchorStageX,
      anchorStageY,
      mode: 'anchor',
      speed,
    };
    this.startZoomAnim();
  }

  toStage(cx: number, cy: number): Point {
    if (!this.viewEl) return { x: this.W / 2, y: this.H / 2 };
    const r = this.viewEl.getBoundingClientRect();
    return {
      x: (cx - r.left - this.panX) / this.zoom,
      y: (cy - r.top - this.panY) / this.zoom,
    };
  }

  // ---------- Camera Interpolation ----------
  camFor(i: number): { x: number; y: number; z: number } {
    const ks: { i: number; c: CameraKey }[] = [];
    this.frames.forEach((f, k) => {
      if (f.cam) ks.push({ i: k, c: f.cam });
    });
    if (!ks.length) return { x: this.W / 2, y: this.H / 2, z: 1 };
    if (i <= ks[0].i) return ks[0].c;
    if (i >= ks[ks.length - 1].i) return ks[ks.length - 1].c;
    for (let k = 0; k < ks.length - 1; k++) {
      const a = ks[k];
      const b = ks[k + 1];
      if (i >= a.i && i <= b.i) {
        const u = (EASE_MAP[(b.c.e as EasingId) || 'inout'] || EASE_MAP.inout)((i - a.i) / Math.max(1, b.i - a.i));
        return {
          x: a.c.x + (b.c.x - a.c.x) * u,
          y: a.c.y + (b.c.y - a.c.y) * u,
          z: a.c.z + (b.c.z - a.c.z) * u,
        };
      }
    }
    return { x: this.W / 2, y: this.H / 2, z: 1 };
  }

  camApply(g: CanvasRenderingContext2D, c: { x: number; y: number; z: number }, depth?: number): void {
    const d = depth == null ? 1 : depth;
    if (!d || (c.z === 1 && c.x === this.W / 2 && c.y === this.H / 2)) return;
    const z = 1 + (c.z - 1) * d;
    const px = this.W / 2 + (c.x - this.W / 2) * d;
    const py = this.H / 2 + (c.y - this.H / 2) * d;
    g.translate(this.W / 2, this.H / 2);
    g.scale(z, z);
    g.translate(-px, -py);
  }

  private filterStr(fx: FrameFx): string {
    const s: string[] = [];
    if (fx.bri !== 100) s.push(`brightness(${fx.bri}%)`);
    if (fx.con !== 100) s.push(`contrast(${fx.con}%)`);
    if (fx.sat !== 100) s.push(`saturate(${fx.sat}%)`);
    if (fx.hue !== 0) s.push(`hue-rotate(${fx.hue}deg)`);
    if (fx.blur > 0) s.push(`blur(${fx.blur}px)`);
    if (fx.inv) s.push('invert(100%)');
    return s.join(' ') || 'none';
  }

  drawLayerOn(g: CanvasRenderingContext2D, f: FrameData, i: number): void {
    const L = f.layers[i];
    const m = f.meta[i];
    const a = m.opacity == null ? 1 : m.opacity;
    g.save();
    g.globalCompositeOperation = m.blendMode || 'source-over';
    g.save();
    g.globalAlpha = a;
    g.drawImage(L, 0, 0);
    g.restore();
    const fsHere = this.floatSel && this.floatSel.frame === f && this.floatSel.li === i ? this.floatSel : null;
    const objs = L._objs || [];
    const targetZ = fsHere ? (fsHere.zi == null ? objs.length : clamp(fsHere.zi, 0, objs.length)) : -1;
    let drewFloat = false;
    objs.forEach((o, idx) => {
      if (fsHere && idx === targetZ && !drewFloat) {
        this.drawFloat(g);
        drewFloat = true;
      }
      if (fsHere && fsHere.objectId === o.id) return;
      paintNode(g, o, a);
    });
    if (fsHere && !drewFloat) this.drawFloat(g);
    g.restore();
  }

  drawFrame = (f: FrameData, frameIdx: number | null, cv: HTMLCanvasElement, edit: boolean, bgHex: string | null = null): void => {
    const g = cv.getContext('2d')!;
    g.clearRect(0, 0, this.W, this.H);
    if (bgHex) {
      g.fillStyle = bgHex;
      g.fillRect(0, 0, this.W, this.H);
    }
    const grp = f.groupId ? this.getFrameGroup(f.groupId) : null;
    if (grp && grp.hidden) {
      return;
    }
    const grpAlpha = grp && grp.opacity != null ? clamp(grp.opacity, 0, 1) : 1;
    const fx = f.fx;
    const applyFx = !edit || this.fxPreviewActive;
    const camNow =
      !edit && frameIdx != null && this.frames.some((fr) => fr.cam) ? this.camFor(frameIdx) : null;
    const useSolo = edit && this.soloLi != null && this.soloLi >= 0 && this.soloLi < f.layers.length;

    if ((applyFx && fx && (fx.op !== 100 || colorFxActive(fx))) || grpAlpha < 1) {
      const buf = this.ensureScratch('fx', this.W, this.H);
      const bg = buf.getContext('2d')!;
      f.layers.forEach((_l, i) => {
        const isVis = useSolo ? i === this.soloLi : !!f.meta[i]?.visible;
        if (!isVis) return;
        bg.save();
        if (camNow) this.camApply(bg, camNow, f.meta[i].depth);
        this.drawLayerOn(bg, f, i);
        bg.restore();
      });
      g.save();
      g.translate(this.W / 2, this.H / 2);
      if (applyFx && fx && fx.rot) g.rotate((fx.rot * Math.PI) / 180);
      if (applyFx && fx && (fx.zoom !== 100 || fx.fh || fx.fv)) {
        const z = fx.zoom / 100;
        g.scale((fx.fh ? -1 : 1) * z, (fx.fv ? -1 : 1) * z);
      }
      const fxOp = applyFx && fx ? fx.op / 100 : 1;
      g.globalAlpha = clamp(fxOp * grpAlpha, 0, 1);
      if (applyFx && fx && this.filterSupported) g.filter = this.filterStr(fx);
      g.drawImage(buf, -this.W / 2, -this.H / 2);
      g.restore();
      return;
    }

    g.save();
    if (applyFx && fx && (fx.rot || fx.zoom !== 100 || fx.fh || fx.fv)) {
      g.translate(this.W / 2, this.H / 2);
      if (fx.rot) g.rotate((fx.rot * Math.PI) / 180);
      const z = fx.zoom / 100;
      g.scale((fx.fh ? -1 : 1) * z, (fx.fv ? -1 : 1) * z);
      g.translate(-this.W / 2, -this.H / 2);
    }
    f.layers.forEach((_l, i) => {
      const isVis = useSolo ? i === this.soloLi : !!f.meta[i]?.visible;
      if (!isVis) return;
      g.save();
      if (camNow) this.camApply(g, camNow, f.meta[i].depth);
      this.drawLayerOn(g, f, i);
      g.restore();
    });
    g.restore();
  };

  render(): void {
    const f = this.curF();
    if (!f || !this.compC) return;
    this.drawFrame(f, this.fi, this.compC, !this.playing);
    this.drawOnion();
    this.drawUI();
  }

  private isOpaqueBackgroundLayer(L: LayerCanvas): boolean {
    if (!L || (L._blank && !L._d) || (L._objs && L._objs.length > 0)) return false;
    try {
      if (!this.onionProbeC) {
        const c = document.createElement('canvas');
        c.width = 16;
        c.height = 9;
        this.onionProbeC = c;
      }
      const sg = this.onionProbeC.getContext('2d', { willReadFrequently: true });
      if (!sg) return false;
      sg.clearRect(0, 0, 16, 9);
      sg.drawImage(L, 0, 0, 16, 9);
      const data = sg.getImageData(0, 0, 16, 9).data;
      let filled = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 210) filled++;
      }
      return filled >= 16 * 9 * 0.85;
    } catch {
      return false;
    }
  }

  private drawOnion(): void {
    if (!this.onionC) return;
    const g = this.onionC.getContext('2d')!;
    g.clearRect(0, 0, this.W, this.H);
    if (!this.onion || this.playing) return;
    const tint = (fn: (b: CanvasRenderingContext2D) => void, col: string, a: number) => {
      const c = this.ensureScratch('onion', this.W, this.H);
      const b = c.getContext('2d')!;
      b.save();
      b.globalCompositeOperation = 'source-over';
      b.clearRect(0, 0, this.W, this.H);
      fn(b);
      b.globalCompositeOperation = 'source-in';
      b.fillStyle = col;
      b.fillRect(0, 0, this.W, this.H);
      b.restore();
      g.save();
      g.globalAlpha = clamp(a, 0.04, 0.82);
      g.drawImage(c, 0, 0);
      g.restore();
    };
    const drawAll = (fr: FrameData) => (b: CanvasRenderingContext2D) => {
      const grp = fr.groupId ? this.getFrameGroup(fr.groupId) : null;
      if (grp && grp.hidden) return;
      const useSolo = this.soloLi != null && this.soloLi >= 0 && this.soloLi < fr.layers.length;
      const skipBg = fr.layers.length > 1;
      fr.layers.forEach((layer, j) => {
        const isVis = useSolo ? j === this.soloLi : !!fr.meta[j]?.visible;
        if (!isVis) return;
        // Skip fully opaque painted background layers (when multi-layer) so they don't tint the entire canvas
        if (skipBg && !useSolo && j === 0 && this.isOpaqueBackgroundLayer(layer)) return;
        this.drawLayerOn(b, fr, j);
      });
    };
    // Smooth perceptual falloff keeps 1–4 neighbor frames readable; draw furthest first
    const maxK = Math.max(this.onionPrevN, this.onionNextN);
    for (let k = maxK; k >= 1; k--) {
      const alpha = this.onionOp * Math.pow(0.68, k - 1);
      if (k <= this.onionPrevN && this.fi - k >= 0) {
        tint(drawAll(this.frames[this.fi - k]), this.onionPrevColor, alpha);
      }
      if (k <= this.onionNextN && this.fi + k < this.frames.length) {
        tint(drawAll(this.frames[this.fi + k]), this.onionNextColor, alpha);
      }
    }
  }

  // ---------- UI Overlay (handles, guides, ruler, camera box, hover brush ring) ----------
  drawUI(): void {
    if (!this.uiC) return;
    const { w: uiW, h: uiH, dpr } = this.syncUiCanvasSize();
    const g = this.uiC.getContext('2d')!;
    g.save();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, uiW, uiH);
    if (this.playing) {
      g.restore();
      return;
    }

    g.translate(this.panX, this.panY);
    g.scale(this.zoom, this.zoom);

    const u = 1 / Math.max(0.1, this.zoom);
    if (this.gridMode === 'grid') {
      const step = 40;
      g.save();
      const darkPaper = this.paperBg === 'slate';
      for (let x = step; x < this.W; x += step) {
        const major = x % (step * 4) === 0;
        g.strokeStyle = darkPaper
          ? major
            ? 'rgba(148,163,184,0.22)'
            : 'rgba(148,163,184,0.1)'
          : major
            ? 'rgba(15,23,42,0.14)'
            : 'rgba(15,23,42,0.06)';
        g.lineWidth = u;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, this.H);
        g.stroke();
      }
      for (let y = step; y < this.H; y += step) {
        const major = y % (step * 4) === 0;
        g.strokeStyle = darkPaper
          ? major
            ? 'rgba(148,163,184,0.22)'
            : 'rgba(148,163,184,0.1)'
          : major
            ? 'rgba(15,23,42,0.14)'
            : 'rgba(15,23,42,0.06)';
        g.lineWidth = u;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(this.W, y);
        g.stroke();
      }
      g.restore();
    } else if (this.gridMode === 'thirds') {
      g.save();
      g.strokeStyle = 'rgba(14,165,233,0.42)';
      g.lineWidth = 1.2 * u;
      g.setLineDash([5 * u, 4 * u]);
      [this.W / 3, (this.W * 2) / 3].forEach((tx) => {
        g.beginPath();
        g.moveTo(tx, 0);
        g.lineTo(tx, this.H);
        g.stroke();
      });
      [this.H / 3, (this.H * 2) / 3].forEach((ty) => {
        g.beginPath();
        g.moveTo(0, ty);
        g.lineTo(this.W, ty);
        g.stroke();
      });
      g.setLineDash([]);
      g.fillStyle = 'rgba(14,165,233,0.6)';
      [this.W / 3, (this.W * 2) / 3].forEach((tx) => {
        [this.H / 3, (this.H * 2) / 3].forEach((ty) => {
          g.beginPath();
          g.arc(tx, ty, 3 * u, 0, Math.PI * 2);
          g.fill();
        });
      });
      g.restore();
    }

    if (this.safeGuides) {
      g.save();
      g.strokeStyle = 'rgba(45,108,223,.35)';
      g.lineWidth = u;
      g.setLineDash([6 * u, 4 * u]);
      g.strokeRect(this.W * 0.05, this.H * 0.05, this.W * 0.9, this.H * 0.9);
      g.strokeRect(this.W * 0.1, this.H * 0.1, this.W * 0.8, this.H * 0.8);
      g.beginPath();
      g.moveTo(this.W / 2, 0);
      g.lineTo(this.W / 2, this.H);
      g.moveTo(0, this.H / 2);
      g.lineTo(this.W, this.H / 2);
      g.stroke();
      g.restore();
    }

    if (this.symmetryOn) {
      this.drawSymmetryOverlay(g, u);
    }

    if (this.activeSnapLines.x != null || this.activeSnapLines.y != null) {
      g.save();
      g.strokeStyle = '#ec4899';
      g.lineWidth = 1.2 * u;
      g.setLineDash([4 * u, 4 * u]);
      if (this.activeSnapLines.x != null) {
        g.beginPath();
        g.moveTo(this.activeSnapLines.x, 0);
        g.lineTo(this.activeSnapLines.x, this.H);
        g.stroke();
      }
      if (this.activeSnapLines.y != null) {
        g.beginPath();
        g.moveTo(0, this.activeSnapLines.y);
        g.lineTo(this.W, this.activeSnapLines.y);
        g.stroke();
      }
      g.restore();
    }

    if (this.drag && (this.drag.mode === 'lasso' || this.drag.mode === 'marq')) {
      g.save();
      if (this.drag.mode === 'marq' && this.drag.last) {
        const a = this.drag.p0;
        const b = this.drag.last;
        const rx = Math.min(a.x, b.x);
        const ry = Math.min(a.y, b.y);
        const rw = Math.abs(b.x - a.x);
        const rh = Math.abs(b.y - a.y);
        g.fillStyle = 'rgba(37, 99, 235, 0.08)';
        g.fillRect(rx, ry, rw, rh);
        g.strokeStyle = '#2563eb';
        g.lineWidth = 1.6 * u;
        g.setLineDash([5 * u, 4 * u]);
        g.strokeRect(rx, ry, rw, rh);
      } else if (this.drag.pts.length > 1) {
        g.strokeStyle = '#2563eb';
        g.lineWidth = 1.6 * u;
        g.setLineDash([5 * u, 4 * u]);
        g.beginPath();
        this.drag.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.stroke();
      }
      g.restore();
    }

    if (this.floatSel) {
      if (this.motionArcOn) {
        const s = this.floatSel;
        const ctrl = this.getTweenCurveCtrl();
        g.save();
        g.strokeStyle = 'rgba(245, 158, 11, 0.85)';
        g.lineWidth = 2 * u;
        g.setLineDash([6 * u, 4 * u]);
        g.beginPath();
        g.moveTo(s.start.cx, s.start.cy);
        g.quadraticCurveTo(ctrl.x, ctrl.y, s.cx, s.cy);
        g.stroke();
        g.setLineDash([]);
        for (let t = 0; t <= 1.001; t += 0.125) {
          const inv = 1 - t;
          const px = inv * inv * s.start.cx + 2 * inv * t * ctrl.x + t * t * s.cx;
          const py = inv * inv * s.start.cy + 2 * inv * t * ctrl.y + t * t * s.cy;
          g.fillStyle = t === 0 ? '#10b981' : t > 0.99 ? '#e8472f' : '#f59e0b';
          g.beginPath();
          g.arc(px, py, (t === 0 || t > 0.99 ? 4.5 : 2.8) * u, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        g.lineWidth = u;
        g.beginPath();
        g.moveTo(s.start.cx, s.start.cy);
        g.lineTo(ctrl.x, ctrl.y);
        g.lineTo(s.cx, s.cy);
        g.stroke();
        g.fillStyle = '#ffffff';
        g.strokeStyle = '#f59e0b';
        g.lineWidth = 2.2 * u;
        g.beginPath();
        g.arc(ctrl.x, ctrl.y, 7 * u, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.restore();
      }
      this.drawHandles(g, this.floatSel);
    }

    if (this.curveAnchors.length > 0) {
      g.save();
      this.paintCurveAnchors(g, this.curveAnchors, this.color, this.penState.size, true);
      if (this.symmetryOn) {
        const mir = this.curveAnchors.map((a) => {
          const mp = this.mirrorPoint(a);
          const mhx = a.hx != null && a.hy != null ? this.mirrorPoint({ x: a.hx, y: a.hy }) : null;
          return {
            x: mp.x,
            y: mp.y,
            hx: mhx ? mhx.x : undefined,
            hy: mhx ? mhx.y : undefined,
          };
        });
        this.paintCurveAnchors(g, mir, this.color, this.penState.size, false);
      }
      g.strokeStyle = '#2d6cdf';
      g.lineWidth = 1.3 * u;
      this.curveAnchors.forEach((a, idx) => {
        if (a.hx != null && a.hy != null && (a.hx !== a.x || a.hy !== a.y)) {
          const oppX = a.x * 2 - a.hx;
          const oppY = a.y * 2 - a.hy;
          g.beginPath();
          g.moveTo(oppX, oppY);
          g.lineTo(a.hx, a.hy);
          g.stroke();
          g.fillStyle = '#fff';
          g.beginPath();
          g.arc(a.hx, a.hy, 4 * u, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
        g.fillStyle = idx === 0 ? '#10b981' : '#2d6cdf';
        g.strokeStyle = '#fff';
        g.fillRect(a.x - 4 * u, a.y - 4 * u, 8 * u, 8 * u);
        g.strokeRect(a.x - 4 * u, a.y - 4 * u, 8 * u, 8 * u);
        if (
          idx === 0 &&
          this.curveAnchors.length >= 3 &&
          this.hoverPt &&
          Math.hypot(this.hoverPt.x - a.x, this.hoverPt.y - a.y) <= 12 * u
        ) {
          g.strokeStyle = '#10b981';
          g.lineWidth = 2 * u;
          g.beginPath();
          g.arc(a.x, a.y, 10 * u, 0, Math.PI * 2);
          g.stroke();
        }
      });
      g.restore();
    }

    if (this.bsplineNodes.length > 0) {
      this.drawBSplineOverlay(g, u);
    }

    if (this.rigOverlay) {
      this.drawRigOverlay(g, u);
    }

    // Camera viewfinder overlay when camera picking is active or cur frame has cam
    const f = this.curF();
    if (this.pickingMode === 'cam' || (f && f.cam)) {
      const c = (f && f.cam) || this.camFor(this.fi);
      if (c && (c.z !== 1 || c.x !== this.W / 2 || c.y !== this.H / 2 || this.pickingMode === 'cam')) {
        const w = this.W / c.z;
        const h = this.H / c.z;
        g.save();
        g.strokeStyle = '#ff6a4d';
        g.lineWidth = 2 * u;
        g.setLineDash([8 * u, 5 * u]);
        g.strokeRect(c.x - w / 2, c.y - h / 2, w, h);
        g.setLineDash([]);
        g.fillStyle = '#ff6a4d';
        g.beginPath();
        g.arc(c.x, c.y, 4.5 * u, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }

    if (this.ruler.on) this.drawRuler(g);

    // Live Brush / Eraser / Line-width cursor preview
    if (
      this.hoverPt &&
      !this.drag &&
      !this.panStart &&
      (this.tool === 'pen' || this.tool === 'eraser')
    ) {
      const r = Math.max(1.5, this.curToolState().size / 2);
      g.save();
      g.strokeStyle = this.tool === 'eraser' ? '#e8472f' : this.color === '#ffffff' ? '#475569' : this.color;
      g.lineWidth = Math.max(1, 1.3 * u);
      g.beginPath();
      g.arc(this.hoverPt.x, this.hoverPt.y, r, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = Math.max(0.7, 0.8 * u);
      g.beginPath();
      g.arc(this.hoverPt.x, this.hoverPt.y, Math.max(0.5, r - u), 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  private getRulerGeometry(): { cx: number; cy: number; ux: number; uy: number; angle: number; arm: number } {
    const cx = (this.ruler.x1 + this.ruler.x2) / 2;
    const cy = (this.ruler.y1 + this.ruler.y2) / 2;
    const dx = this.ruler.x2 - this.ruler.x1;
    const dy = this.ruler.y2 - this.ruler.y1;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L;
    const uy = dy / L;
    const angle = Math.atan2(uy, ux);
    // Keep rotate knobs at a consistent comfortable screen distance from the center pivot across zoom levels
    const arm = clamp(150 / Math.max(0.25, this.zoom), 42, Math.max(this.W, this.H) * 0.45);
    return { cx, cy, ux, uy, angle, arm };
  }

  private getRulerHandles(): { movePt: Point; rotA: Point; rotB: Point } {
    const { cx, cy, ux, uy, arm } = this.getRulerGeometry();
    return {
      movePt: { x: cx, y: cy },
      rotA: { x: cx - ux * arm, y: cy - uy * arm },
      rotB: { x: cx + ux * arm, y: cy + uy * arm },
    };
  }

  resetRuler(): void {
    this.ruler = { on: true, x1: 0, y1: this.H / 2, x2: this.W, y2: this.H / 2 };
    this.rulerInitialized = true;
    this.drawUI();
    this.emit();
  }

  private drawRuler(g: CanvasRenderingContext2D): void {
    const { cx, cy, ux, uy, angle } = this.getRulerGeometry();
    const { movePt, rotA, rotB } = this.getRulerHandles();
    const nx = -uy;
    const ny = ux;
    const u = 1 / Math.max(0.1, this.zoom);
    const span = Math.max(this.W, this.H) * 2.5 + 1200;
    const moveActive = this.rulerHover === 2 || this.rulerDrag?.handle === 2;
    const rotAActive = this.rulerHover === 0 || this.rulerDrag?.handle === 0;
    const rotBActive = this.rulerHover === 1 || this.rulerDrag?.handle === 1;
    const anyActive = moveActive || rotAActive || rotBActive;

    g.save();
    // Crisp straight guide line extending across the whole canvas (like Mirror line, no box)
    g.strokeStyle = anyActive ? 'rgba(45, 108, 223, 0.95)' : 'rgba(45, 108, 223, 0.78)';
    g.lineWidth = (anyActive ? 2.2 : 1.7) * u;
    g.beginPath();
    g.moveTo(cx - ux * span, cy - uy * span);
    g.lineTo(cx + ux * span, cy + uy * span);
    g.stroke();

    // Subtle hairline ticks perpendicular to the straight line (batched into a single path)
    const step = this.zoom >= 1.2 ? 20 : this.zoom >= 0.5 ? 40 : 80;
    const halfTicks = Math.ceil((Math.max(this.W, this.H) * 1.2) / step);
    g.strokeStyle = 'rgba(45, 108, 223, 0.45)';
    g.lineWidth = u;
    g.beginPath();
    for (let k = -halfTicks; k <= halfTicks; k++) {
      if (k === 0) continue;
      const dist = k * step;
      const tickLen = (k % 5 === 0 ? 7 : 3.5) * u;
      const px = cx + ux * dist;
      const py = cy + uy * dist;
      g.moveTo(px - nx * tickLen, py - ny * tickLen);
      g.lineTo(px + nx * tickLen, py + ny * tickLen);
    }
    g.stroke();

    // Two rotate/tilt knobs on the line
    [
      { pt: rotA, active: rotAActive },
      { pt: rotB, active: rotBActive },
    ].forEach(({ pt, active }) => {
      const r = (active ? 7 : 5.5) * u;
      g.fillStyle = active ? '#2d6cdf' : '#ffffff';
      g.strokeStyle = '#2d6cdf';
      g.lineWidth = 2 * u;
      g.beginPath();
      g.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = active ? '#ffffff' : '#2d6cdf';
      g.beginPath();
      g.arc(pt.x, pt.y, 1.8 * u, 0, Math.PI * 2);
      g.fill();
    });

    // Center move grip with 4-way crosshair (matching Mirror symmetry grip)
    const moveR = (moveActive ? 11.5 : 9.5) * u;
    if (moveActive) {
      g.fillStyle = 'rgba(45, 108, 223, 0.22)';
      g.beginPath();
      g.arc(movePt.x, movePt.y, moveR + 4 * u, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#2d6cdf';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2 * u;
    g.beginPath();
    g.arc(movePt.x, movePt.y, moveR, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    const armCross = 4.5 * u;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.6 * u;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(movePt.x - armCross, movePt.y);
    g.lineTo(movePt.x + armCross, movePt.y);
    g.moveTo(movePt.x, movePt.y - armCross);
    g.lineTo(movePt.x, movePt.y + armCross);
    g.stroke();

    // Live angle / coordinate pill while dragging ruler
    if (this.rulerDrag) {
      const deg = Math.round((((angle * 180) / Math.PI) % 180 + 180) % 180);
      const dispDeg = deg === 180 ? 0 : deg;
      const label =
        this.rulerDrag.handle === 2 ? `X ${Math.round(cx)} · Y ${Math.round(cy)}` : `${dispDeg}°`;
      const anchor =
        this.rulerDrag.handle === 0 ? rotA : this.rulerDrag.handle === 1 ? rotB : movePt;
      g.font = `600 ${11 * u}px system-ui, sans-serif`;
      const tw = g.measureText(label).width;
      const px = anchor.x + 14 * u;
      const py = anchor.y - 12 * u;
      g.fillStyle = 'rgba(20, 21, 25, 0.88)';
      g.beginPath();
      g.roundRect(px, py - 10 * u, tw + 12 * u, 20 * u, 5 * u);
      g.fill();
      g.fillStyle = '#ffffff';
      g.textBaseline = 'middle';
      g.fillText(label, px + 6 * u, py);
    }
    g.restore();
  }

  // ---------- Float & Transform ----------
  private fPt(s: FloatingSelection, u: number, v: number): Point {
    const c = Math.cos(s.rot || 0);
    const sn = Math.sin(s.rot || 0);
    const x = u * s.sx;
    const y = v * s.sy;
    return { x: s.cx + x * c - y * sn, y: s.cy + x * sn + y * c };
  }

  private floatPad(s: FloatingSelection): number {
    return s.outline && s.outline.width > 0 ? clamp(Math.round(s.outline.width), 1, 24) + 2 : 0;
  }

  private drawFloat(g: CanvasRenderingContext2D): void {
    const s = this.floatSel;
    if (!s) return;
    const rb = getNodeRenderBitmap(s);
    paintNodeShadow(g, s, 1, rb);
    g.save();
    g.globalAlpha = s.alpha == null ? 1 : s.alpha;
    g.translate(s.cx, s.cy);
    g.rotate(s.rot || 0);
    g.scale(s.sx, s.sy);
    g.imageSmoothingQuality = 'high';
    g.drawImage(rb.bmp, -rb.w / 2, -rb.h / 2);
    g.restore();
  }

  private handlePos(s: FloatingSelection): Record<string, Point> {
    const pad = this.floatPad(s);
    const hw = s.w / 2 + pad;
    const hh = s.h / 2 + pad;
    const out: Record<string, Point> = {
      tl: this.fPt(s, -hw, -hh),
      tm: this.fPt(s, 0, -hh),
      tr: this.fPt(s, hw, -hh),
      mr: this.fPt(s, hw, 0),
      br: this.fPt(s, hw, hh),
      bm: this.fPt(s, 0, hh),
      bl: this.fPt(s, -hw, hh),
      lm: this.fPt(s, -hw, 0),
    };
    const tm = out.tm;
    const c = Math.cos(s.rot || 0);
    const sn = Math.sin(s.rot || 0);
    const dir = s.sy >= 0 ? 1 : -1;
    out.rot = { x: tm.x + (sn * 20 * dir) / this.zoom, y: tm.y - (c * 20 * dir) / this.zoom };
    return out;
  }

  private drawHandles(g: CanvasRenderingContext2D, s: FloatingSelection): void {
    const u = 1 / this.zoom;
    const hp = this.handlePos(s);
    const pad = this.floatPad(s);
    const screenW = (s.w + pad * 2) * Math.abs(s.sx) * this.zoom;
    const screenH = (s.h + pad * 2) * Math.abs(s.sy) * this.zoom;
    const compact = clamp(Math.min(screenW, screenH) / 42, 0.58, 1);

    g.save();
    g.strokeStyle = '#2d6cdf';
    g.lineWidth = 1.4 * u;
    g.setLineDash([4 * u, 3 * u]);
    g.beginPath();
    g.moveTo(hp.tl.x, hp.tl.y);
    g.lineTo(hp.tr.x, hp.tr.y);
    g.lineTo(hp.br.x, hp.br.y);
    g.lineTo(hp.bl.x, hp.bl.y);
    g.closePath();
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(hp.tm.x, hp.tm.y);
    g.lineTo(hp.rot.x, hp.rot.y);
    g.stroke();

    const rc = 5 * u * compact;
    ['tl', 'tr', 'br', 'bl'].forEach((k) => {
      const p = hp[k];
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#2d6cdf';
      g.lineWidth = 1.5 * u;
      g.fillRect(p.x - rc / 2, p.y - rc / 2, rc, rc);
      g.strokeRect(p.x - rc / 2, p.y - rc / 2, rc, rc);
    });

    // Edge midpoint handles (only when edge is long enough so small objects stay uncluttered)
    const rot = s.rot || 0;
    const edgeSpecs: { k: string; horiz: boolean; show: boolean }[] = [
      { k: 'tm', horiz: true, show: screenW >= 28 },
      { k: 'bm', horiz: true, show: screenW >= 28 },
      { k: 'lm', horiz: false, show: screenH >= 28 },
      { k: 'mr', horiz: false, show: screenH >= 28 },
    ];
    edgeSpecs.forEach(({ k, horiz, show }) => {
      if (!show) return;
      const p = hp[k];
      const bw = (horiz ? 7.5 : 3.8) * u * compact;
      const bh = (horiz ? 3.8 : 7.5) * u * compact;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(rot);
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#2d6cdf';
      g.lineWidth = 1.4 * u;
      g.fillRect(-bw / 2, -bh / 2, bw, bh);
      g.strokeRect(-bw / 2, -bh / 2, bw, bh);
      g.restore();
    });

    g.fillStyle = '#e8472f';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.4 * u;
    g.beginPath();
    g.arc(hp.rot.x, hp.rot.y, 3.8 * u * compact, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (s.pivot) {
      const pv = this.fPt(s, s.pivot.u, s.pivot.v);
      const q = 4.5 * u;
      g.strokeStyle = '#fff';
      g.lineWidth = 2.6 * u;
      g.beginPath();
      g.arc(pv.x, pv.y, q, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = '#e8472f';
      g.lineWidth = 1.4 * u;
      g.beginPath();
      g.arc(pv.x, pv.y, q, 0, Math.PI * 2);
      g.moveTo(pv.x - q * 1.4, pv.y);
      g.lineTo(pv.x + q * 1.4, pv.y);
      g.moveTo(pv.x, pv.y - q * 1.4);
      g.lineTo(pv.x, pv.y + q * 1.4);
      g.stroke();
    }
    g.restore();
  }

  private hitHandle(p: Point, s: FloatingSelection, pointerType?: string): string | null {
    const hp = this.handlePos(s);
    const isTouch = pointerType === 'touch';
    const pad = this.floatPad(s);
    const absSx = Math.max(0.05, Math.abs(s.sx));
    const absSy = Math.max(0.05, Math.abs(s.sy));
    const visHalfW = (s.w / 2 + pad) * absSx;
    const visHalfH = (s.h / 2 + pad) * absSy;
    const screenW = visHalfW * 2 * this.zoom;
    const screenH = visHalfH * 2 * this.zoom;

    const c = Math.cos(s.rot || 0);
    const sn = Math.sin(s.rot || 0);
    const dx = p.x - s.cx;
    const dy = p.y - s.cy;
    const uLocal = (dx * c + dy * sn) / (s.sx || 1);
    const vLocal = (-dx * sn + dy * c) / (s.sy || 1);
    const sxDist = Math.abs(uLocal) * absSx;
    const syDist = Math.abs(vLocal) * absSy;

    // Rotation knob sits outside top-center
    const rotTol = (isTouch ? 13 : 6.5) / this.zoom;
    if (Math.hypot(p.x - hp.rot.x, p.y - hp.rot.y) <= rotTol) return 'rot';

    // Prioritize moving when clicking inside the body of a small object
    const baseTol = (isTouch ? 13 : 6.5) / this.zoom;
    const cornerTol = clamp(baseTol, 2.5 / this.zoom, Math.max(2.5 / this.zoom, Math.min(visHalfW, visHalfH) * 0.34));
    const moveInsetX = Math.min(cornerTol, visHalfW * 0.42);
    const moveInsetY = Math.min(cornerTol, visHalfH * 0.42);
    if (sxDist <= Math.max(0, visHalfW - moveInsetX) && syDist <= Math.max(0, visHalfH - moveInsetY)) {
      return 'move';
    }

    const keys = ['tl', 'tr', 'br', 'bl'];
    if (screenW >= 28) keys.push('tm', 'bm');
    if (screenH >= 28) keys.push('mr', 'lm');
    for (const k of keys) {
      if (Math.hypot(p.x - hp[k].x, p.y - hp[k].y) <= cornerTol) return k;
    }

    const movePad = (isTouch ? 12 : 5) / this.zoom;
    if (sxDist <= visHalfW + movePad && syDist <= visHalfH + movePad) {
      return 'move';
    }
    return null;
  }

  private setFloatPos(s: FloatingSelection, cx: number, cy: number, sx: number, sy: number, rot: number): void {
    const p = s.pivot ? this.fPt(s, s.pivot.u, s.pivot.v) : null;
    s.cx = cx;
    s.cy = cy;
    s.sx = sx;
    s.sy = sy;
    s.rot = rot;
    if (p) {
      const q = this.fPt(s, s.pivot!.u, s.pivot!.v);
      s.cx += p.x - q.x;
      s.cy += p.y - q.y;
    }
  }

  // ---------- History (Undo / Redo) ----------
  private estimateUndoBytes(entry: UndoEntry): number {
    if (entry.bytes != null) return entry.bytes;
    let b = 32768;
    if (entry.kind === 'layer') b = entry.d.data.byteLength + 16384;
    else if (entry.kind === 'struct') b = estimateFramesBytes(entry.frames);
    entry.bytes = b;
    return b;
  }

  private totalUndoBytes(): number {
    let sum = 0;
    for (const e of this.undoStack) sum += this.estimateUndoBytes(e);
    for (const e of this.redoStack) sum += this.estimateUndoBytes(e);
    return sum;
  }

  private disposeUndoEntry(entry?: UndoEntry): void {
    if (!entry) return;
    if (entry.kind === 'struct') {
      entry.frames.forEach((f) => disposeFrame(f));
      entry.frames.length = 0;
    }
  }

  private clearRedoStack(): void {
    while (this.redoStack.length) {
      this.disposeUndoEntry(this.redoStack.pop());
    }
  }

  private clearHistory(): void {
    while (this.undoStack.length) {
      this.disposeUndoEntry(this.undoStack.pop());
    }
    this.clearRedoStack();
  }

  private trimUndoHistory(): void {
    const maxCount = isSmallScreen() ? 14 : 28;
    const maxBytes = Math.max(40, Math.round(memBudget() * 0.45)) * 1048576;
    while (this.undoStack.length > 1 && (this.undoStack.length > maxCount || this.totalUndoBytes() > maxBytes)) {
      if (this.redoStack.length > 0 && this.totalUndoBytes() > maxBytes) {
        this.disposeUndoEntry(this.redoStack.shift());
      } else {
        this.disposeUndoEntry(this.undoStack.shift());
      }
    }
    while (this.redoStack.length > maxCount) {
      this.disposeUndoEntry(this.redoStack.shift());
    }
  }

  private pushUndo(entry: UndoEntry): void {
    if (this.suppressUndo) return;
    this.clearRedoStack();
    this.estimateUndoBytes(entry);
    this.undoStack.push(entry);
    this.trimUndoHistory();
  }

  private saveStructUndo(): void {
    this.pushUndo({
      kind: 'struct',
      frames: this.frames.map((f) => cloneFrame(f, this.W, this.H)),
      frameGroups: this.frameGroups.map((g) => ({ ...g })),
      fi: this.fi,
      li: this.li,
    });
  }

  private startObjUndo(): void {
    const c = this.curL();
    this.lastObjSnapshot = { c, objs: snapObjs(c) };
  }

  private commitObjUndo(): void {
    if (!this.lastObjSnapshot) return;
    const { c, objs } = this.lastObjSnapshot;
    this.lastObjSnapshot = null;
    const fi = this.frames.indexOf(this.curF());
    const li = this.curF().layers.indexOf(c);
    if (fi < 0 || li < 0) return;
    this.pushUndo({ kind: 'objs', f: fi, l: li, b: objs, a: snapObjs(c) });
  }

  private makeFloat(
    bmp: HTMLCanvasElement,
    cx: number,
    cy: number,
    extra: Partial<FloatingSelection> = {},
  ): void {
    const f = this.curF();
    this.tweenCurveCtrl = null;
    this.floatSel = Object.assign(
      {
        bmp,
        w: bmp.width,
        h: bmp.height,
        cx,
        cy,
        sx: 1,
        sy: 1,
        rot: 0,
        alpha: 1,
        frame: f,
        li: this.li,
        objectId: nextOid(),
        objectName: 'Selection',
        start: { cx, cy, sx: 1, sy: 1, rot: 0, alpha: 1, w: bmp.width, h: bmp.height },
      },
      extra,
    );
    if (!extra.start) {
      this.floatSel.start = {
        cx: this.floatSel.cx,
        cy: this.floatSel.cy,
        sx: this.floatSel.sx,
        sy: this.floatSel.sy,
        rot: this.floatSel.rot,
        alpha: this.floatSel.alpha,
        w: this.floatSel.w,
        h: this.floatSel.h,
        shadow: this.floatSel.shadow ? cloneShadowSpec(this.floatSel.shadow) : null,
      };
    }
    this.floatDirty = !!extra._own;
    this.render();
    this.emit();
  }

  private bakeAt(s: FloatingSelection, L: LayerCanvas): void {
    const rb = getNodeRenderBitmap(s);
    const g = L.getContext('2d')!;
    paintNodeShadow(g, s, 1, rb);
    g.save();
    g.globalAlpha = s.alpha == null ? 1 : s.alpha;
    g.translate(s.cx, s.cy);
    g.rotate(s.rot || 0);
    g.scale(s.sx, s.sy);
    g.imageSmoothingQuality = 'high';
    g.drawImage(rb.bmp, -rb.w / 2, -rb.h / 2);
    g.restore();
    L._d = 1;
  }

  private floatToNode(s: FloatingSelection): SceneNode {
    return {
      id: s.objectId,
      name: s.objectName || 'Object',
      bmp: s.bmp,
      w: s.w,
      h: s.h,
      cx: s.cx,
      cy: s.cy,
      sx: s.sx,
      sy: s.sy,
      rot: s.rot || 0,
      alpha: s.alpha == null ? 1 : s.alpha,
      shape: cloneShapeSpec(s.shape),
      textSpec: s.textSpec ? Object.assign({}, s.textSpec) : null,
      outline: s.outline ? Object.assign({}, s.outline) : null,
      shadow: s.shadow ? cloneShadowSpec(s.shadow) : null,
      locked: !!s.locked,
      kids: s.kids || null,
      bx: s.bx || 0,
      by: s.by || 0,
      temp: !!s.temp,
    };
  }

  private snapLayerWithFloat(L: LayerCanvas, s: FloatingSelection): SceneNode[] {
    const a = snapObjs(L);
    if (s.kids && s.kids.length && s.temp) {
      const list = s.kids.map((k) => composeChild(s, k));
      a.splice(s.zi == null ? a.length : Math.min(s.zi, a.length), 0, ...list);
      return a;
    }
    a.splice(s.zi == null ? a.length : Math.min(s.zi, a.length), 0, this.floatToNode(s));
    return a;
  }

  private dropFloat(s: FloatingSelection, L: LayerCanvas): void {
    const a = objsOf(L);
    if (s.kids && s.kids.length) {
      if (s.temp) {
        const list = s.kids.map((k) => composeChild(s, k));
        a.splice(s.zi == null ? a.length : Math.min(s.zi, a.length), 0, ...list);
      } else {
        a.splice(s.zi == null ? a.length : Math.min(s.zi, a.length), 0, this.floatToNode(s));
      }
      L._d = 1;
      return;
    }
    a.splice(s.zi == null ? a.length : Math.min(s.zi, a.length), 0, this.floatToNode(s));
    L._d = 1;
  }

  commitFloat(): void {
    const s = this.floatSel;
    if (!s) return;
    this.floatSel = null;
    this.pickingMode = null;
    const L = s.frame.layers[s.li];
    const fi = this.frames.indexOf(s.frame);
    if (s.rasterLift) {
      if (s._own && fi >= 0) {
        this.pushUndo({
          kind: 'layer',
          f: fi,
          l: s.li,
          d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
          b: snapObjs(L),
        });
      }
      this.bakeAt(s, L);
      this.dirty();
      this.render();
      this.emit();
      return;
    }
    const hadOwnSnap = !!(this.lastObjSnapshot && this.lastObjSnapshot.c === L);
    const shouldUndo = hadOwnSnap && this.floatDirty;
    this.floatDirty = false;
    this.dropFloat(s, L);
    if (fi >= 0 && shouldUndo) {
      this.commitObjUndo();
    } else {
      this.lastObjSnapshot = null;
    }
    this.dirty();
    this.render();
    this.emit();
  }

  private promoteFloatToObjectLayer(s: FloatingSelection): void {
    if (!s.rasterLift) return;
    const f = s.frame;
    const L = f.layers[s.li];
    // Selection pixels were already lifted out of L; keep remaining raster art intact
    s.rasterLift = false;
    f.meta[s.li].object = true;
    L._d = 1;
    this.lastObjSnapshot = { c: L, objs: snapObjs(L) };
  }

  private cancelFloat(): void {
    const s = this.floatSel;
    if (!s) return;
    this.floatSel = null;
    this.pickingMode = null;
    const L = s.frame.layers[s.li];
    if (s.rasterLift) {
      if (s.start) Object.assign(s, s.start);
      this.bakeAt(s, L);
    } else if (s._own) {
      // Remove freshly added cancelled item? drop back where it was
      this.dropFloat(s, L);
    } else {
      if (s.start) Object.assign(s, s.start);
      this.dropFloat(s, L);
    }
    this.lastObjSnapshot = null;
    this.render();
    this.emit();
  }

  undo(): void {
    if (this.bsplineNodes.length > 0) {
      this.undoLastBSplineNode();
      return;
    }
    if (this.curveAnchors.length > 0) {
      this.undoLastCurveAnchor();
      return;
    }
    if (this.floatSel) this.commitFloat();
    const a = this.undoStack.pop();
    if (!a) return;
    if (a.kind === 'struct') {
      const redoEntry: UndoEntry = {
        kind: 'struct',
        frames: this.frames.map((f) => cloneFrame(f, this.W, this.H)),
        frameGroups: this.frameGroups.map((g) => ({ ...g })),
        fi: this.fi,
        li: this.li,
      };
      this.estimateUndoBytes(redoEntry);
      this.redoStack.push(redoEntry);
      this.frames.forEach((f) => disposeFrame(f));
      this.frames = a.frames;
      if (a.frameGroups) this.frameGroups = a.frameGroups.map((g) => ({ ...g }));
      this.pruneUnusedFrameGroups();
      this.fi = Math.min(a.fi, this.frames.length - 1);
      this.li = Math.min(a.li, this.curF().layers.length - 1);
      this.clampLoopRange();
      this.invalidateWaveCache();
      this.trimUndoHistory();
      this.render();
      this.dirty();
      this.emit();
      return;
    }
    const f = this.frames[a.f];
    if (!f || !f.layers[a.l]) return;
    const L = f.layers[a.l];
    if (a.kind === 'objs') {
      const redoEntry: UndoEntry = { kind: 'objs', f: a.f, l: a.l, b: snapObjs(L) };
      this.estimateUndoBytes(redoEntry);
      this.redoStack.push(redoEntry);
      L._objs = a.b.map(cloneNode);
    } else {
      const g = L.getContext('2d')!;
      const redoEntry: UndoEntry = {
        kind: 'layer',
        f: a.f,
        l: a.l,
        d: g.getImageData(0, 0, this.W, this.H),
        b: snapObjs(L),
      };
      this.estimateUndoBytes(redoEntry);
      this.redoStack.push(redoEntry);
      g.putImageData(a.d, 0, 0);
      L._objs = (a.b || []).map(cloneNode);
    }
    L._d = 1;
    L._blank = false;
    this.fi = a.f;
    this.li = a.l;
    this.trimUndoHistory();
    this.render();
    this.dirty();
    this.emit();
  }

  redo(): void {
    if (this.tool === 'bspline' && this.bsplineRedoNodes.length > 0) {
      this.redoLastBSplineNode();
      return;
    }
    if (this.floatSel) this.commitFloat();
    const a = this.redoStack.pop();
    if (!a) return;
    if (a.kind === 'struct') {
      const undoEntry: UndoEntry = {
        kind: 'struct',
        frames: this.frames.map((f) => cloneFrame(f, this.W, this.H)),
        frameGroups: this.frameGroups.map((g) => ({ ...g })),
        fi: this.fi,
        li: this.li,
      };
      this.estimateUndoBytes(undoEntry);
      this.undoStack.push(undoEntry);
      this.frames.forEach((f) => disposeFrame(f));
      this.frames = a.frames;
      if (a.frameGroups) this.frameGroups = a.frameGroups.map((g) => ({ ...g }));
      this.pruneUnusedFrameGroups();
      this.fi = Math.min(a.fi, this.frames.length - 1);
      this.li = Math.min(a.li, this.curF().layers.length - 1);
      this.clampLoopRange();
      this.invalidateWaveCache();
      this.trimUndoHistory();
      this.render();
      this.dirty();
      this.emit();
      return;
    }
    const f = this.frames[a.f];
    if (!f || !f.layers[a.l]) return;
    const L = f.layers[a.l];
    if (a.kind === 'objs') {
      const undoEntry: UndoEntry = { kind: 'objs', f: a.f, l: a.l, b: snapObjs(L) };
      this.estimateUndoBytes(undoEntry);
      this.undoStack.push(undoEntry);
      L._objs = a.b.map(cloneNode);
    } else {
      const g = L.getContext('2d')!;
      const undoEntry: UndoEntry = {
        kind: 'layer',
        f: a.f,
        l: a.l,
        d: g.getImageData(0, 0, this.W, this.H),
        b: snapObjs(L),
      };
      this.estimateUndoBytes(undoEntry);
      this.undoStack.push(undoEntry);
      g.putImageData(a.d, 0, 0);
      L._objs = (a.b || []).map(cloneNode);
    }
    L._d = 1;
    L._blank = false;
    this.fi = a.f;
    this.li = a.l;
    this.trimUndoHistory();
    this.render();
    this.dirty();
    this.emit();
  }

  // ---------- Pointer / Drawing Handlers ----------
  onStagePointerDown(e: PointerEvent): void {
    if (!this.viewEl) return;
    if (document.body.dataset.dockDragging === '1') return;
    if ((e.target as Element | null)?.closest?.('[data-floating-dock="true"]')) return;
    if (e.pointerType === 'mouse') {
      for (const id of Array.from(this.pointers.keys())) {
        if (id !== e.pointerId) this.pointers.delete(id);
      }
      this.pinchStart = null;
    } else if (e.isPrimary && this.pointers.size >= 2) {
      this.pointers.clear();
      this.pinchStart = null;
    }
    try {
      this.viewEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failures on synthetic/resumed pointers
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.cancelZoomAnim(false);
      const pts = [...this.pointers.values()];
      this.drag = null;
      this.panStart = null;
      if (this.liveC) {
        this.liveC.style.opacity = '1';
        this.liveC.getContext('2d')!.clearRect(0, 0, this.W, this.H);
      }
      const r = this.viewEl.getBoundingClientRect();
      const d0 = Math.max(16, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const cx0 = (pts[0].x + pts[1].x) / 2;
      const cy0 = (pts[0].y + pts[1].y) / 2;
      this.pinchStart = {
        d: d0,
        z: this.zoom,
        sx: (cx0 - r.left - this.panX) / this.zoom,
        sy: (cy0 - r.top - this.panY) / this.zoom,
        rLeft: r.left,
        rTop: r.top,
        latestD: d0,
        latestCx: cx0,
        latestCy: cy0,
      };
      return;
    }
    if (e.button === 1 || this.spaceDown || this.tool === 'hand') {
      if (e.button === 1) e.preventDefault();
      this.cancelZoomAnim(false);
      this.panStart = { sx: e.clientX, sy: e.clientY, px: this.panX, py: this.panY };
      if (this.viewEl) this.viewEl.style.cursor = 'grabbing';
      return;
    }
    if (this.playing) return;
    if (e.button === 2 && this.drag) {
      e.preventDefault();
      this.beginRightCarry(this.toStage(e.clientX, e.clientY));
      if (this.viewEl) this.viewEl.style.cursor = 'move';
      return;
    }
    if (e.button !== 0) return;

    const p = this.toStage(e.clientX, e.clientY);
    const nowTs = Date.now();
    const isFastDblClick =
      this.lastFastClickTool === this.tool &&
      this.lastFastClickPt != null &&
      nowTs - this.lastFastClickTs <= this.FAST_DBL_MS &&
      Math.hypot(p.x - this.lastFastClickPt.x, p.y - this.lastFastClickPt.y) <= 10 / Math.max(0.25, this.zoom);
    this.lastClickWasFastDbl = isFastDblClick;
    this.lastFastClickTs = nowTs;
    this.lastFastClickPt = { x: p.x, y: p.y };
    this.lastFastClickTool = this.tool;

    // Special interactive picking modes
    if (this.pickingMode === 'pivot' && this.floatSel) {
      this.pickPivot(p);
      return;
    }
    if (this.pickingMode === 'lip') {
      this.lipPos = { x: Math.round(p.x), y: Math.round(p.y) };
      this.pickingMode = null;
      this.toast(`Mouth position set to (${this.lipPos.x}, ${this.lipPos.y})`);
      this.emit();
      return;
    }
    if (this.pickingMode === 'cam') {
      const f = this.curF();
      const c = f.cam || this.camFor(this.fi);
      this.camDrag = true;
      this.camS0 = p;
      this.camK0 = { x: c.x, y: c.y };
      return;
    }
    if (this.pickingMode === 'loop') {
      this.drag = { mode: 'loopPick', p0: p, last: p, pts: [], a0: 0 };
      return;
    }

    // Direct On-Canvas IK Rig Joint Pin Hit-Testing
    if (this.rigOverlay) {
      const pins = this.getRigOverlayPins();
      const tol = (e.pointerType === 'touch' ? 24 : 16) / this.zoom;
      const hitPin = [...pins].reverse().find((pin) => Math.hypot(p.x - pin.x, p.y - pin.y) <= tol);
      if (hitPin) {
        this.rigDragJoint = hitPin.id;
        return;
      }
    }

    // Symmetry axis handles (drag center handle to move anywhere, top handle to rotate, double-click center to re-center)
    const sh = this.hitSymmetryHandle(p, e.pointerType);
    if (sh != null) {
      if (sh === 'move' && e.detail >= 2) {
        this.resetSymmetryAxis();
        return;
      }
      const ax = this.getSymmetryAxis();
      this.symmetryDrag = {
        mode: sh,
        p0: p,
        startPos: { x: ax.cx, y: ax.cy },
        startAngle: ax.angle,
      };
      return;
    }

    // Ruler handle drag (endpoints rotate around center; center handle moves anywhere; double-click center resets horizontal)
    const rh = this.hitRulerHandle(p, e.pointerType);
    if (rh != null) {
      if (rh === 2 && e.detail >= 2) {
        this.resetRuler();
        return;
      }
      this.rulerDrag = { handle: rh, p0: p, r0: Object.assign({}, this.ruler) };
      return;
    }

    // Floating transform + motion arc control point interaction
    if (this.floatSel) {
      if (this.motionArcOn) {
        const ctrl = this.getTweenCurveCtrl();
        const tol = (e.pointerType === 'touch' ? 22 : 14) / this.zoom;
        if (Math.hypot(p.x - ctrl.x, p.y - ctrl.y) <= tol) {
          this.drag = { mode: 'arcCtrl', p0: p, last: p, pts: [], a0: 0 };
          return;
        }
      }
      const h = this.hitHandle(p, this.floatSel, e.pointerType);
      if (h) {
        const s = this.floatSel;
        const preObjs = !s.rasterLift ? this.snapLayerWithFloat(s.frame.layers[s.li], s) : null;
        this.drag = {
          mode: 'tr',
          h,
          p0: p,
          last: p,
          pts: [],
          s: this.fPt(s, 0, 0),
          a0: Math.atan2(p.y - s.cy, p.x - s.cx),
          start: { cx: s.cx, cy: s.cy, sx: s.sx, sy: s.sy, rot: s.rot, alpha: s.alpha, w: s.w, h: s.h },
          startShape: cloneShapeSpec(s.shape),
          preObjs,
        };
        return;
      }
      if (this.tool === 'sel' && e.shiftKey) {
        const L = this.curL();
        const hitObj = this.hitObjects(L, p, e.pointerType);
        if (hitObj) {
          const prevZi = this.floatSel.zi;
          const curNodes =
            this.floatSel.kids && this.floatSel.temp
              ? this.floatSel.kids.map((k) => composeChild(this.floatSel!, k))
              : [this.floatToNode(this.floatSel)];
          if (this.lastObjSnapshot && this.lastObjSnapshot.c === L) {
            this.commitObjUndo();
          }
          const zi = L._objs ? L._objs.indexOf(hitObj) : 0;
          if (L._objs && zi >= 0) L._objs.splice(zi, 1);
          const combined = [...curNodes, hitObj];
          const grp = makeGroupNode(combined, true, this.W, this.H);
          this.makeFloat(grp.bmp, grp.cx, grp.cy, {
            objectId: grp.id,
            objectName: grp.name,
            kids: grp.kids,
            bx: grp.bx,
            by: grp.by,
            temp: true,
            zi: prevZi != null ? Math.min(prevZi, Math.max(0, zi)) : Math.max(0, zi),
          });
          return;
        }
      }
      this.commitFloat();
    }

    const m = this.curF().meta[this.li];
    // Eyedropper is read-only, so a locked layer must not block it.
    if (this.tool === 'pick') {
      this.pickAt(p);
      return;
    }
    if (m.locked) {
      this.toast('Layer is locked');
      return;
    }
    if (!m.visible) {
      this.toast('Layer is hidden');
      return;
    }
    if (this.tool === 'text') {
      this.onTextRequest({ x: Math.round(p.x), y: Math.round(p.y) });
      return;
    }
    if (this.tool === 'bubble') {
      this.onBubbleRequest({ x: Math.round(p.x), y: Math.round(p.y) });
      return;
    }
    if (this.tool === 'curve') {
      if (this.curveAnchors.length >= 3) {
        const a0 = this.curveAnchors[0];
        if (Math.hypot(p.x - a0.x, p.y - a0.y) <= 12 / this.zoom) {
          this.finishCurveStroke(true);
          return;
        }
      }
      if (isFastDblClick) {
        this.lastDoubleFinishTs = Date.now();
        this.lastFastClickTs = 0;
        this.lastFastClickPt = null;
        if (this.curveAnchors.length >= 2) {
          const last = this.curveAnchors[this.curveAnchors.length - 1];
          if (this.curveAnchors.length >= 3 && Math.hypot(last.x - p.x, last.y - p.y) <= 12 / this.zoom) {
            this.curveAnchors.pop();
          }
          this.finishCurveStroke();
        } else {
          this.cancelCurveStroke();
        }
        return;
      }
      this.curveAnchors.push({ x: p.x, y: p.y, hx: p.x, hy: p.y });
      this.curveDraggingHandle = true;
      this.drawUI();
      this.emit();
      return;
    }
    if (this.tool === 'bspline') {
      const hitTol = (e.pointerType === 'touch' ? 16 : 10) / this.zoom;
      const hitIdx = this.hitBSplineNode(p, hitTol);
      if (e.altKey && hitIdx !== -1) {
        this.bsplineNodes[hitIdx] = {
          ...this.bsplineNodes[hitIdx],
          corner: !this.bsplineNodes[hitIdx].corner,
        };
        this.bsplineSelectedIdx = hitIdx;
        this.drawUI();
        this.emit();
        return;
      }
      if (isFastDblClick) {
        this.lastDoubleFinishTs = Date.now();
        this.lastFastClickTs = 0;
        this.lastFastClickPt = null;
        if (this.bsplineNodes.length >= 2) {
          const last = this.bsplineNodes[this.bsplineNodes.length - 1];
          if (this.bsplineNodes.length >= 3 && Math.hypot(last.x - p.x, last.y - p.y) <= Math.max(8 / this.zoom, hitTol)) {
            this.bsplineNodes.pop();
            this.bsplineRedoNodes = [];
          }
          this.finishBSplineStroke(this.bsplineClosed);
        } else {
          this.cancelBSplineStroke();
        }
        return;
      }
      if (hitIdx !== -1) {
        this.bsplineSelectedIdx = hitIdx;
        this.bsplineDragIdx = hitIdx;
        this.bsplineDragStart = { x: p.x, y: p.y };
        this.bsplineDragMoved = false;
        this.drawUI();
        this.emit();
        return;
      }
      this.bsplineNodes.push({
        x: p.x,
        y: p.y,
        corner: e.shiftKey || this.bsplineNextCorner,
      });
      this.bsplineRedoNodes = [];
      this.bsplineSelectedIdx = this.bsplineNodes.length - 1;
      this.bsplineDragIdx = this.bsplineSelectedIdx;
      this.bsplineDragStart = { x: p.x, y: p.y };
      this.bsplineDragMoved = false;
      this.drawUI();
      this.emit();
      return;
    }

    // Object selection when in 'sel'
    if (this.tool === 'sel') {
      const f = this.curF();
      const obj = this.hitObjects(f.layers[this.li], p, e.pointerType);
      if (obj) {
        const L = f.layers[this.li];
        const preObjs = snapObjs(L);
        const a = L._objs!;
        const i = a.indexOf(obj);
        a.splice(i, 1);
        this.lastObjSnapshot = { c: L, objs: preObjs };
        this.makeFloat(obj.bmp, obj.cx, obj.cy, {
          sx: obj.sx,
          sy: obj.sy,
          rot: obj.rot,
          alpha: obj.alpha,
          objectId: obj.id,
          objectName: obj.name,
          shape: obj.shape || null,
          textSpec: obj.textSpec || null,
          outline: obj.outline || null,
          shadow: obj.shadow ? cloneShadowSpec(obj.shadow) : null,
          locked: false,
          kids: obj.kids || null,
          bx: obj.bx || 0,
          by: obj.by || 0,
          temp: !!obj.temp,
          zi: i,
        });
        this.floatDirty = false;
        const s = this.floatSel!;
        this.drag = {
          mode: 'tr',
          h: 'move',
          p0: { x: p.x, y: p.y },
          last: { x: p.x, y: p.y },
          pts: [],
          a0: 0,
          start: {
            cx: s.cx,
            cy: s.cy,
            sx: s.sx,
            sy: s.sy,
            rot: s.rot,
            alpha: s.alpha,
            w: s.w,
            h: s.h,
            shadow: s.shadow ? cloneShadowSpec(s.shadow) : null,
          },
          startShape: cloneShapeSpec(s.shape),
          preObjs,
        };
        return;
      }
      if (this.hasLockedObjectAt(f.layers[this.li], p, e.pointerType)) {
        this.toast('Object is locked — unlock it in Objects');
        return;
      }
      // Also allow dragging non-object layer if it has pixels
      const L = f.layers[this.li];
      if (!L._objs || !L._objs.length) {
        const d = L.getContext('2d')!.getImageData(0, 0, this.W, this.H).data;
        const w = wholeLayerMask(d, this.W, this.H);
        if (w) {
          this.liftMask(w, e.shiftKey);
          if (this.floatSel) {
            const s = this.floatSel;
            this.drag = {
              mode: 'tr',
              h: 'move',
              p0: { x: p.x, y: p.y },
              last: { x: p.x, y: p.y },
              pts: [],
              a0: 0,
              start: { cx: s.cx, cy: s.cy, sx: s.sx, sy: s.sy, rot: s.rot, alpha: s.alpha, w: s.w, h: s.h },
            };
          }
          return;
        }
      }
      // Fall back to marquee drag in 'sel' so user can drag a box around objects
      this.drag = { mode: 'marq', fromSel: true, p0: { x: p.x, y: p.y }, last: { x: p.x, y: p.y }, pts: [], a0: 0 };
      return;
    }

    if (this.tool === 'fill') {
      if (!m.visible) {
        this.toast('Layer is hidden');
        return;
      }
      if (this.objMode) {
        this.fillAsObject(p);
        if (this.symmetryOn) {
          const mp = this.mirrorPoint(p);
          if (Math.hypot(mp.x - p.x, mp.y - p.y) > 4) {
            this.fillAsObject(mp);
          }
        }
      } else {
        const L = this.curL();
        const g = L.getContext('2d')!;
        this.pushUndo({
          kind: 'layer',
          f: this.fi,
          l: this.li,
          d: g.getImageData(0, 0, this.W, this.H),
          b: snapObjs(L),
        });
        if (L._objs && L._objs.length) this.flattenObjs(L);
        floodFillCanvas(L, p.x, p.y, this.W, this.H, this.color, this.penState.alpha, this.fillTol, this.fillGapClose);
        if (this.symmetryOn) {
          const mp = this.mirrorPoint(p);
          if (Math.hypot(mp.x - p.x, mp.y - p.y) > 4) {
            floodFillCanvas(L, mp.x, mp.y, this.W, this.H, this.color, this.penState.alpha, this.fillTol, this.fillGapClose);
          }
        }
        L._d = 1;
        this.dirty();
        this.render();
        this.emit();
      }
      return;
    }

    if (this.tool === 'lasso' || this.tool === 'marq') {
      this.drag = {
        mode: this.tool,
        p0: { x: p.x, y: p.y },
        last: { x: p.x, y: p.y },
        pts: this.tool === 'lasso' ? [{ x: p.x, y: p.y }] : [],
        a0: 0,
      };
      return;
    }

    if (!m.visible) {
      this.toast('Layer is hidden');
      return;
    }

    const ruled = this.ruler.on && (this.tool === 'pen' || this.tool === 'eraser') && nearRuler(this.ruler, p, this.zoom);
    const sp = ruled ? projectOnRuler(this.ruler, p) : p;
    this.drag = {
      mode: this.tool,
      p0: { x: sp.x, y: sp.y },
      last: { x: sp.x, y: sp.y },
      rawLast: { x: sp.x, y: sp.y },
      pts: [{ x: sp.x, y: sp.y }],
      a0: 0,
      ruled,
    };

    if (this.tool === 'pen' || this.tool === 'eraser') {
      if (this.shiftDown) {
        if (this.liveC) this.liveC.style.opacity = String(this.tool === 'pen' ? this.penState.alpha : 1);
        this.rulerAnchor = sp;
        return;
      }
      const L = this.curL();
      const st = this.curToolState();
      const w = st.size * this.pressScale(e.pressure);
      if (this.tool === 'eraser') {
        this.touchedEraseIds.clear();
        this.pushUndo({
          kind: 'layer',
          f: this.fi,
          l: this.li,
          d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
          b: snapObjsDeep(L),
        });
        if (st.alpha < 0.995) {
          this.beginPartialErase(L);
          this.applyPartialEraseSegment(L, sp, sp, w, st.alpha);
          if (this.symmetryOn) {
            const mp = this.mirrorPoint(sp);
            this.applyPartialEraseSegment(L, mp, mp, w, st.alpha);
          }
        } else {
          this.disposePartialErase();
          this.eraseStrokeSegmentOnLayer(L, sp, sp, w, 1);
          if (this.symmetryOn) {
            const mp = this.mirrorPoint(sp);
            this.eraseStrokeSegmentOnLayer(L, mp, mp, w, 1);
          }
        }
        this.render();
        return;
      }

      if (this.liveC) {
        this.liveC.style.opacity = String(st.alpha);
        this.liveC.getContext('2d')!.clearRect(0, 0, this.W, this.H);
      }
      const g = this.liveC!.getContext('2d')!;
      const drawAt = (pt: Point) => {
        g.save();
        g.globalAlpha = 1;
        if (st.brush === 'round') {
          g.fillStyle = this.color;
          paintDot(g, pt, w);
        } else {
          brushSeg(g, pt, pt, w, this.color, st.brush);
        }
        g.restore();
      };
      this.penDragSamples = [{ x: sp.x, y: sp.y, w }];
      drawAt(sp);
      if (this.symmetryOn) drawAt(this.mirrorPoint(sp));
      this.render();
    }
  }

  onStagePointerMove(e: PointerEvent): void {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2 && this.pinchStart) {
      const pts = [...this.pointers.values()];
      this.pinchStart.latestD = Math.max(16, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      this.pinchStart.latestCx = (pts[0].x + pts[1].x) / 2;
      this.pinchStart.latestCy = (pts[0].y + pts[1].y) / 2;
      if (this.pinchRafId === null) {
        this.pinchRafId = requestAnimationFrame(() => {
          this.pinchRafId = null;
          const p = this.pinchStart;
          if (!p) return;
          const z = clamp((p.z * p.latestD) / p.d, 0.12, 8);
          this.zoom = z;
          this.panX = p.latestCx - p.rLeft - p.sx * z;
          this.panY = p.latestCy - p.rTop - p.sy * z;
          this.applyTx(false, true);
        });
      }
      return;
    }

    if (this.panStart) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.panStart = null;
        this.applyTx(true);
        this.updateHoverCursor(this.toStage(e.clientX, e.clientY), e.pointerType);
        return;
      }
      this.panX = this.panStart.px + (e.clientX - this.panStart.sx);
      this.panY = this.panStart.py + (e.clientY - this.panStart.sy);
      if (this.viewEl && this.viewEl.style.cursor !== 'grabbing') {
        this.viewEl.style.cursor = 'grabbing';
      }
      this.applyTx(false, true);
      return;
    }

    const rawP = this.toStage(e.clientX, e.clientY);
    this.hoverPt = rawP;
    this.hoverListeners.forEach((fn) => fn(rawP));

    if (this.rigDragJoint && this.rigOverlay) {
      if (this.rigOverlay.kind === 'stick') {
        this.rigOverlay.rig = applyStickJointDrag(this.rigOverlay.rig, this.rigDragJoint, rawP);
        this.rigOverlay.onSync?.(this.rigOverlay.rig);
      } else {
        const res = applyCharJointDrag(
          this.rigOverlay.look,
          this.rigOverlay.pose,
          this.rigOverlay.x,
          this.rigOverlay.y,
          this.rigOverlay.sc,
          this.rigDragJoint,
          rawP,
        );
        this.rigOverlay.pose = res.pose;
        this.rigOverlay.x = res.x;
        this.rigOverlay.y = res.y;
        this.rigOverlay.onSync?.(res.pose, res.x, res.y);
      }
      this.drawUI();
      this.emit();
      return;
    }

    if (this.curveDraggingHandle && this.curveAnchors.length > 0) {
      const last = this.curveAnchors[this.curveAnchors.length - 1];
      last.hx = rawP.x;
      last.hy = rawP.y;
      this.drawUI();
      return;
    }

    if (this.bsplineDragIdx != null && this.bsplineDragIdx < this.bsplineNodes.length) {
      if (
        !this.bsplineDragMoved &&
        this.bsplineDragStart &&
        Math.hypot(rawP.x - this.bsplineDragStart.x, rawP.y - this.bsplineDragStart.y) > 3 / this.zoom
      ) {
        this.bsplineDragMoved = true;
      }
      if (this.bsplineDragMoved) {
        this.bsplineNodes[this.bsplineDragIdx] = {
          ...this.bsplineNodes[this.bsplineDragIdx],
          x: rawP.x,
          y: rawP.y,
        };
        this.drawUI();
      }
      return;
    }

    if (this.camDrag && this.camS0 && this.camK0) {
      const f = this.curF();
      const dx = rawP.x - this.camS0.x;
      const dy = rawP.y - this.camS0.y;
      if (!f.cam) f.cam = { x: this.W / 2, y: this.H / 2, z: 1, e: 'inout' };
      f.cam.x = Math.round(clamp(this.camK0.x + dx, -this.W, this.W * 2));
      f.cam.y = Math.round(clamp(this.camK0.y + dy, -this.H, this.H * 2));
      if (this.onCamPickSample) this.onCamPickSample(Object.assign({}, f.cam));
      this.drawUI();
      this.emit();
      return;
    }

    if (this.symmetryDrag != null) {
      const sd = this.symmetryDrag;
      if (sd.mode === 'move') {
        let ddx = rawP.x - sd.p0.x;
        let ddy = rawP.y - sd.p0.y;
        if (e.shiftKey) {
          if (Math.abs(ddx) >= Math.abs(ddy)) ddy = 0;
          else ddx = 0;
        }
        let nx = clamp(sd.startPos.x + ddx, -this.W * 0.25, this.W * 1.25);
        let ny = clamp(sd.startPos.y + ddy, -this.H * 0.25, this.H * 1.25);
        if (!e.altKey) {
          const snapTol = 8 / Math.max(0.25, this.zoom);
          if (Math.abs(nx - this.W / 2) <= snapTol) nx = this.W / 2;
          if (Math.abs(ny - this.H / 2) <= snapTol) ny = this.H / 2;
        }
        this.symmetryPos = { x: nx, y: ny };
      } else {
        const ax = sd.startPos;
        let angle = Math.atan2(rawP.y - ax.y, rawP.x - ax.x) + Math.PI / 2;
        if (e.shiftKey) {
          angle = this.snapAngleHV45(angle);
        } else if (!e.altKey) {
          const snapDeg = (3 * Math.PI) / 180;
          const quarter = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
          if (Math.abs(angle - quarter) <= snapDeg) angle = quarter;
        }
        this.symmetryAngle = angle;
      }
      this.drawUI();
      return;
    }

    if (this.rulerDrag != null) {
      const rd = this.rulerDrag;
      if (rd.handle === 0 || rd.handle === 1) {
        const cx0 = (rd.r0.x1 + rd.r0.x2) / 2;
        const cy0 = (rd.r0.y1 + rd.r0.y2) / 2;
        const halfLen = Math.max(20, Math.hypot(rd.r0.x2 - rd.r0.x1, rd.r0.y2 - rd.r0.y1) / 2);
        let angle = Math.atan2(rawP.y - cy0, rawP.x - cx0);
        if (rd.handle === 0) angle += Math.PI;
        if (e.shiftKey) {
          angle = this.snapAngleHV45(angle);
        } else if (!e.altKey) {
          const snapDeg = (3 * Math.PI) / 180;
          const quarter = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
          if (Math.abs(angle - quarter) <= snapDeg) angle = quarter;
        }
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        this.ruler.x1 = cx0 - ux * halfLen;
        this.ruler.y1 = cy0 - uy * halfLen;
        this.ruler.x2 = cx0 + ux * halfLen;
        this.ruler.y2 = cy0 + uy * halfLen;
      } else {
        let dx = rawP.x - rd.p0.x;
        let dy = rawP.y - rd.p0.y;
        if (e.shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
          else dx = 0;
        }
        this.ruler.x1 = rd.r0.x1 + dx;
        this.ruler.y1 = rd.r0.y1 + dy;
        this.ruler.x2 = rd.r0.x2 + dx;
        this.ruler.y2 = rd.r0.y2 + dy;
      }
      this.drawUI();
      return;
    }

    if (!this.drag) {
      if (this.symmetryOn) {
        const sh = this.hitSymmetryHandle(rawP, e.pointerType);
        if (sh !== this.symmetryHover) {
          this.symmetryHover = sh;
          this.drawUI();
        }
      } else if (this.symmetryHover !== null) {
        this.symmetryHover = null;
      }
      if (this.ruler.on) {
        const rh = this.hitRulerHandle(rawP, e.pointerType);
        if (rh !== this.rulerHover) {
          this.rulerHover = rh;
          this.drawUI();
        }
      } else if (this.rulerHover !== null) {
        this.rulerHover = null;
      }
      if (this.tool === 'bspline' && this.bsplineNodes.length > 0) {
        const hitTol = (e.pointerType === 'touch' ? 16 : 10) / this.zoom;
        const hit = this.hitBSplineNode(rawP, hitTol);
        this.bsplineHoverIdx = hit === -1 ? null : hit;
        this.drawUI();
      } else if (this.tool === 'pen' || this.tool === 'eraser' || (this.tool === 'curve' && this.curveAnchors.length > 0)) {
        this.drawUI();
      }
      this.updateHoverCursor(rawP, e.pointerType);
      return;
    }

    if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
      this.onStagePointerUp(e);
      return;
    }

    let p = rawP;
    const carryModes = ['line', 'rect', 'ellipse', 'pen', 'marq', 'lasso', 'loopPick'];
    const rightHeld = (e.buttons & 2) !== 0;
    if (rightHeld && carryModes.includes(this.drag.mode)) {
      if (!this.rightCarryState) {
        this.beginRightCarry(rawP);
      } else {
        const st = this.rightCarryState;
        const dx = rawP.x - st.anchor.x;
        const dy = rawP.y - st.anchor.y;
        this.drag.p0 = { x: st.p0.x + dx, y: st.p0.y + dy };
        this.drag.last = { x: st.last.x + dx, y: st.last.y + dy };
        if (st.rawLast) {
          this.drag.rawLast = { x: st.rawLast.x + dx, y: st.rawLast.y + dy };
        }
        this.drag.pts = st.pts.map((pt) => ({ x: pt.x + dx, y: pt.y + dy }));
        if (st.rulerAnchor && this.rulerAnchor) {
          this.rulerAnchor = { x: st.rulerAnchor.x + dx, y: st.rulerAnchor.y + dy };
        }
        this.penDragSamples = st.samples.map((smp) => ({ x: smp.x + dx, y: smp.y + dy, w: smp.w }));

        if (this.drag.mode === 'marq' || this.drag.mode === 'lasso') {
          this.drawUI();
        } else if (this.drag.mode === 'loopPick') {
          const g = this.liveC!.getContext('2d')!;
          g.clearRect(0, 0, this.W, this.H);
          g.save();
          g.strokeStyle = '#ff6a4d';
          g.lineWidth = 2 / this.zoom;
          g.setLineDash([6 / this.zoom, 4 / this.zoom]);
          g.strokeRect(
            Math.min(this.drag.p0.x, this.drag.last.x),
            Math.min(this.drag.p0.y, this.drag.last.y),
            Math.abs(this.drag.last.x - this.drag.p0.x),
            Math.abs(this.drag.last.y - this.drag.p0.y),
          );
          g.restore();
        } else if (this.drag.mode === 'line' || this.drag.mode === 'rect' || this.drag.mode === 'ellipse') {
          if (this.liveC) this.liveC.style.opacity = String(this.penState.alpha);
          const g = this.liveC!.getContext('2d')!;
          g.clearRect(0, 0, this.W, this.H);
          g.save();
          g.globalAlpha = 1;
          paintShape(
            g,
            this.drag.mode,
            this.drag.p0,
            this.drag.last,
            this.penState.size,
            this.color,
            this.fillShape,
            this.fillColor,
            this.outlineShape,
          );
          if (this.symmetryOn) {
            this.paintMirroredShape(
              g,
              this.drag.mode,
              this.drag.p0,
              this.drag.last,
              this.penState.size,
              this.color,
              this.fillShape,
              this.fillColor,
              this.outlineShape,
            );
          }
          g.restore();
        } else if (this.drag.mode === 'pen') {
          if (this.rulerAnchor) {
            const g = this.liveC!.getContext('2d')!;
            g.clearRect(0, 0, this.W, this.H);
            const toolSt = this.curToolState();
            const drawSeg = (aPt: Point, bPt: Point) => {
              g.save();
              g.globalAlpha = 1;
              if (toolSt.brush === 'round') {
                g.strokeStyle = this.color;
                g.fillStyle = this.color;
                paintSeg(g, aPt, bPt, toolSt.size);
              } else {
                brushSeg(g, aPt, bPt, toolSt.size, this.color, toolSt.brush);
              }
              g.restore();
            };
            drawSeg(this.rulerAnchor, this.drag.last);
            if (this.symmetryOn) {
              drawSeg(this.mirrorPoint(this.rulerAnchor), this.mirrorPoint(this.drag.last));
            }
          } else {
            this.redrawLivePenSamples();
          }
        }
      }
      if (this.viewEl) this.viewEl.style.cursor = 'move';
      return;
    }
    if (!rightHeld && this.rightCarryState) {
      this.rightCarryState = null;
      this.updateHoverCursor(rawP, e.pointerType);
    }

    if (this.drag.mode === 'arcCtrl' && this.floatSel) {
      this.tweenCurveCtrl = { x: p.x, y: p.y };
      this.drawUI();
      return;
    }
    if (this.drag.mode === 'lasso' || this.drag.mode === 'marq') {
      this.drag.last = p;
      if (this.drag.mode === 'lasso') {
        const last = this.drag.pts[this.drag.pts.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) >= 3) this.drag.pts.push(p);
      }
      this.drawUI();
      return;
    }

    if (this.drag.mode === 'loopPick') {
      this.drag.last = p;
      const g = this.liveC!.getContext('2d')!;
      g.clearRect(0, 0, this.W, this.H);
      g.save();
      g.strokeStyle = '#ff6a4d';
      g.lineWidth = 2 / this.zoom;
      g.setLineDash([6 / this.zoom, 4 / this.zoom]);
      g.strokeRect(
        Math.min(this.drag.p0.x, p.x),
        Math.min(this.drag.p0.y, p.y),
        Math.abs(p.x - this.drag.p0.x),
        Math.abs(p.y - this.drag.p0.y),
      );
      g.restore();
      return;
    }

    if (this.drag.mode === 'tr' && this.floatSel && this.drag.start) {
      const s = this.floatSel;
      const st = this.drag.start;
      const h = this.drag.h || 'move';
      if (h === 'move') {
        const overFrame = this.findTimelineFrameAtClient(e.clientX, e.clientY);
        if (overFrame != null) {
          if (this.dropFrameOriginIdx == null) {
            this.dropFrameOriginIdx = this.frames.indexOf(s.frame);
          }
          const changedTarget = this.dropFrameIdx !== overFrame;
          this.dropFrameIdx = overFrame;
          this.dragGhost = { x: e.clientX, y: e.clientY, name: s.objectName || 'Object' };
          if (changedTarget) {
            this.dropFrameHoverTs = Date.now();
          } else if (
            !this.dropFrameSwitched ||
            this.fi !== overFrame
          ) {
            if (Date.now() - this.dropFrameHoverTs >= 220 && this.fi !== overFrame) {
              this.fi = overFrame;
              this.dropFrameSwitched = true;
              this.render();
            }
          }
          this.emit();
          return;
        }
        if (this.dropFrameIdx != null) {
          if (this.dropFrameOriginIdx != null && this.fi !== this.dropFrameOriginIdx) {
            this.fi = clamp(this.dropFrameOriginIdx, 0, Math.max(0, this.frames.length - 1));
          }
          this.dropFrameIdx = null;
          this.dragGhost = null;
          this.dropFrameSwitched = false;
          this.dropFrameOriginIdx = null;
          this.render();
          this.emit();
        }
        let ddx = p.x - this.drag.p0.x;
        let ddy = p.y - this.drag.p0.y;
        if (e.shiftKey) {
          if (Math.abs(ddx) >= Math.abs(ddy)) ddy = 0;
          else ddx = 0;
        }
        let nx = st.cx + ddx;
        let ny = st.cy + ddy;
        this.activeSnapLines = {};
        if (this.snapGuidesOn && !e.altKey) {
          const snapped = this.computeSnapPosition(s, nx, ny);
          nx = snapped.cx;
          ny = snapped.cy;
          this.activeSnapLines = snapped.lines;
        }
        s.cx = nx;
        s.cy = ny;
      } else if (h === 'rot') {
        let ang = st.rot + Math.atan2(p.y - s.cy, p.x - s.cx) - this.drag.a0;
        if (e.shiftKey) ang = this.snapAngleHV45(ang);
        this.setFloatPos(s, st.cx, st.cy, st.sx, st.sy, ang);
      } else {
        const c = Math.cos(st.rot || 0);
        const sn = Math.sin(st.rot || 0);
        const dx = p.x - st.cx;
        const dy = p.y - st.cy;
        const u = dx * c + dy * sn;
        const v = -dx * sn + dy * c;
        const pad = this.floatPad(s);
        const baseW = (st.w || s.w) + pad * 2;
        const baseH = (st.h || s.h) + pad * 2;
        const hw0 = (baseW * Math.abs(st.sx)) / 2;
        const hh0 = (baseH * Math.abs(st.sy)) / 2;
        const minSize = Math.max(
          4,
          s.shape ? (s.shape.stroke !== false || s.shape.t === 'line' ? s.shape.size + 2 : 6) : 6,
        );

        let L = -hw0;
        let R = hw0;
        let T = -hh0;
        let B = hh0;

        const isLeft = h === 'lm' || h === 'tl' || h === 'bl';
        const isRight = h === 'mr' || h === 'tr' || h === 'br';
        const isTop = h === 'tm' || h === 'tl' || h === 'tr';
        const isBottom = h === 'bm' || h === 'bl' || h === 'br';

        if (isLeft) L = Math.min(R - minSize, u);
        if (isRight) R = Math.max(L + minSize, u);
        if (isTop) T = Math.min(B - minSize, v);
        if (isBottom) B = Math.max(T + minSize, v);

        // Proportional resize only on corner ("angle") handles when holding Shift
        if (e.shiftKey && (isLeft || isRight) && (isTop || isBottom)) {
          const aspect = hw0 / Math.max(1, hh0);
          let nw = R - L;
          let nh = B - T;
          if (nw / Math.max(1, nh) > aspect) {
            nh = Math.max(minSize, nw / aspect);
            nw = nh * aspect;
          } else {
            nw = Math.max(minSize, nh * aspect);
            nh = nw / aspect;
          }
          if (isLeft) L = R - nw;
          else R = L + nw;
          if (isTop) T = B - nh;
          else B = T + nh;
        }

        const du = (L + R) / 2;
        const dv = (T + B) / 2;
        const ncx = st.cx + du * c - dv * sn;
        const ncy = st.cy + du * sn + dv * c;
        const newW = Math.max(minSize, R - L);
        const newH = Math.max(minSize, B - T);

        if (s.shape && this.drag.startShape && !s.kids) {
          this.resizeFloatShape(s, this.drag.startShape, st, ncx, ncy, newW, newH);
        } else {
          const totalBaseW = Math.max(2, s.w + pad * 2);
          const totalBaseH = Math.max(2, s.h + pad * 2);
          s.cx = ncx;
          s.cy = ncy;
          s.sx = Math.max(0.05, newW / totalBaseW) * Math.sign(st.sx || 1);
          s.sy = Math.max(0.05, newH / totalBaseH) * Math.sign(st.sy || 1);
          s.rot = st.rot;
        }
      }
      this.render();
      this.emit();
      return;
    }

    if (this.drag.mode === 'pen' || this.drag.mode === 'eraser') {
      if (this.rulerAnchor) {
        let q = this.drag.ruled ? projectOnRuler(this.ruler, p) : p;
        if (!this.drag.ruled && (e.ctrlKey || e.metaKey)) {
          const a = Math.round((Math.atan2(q.y - this.rulerAnchor.y, q.x - this.rulerAnchor.x) * 12) / Math.PI) * (Math.PI / 12);
          const L = Math.hypot(q.x - this.rulerAnchor.x, q.y - this.rulerAnchor.y);
          q = { x: this.rulerAnchor.x + Math.cos(a) * L, y: this.rulerAnchor.y + Math.sin(a) * L };
        }
        this.drag.last = q;
        const g = this.liveC!.getContext('2d')!;
        g.clearRect(0, 0, this.W, this.H);
        const st = this.curToolState();
        const drawSeg = (aPt: Point, bPt: Point) => {
          g.save();
          g.globalAlpha = this.drag!.mode === 'eraser' ? st.alpha : 1;
          if (this.drag!.mode === 'eraser' || st.brush === 'round') {
            g.strokeStyle = this.drag!.mode === 'eraser' ? '#e8472f' : this.color;
            g.fillStyle = this.color;
            paintSeg(g, aPt, bPt, st.size);
          } else {
            brushSeg(g, aPt, bPt, st.size, this.color, st.brush);
          }
          g.restore();
        };
        drawSeg(this.rulerAnchor, q);
        if (this.symmetryOn) {
          drawSeg(this.mirrorPoint(this.rulerAnchor), this.mirrorPoint(q));
        }
        return;
      }

      const st = this.curToolState();
      const dstPt = this.drag.ruled ? projectOnRuler(this.ruler, p) : p;
      this.drag.rawLast = dstPt;
      const k = this.drag.ruled ? 1 : 1 - clamp(st.smooth * 0.78, 0, 0.78);
      const n = {
        x: this.drag.last.x + (dstPt.x - this.drag.last.x) * k,
        y: this.drag.last.y + (dstPt.y - this.drag.last.y) * k,
      };
      const w = st.size * this.pressScale(e.pressure);
      if (this.drag.mode === 'eraser') {
        const L = this.curL();
        if (this.eraserMaskC) {
          this.applyPartialEraseSegment(L, this.drag.last, n, w, st.alpha);
          if (this.symmetryOn) {
            this.applyPartialEraseSegment(L, this.mirrorPoint(this.drag.last), this.mirrorPoint(n), w, st.alpha);
          }
        } else {
          this.eraseStrokeSegmentOnLayer(L, this.drag.last, n, w, st.alpha);
          if (this.symmetryOn) {
            this.eraseStrokeSegmentOnLayer(L, this.mirrorPoint(this.drag.last), this.mirrorPoint(n), w, st.alpha);
          }
        }
        this.drag.last = n;
        this.render();
        return;
      }

      const g = this.liveC!.getContext('2d')!;
      const paintBoth = (pA: Point, pB: Point) => {
        g.save();
        g.globalAlpha = 1;
        if (st.brush === 'round') {
          g.strokeStyle = this.color;
          g.fillStyle = this.color;
          paintSeg(g, pA, pB, w);
        } else {
          brushSeg(g, pA, pB, w, this.color, st.brush);
        }
        g.restore();
      };
      this.penDragSamples.push({ x: n.x, y: n.y, w });
      paintBoth(this.drag.last, n);
      if (this.symmetryOn) {
        paintBoth(this.mirrorPoint(this.drag.last), this.mirrorPoint(n));
      }
      this.drag.last = n;
      return;
    }

    if (this.drag.mode === 'line' || this.drag.mode === 'rect' || this.drag.mode === 'ellipse') {
      if (e.shiftKey) {
        const dx = p.x - this.drag.p0.x;
        const dy = p.y - this.drag.p0.y;
        if (this.drag.mode === 'line') {
          const ang = this.snapAngleHV45(Math.atan2(dy, dx));
          const len = Math.hypot(dx, dy);
          p = { x: this.drag.p0.x + Math.cos(ang) * len, y: this.drag.p0.y + Math.sin(ang) * len };
        } else {
          const m = Math.max(Math.abs(dx), Math.abs(dy));
          p = { x: this.drag.p0.x + Math.sign(dx) * m, y: this.drag.p0.y + Math.sign(dy) * m };
        }
      }
      this.drag.last = p;
      if (this.liveC) this.liveC.style.opacity = String(this.penState.alpha);
      const g = this.liveC!.getContext('2d')!;
      g.clearRect(0, 0, this.W, this.H);
      g.save();
      g.globalAlpha = 1;
      paintShape(
        g,
        this.drag.mode,
        this.drag.p0,
        p,
        this.penState.size,
        this.color,
        this.fillShape,
        this.fillColor,
        this.outlineShape,
      );
      if (this.symmetryOn) {
        this.paintMirroredShape(
          g,
          this.drag.mode,
          this.drag.p0,
          p,
          this.penState.size,
          this.color,
          this.fillShape,
          this.fillColor,
          this.outlineShape,
        );
      }
      g.restore();
    }
  }

  private redrawLivePenSamples(): void {
    if (!this.liveC) return;
    const g = this.liveC.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, this.W, this.H);
    const st = this.curToolState();
    const samples = this.penDragSamples;
    if (!samples.length) return;
    const paintDotAt = (pt: { x: number; y: number; w: number }) => {
      g.save();
      g.globalAlpha = 1;
      if (st.brush === 'round') {
        g.fillStyle = this.color;
        paintDot(g, pt, pt.w);
      } else {
        brushSeg(g, pt, pt, pt.w, this.color, st.brush);
      }
      g.restore();
    };
    const paintSegBetween = (a: { x: number; y: number; w: number }, b: { x: number; y: number; w: number }) => {
      g.save();
      g.globalAlpha = 1;
      if (st.brush === 'round') {
        g.strokeStyle = this.color;
        g.fillStyle = this.color;
        paintSeg(g, a, b, b.w);
      } else {
        brushSeg(g, a, b, b.w, this.color, st.brush);
      }
      g.restore();
    };
    paintDotAt(samples[0]);
    if (this.symmetryOn) {
      const mp0 = this.mirrorPoint(samples[0]);
      paintDotAt({ x: mp0.x, y: mp0.y, w: samples[0].w });
    }
    for (let i = 1; i < samples.length; i++) {
      paintSegBetween(samples[i - 1], samples[i]);
      if (this.symmetryOn) {
        const mA = this.mirrorPoint(samples[i - 1]);
        const mB = this.mirrorPoint(samples[i]);
        paintSegBetween({ x: mA.x, y: mA.y, w: samples[i - 1].w }, { x: mB.x, y: mB.y, w: samples[i].w });
      }
    }
  }

  private beginRightCarry(anchor: Point): void {
    if (!this.drag) return;
    this.rightCarryState = {
      anchor: { x: anchor.x, y: anchor.y },
      p0: { x: this.drag.p0.x, y: this.drag.p0.y },
      last: { x: this.drag.last.x, y: this.drag.last.y },
      rawLast: this.drag.rawLast ? { x: this.drag.rawLast.x, y: this.drag.rawLast.y } : undefined,
      pts: this.drag.pts.map((pt) => ({ x: pt.x, y: pt.y })),
      rulerAnchor: this.rulerAnchor ? { x: this.rulerAnchor.x, y: this.rulerAnchor.y } : undefined,
      samples: this.penDragSamples.map((s) => ({ x: s.x, y: s.y, w: s.w })),
    };
  }

  onStagePointerUp(e: PointerEvent): void {
    if (e.button === 2) {
      this.rightCarryState = null;
      if ((e.buttons & 1) !== 0 && this.drag) {
        this.updateHoverCursor(this.toStage(e.clientX, e.clientY), e.pointerType);
        return;
      }
    }
    this.rightCarryState = null;
    try {
      if (this.viewEl?.hasPointerCapture?.(e.pointerId)) {
        this.viewEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2 && this.pinchStart) {
      if (this.pinchRafId !== null) {
        cancelAnimationFrame(this.pinchRafId);
        this.pinchRafId = null;
      }
      const p = this.pinchStart;
      const z = clamp((p.z * p.latestD) / p.d, 0.12, 8);
      this.zoom = z;
      this.panX = p.latestCx - p.rLeft - p.sx * z;
      this.panY = p.latestCy - p.rTop - p.sy * z;
      this.pinchStart = null;
      if (this.zoomEmitTimer !== null) {
        clearTimeout(this.zoomEmitTimer);
        this.zoomEmitTimer = null;
      }
      this.applyTx(true);
      this.emit();
    }
    if (this.rigDragJoint) {
      this.rigDragJoint = null;
      if (this.rigOverlay?.autoStamp) {
        this.stampCanvasRig(false);
      }
      this.drawUI();
      return;
    }
    if (this.curveDraggingHandle) {
      this.curveDraggingHandle = false;
      this.drawUI();
      this.emit();
      return;
    }
    if (this.bsplineDragIdx != null) {
      const idx = this.bsplineDragIdx;
      const moved = this.bsplineDragMoved;
      this.bsplineDragIdx = null;
      this.bsplineDragStart = null;
      this.bsplineDragMoved = false;
      if (!moved && idx === 0 && this.bsplineNodes.length >= 3 && !this.bsplineClosed) {
        this.finishBSplineStroke(true);
        return;
      }
      this.drawUI();
      this.emit();
      return;
    }
    if (this.camDrag) {
      this.camDrag = false;
      this.camS0 = null;
      this.camK0 = null;
      this.dirty();
      this.emit();
      return;
    }
    if (this.panStart) {
      this.panStart = null;
      this.applyTx(true);
      this.updateHoverCursor(this.toStage(e.clientX, e.clientY), e.pointerType);
      return;
    }
    if (this.symmetryDrag != null) {
      this.symmetryDrag = null;
      this.drawUI();
      this.emit();
      return;
    }
    if (this.rulerDrag != null) {
      this.rulerDrag = null;
      this.drawUI();
      return;
    }
    if (!this.drag) {
      this.penDragSamples = [];
      return;
    }

    const d = this.drag;
    this.drag = null;
    this.penDragSamples = [];

    if (d.mode === 'arcCtrl') {
      this.drawUI();
      this.emit();
      return;
    }

    if (d.mode === 'loopPick') {
      this.liveC!.getContext('2d')!.clearRect(0, 0, this.W, this.H);
      this.pickingMode = null;
      const x = Math.round(Math.min(d.p0.x, d.last.x));
      const y = Math.round(Math.min(d.p0.y, d.last.y));
      const w = Math.max(20, Math.round(Math.abs(d.last.x - d.p0.x)));
      const h = Math.max(20, Math.round(Math.abs(d.last.y - d.p0.y)));
      if (this.onLoopPickResult) this.onLoopPickResult(x, y, w, h);
      this.drawUI();
      this.emit();
      return;
    }

    if (d.mode === 'lasso' || d.mode === 'marq') {
      const poly =
        d.mode === 'marq'
          ? [
              d.p0,
              { x: d.last.x, y: d.p0.y },
              d.last,
              { x: d.p0.x, y: d.last.y },
            ]
          : d.pts;
      if (this.objMode && this.selectObjectsInPoly(poly, e.shiftKey, d.mode)) {
        this.drawUI();
        return;
      }
      // In Object Mode, a Select-tool marquee that doesn't fully enclose any object must not lift raster pixels
      if (d.fromSel && this.objMode) {
        this.drawUI();
        return;
      }
      if (d.mode === 'lasso') this.lassoFinish(d.pts);
      else this.marqFinish(d.p0, d.last);
      this.drawUI();
      return;
    }

    if (d.mode === 'tr') {
      this.activeSnapLines = {};
      if (this.dropFrameIdx != null && this.floatSel && d.start) {
        const targetIdx = clamp(this.dropFrameIdx, 0, Math.max(0, this.frames.length - 1));
        const s = this.floatSel;
        const originIdx = this.dropFrameOriginIdx ?? this.frames.indexOf(s.frame);
        const origLayerIdx = s.li;
        const clipNode = this.floatToNode({
          ...s,
          objectId: nextOid(),
          cx: d.start.cx,
          cy: d.start.cy,
          sx: d.start.sx,
          sy: d.start.sy,
          rot: d.start.rot,
          bmp: cloneCanvas(s.bmp),
          shape: cloneShapeSpec(s.shape),
          textSpec: s.textSpec ? Object.assign({}, s.textSpec) : null,
          outline: s.outline ? Object.assign({}, s.outline) : null,
          shadow: s.shadow ? cloneShadowSpec(s.shadow) : null,
          kids: s.kids ? s.kids.map(cloneNode) : null,
        } as FloatingSelection);
        // Reset source object to its original position so dragging to another frame performs a clean copy-drop
        s.cx = d.start.cx;
        s.cy = d.start.cy;
        s.sx = d.start.sx;
        s.sy = d.start.sy;
        s.rot = d.start.rot;
        this.dropFrameIdx = null;
        this.dragGhost = null;
        this.dropFrameOriginIdx = null;
        this.dropFrameSwitched = false;

        if (targetIdx !== originIdx) {
          const targetFrame = this.frames[targetIdx];
          const targetLi = clamp(origLayerIdx, 0, Math.max(0, targetFrame.layers.length - 1));
          const targetMeta = targetFrame.meta[targetLi];
          if (targetMeta?.locked) {
            this.render();
            this.emit();
            this.toast(`Layer on Frame ${targetIdx + 1} is locked`);
            return;
          }
          if (targetMeta && !targetMeta.visible) {
            this.render();
            this.emit();
            this.toast(`Layer on Frame ${targetIdx + 1} is hidden`);
            return;
          }
          this.commitFloat();
          const targetL = targetFrame.layers[targetLi];
          const preTargetObjs = snapObjs(targetL);
          this.fi = targetIdx;
          this.li = targetLi;
          if (!targetL._objs) targetL._objs = [];
          targetL._objs.push(clipNode);
          const newNode = targetL._objs.pop()!;
          this.lastObjSnapshot = { c: targetL, objs: preTargetObjs };
          this.makeFloat(newNode.bmp, newNode.cx, newNode.cy, {
            sx: newNode.sx,
            sy: newNode.sy,
            rot: newNode.rot,
            alpha: newNode.alpha,
            objectId: newNode.id,
            objectName: newNode.name,
            shape: newNode.shape || null,
            textSpec: newNode.textSpec || null,
            outline: newNode.outline || null,
            shadow: newNode.shadow ? cloneShadowSpec(newNode.shadow) : null,
            locked: false,
            kids: newNode.kids || null,
            bx: newNode.bx || 0,
            by: newNode.by || 0,
            temp: !!newNode.temp,
            zi: targetL._objs.length,
          });
          this.floatDirty = true;
          this.commitObjUndo();
          targetL._d = 1;
          this.render();
          this.dirty();
          this.emit();
          this.toast(`Copied "${clipNode.name}" to Frame ${targetIdx + 1}`);
          return;
        }
        this.render();
        this.emit();
        return;
      }
      if (this.floatSel && d.start && d.preObjs) {
        const s = this.floatSel;
        const changed =
          Math.abs(s.cx - d.start.cx) > 0.25 ||
          Math.abs(s.cy - d.start.cy) > 0.25 ||
          Math.abs(s.sx - d.start.sx) > 0.002 ||
          Math.abs(s.sy - d.start.sy) > 0.002 ||
          Math.abs(s.rot - d.start.rot) > 0.002 ||
          s.w !== d.start.w ||
          s.h !== d.start.h;
        if (changed) {
          const L = s.frame.layers[s.li];
          const fi = this.frames.indexOf(s.frame);
          const postObjs = this.snapLayerWithFloat(L, s);
          if (fi >= 0) {
            this.pushUndo({
              kind: 'objs',
              f: fi,
              l: s.li,
              b: d.preObjs,
              a: postObjs,
            });
          }
          this.lastObjSnapshot = { c: L, objs: postObjs.map(cloneNode) };
          this.floatDirty = false;
        }
      }
      this.render();
      this.dirty();
      this.emit();
      return;
    }

    if (d.mode === 'pen' || d.mode === 'eraser') {
      if (this.rulerAnchor) {
        const a = this.rulerAnchor;
        const b = d.last;
        this.rulerAnchor = null;
        if (this.liveC) this.liveC.style.opacity = '1';
        this.liveC!.getContext('2d')!.clearRect(0, 0, this.W, this.H);
        const L = this.curL();
        const st = this.curToolState();
        if (d.mode === 'pen' && this.objMode && st.brush === 'round' && !this.symmetryOn && !this.penOutlineOn) {
          this.makeShapeObject('line', a, b, st.size, this.color, false, this.fillColor, true);
        } else if (d.mode === 'pen' && this.objMode) {
          const g = this.liveC!.getContext('2d')!;
          g.save();
          g.globalAlpha = 1;
          brushSeg(g, a, b, st.size, this.color, st.brush);
          if (this.symmetryOn) brushSeg(g, this.mirrorPoint(a), this.mirrorPoint(b), st.size, this.color, st.brush);
          g.restore();
          this.liveToObject('Stroke');
        } else if (d.mode === 'eraser') {
          this.touchedEraseIds.clear();
          this.pushUndo({
            kind: 'layer',
            f: this.fi,
            l: this.li,
            d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
            b: snapObjsDeep(L),
          });
          this.eraseStrokeSegmentOnLayer(L, a, b, st.size, st.alpha);
          if (this.symmetryOn) {
            this.eraseStrokeSegmentOnLayer(L, this.mirrorPoint(a), this.mirrorPoint(b), st.size, st.alpha);
          }
          this.trimErasedObjects(L);
        } else {
          this.pushUndo({
            kind: 'layer',
            f: this.fi,
            l: this.li,
            d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
            b: snapObjs(L),
          });
          const g = L.getContext('2d')!;
          const paintOne = (p1: Point, p2: Point) => {
            g.save();
            g.globalAlpha = st.alpha;
            if (st.brush === 'round') {
              g.strokeStyle = this.color;
              g.fillStyle = this.color;
              paintSeg(g, p1, p2, st.size);
            } else {
              brushSeg(g, p1, p2, st.size, this.color, st.brush);
            }
            g.restore();
          };
          paintOne(a, b);
          if (this.symmetryOn) paintOne(this.mirrorPoint(a), this.mirrorPoint(b));
          L._d = 1;
        }
        this.dirty();
        this.render();
        this.emit();
        return;
      }

      // Snap smoothing tail to pointer endpoint so strokes finish cleanly where user released
      const st = this.curToolState();
      if (!d.ruled && d.rawLast && Math.hypot(d.rawLast.x - d.last.x, d.rawLast.y - d.last.y) > 0.6) {
        const wTail = st.size * this.pressScale(e.pressure);
        if (d.mode === 'eraser') {
          const L = this.curL();
          if (this.eraserMaskC) {
            this.applyPartialEraseSegment(L, d.last, d.rawLast, wTail, st.alpha);
            if (this.symmetryOn) {
              this.applyPartialEraseSegment(
                L,
                this.mirrorPoint(d.last),
                this.mirrorPoint(d.rawLast),
                wTail,
                st.alpha,
              );
            }
          } else {
            this.eraseStrokeSegmentOnLayer(L, d.last, d.rawLast, wTail, st.alpha);
            if (this.symmetryOn) {
              this.eraseStrokeSegmentOnLayer(
                L,
                this.mirrorPoint(d.last),
                this.mirrorPoint(d.rawLast),
                wTail,
                st.alpha,
              );
            }
          }
        } else {
          const tg = this.liveC!.getContext('2d')!;
          const paintTail = (pA: Point, pB: Point) => {
            tg.save();
            tg.globalAlpha = 1;
            if (st.brush === 'round') {
              tg.strokeStyle = this.color;
              tg.fillStyle = this.color;
              paintSeg(tg, pA, pB, wTail);
            } else {
              brushSeg(tg, pA, pB, wTail, this.color, st.brush);
            }
            tg.restore();
          };
          paintTail(d.last, d.rawLast);
          if (this.symmetryOn) {
            paintTail(this.mirrorPoint(d.last), this.mirrorPoint(d.rawLast));
          }
        }
      }

      if (d.mode === 'pen' && this.objMode) {
        const travel = Math.hypot((d.rawLast?.x ?? d.last.x) - d.p0.x, (d.rawLast?.y ?? d.last.y) - d.p0.y);
        this.liveToObject('Stroke');
        if (travel < 3) {
          this.lastDotUndoTs = Date.now();
          this.lastDotPt = { x: d.p0.x, y: d.p0.y };
        } else {
          this.lastDotUndoTs = 0;
          this.lastDotPt = null;
        }
      } else if (d.mode === 'pen') {
        const L = this.curL();
        this.pushUndo({
          kind: 'layer',
          f: this.fi,
          l: this.li,
          d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
          b: snapObjs(L),
        });
        if (this.liveC) {
          const lg = L.getContext('2d')!;
          lg.save();
          lg.globalAlpha = st.alpha;
          lg.drawImage(this.liveC, 0, 0);
          lg.restore();
          this.liveC.style.opacity = '1';
          this.liveC.getContext('2d')!.clearRect(0, 0, this.W, this.H);
        }
        L._d = 1;
        this.dirty();
        this.render();
        this.emit();
      } else {
        this.disposePartialErase();
        this.trimErasedObjects(this.curL());
        this.dirty();
        this.render();
        this.emit();
      }
      return;
    }

    if (d.mode === 'line' || d.mode === 'rect' || d.mode === 'ellipse') {
      if (this.liveC) this.liveC.style.opacity = '1';
      this.liveC!.getContext('2d')!.clearRect(0, 0, this.W, this.H);
      if (Math.hypot(d.last.x - d.p0.x, d.last.y - d.p0.y) < 1) return;
      if (this.objMode) {
        if (this.symmetryOn) {
          this.makeShapeObject(d.mode, d.p0, d.last, this.penState.size, this.color, this.fillShape, this.fillColor, this.outlineShape);
          if (d.mode === 'line' || this.isSymmetryAxisAligned()) {
            this.makeShapeObject(
              d.mode,
              this.mirrorPoint(d.p0),
              this.mirrorPoint(d.last),
              this.penState.size,
              this.color,
              this.fillShape,
              this.fillColor,
              this.outlineShape,
            );
          } else {
            const g = this.liveC!.getContext('2d')!;
            g.clearRect(0, 0, this.W, this.H);
            this.paintMirroredShape(
              g,
              d.mode,
              d.p0,
              d.last,
              this.penState.size,
              this.color,
              this.fillShape,
              this.fillColor,
              this.outlineShape,
            );
            this.liveToObject('Shape');
          }
        } else {
          this.makeShapeObject(d.mode, d.p0, d.last, this.penState.size, this.color, this.fillShape, this.fillColor, this.outlineShape);
        }
      } else {
        const L = this.curL();
        this.pushUndo({
          kind: 'layer',
          f: this.fi,
          l: this.li,
          d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
          b: snapObjs(L),
        });
        const g = L.getContext('2d')!;
        g.save();
        g.globalAlpha = this.penState.alpha;
        paintShape(
          g,
          d.mode,
          d.p0,
          d.last,
          this.penState.size,
          this.color,
          this.fillShape,
          this.fillColor,
          this.outlineShape,
        );
        if (this.symmetryOn) {
          this.paintMirroredShape(
            g,
            d.mode,
            d.p0,
            d.last,
            this.penState.size,
            this.color,
            this.fillShape,
            this.fillColor,
            this.outlineShape,
          );
        }
        g.restore();
        L._d = 1;
        this.render();
      }
      this.dirty();
      this.emit();
    }
  }

  onStagePointerLeave(): void {
    this.hoverPt = null;
    this.hoverListeners.forEach((fn) => fn(null));
    if (this.viewEl) this.viewEl.style.cursor = '';
    if (!this.drag) this.drawUI();
  }

  private updateHoverCursor(p: Point, pointerType?: string): void {
    if (!this.viewEl) return;
    let cursor = '';
    if (this.panStart) {
      cursor = 'grabbing';
    } else if (this.playing) {
      cursor = 'default';
    } else if (this.spaceDown || this.tool === 'hand') {
      cursor = 'grab';
    } else if (this.floatSel) {
      const h = this.hitHandle(p, this.floatSel, pointerType);
      if (h === 'rot') {
        cursor = 'grab';
      } else if (h === 'move') {
        cursor = 'move';
      } else if (h) {
        const baseDeg: Record<string, number> = {
          mr: 0,
          lm: 0,
          br: 45,
          tl: 45,
          bm: 90,
          tm: 90,
          bl: 135,
          tr: 135,
        };
        const rotDeg = ((this.floatSel.rot || 0) * 180) / Math.PI;
        const deg = (((baseDeg[h] ?? 0) + rotDeg) % 180 + 180) % 180;
        const bucket = Math.round(deg / 45) % 4;
        cursor = bucket === 0 ? 'ew-resize' : bucket === 1 ? 'nwse-resize' : bucket === 2 ? 'ns-resize' : 'nesw-resize';
      }
    }
    if (!cursor && this.symmetryDrag) {
      cursor = this.symmetryDrag.mode === 'rot' ? 'grabbing' : 'move';
    } else if (!cursor && this.symmetryOn) {
      const sh = this.hitSymmetryHandle(p, pointerType);
      if (sh === 'move') cursor = 'move';
      else if (sh === 'rot') cursor = 'grab';
    }
    if (!cursor && this.rulerDrag) {
      cursor = this.rulerDrag.handle === 2 ? 'move' : 'grabbing';
    } else if (!cursor && this.ruler.on) {
      const rh = this.hitRulerHandle(p, pointerType);
      if (rh === 2) cursor = 'move';
      else if (rh === 0 || rh === 1) cursor = 'grab';
    }
    if (!cursor && this.tool === 'sel') {
      const f = this.curF();
      cursor = f && f.layers[this.li] && this.hitObjects(f.layers[this.li], p, pointerType) ? 'move' : 'default';
    } else if (!cursor && this.tool === 'bspline' && this.bsplineNodes.length > 0) {
      const hitTol = (pointerType === 'touch' ? 16 : 10) / this.zoom;
      cursor = this.hitBSplineNode(p, hitTol) !== -1 ? 'move' : 'crosshair';
    } else if (!cursor) {
      cursor = 'crosshair';
    }
    if (this.viewEl.style.cursor !== cursor) {
      this.viewEl.style.cursor = cursor;
    }
  }

  private resizeFloatShape(
    s: FloatingSelection,
    startShape: ShapeSpec,
    st: { cx: number; cy: number; sx: number; sy: number; rot: number; w?: number; h?: number },
    ncx: number,
    ncy: number,
    newW: number,
    newH: number,
  ): void {
    const sh: ShapeSpec = Object.assign({}, startShape, {
      a: Object.assign({}, startShape.a),
      b: Object.assign({}, startShape.b),
    });
    const strokeOn = sh.t === 'line' ? true : sh.stroke !== false || !sh.fill;
    const strokePad = strokeOn ? Math.max(1, sh.size) : 0;
    if (sh.t === 'rect' || sh.t === 'ellipse') {
      const gw = Math.max(2, newW - strokePad);
      const gh = Math.max(2, newH - strokePad);
      sh.a = { x: -gw / 2, y: -gh / 2 };
      sh.b = { x: gw / 2, y: gh / 2 };
    } else if (sh.t === 'curve' && sh.curveAnchors && sh.curveAnchors.length >= 2) {
      const stVisW = (st.w || s.w) * Math.abs(st.sx || 1);
      const stVisH = (st.h || s.h) * Math.abs(st.sy || 1);
      const baseW = Math.max(2, stVisW - strokePad);
      const baseH = Math.max(2, stVisH - strokePad);
      const kx = Math.max(2, newW - strokePad) / baseW;
      const ky = Math.max(2, newH - strokePad) / baseH;
      sh.curveAnchors = sh.curveAnchors.map((pt) => ({
        x: pt.x * kx,
        y: pt.y * ky,
        hx: pt.hx != null ? pt.hx * kx : undefined,
        hy: pt.hy != null ? pt.hy * ky : undefined,
      }));
    } else if (sh.t === 'bspline' && sh.bsplineNodes && sh.bsplineNodes.length >= 2) {
      const stVisW = (st.w || s.w) * Math.abs(st.sx || 1);
      const stVisH = (st.h || s.h) * Math.abs(st.sy || 1);
      const baseW = Math.max(2, stVisW - strokePad);
      const baseH = Math.max(2, stVisH - strokePad);
      const kx = Math.max(2, newW - strokePad) / baseW;
      const ky = Math.max(2, newH - strokePad) / baseH;
      sh.bsplineNodes = sh.bsplineNodes.map((pt) => ({
        x: pt.x * kx,
        y: pt.y * ky,
        corner: pt.corner,
      }));
    } else {
      const dx0 = sh.b.x - sh.a.x;
      const dy0 = sh.b.y - sh.a.y;
      const stVisW = (st.w || s.w) * Math.abs(st.sx || 1);
      const stVisH = (st.h || s.h) * Math.abs(st.sy || 1);
      const baseW = Math.max(2, stVisW - strokePad);
      const baseH = Math.max(2, stVisH - strokePad);
      const newSpanW = Math.max(2, newW - strokePad);
      const newSpanH = Math.max(2, newH - strokePad);
      let dx = Math.abs(dx0) < 0.5 ? 0 : dx0 * (newSpanW / baseW);
      const dy = Math.abs(dy0) < 0.5 ? 0 : dy0 * (newSpanH / baseH);
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) dx = newSpanW;
      sh.a = { x: -dx / 2, y: -dy / 2 };
      sh.b = { x: dx / 2, y: dy / 2 };
    }
    const res = renderShapeToBitmap(sh);
    if (!res) return;
    s.shape = sh;
    s.bmp = res.bmp;
    s.w = res.w;
    s.h = res.h;
    s._outCache = null;
    s.cx = ncx;
    s.cy = ncy;
    s.sx = Math.sign(st.sx || 1);
    s.sy = Math.sign(st.sy || 1);
    s.rot = st.rot;
  }

  private pressScale(p: number): number {
    const st = this.curToolState();
    return st.press && p && p !== 0.5 ? 0.35 + p * 1.15 : 1;
  }

  private snapAngleHV45(angle: number): number {
    const step = Math.PI / 4; // snaps accurately to horizontal (0°/180°), vertical (90°/270°), and 45°
    return Math.round(angle / step) * step;
  }

  private findTimelineFrameAtClient(cx: number, cy: number): number | null {
    if (typeof document === 'undefined') return null;
    const els = document.elementsFromPoint(cx, cy);
    for (const el of els) {
      const attr = (el as HTMLElement).getAttribute?.('data-frame-idx');
      if (attr != null) {
        const idx = Number(attr);
        if (Number.isInteger(idx) && idx >= 0 && idx < this.frames.length) return idx;
      }
    }
    return null;
  }

  onStageDoubleClick(e: MouseEvent): void {
    if (this.playing) return;
    if (!this.lastClickWasFastDbl) return;
    this.lastClickWasFastDbl = false;
    this.lastFastClickTs = 0;
    this.lastFastClickPt = null;
    const p = this.toStage(e.clientX, e.clientY);
    if (Date.now() - this.lastDoubleFinishTs < 400) return;

    if (this.tool === 'bspline') {
      if (this.bsplineNodes.length >= 2) {
        const last = this.bsplineNodes[this.bsplineNodes.length - 1];
        const hitTol = 12 / Math.max(0.25, this.zoom);
        if (this.bsplineNodes.length >= 3 && Math.hypot(last.x - p.x, last.y - p.y) <= hitTol) {
          this.bsplineNodes.pop();
          this.bsplineRedoNodes = [];
        }
        this.finishBSplineStroke(this.bsplineClosed);
      } else {
        this.cancelBSplineStroke();
      }
      return;
    }

    if (this.tool === 'curve') {
      if (this.curveAnchors.length >= 2) {
        const last = this.curveAnchors[this.curveAnchors.length - 1];
        const hitTol = 12 / Math.max(0.25, this.zoom);
        if (this.curveAnchors.length >= 3 && Math.hypot(last.x - p.x, last.y - p.y) <= hitTol) {
          this.curveAnchors.pop();
        }
        this.finishCurveStroke();
      } else {
        this.cancelCurveStroke();
      }
      return;
    }

    if (this.tool === 'pen' || this.tool === 'eraser' || this.tool === 'line' || this.tool === 'rect' || this.tool === 'ellipse') {
      // Stop any active in-progress drag WITHOUT undoing drawn lines or dropping the active tool
      this.lastDotPt = null;
      this.lastDotUndoTs = 0;
      this.drag = null;
      this.rulerAnchor = null;
      if (this.liveC) {
        this.liveC.style.opacity = '1';
        this.liveC.getContext('2d')?.clearRect(0, 0, this.W, this.H);
      }
      this.drawUI();
    }
  }

  private hitRulerHandle(p: Point, pointerType?: string): 0 | 1 | 2 | null {
    if (!this.ruler.on) return null;
    const z = Math.max(0.1, this.zoom);
    const { movePt, rotA, rotB } = this.getRulerHandles();
    const rotTol = (pointerType === 'touch' ? 20 : 12) / z;
    if (Math.hypot(p.x - rotA.x, p.y - rotA.y) <= rotTol) return 0;
    if (Math.hypot(p.x - rotB.x, p.y - rotB.y) <= rotTol) return 1;
    const moveTol = (pointerType === 'touch' ? 24 : 15) / z;
    if (Math.hypot(p.x - movePt.x, p.y - movePt.y) <= moveTol) return 2;
    if (this.tool === 'sel' || this.tool === 'hand') {
      const { cx, cy, ux, uy } = this.getRulerGeometry();
      const lineDist = Math.abs((p.x - cx) * -uy + (p.y - cy) * ux);
      if (lineDist <= (pointerType === 'touch' ? 14 : 8) / z) return 2;
    }
    return null;
  }

  private fillAsObject(p: Point): void {
    const L = this.curL();
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const T = makeCanvas(this.W, this.H);
    const tg = T.getContext('2d')!;
    tg.drawImage(L, 0, 0);
    objsOf(L).forEach((n) => paintNode(tg, n, 1));
    const before = tg.getImageData(0, 0, this.W, this.H);
    const beforeAlphaAtSeed = before.data[(y * this.W + x) * 4 + 3];
    floodFillCanvas(T, x, y, this.W, this.H, this.color, this.penState.alpha, this.fillTol, this.fillGapClose);
    const after = tg.getImageData(0, 0, this.W, this.H);
    const a = after.data;
    const b = before.data;
    let x0 = this.W;
    let y0 = this.H;
    let x1 = -1;
    let y1 = -1;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) {
        const q = i >> 2;
        const px = q % this.W;
        const py = (q / this.W) | 0;
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
      }
    }
    if (x1 < 0) {
      disposeCanvas(T);
      this.toast('Area is already this color');
      return;
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const out = new ImageData(w, h);
    const od = out.data;
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const i = ((yy + y0) * this.W + (xx + x0)) * 4;
        if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) {
          const o = (yy * w + xx) * 4;
          od[o] = a[i];
          od[o + 1] = a[i + 1];
          od[o + 2] = a[i + 2];
          od[o + 3] = a[i + 3];
        }
      }
    }
    disposeCanvas(T);
    const bmp = document.createElement('canvas');
    bmp.width = w;
    bmp.height = h;
    bmp.getContext('2d')!.putImageData(out, 0, 0);
    const arr = objsOf(L);
    const prevSnap = snapObjs(L);
    const node: SceneNode = {
      id: nextOid(),
      name: 'Fill',
      bmp,
      w,
      h,
      cx: x0 + w / 2,
      cy: y0 + h / 2,
      sx: 1,
      sy: 1,
      rot: 0,
      alpha: 1,
    };
    if (beforeAlphaAtSeed > 128) {
      arr.push(node);
    } else {
      const firstOutline = arr.findIndex((o) => o.name !== 'Fill');
      if (firstOutline < 0) arr.push(node);
      else arr.splice(firstOutline, 0, node);
    }
    L._d = 1;
    this.pushUndo({ kind: 'objs', f: this.fi, l: this.li, b: prevSnap, a: snapObjs(L) });
    this.render();
    this.dirty();
    this.emit();
  }

  // ---------- Object helpers ----------
  private beginPartialErase(L: LayerCanvas): void {
    this.disposePartialErase();
    this.eraserMaskC = makeCanvas(this.W, this.H);
    this.eraserBaseL = cloneCanvas(L);
    this.eraserBaseObjs = new Map();
  }

  private disposePartialErase(): void {
    if (this.eraserMaskC) {
      disposeCanvas(this.eraserMaskC);
      this.eraserMaskC = null;
    }
    if (this.eraserBaseL) {
      disposeCanvas(this.eraserBaseL);
      this.eraserBaseL = null;
    }
    if (this.eraserBaseObjs) {
      this.eraserBaseObjs.forEach((bmp) => disposeCanvas(bmp));
      this.eraserBaseObjs.clear();
      this.eraserBaseObjs = null;
    }
  }

  private applyPartialEraseSegment(
    L: LayerCanvas,
    pA: Point,
    pB: Point,
    w: number,
    alpha: number,
  ): void {
    if (!this.eraserMaskC || !this.eraserBaseL) {
      this.eraseStrokeSegmentOnLayer(L, pA, pB, w, alpha);
      return;
    }
    const mg = this.eraserMaskC.getContext('2d')!;
    mg.save();
    mg.globalAlpha = 1;
    mg.fillStyle = '#000';
    mg.strokeStyle = '#000';
    paintSeg(mg, pA, pB, w);
    mg.restore();

    const g = L.getContext('2d')!;
    g.save();
    g.globalCompositeOperation = 'copy';
    g.globalAlpha = 1;
    g.drawImage(this.eraserBaseL, 0, 0);
    g.restore();
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = alpha;
    g.drawImage(this.eraserMaskC, 0, 0);
    g.restore();

    const objs = L._objs;
    if (objs && objs.length && this.eraserBaseObjs) {
      const pad = w / 2 + 6;
      const sx0 = Math.min(pA.x, pB.x) - pad;
      const sy0 = Math.min(pA.y, pB.y) - pad;
      const sx1 = Math.max(pA.x, pB.x) + pad;
      const sy1 = Math.max(pA.y, pB.y) + pad;

      for (const o of objs) {
        if (o.locked) continue;
        if (!this.eraserBaseObjs.has(o.id)) {
          const b = nodeBounds(o);
          if (b.x1 < sx0 || b.x0 > sx1 || b.y1 < sy0 || b.y0 > sy1) continue;
          clearNodeShadowCache(o);
          if (o.outline && o.outline.width > 0) {
            const rb = getNodeRenderBitmap(o);
            o.bmp = cloneCanvas(rb.bmp);
            o.w = rb.w;
            o.h = rb.h;
            o.outline = null;
            o._outCache = null;
          } else {
            o.bmp = cloneCanvas(o.bmp);
          }
          delete o.bmp._url;
          this.eraserBaseObjs.set(o.id, cloneCanvas(o.bmp));
          o.shape = null;
          o.textSpec = null;
          o._outCache = null;
          o.kids = null;
          this.touchedEraseIds.add(o.id);
        }
        const base = this.eraserBaseObjs.get(o.id);
        if (!base) continue;
        const bg = o.bmp.getContext('2d')!;
        bg.save();
        bg.globalCompositeOperation = 'copy';
        bg.globalAlpha = 1;
        bg.drawImage(base, 0, 0);
        bg.restore();
        bg.save();
        bg.globalCompositeOperation = 'destination-out';
        bg.globalAlpha = alpha;
        bg.translate(o.w / 2, o.h / 2);
        bg.scale(1 / (o.sx || 1), 1 / (o.sy || 1));
        bg.rotate(-(o.rot || 0));
        bg.translate(-o.cx, -o.cy);
        bg.drawImage(this.eraserMaskC, 0, 0);
        bg.restore();
        clearNodeShadowCache(o);
      }
    }
    L._d = 1;
  }

  private eraseStrokeSegmentOnLayer(
    L: LayerCanvas,
    pA: Point,
    pB: Point,
    w: number,
    alpha: number,
  ): void {
    const g = L.getContext('2d')!;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = alpha;
    g.fillStyle = '#000';
    g.strokeStyle = '#000';
    paintSeg(g, pA, pB, w);
    g.restore();

    const objs = L._objs;
    if (objs && objs.length) {
      const pad = w / 2 + 6;
      const sx0 = Math.min(pA.x, pB.x) - pad;
      const sy0 = Math.min(pA.y, pB.y) - pad;
      const sx1 = Math.max(pA.x, pB.x) + pad;
      const sy1 = Math.max(pA.y, pB.y) + pad;

      for (const o of objs) {
        if (o.locked) continue;
        const b = nodeBounds(o);
        if (b.x1 < sx0 || b.x0 > sx1 || b.y1 < sy0 || b.y0 > sy1) continue;
        clearNodeShadowCache(o);
        if (o.outline && o.outline.width > 0) {
          const rb = getNodeRenderBitmap(o);
          o.bmp = cloneCanvas(rb.bmp);
          o.w = rb.w;
          o.h = rb.h;
          o.outline = null;
          o._outCache = null;
        } else if (o.bmp._shared || !this.touchedEraseIds.has(o.id)) {
          o.bmp = cloneCanvas(o.bmp);
        }
        delete o.bmp._url;
        const bg = o.bmp.getContext('2d')!;
        bg.save();
        bg.globalCompositeOperation = 'destination-out';
        bg.globalAlpha = alpha;
        bg.translate(o.w / 2, o.h / 2);
        bg.scale(1 / (o.sx || 1), 1 / (o.sy || 1));
        bg.rotate(-(o.rot || 0));
        bg.translate(-o.cx, -o.cy);
        bg.fillStyle = '#000';
        bg.strokeStyle = '#000';
        paintSeg(bg, pA, pB, w);
        bg.restore();
        o.shape = null;
        o.textSpec = null;
        o._outCache = null;
        o.kids = null;
        this.touchedEraseIds.add(o.id);
      }
    }
    L._d = 1;
  }

  private trimErasedObjects(L: LayerCanvas): void {
    if (!L._objs || !L._objs.length || !this.touchedEraseIds.size) return;
    const kept: SceneNode[] = [];
    for (const o of L._objs) {
      if (!this.touchedEraseIds.has(o.id)) {
        kept.push(o);
        continue;
      }
      const tr = trimBitmap(o.bmp);
      if (!tr) continue; // completely erased object removed cleanly
      const dxLocal = tr.x0 + tr.c.width / 2 - o.w / 2;
      const dyLocal = tr.y0 + tr.c.height / 2 - o.h / 2;
      const cos = Math.cos(o.rot || 0);
      const sin = Math.sin(o.rot || 0);
      const rx = dxLocal * o.sx;
      const ry = dyLocal * o.sy;
      o.cx += rx * cos - ry * sin;
      o.cy += rx * sin + ry * cos;
      o.bmp = tr.c;
      o.w = tr.c.width;
      o.h = tr.c.height;
      kept.push(o);
    }
    L._objs = kept;
    this.touchedEraseIds.clear();
  }

  private flattenObjs(L: LayerCanvas): void {
    const a = L._objs;
    if (!a || !a.length) return;
    const g = L.getContext('2d')!;
    a.forEach((o) => paintNode(g, o, 1));
    L._objs = [];
  }

  private addObject(name: string, bmp: HTMLCanvasElement, cx: number, cy: number, extra: Partial<SceneNode> = {}): SceneNode {
    const L = this.curL();
    const b = snapObjs(L);
    const a = objsOf(L);
    const n: SceneNode = Object.assign(
      {
        id: nextOid(),
        name,
        bmp,
        w: bmp.width,
        h: bmp.height,
        cx,
        cy,
        sx: 1,
        sy: 1,
        rot: 0,
        alpha: 1,
      },
      extra,
    );
    a.push(n);
    L._d = 1;
    this.pushUndo({ kind: 'objs', f: this.fi, l: this.li, b, a: snapObjs(L) });
    this.render();
    this.dirty();
    this.emit();
    return n;
  }

  private liveToObject(name: string): void {
    if (this.liveC) this.liveC.style.opacity = '1';
    const t = trimBitmap(this.liveC!);
    this.liveC!.getContext('2d')!.clearRect(0, 0, this.W, this.H);
    if (!t) return;
    const outline =
      (name === 'Stroke' || name === 'Curve') && this.penOutlineOn && this.penOutlineWidth > 0
        ? { color: this.penOutlineColor, width: this.penOutlineWidth }
        : null;
    this.addObject(name || 'Stroke', t.c, t.x0 + t.c.width / 2, t.y0 + t.c.height / 2, {
      alpha: this.penState.alpha,
      outline,
    });
  }

  private makeShapeObject(
    t: 'line' | 'rect' | 'ellipse',
    a: Point,
    b: Point,
    size: number,
    color: string,
    fill: boolean,
    fillColor = this.fillColor,
    stroke = this.outlineShape,
  ): void {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const sh: ShapeSpec = {
      t,
      a: { x: a.x - mx, y: a.y - my },
      b: { x: b.x - mx, y: b.y - my },
      size,
      color,
      fill,
      fillColor,
      stroke: t === 'line' ? true : stroke || !fill,
      cx0: mx,
      cy0: my,
    };
    const res = renderShapeToBitmap(sh);
    if (!res) return;
    const label = t === 'line' ? 'Line' : t === 'rect' ? 'Rectangle' : 'Ellipse';
    this.addObject(label, res.bmp, mx + res.cx0, my + res.cy0, {
      alpha: this.penState.alpha,
      shape: sh,
    });
  }

  placeTextNode(spec: TextSpec, pos: Point): void {
    const rendered = renderTextToBitmap(spec);
    if (!rendered) {
      this.toast('Enter some text first');
      return;
    }
    const { bmp, w, h } = rendered;
    const cx = clamp(pos.x, w / 2, Math.max(w / 2, this.W - w / 2));
    const cy = clamp(pos.y, h / 2, Math.max(h / 2, this.H - h / 2));
    if (this.objMode) {
      this.commitFloat();
      const L = this.curL();
      const b = snapObjs(L);
      const node: SceneNode = {
        id: nextOid(),
        name: `Text: ${spec.text.split(/\r?\n/)[0].slice(0, 14)}`,
        bmp,
        w,
        h,
        cx,
        cy,
        sx: 1,
        sy: 1,
        rot: 0,
        alpha: this.penState.alpha,
        textSpec: spec,
      };
      this.makeFloat(bmp, cx, cy, {
        alpha: this.penState.alpha,
        objectId: node.id,
        objectName: node.name,
        textSpec: spec,
        _own: true,
      });
      this.lastObjSnapshot = { c: L, objs: b };
      this.tool = 'sel';
      this.emit();
    } else {
      const L = this.curL();
      this.pushUndo({
        kind: 'layer',
        f: this.fi,
        l: this.li,
        d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
        b: snapObjs(L),
      });
      const g = L.getContext('2d')!;
      g.save();
      g.globalAlpha = this.penState.alpha;
      g.drawImage(bmp, cx - w / 2, cy - h / 2);
      g.restore();
      L._d = 1;
      this.dirty();
      this.render();
      this.emit();
    }
  }

  private hitObjects(L: LayerCanvas, p: Point, pointerType?: string): SceneNode | null {
    const a = L._objs;
    if (!a || !a.length) return null;
    const tol = (pointerType === 'touch' ? 12 : 3.5) / this.zoom;
    for (let i = a.length - 1; i >= 0; i--) {
      if (a[i].locked) continue;
      if (hitNode(a[i], p, tol)) return a[i];
    }
    return null;
  }

  private hasLockedObjectAt(L: LayerCanvas, p: Point, pointerType?: string): boolean {
    const a = L._objs;
    if (!a || !a.length) return false;
    const tol = (pointerType === 'touch' ? 12 : 3.5) / this.zoom;
    for (let i = a.length - 1; i >= 0; i--) {
      if (a[i].locked && hitNode(a[i], p, tol)) return true;
    }
    return false;
  }

  private selectObjectsInPoly(poly: Point[], _whole: boolean, mode: 'marq' | 'lasso' = 'lasso'): boolean {
    const f = this.curF();
    const L = f.layers[this.li];
    const a = L._objs;
    if (!a || !a.length || poly.length < 3) return false;
    let hits: SceneNode[];
    let skippedLocked = 0;
    if (mode === 'marq') {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const pt of poly) {
        if (pt.x < x0) x0 = pt.x;
        if (pt.y < y0) y0 = pt.y;
        if (pt.x > x1) x1 = pt.x;
        if (pt.y > y1) y1 = pt.y;
      }
      // CorelDRAW-style containment: marquee box must completely enclose the entire object
      hits = a.filter((n) => {
        if (!nodeContainedInRect(n, x0, y0, x1, y1)) return false;
        if (n.locked) {
          skippedLocked++;
          return false;
        }
        return true;
      });
    } else {
      hits = a.filter((n) => {
        if (!nodeContainedInPoly(n, poly)) return false;
        if (n.locked) {
          skippedLocked++;
          return false;
        }
        return true;
      });
    }
    if (!hits.length) {
      if (skippedLocked > 0) this.toast('Locked object skipped — unlock it in Objects');
      return false;
    }
    this.commitFloat();
    this.lastObjSnapshot = { c: L, objs: snapObjs(L) };
    if (hits.length === 1) {
      const n = hits[0];
      const zi = a.indexOf(n);
      a.splice(zi, 1);
      this.makeFloat(n.bmp, n.cx, n.cy, {
        sx: n.sx,
        sy: n.sy,
        rot: n.rot,
        alpha: n.alpha,
        objectId: n.id,
        objectName: n.name,
        shape: n.shape || null,
        textSpec: n.textSpec || null,
        outline: n.outline || null,
        shadow: n.shadow ? cloneShadowSpec(n.shadow) : null,
        locked: false,
        kids: n.kids || null,
        bx: n.bx || 0,
        by: n.by || 0,
        temp: !!n.temp,
        zi,
      });
      this.floatDirty = false;
      return true;
    }
    const zi = a.indexOf(hits[0]);
    hits.forEach((n) => {
      const k = a.indexOf(n);
      if (k >= 0) a.splice(k, 1);
    });
    const grp = makeGroupNode(hits, true, this.W, this.H);
    this.makeFloat(grp.bmp, grp.cx, grp.cy, {
      objectId: grp.id,
      objectName: grp.name,
      kids: grp.kids,
      bx: grp.bx,
      by: grp.by,
      temp: true,
      zi,
    });
    this.floatDirty = false;
    return true;
  }

  private lassoFinish(pts: Point[]): void {
    if (pts.length < 3) return;
    let x0 = this.W;
    let y0 = this.H;
    let x1 = 0;
    let y1 = 0;
    pts.forEach((p) => {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    });
    x0 = clamp(Math.floor(x0), 0, this.W - 1);
    y0 = clamp(Math.floor(y0), 0, this.H - 1);
    x1 = clamp(Math.ceil(x1), 0, this.W);
    y1 = clamp(Math.ceil(y1), 0, this.H);
    if (x1 <= x0 + 2 || y1 <= y0 + 2) return;
    const L = this.curL();
    const d = L.getContext('2d')!.getImageData(0, 0, this.W, this.H).data;
    const seeds: number[] = [];
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (pointInPoly({ x, y }, pts) && d[(y * this.W + x) * 4 + 3] > 24) seeds.push(y * this.W + x);
      }
    }
    if (!seeds.length) {
      this.toast('Nothing found inside selection');
      return;
    }
    const m = buildColorFamilyMask(d, seeds, this.W, this.H);
    if (m) this.liftMask(m, false);
  }

  private marqFinish(a: Point, b: Point): void {
    const x0 = clamp(Math.floor(Math.min(a.x, b.x)), 0, this.W - 1);
    const y0 = clamp(Math.floor(Math.min(a.y, b.y)), 0, this.H - 1);
    const x1 = clamp(Math.ceil(Math.max(a.x, b.x)), 0, this.W);
    const y1 = clamp(Math.ceil(Math.max(a.y, b.y)), 0, this.H);
    if (x1 <= x0 + 2 || y1 <= y0 + 2) return;
    const L = this.curL();
    const d = L.getContext('2d')!.getImageData(0, 0, this.W, this.H).data;
    const seeds: number[] = [];
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (d[(y * this.W + x) * 4 + 3] > 24) seeds.push(y * this.W + x);
      }
    }
    if (!seeds.length) {
      this.toast('Nothing found inside selection');
      return;
    }
    const m = buildColorFamilyMask(d, seeds, this.W, this.H);
    if (m) this.liftMask(m, false);
  }

  private liftMask(m: { mask: Uint8Array; x0: number; y0: number; x1: number; y1: number; exact?: boolean }, all: boolean): void {
    const L = this.curL();
    const g = L.getContext('2d')!;
    const img = g.getImageData(0, 0, this.W, this.H);
    const d = img.data;
    this.pushUndo({
      kind: 'layer',
      f: this.fi,
      l: this.li,
      d: new ImageData(new Uint8ClampedArray(d), this.W, this.H),
      b: snapObjs(L),
    });
    const w = m.x1 - m.x0 + 1;
    const h = m.y1 - m.y0 + 1;
    const bmp = document.createElement('canvas');
    bmp.width = w;
    bmp.height = h;
    const bg = bmp.getContext('2d')!;
    const out = bg.createImageData(w, h);
    const od = out.data;
    const pad = m.exact ? 0 : 1;
    for (let y = m.y0; y <= m.y1; y++) {
      for (let x = m.x0; x <= m.x1; x++) {
        const q = y * this.W + x;
        let hit = m.mask[q] === 1;
        if (!hit && pad) {
          for (let dy = -1; dy <= 1 && !hit; dy++) {
            for (let dx = -1; dx <= 1 && !hit; dx++) {
              const xx = x + dx;
              const yy = y + dy;
              if (xx >= 0 && xx < this.W && yy >= 0 && yy < this.H && m.mask[yy * this.W + xx]) hit = true;
            }
          }
        }
        if (hit && d[q * 4 + 3] > 0) {
          const i = q * 4;
          const o = ((y - m.y0) * w + (x - m.x0)) * 4;
          od[o] = d[i];
          od[o + 1] = d[i + 1];
          od[o + 2] = d[i + 2];
          od[o + 3] = d[i + 3];
          d[i + 3] = 0;
        }
      }
    }
    bg.putImageData(out, 0, 0);
    g.putImageData(img, 0, 0);
    L._d = 1;
    this.makeFloat(bmp, m.x0 + w / 2, m.y0 + h / 2, {
      rasterLift: true,
      objectName: all ? this.curF().meta[this.li].name || 'Selection' : 'Selection',
    });
  }

  private pickAt(p: Point): void {
    if (!this.compC) return;
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) {
      this.toast('Click inside the canvas to pick a color');
      return;
    }
    this.render();
    const d = this.compC.getContext('2d')!.getImageData(x, y, 1, 1).data;
    if (d[3]) {
      const hex = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      this.setColor(hex);
      this.toast(`Picked ${hex}`);
    } else if (this.paperC && this.paperBg !== 'checker') {
      const pd = this.paperC.getContext('2d')!.getImageData(x, y, 1, 1).data;
      const hex = '#' + [pd[0], pd[1], pd[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      this.setColor(hex);
      this.toast(`Picked ${hex}`);
    } else {
      this.toast('Transparent pixel — no color picked');
    }
    this.setTool(this.prevTool === 'pick' ? 'pen' : this.prevTool);
  }

  // ---------- Tool & Selection Property Actions ----------
  setTool(t: ToolId, opts?: { preserveColor?: boolean }): void {
    if (this.tool === 'curve' && t !== 'curve' && this.curveAnchors.length > 0) {
      if (this.curveAnchors.length >= 2) this.finishCurveStroke();
      else {
        this.curveAnchors = [];
        this.curveDraggingHandle = false;
      }
    }
    if (this.tool === 'bspline' && t !== 'bspline' && this.bsplineNodes.length > 0) {
      if (this.bsplineNodes.length >= 2) this.finishBSplineStroke(this.bsplineClosed);
      else this.cancelBSplineStroke();
    }
    if (this.floatSel && t !== 'sel') this.commitFloat();
    if (t !== 'pick') this.prevTool = this.tool === 'pick' ? this.prevTool : this.tool;
    if (t !== 'sel' && t !== 'pick' && t !== 'hand') {
      this.lastDrawTool = t;
    }
    this.tool = t;
    // Keep the user's chosen color across tool switches. Resetting to black
    // here made every tool change feel like the color picker was broken.
    void opts;
    this.emit();
    this.drawUI();
  }

  toggleToolDrop(): void {
    if (this.tool !== 'sel') {
      if (this.tool !== 'pick' && this.tool !== 'hand') {
        this.lastDrawTool = this.tool;
        this.lastDrawColor = this.color;
      }
      this.setTool('sel', { preserveColor: true });
    } else {
      const resumeTool = this.lastDrawTool || 'pen';
      this.setTool(resumeTool, { preserveColor: true });
    }
  }

  private pushRecentColor(hex: string): void {
    const norm = hex.trim().toLowerCase();
    if (!isValidHex(norm) || BASE_SWATCH_SET.has(norm)) return;
    const next = [norm, ...this.recent.filter((x) => x.toLowerCase() !== norm)].slice(0, 12);
    this.recent = next;
    try {
      localStorage.setItem('tw-recent', JSON.stringify(this.recent));
    } catch {
      // ignore
    }
  }

  commitRecentColor(c: string): void {
    if (!isValidHex(c)) return;
    this.pushRecentColor(c);
    this.emit();
  }

  setColor(c: string, commitHistory = true): void {
    if (!isValidHex(c)) return;
    const norm = c.toLowerCase();
    this.color = norm;
    if (this.tool !== 'sel' && this.tool !== 'pick' && this.tool !== 'hand') {
      this.lastDrawColor = norm;
    }
    if (commitHistory) this.pushRecentColor(norm);
    this.emit();
    this.drawUI();
  }

  applyPaletteColor(c: string, target: 'auto' | 'fill' | 'stroke' = 'auto', commitHistory = true): void {
    if (!isValidHex(c)) return;
    const norm = c.toLowerCase();
    if (commitHistory) this.pushRecentColor(norm);
    if (this.floatSel) {
      if (target === 'stroke') {
        this.colorSelectionOutline(norm);
      } else {
        this.recolorSelection(norm);
      }
      this.color = norm;
      this.emit();
      this.drawUI();
      return;
    }
    this.color = norm;
    if (this.tool !== 'sel' && this.tool !== 'pick' && this.tool !== 'hand') {
      this.lastDrawColor = norm;
    }
    this.emit();
    this.drawUI();
  }

  applyNoFill(): void {
    const s = this.floatSel;
    if (s) {
      if (s.shape && !s.kids && this.isClosedVectorShape(s.shape)) {
        this.promoteFloatToObjectLayer(s);
        s.shape.fill = false;
        if (s.shape.stroke === false) s.shape.stroke = true;
        this.floatDirty = true;
        this.redrawFloatShape();
        this.toast('No fill (transparent)');
        return;
      }
      if (s.kids && s.kids.length) {
        let changed = false;
        this.promoteFloatToObjectLayer(s);
        s.kids = s.kids.map((k) => {
          if (k.shape && this.isClosedVectorShape(k.shape)) {
            changed = true;
            const sh = cloneShapeSpec(k.shape)!;
            sh.fill = false;
            if (sh.stroke === false) sh.stroke = true;
            const res = renderShapeToBitmap(sh);
            if (res) {
              return Object.assign({}, k, { shape: sh, bmp: res.bmp, w: res.w, h: res.h, _outCache: null });
            }
          }
          return k;
        });
        if (changed) {
          const g = makeGroupNode(s.kids, !!s.temp, this.W, this.H);
          s.bmp = g.bmp;
          s.w = g.w;
          s.h = g.h;
          s.bx = g.bx;
          s.by = g.by;
          s._outCache = null;
          clearNodeShadowCache(s);
          this.floatDirty = true;
          this.render();
          this.dirty();
          this.emit();
          this.toast('No fill (transparent)');
          return;
        }
      }
      this.toast('No fill applies to closed shapes');
      return;
    }
    this.fillShape = false;
    if (!this.outlineShape) this.outlineShape = true;
    this.emit();
    this.toast('Shape fill: None (transparent)');
  }

  applyNoOutline(): void {
    const s = this.floatSel;
    if (s) {
      if (s.shape && !s.kids && this.isClosedVectorShape(s.shape)) {
        this.setSelectionShape({ stroke: false });
        this.toast('No outline');
        return;
      }
      this.setSelectionOutline({ on: false });
      this.toast('No outline');
      return;
    }
    this.outlineShape = false;
    if (!this.fillShape) this.fillShape = true;
    this.emit();
    this.toast('Shape outline: None');
  }

  setToolProp(patch: { size?: number; alphaPct?: number; brush?: BrushId; smooth?: number; press?: boolean }): void {
    const st = this.curToolState();
    if (patch.size != null) st.size = clamp(patch.size, 1, 80);
    if (patch.alphaPct != null) st.alpha = clamp(patch.alphaPct, 5, 100) / 100;
    if (patch.brush != null) st.brush = patch.brush;
    if (patch.smooth != null) st.smooth = clamp(patch.smooth, 0, 100) / 100;
    if (patch.press != null) st.press = patch.press;
    this.emit();
    this.drawUI();
  }

  setFillShape(v: boolean): void {
    this.fillShape = v;
    if (!v && !this.outlineShape) this.outlineShape = true;
    this.emit();
  }

  setFillColor(c: string, commitHistory = true): void {
    if (!isValidHex(c)) return;
    const norm = c.toLowerCase();
    this.fillColor = norm;
    if (commitHistory) this.pushRecentColor(norm);
    this.emit();
  }

  setOutlineShape(v: boolean): void {
    this.outlineShape = v;
    if (!v && !this.fillShape) this.fillShape = true;
    this.emit();
  }

  setPenOutline(patch: { on?: boolean; color?: string; width?: number }): void {
    if (patch.on != null) this.penOutlineOn = patch.on;
    if (patch.color != null && isValidHex(patch.color)) this.penOutlineColor = patch.color.toLowerCase();
    if (patch.width != null) this.penOutlineWidth = clamp(Math.round(patch.width), 1, 24);
    this.emit();
  }

  setObjMode(_v: boolean): void {
    this.objMode = true;
    try {
      localStorage.removeItem('tw-objmode');
    } catch {
      // ignore
    }
    this.emit();
  }

  toggleRuler(): void {
    if (!this.ruler.on && !this.rulerInitialized) {
      this.ruler = { on: true, x1: 0, y1: this.H / 2, x2: this.W, y2: this.H / 2 };
      this.rulerInitialized = true;
    } else {
      this.ruler.on = !this.ruler.on;
      if (this.ruler.on) this.rulerInitialized = true;
    }
    this.drawUI();
    this.emit();
  }

  toggleSafeGuides(): void {
    this.safeGuides = !this.safeGuides;
    this.drawUI();
    this.emit();
  }

  cycleGridMode(): void {
    this.gridMode = this.gridMode === 'off' ? 'grid' : this.gridMode === 'grid' ? 'thirds' : 'off';
    this.drawUI();
    this.emit();
    this.toast(
      this.gridMode === 'grid'
        ? 'Studio grid ON (40px)'
        : this.gridMode === 'thirds'
          ? 'Rule of Thirds overlay ON'
          : 'Grid overlay OFF',
    );
  }

  setOnion(on?: boolean, frames?: number, opacityPct?: number): void {
    if (on != null) this.onion = on;
    if (frames != null) {
      const n = clamp(frames, 1, 4);
      this.onionN = n;
      this.onionPrevN = n;
      this.onionNextN = n;
    }
    if (opacityPct != null) this.onionOp = clamp(opacityPct, 5, 80) / 100;
    this.drawOnion();
    this.emit();
  }

  setOnionAdvanced(patch: {
    prevN?: number;
    nextN?: number;
    prevColor?: string;
    nextColor?: string;
    opacityPct?: number;
    on?: boolean;
  }): void {
    if (patch.on != null) this.onion = patch.on;
    if (patch.prevN != null) this.onionPrevN = clamp(Math.round(patch.prevN), 0, 4);
    if (patch.nextN != null) this.onionNextN = clamp(Math.round(patch.nextN), 0, 4);
    if (patch.prevColor && isValidHex(patch.prevColor)) this.onionPrevColor = patch.prevColor.toLowerCase();
    if (patch.nextColor && isValidHex(patch.nextColor)) this.onionNextColor = patch.nextColor.toLowerCase();
    if (patch.opacityPct != null) this.onionOp = clamp(patch.opacityPct, 5, 80) / 100;
    this.onionN = Math.max(1, Math.max(this.onionPrevN, this.onionNextN));
    this.drawOnion();
    this.emit();
  }

  setFillOptions(patch: { tolerance?: number; gapClose?: number }): void {
    if (patch.tolerance != null) this.fillTol = clamp(Math.round(patch.tolerance), 8, 160);
    if (patch.gapClose != null) this.fillGapClose = clamp(Math.round(patch.gapClose), 0, 3);
    this.emit();
  }

  setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = clamp(Number.isFinite(speed) ? speed : 1, 0.25, 4);
    if (this.audEl) this.audEl.playbackRate = this.playbackSpeed;
    this.extraTracks.forEach((tr) => {
      tr.el.playbackRate = this.playbackSpeed;
    });
    if (this.playing) {
      this.playStartTime = performance.now() - (this.tickHold * 1000) / Math.max(0.25, this.fps * this.playbackSpeed);
    }
    this.emit();
  }

  // Selection Mutators
  setSelectionName(name: string): void {
    if (!this.floatSel) return;
    this.floatSel.objectName = name.trim() || 'Object';
    this.floatDirty = true;
    this.emit();
  }

  setSelectionOpacity(pct: number): void {
    if (!this.floatSel) return;
    this.promoteFloatToObjectLayer(this.floatSel);
    this.floatSel.alpha = clamp(pct, 5, 100) / 100;
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  setSelectionBox(box: { x?: number; y?: number; w?: number; h?: number; rotDeg?: number }): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    if (box.x != null) s.cx = box.x;
    if (box.y != null) s.cy = box.y;
    if (box.rotDeg != null) s.rot = (box.rotDeg * Math.PI) / 180;
    if (box.w != null || box.h != null) {
      const targetW = box.w != null ? Math.max(4, box.w) : Math.max(4, s.w * Math.abs(s.sx));
      const targetH = box.h != null ? Math.max(4, box.h) : Math.max(4, s.h * Math.abs(s.sy));
      if (s.shape && !s.kids) {
        const snapSh = cloneShapeSpec(s.shape)!;
        this.resizeFloatShape(s, snapSh, { cx: s.cx, cy: s.cy, sx: s.sx, sy: s.sy, rot: s.rot, w: s.w, h: s.h }, s.cx, s.cy, targetW, targetH);
      } else {
        if (box.w != null) s.sx = Math.max(0.05, box.w / s.w) * Math.sign(s.sx || 1);
        if (box.h != null) s.sy = Math.max(0.05, box.h / s.h) * Math.sign(s.sy || 1);
      }
    }
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  flipSelection(axis: 'h' | 'v'): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    if (axis === 'h') this.setFloatPos(s, s.cx, s.cy, -s.sx, s.sy, s.rot);
    else this.setFloatPos(s, s.cx, s.cy, s.sx, -s.sy, s.rot);
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  rotateSelectionBy(deg: number): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    this.setFloatPos(s, s.cx, s.cy, s.sx, s.sy, (s.rot || 0) + (deg * Math.PI) / 180);
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  alignSelectionOrientation(dir: 'horizontal' | 'vertical'): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    let targetRot = dir === 'horizontal' ? 0 : Math.PI / 2;
    if (s.shape && s.shape.t === 'line' && !s.kids) {
      const baseAngle = Math.atan2(s.shape.b.y - s.shape.a.y, s.shape.b.x - s.shape.a.x);
      targetRot = (dir === 'horizontal' ? 0 : Math.PI / 2) - baseAngle;
    } else if (s.h > s.w) {
      // Object's natural bounding box is vertical/tall
      targetRot = dir === 'horizontal' ? Math.PI / 2 : 0;
    }
    // Normalize into [-PI, PI]
    targetRot = Math.atan2(Math.sin(targetRot), Math.cos(targetRot));
    this.setFloatPos(s, s.cx, s.cy, s.sx, s.sy, targetRot);
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  private isClosedVectorShape(sh: ShapeSpec): boolean {
    if (sh.t === 'rect' || sh.t === 'ellipse') return true;
    if ((sh.t === 'curve' || sh.t === 'bspline') && sh.closed) return true;
    return false;
  }

  recolorSelection(hex: string): void {
    const s = this.floatSel;
    if (!s || !isValidHex(hex)) return;
    const norm = hex.toLowerCase();
    this.promoteFloatToObjectLayer(s);
    if (s.shape && !s.kids) {
      if (this.isClosedVectorShape(s.shape)) {
        // CorelDRAW left-click behavior: fills closed vector objects cleanly without destroying outline
        s.shape.fill = true;
        s.shape.fillColor = norm;
      } else {
        s.shape.color = norm;
      }
      this.floatDirty = true;
      this.redrawFloatShape();
      return;
    }
    if (s.textSpec && !s.kids) {
      s.textSpec.color = norm;
      const rendered = renderTextToBitmap(s.textSpec);
      if (rendered) {
        s.bmp = rendered.bmp;
        s.w = rendered.w;
        s.h = rendered.h;
        s._outCache = null;
      }
    } else if (s.kids && s.kids.length) {
      s.kids = s.kids.map((k) => {
        if (k.shape) {
          const sh = cloneShapeSpec(k.shape)!;
          if (this.isClosedVectorShape(sh)) {
            sh.fill = true;
            sh.fillColor = norm;
          } else {
            sh.color = norm;
          }
          const res = renderShapeToBitmap(sh);
          if (res) {
            return Object.assign({}, k, { shape: sh, bmp: res.bmp, w: res.w, h: res.h, _outCache: null });
          }
        }
        if (k.textSpec) {
          const ts = Object.assign({}, k.textSpec, { color: norm });
          const r = renderTextToBitmap(ts);
          if (r) return Object.assign({}, k, { textSpec: ts, bmp: r.bmp, w: r.w, h: r.h, _outCache: null });
        }
        return Object.assign({}, k, { bmp: recolorCanvas(k.bmp, norm), _outCache: null });
      });
      const g = makeGroupNode(s.kids, !!s.temp, this.W, this.H);
      s.bmp = g.bmp;
      s.w = g.w;
      s.h = g.h;
      s.bx = g.bx;
      s.by = g.by;
      s._outCache = null;
      clearNodeShadowCache(s);
    } else {
      s.bmp = recolorCanvas(s.bmp, norm);
      s._outCache = null;
      clearNodeShadowCache(s);
    }
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  colorSelectionOutline(hex: string): void {
    const s = this.floatSel;
    if (!s || !isValidHex(hex)) return;
    const norm = hex.toLowerCase();
    if (s.shape && !s.kids) {
      this.setSelectionShape({ stroke: true, color: norm });
      return;
    }
    this.setSelectionOutline({ on: true, color: norm });
  }

  setSelectionShape(patch: {
    size?: number;
    fill?: boolean;
    stroke?: boolean;
    color?: string;
    fillColor?: string;
  }): void {
    const s = this.floatSel;
    if (!s || !s.shape) return;
    this.promoteFloatToObjectLayer(s);
    const sh = s.shape;
    if (patch.size != null) sh.size = clamp(patch.size, 1, 80);
    if (patch.color != null && isValidHex(patch.color)) sh.color = patch.color.toLowerCase();
    if (patch.fillColor != null && isValidHex(patch.fillColor)) sh.fillColor = patch.fillColor.toLowerCase();
    if (patch.fill != null) {
      const canFill = this.isClosedVectorShape(sh);
      sh.fill = canFill ? patch.fill : false;
      if (!sh.fill && sh.stroke === false) sh.stroke = true;
    }
    if (patch.stroke != null) {
      sh.stroke = !this.isClosedVectorShape(sh) ? true : patch.stroke;
      if (sh.stroke === false && !sh.fill) sh.fill = true;
    }
    this.floatDirty = true;
    this.redrawFloatShape();
  }

  setSelectionOutline(patch: { on?: boolean; color?: string; width?: number }): void {
    const s = this.floatSel;
    if (!s) return;
    if (s.shape && !s.kids) {
      this.setSelectionShape({
        stroke: patch.on,
        color: patch.color,
        size: patch.width,
      });
      return;
    }
    this.promoteFloatToObjectLayer(s);
    if (s.textSpec && !s.kids) {
      const sp = s.textSpec;
      if (patch.on === false) {
        sp.outlineWidth = 0;
      } else {
        sp.outlineWidth = clamp(Math.round(patch.width ?? sp.outlineWidth ?? 3), 1, 24);
        if (patch.color && isValidHex(patch.color)) sp.outlineColor = patch.color.toLowerCase();
        else if (!sp.outlineColor) sp.outlineColor = '#1b1f2a';
      }
      const rendered = renderTextToBitmap(sp);
      if (rendered) {
        s.bmp = rendered.bmp;
        s.w = rendered.w;
        s.h = rendered.h;
        s._outCache = null;
      }
      this.floatDirty = true;
      this.render();
      this.dirty();
      this.emit();
      return;
    }
    if (patch.on === false) {
      s.outline = null;
    } else {
      const curColor = s.outline?.color || this.penOutlineColor || '#1b1f2a';
      const curWidth = s.outline?.width || this.penOutlineWidth || 3;
      s.outline = {
        color: patch.color && isValidHex(patch.color) ? patch.color.toLowerCase() : curColor,
        width: clamp(Math.round(patch.width ?? curWidth), 1, 24),
      };
    }
    s._outCache = null;
    clearNodeShadowCache(s);
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  // ---------- Shadow Tool & Object Locking ----------
  setSelectionShadow(patch: Partial<ObjectShadowSpec> | null, commitUndo = true): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    if (patch === null) {
      s.shadow = null;
      clearNodeShadowCache(s);
    } else {
      const base = s.shadow ? cloneShadowSpec(s.shadow)! : cloneShadowSpec(DEFAULT_SHADOW_SPEC)!;
      const merged = normalizeShadowSpec({ ...base, ...patch });
      s.shadow = merged;
      if (merged && patch.color && patch.color !== base.color) {
        clearNodeShadowCache(s);
      }
    }
    if (commitUndo) this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  clearSelectionShadow(): void {
    this.setSelectionShadow(null, true);
    this.toast('Shadow cleared');
  }

  copySelectionShadow(): void {
    const s = this.floatSel;
    if (!s || !s.shadow) {
      this.toast('No shadow to copy');
      return;
    }
    this.shadowClip = cloneShadowSpec(s.shadow);
    this.emit();
    this.toast('Shadow copied');
  }

  pasteSelectionShadow(): void {
    if (!this.floatSel || !this.shadowClip) return;
    this.setSelectionShadow(cloneShadowSpec(this.shadowClip), true);
    this.toast('Shadow pasted');
  }

  applySelectionShadowToLayer(): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    const L = s.frame.layers[s.li];
    const objs = objsOf(L);
    const fi = this.frames.indexOf(s.frame);
    const pre = snapObjs(L);
    const spec = s.shadow ? cloneShadowSpec(s.shadow) : null;
    let updated = 0;
    let skipped = 0;
    for (const o of objs) {
      if (o.locked) {
        skipped++;
        continue;
      }
      o.shadow = spec ? cloneShadowSpec(spec) : null;
      clearNodeShadowCache(o);
      updated++;
    }
    if (fi >= 0 && updated > 0) {
      this.pushUndo({ kind: 'objs', f: fi, l: s.li, b: pre, a: snapObjs(L) });
      L._d = 1;
      this.render();
      this.dirty();
    }
    this.emit();
    const tail = skipped > 0 ? ` (${skipped} locked skipped)` : '';
    this.toast(spec ? `Shadow applied to ${updated + 1} object${updated === 0 ? '' : 's'}${tail}` : `Shadow cleared on layer${tail}`);
  }

  setSelectionLocked(locked: boolean): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    s.locked = !!locked;
    this.floatDirty = true;
    if (locked) {
      this.commitFloat();
      this.toast('Object locked');
    } else {
      this.render();
      this.dirty();
      this.emit();
    }
  }

  toggleObjectLocked(id: string): void {
    if (this.floatSel && this.floatSel.objectId === id && this.floatSel.frame === this.curF() && this.floatSel.li === this.li) {
      this.setSelectionLocked(!this.floatSel.locked);
      return;
    }
    const L = this.curL();
    const objs = L._objs;
    if (!objs) return;
    const node = objs.find((o) => o.id === id);
    if (!node) return;
    const pre = snapObjs(L);
    node.locked = !node.locked;
    L._d = 1;
    this.pushUndo({ kind: 'objs', f: this.fi, l: this.li, b: pre, a: snapObjs(L) });
    this.dirty();
    this.emit();
    this.toast(node.locked ? `"${node.name}" locked` : `"${node.name}" unlocked`);
  }

  unlockAllObjectsOnLayer(): void {
    const L = this.curL();
    const objs = L._objs;
    if (!objs || !objs.length) return;
    const pre = snapObjs(L);
    let count = 0;
    for (const o of objs) {
      if (o.locked) {
        o.locked = false;
        count++;
      }
    }
    if (!count) return;
    L._d = 1;
    this.pushUndo({ kind: 'objs', f: this.fi, l: this.li, b: pre, a: snapObjs(L) });
    this.dirty();
    this.emit();
    this.toast(`Unlocked ${count} object${count === 1 ? '' : 's'}`);
  }

  selectObjectById(id: string): void {
    if (this.floatSel && this.floatSel.objectId === id && this.floatSel.frame === this.curF() && this.floatSel.li === this.li) {
      return;
    }
    const L = this.curL();
    const a = L._objs;
    if (!a) return;
    const idx = a.findIndex((o) => o.id === id);
    if (idx < 0) return;
    const obj = a[idx];
    if (obj.locked) {
      this.toast(`"${obj.name}" is locked — unlock it first`);
      return;
    }
    this.commitFloat();
    const preObjs = snapObjs(L);
    const liveIdx = a.indexOf(obj);
    if (liveIdx < 0) return;
    a.splice(liveIdx, 1);
    this.lastObjSnapshot = { c: L, objs: preObjs };
    this.makeFloat(obj.bmp, obj.cx, obj.cy, {
      sx: obj.sx,
      sy: obj.sy,
      rot: obj.rot,
      alpha: obj.alpha,
      objectId: obj.id,
      objectName: obj.name,
      shape: obj.shape || null,
      textSpec: obj.textSpec || null,
      outline: obj.outline || null,
      shadow: obj.shadow ? cloneShadowSpec(obj.shadow) : null,
      locked: false,
      kids: obj.kids || null,
      bx: obj.bx || 0,
      by: obj.by || 0,
      temp: !!obj.temp,
      zi: liveIdx,
    });
    this.floatDirty = false;
  }

  private redrawFloatShape(): void {
    const s = this.floatSel;
    if (!s || !s.shape) return;
    const res = renderShapeToBitmap(s.shape);
    if (!res) return;
    s.shape.cx0 = res.cx0;
    s.shape.cy0 = res.cy0;
    s.bmp = res.bmp;
    s.w = res.w;
    s.h = res.h;
    s._outCache = null;
    clearNodeShadowCache(s);
    this.render();
    this.dirty();
    this.emit();
  }

  thickenSelection(dir: 1 | -1): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    this.floatDirty = true;
    if (s.shape && !s.kids) {
      s.shape.size = clamp(s.shape.size + dir * 2, 1, 80);
      this.redrawFloatShape();
      return;
    }
    if (s.outline && s.outline.width > 0) {
      s.outline.width = clamp(s.outline.width + dir * 2, 1, 24);
      s._outCache = null;
      clearNodeShadowCache(s);
      this.render();
      this.dirty();
      this.emit();
      return;
    }
    s.bmp = adjustThickness(s.bmp, dir);
    s.w = s.bmp.width;
    s.h = s.bmp.height;
    s.shape = null;
    s.kids = null;
    s._outCache = null;
    clearNodeShadowCache(s);
    this.render();
    this.dirty();
    this.emit();
  }

  private pickPivot(p: Point): void {
    const s = this.floatSel;
    if (!s) return;
    const c = Math.cos(s.rot || 0);
    const sn = Math.sin(s.rot || 0);
    const dx = p.x - s.cx;
    const dy = p.y - s.cy;
    s.pivot = { u: (dx * c + dy * sn) / s.sx, v: (-dx * sn + dy * c) / s.sy };
    this.pickingMode = null;
    this.drawUI();
    this.emit();
  }

  clearPivot(): void {
    if (!this.floatSel) return;
    this.floatSel.pivot = null;
    this.pickingMode = null;
    this.drawUI();
    this.emit();
  }

  togglePickPivot(): void {
    if (!this.floatSel) return;
    this.pickingMode = this.pickingMode === 'pivot' ? null : 'pivot';
    this.emit();
  }

  groupSelection(): void {
    const s = this.floatSel;
    if (!s || !s.kids || !s.temp) return;
    s.temp = false;
    s.objectName = 'Group';
    this.floatDirty = true;
    this.dirty();
    this.emit();
    this.toast('Objects grouped');
  }

  ungroupSelection(): void {
    const s = this.floatSel;
    if (!s || !s.kids || !s.kids.length) return;
    const L = s.frame.layers[s.li];
    const b =
      this.lastObjSnapshot && this.lastObjSnapshot.c === L
        ? this.lastObjSnapshot.objs
        : snapObjs(L);
    this.lastObjSnapshot = null;
    const a = objsOf(L);
    const items = s.kids.map((k) => composeChild(s, k));
    a.splice(s.zi == null ? a.length : Math.min(s.zi, a.length), 0, ...items);
    L._d = 1;
    this.floatSel = null;
    this.floatDirty = false;
    this.pushUndo({ kind: 'objs', f: this.frames.indexOf(s.frame), l: s.li, b, a: snapObjs(L) });
    this.render();
    this.dirty();
    this.emit();
    this.toast('Ungrouped');
  }

  duplicateSelection(): void {
    if (!this.floatSel) return;
    const f = this.curF();
    const m = f?.meta[this.li];
    if (m?.locked) {
      this.toast('Layer is locked');
      return;
    }
    if (m && !m.visible) {
      this.toast('Layer is hidden');
      return;
    }
    const prevClip = this.selClip;
    this.copySelection(true);
    this.commitFloat();
    this.pasteSelection();
    this.selClip = prevClip;
    this.emit();
  }

  reorderSelection(dir: 'front' | 'forward' | 'backward' | 'back'): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    const L = s.frame.layers[s.li];
    const objs = objsOf(L);
    const cur = s.zi == null ? objs.length : clamp(s.zi, 0, objs.length);
    if (dir === 'front') s.zi = objs.length;
    else if (dir === 'forward') s.zi = Math.min(objs.length, cur + 1);
    else if (dir === 'backward') s.zi = Math.max(0, cur - 1);
    else s.zi = 0;
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  alignSelection(mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom'): void {
    const s = this.floatSel;
    if (!s) return;
    this.promoteFloatToObjectLayer(s);
    const c = Math.cos(s.rot || 0);
    const sn = Math.sin(s.rot || 0);
    const pad = this.floatPad(s);
    const hw = ((s.w + pad * 2) * Math.abs(s.sx)) / 2;
    const hh = ((s.h + pad * 2) * Math.abs(s.sy)) / 2;
    const rx = Math.abs(hw * c) + Math.abs(hh * sn);
    const ry = Math.abs(hw * sn) + Math.abs(hh * c);
    if (mode === 'left') s.cx = rx;
    else if (mode === 'centerX') s.cx = this.W / 2;
    else if (mode === 'right') s.cx = this.W - rx;
    else if (mode === 'top') s.cy = ry;
    else if (mode === 'centerY') s.cy = this.H / 2;
    else s.cy = this.H - ry;
    this.floatDirty = true;
    this.render();
    this.dirty();
    this.emit();
  }

  copySelection(silent = false): void {
    const s = this.floatSel;
    if (!s) return;
    this.selClip = Object.assign({}, s, {
      bmp: cloneCanvas(s.bmp),
      shape: cloneShapeSpec(s.shape),
      textSpec: s.textSpec ? Object.assign({}, s.textSpec) : null,
      outline: s.outline ? Object.assign({}, s.outline) : null,
      shadow: s.shadow ? cloneShadowSpec(s.shadow) : null,
      locked: false,
      _outCache: null,
      _shadowCache: null,
      kids: s.kids ? s.kids.map(cloneNode) : null,
    });
    this.emit();
    if (!silent) this.toast('Copied');
  }

  cutSelection(): void {
    const s = this.floatSel;
    if (!s) return;
    if (s.locked) {
      this.toast('Object is locked');
      return;
    }
    if (s.frame.meta[s.li]?.locked) {
      this.toast('Layer is locked');
      return;
    }
    this.copySelection(true);
    this.deleteSelection();
    this.toast('Cut');
  }

  pasteSelection(): void {
    if (!this.selClip) return;
    const f = this.curF();
    const m = f?.meta[this.li];
    if (m?.locked) {
      this.toast('Layer is locked');
      return;
    }
    if (m && !m.visible) {
      this.toast('Layer is hidden');
      return;
    }
    if (this.floatSel) this.commitFloat();
    const o = this.selClip;
    const L = this.curL();
    if (!o.rasterLift) this.lastObjSnapshot = { c: L, objs: snapObjs(L) };
    this.makeFloat(cloneCanvas(o.bmp), o.cx + 16, o.cy + 16, {
      sx: o.sx,
      sy: o.sy,
      rot: o.rot,
      alpha: o.alpha,
      objectId: nextOid(),
      objectName: o.objectName || 'Object',
      shape: cloneShapeSpec(o.shape),
      textSpec: o.textSpec ? Object.assign({}, o.textSpec) : null,
      outline: o.outline ? Object.assign({}, o.outline) : null,
      shadow: o.shadow ? cloneShadowSpec(o.shadow) : null,
      locked: false,
      kids: o.kids ? o.kids.map(cloneNode) : null,
      bx: o.bx || 0,
      by: o.by || 0,
      temp: !!o.temp,
      rasterLift: !!o.rasterLift,
      _own: true,
    });
  }

  deleteSelection(): void {
    const s = this.floatSel;
    if (!s) return;
    if (s.locked) {
      this.toast('Object is locked');
      return;
    }
    if (s.frame.meta[s.li]?.locked) {
      this.toast('Layer is locked');
      return;
    }
    this.floatSel = null;
    this.floatDirty = false;
    if (!s.rasterLift) {
      if (this.lastObjSnapshot && this.lastObjSnapshot.c === s.frame.layers[s.li]) {
        this.commitObjUndo();
      } else {
        this.pushUndo({ kind: 'objs', f: this.frames.indexOf(s.frame), l: s.li, b: snapObjs(s.frame.layers[s.li]) });
      }
    }
    this.render();
    this.dirty();
    this.emit();
  }

  getTweenCurveCtrl(): Point {
    const s = this.floatSel;
    if (!s) return { x: this.W / 2, y: this.H / 2 };
    if (this.tweenCurveCtrl) return this.tweenCurveCtrl;
    const mx = (s.start.cx + s.cx) / 2;
    const my = (s.start.cy + s.cy) / 2;
    const dx = s.cx - s.start.cx;
    const dy = s.cy - s.start.cy;
    const len = Math.hypot(dx, dy);
    if (len > 4) {
      const lift = Math.min(140, Math.max(40, len * 0.28));
      return { x: mx + (dy / len) * lift, y: my - (dx / len) * lift };
    }
    return { x: mx, y: my - 60 };
  }

  toggleMotionArc(): void {
    this.motionArcOn = !this.motionArcOn;
    if (!this.motionArcOn) this.tweenCurveCtrl = null;
    this.drawUI();
    this.emit();
  }

  resetMotionArc(): void {
    this.tweenCurveCtrl = null;
    this.drawUI();
    this.emit();
  }

  getSymmetryAxis(): { cx: number; cy: number; angle: number; nx: number; ny: number; tx: number; ty: number } {
    const cx = this.symmetryPos ? this.symmetryPos.x : this.W / 2;
    const cy = this.symmetryPos ? this.symmetryPos.y : this.H / 2;
    const angle = this.symmetryAngle || 0;
    const nx = Math.cos(angle);
    const ny = Math.sin(angle);
    return { cx, cy, angle, nx, ny, tx: -ny, ty: nx };
  }

  mirrorPoint(p: Point): Point {
    const { cx, cy, nx, ny } = this.getSymmetryAxis();
    const d = (p.x - cx) * nx + (p.y - cy) * ny;
    return { x: p.x - 2 * d * nx, y: p.y - 2 * d * ny };
  }

  private isSymmetryAxisAligned(): boolean {
    const { nx, ny } = this.getSymmetryAxis();
    return Math.abs(nx) < 1e-4 || Math.abs(ny) < 1e-4;
  }

  private applyMirrorTransform(g: CanvasRenderingContext2D): void {
    const { cx, cy, angle } = this.getSymmetryAxis();
    g.translate(cx, cy);
    g.rotate(angle);
    g.scale(-1, 1);
    g.rotate(-angle);
    g.translate(-cx, -cy);
  }

  private paintMirroredShape(
    g: CanvasRenderingContext2D,
    mode: 'line' | 'rect' | 'ellipse',
    p0: Point,
    p1: Point,
    size: number,
    color: string,
    fill: boolean,
    fillColor: string,
    outline: boolean,
  ): void {
    if (mode === 'line' || this.isSymmetryAxisAligned()) {
      paintShape(g, mode, this.mirrorPoint(p0), this.mirrorPoint(p1), size, color, fill, fillColor, outline);
      return;
    }
    g.save();
    this.applyMirrorTransform(g);
    paintShape(g, mode, p0, p1, size, color, fill, fillColor, outline);
    g.restore();
  }

  private getSymmetryHandles(): { movePt: Point; rotPt: Point } {
    const { cx, cy, tx, ty } = this.getSymmetryAxis();
    const stem = 68 / Math.max(0.1, this.zoom);
    return {
      movePt: { x: cx, y: cy },
      rotPt: { x: cx - tx * stem, y: cy - ty * stem },
    };
  }

  private hitSymmetryHandle(p: Point, pointerType?: string): 'move' | 'rot' | null {
    if (!this.symmetryOn) return null;
    const { movePt, rotPt } = this.getSymmetryHandles();
    const z = Math.max(0.1, this.zoom);
    const rotTol = (pointerType === 'touch' ? 20 : 12) / z;
    if (Math.hypot(p.x - rotPt.x, p.y - rotPt.y) <= rotTol) return 'rot';
    const moveTol = (pointerType === 'touch' ? 24 : 15) / z;
    if (Math.hypot(p.x - movePt.x, p.y - movePt.y) <= moveTol) return 'move';
    if (this.tool === 'sel' || this.tool === 'hand') {
      const { cx, cy, nx, ny } = this.getSymmetryAxis();
      const lineDist = Math.abs((p.x - cx) * nx + (p.y - cy) * ny);
      if (lineDist <= (pointerType === 'touch' ? 14 : 8) / z) return 'move';
    }
    return null;
  }

  private drawSymmetryOverlay(g: CanvasRenderingContext2D, u: number): void {
    const { cx, cy, tx, ty, angle } = this.getSymmetryAxis();
    const { movePt, rotPt } = this.getSymmetryHandles();
    const span = Math.max(this.W, this.H) * 2.5 + 1000;
    const moveActive = this.symmetryHover === 'move' || this.symmetryDrag?.mode === 'move';
    const rotActive = this.symmetryHover === 'rot' || this.symmetryDrag?.mode === 'rot';

    g.save();
    g.strokeStyle = moveActive || rotActive ? 'rgba(139, 92, 246, 0.92)' : 'rgba(139, 92, 246, 0.72)';
    g.lineWidth = (moveActive || rotActive ? 2 : 1.5) * u;
    g.setLineDash([7 * u, 5 * u]);
    g.beginPath();
    g.moveTo(cx - tx * span, cy - ty * span);
    g.lineTo(cx + tx * span, cy + ty * span);
    g.stroke();
    g.setLineDash([]);

    // Stem connecting move pivot to rotate handle
    g.strokeStyle = 'rgba(139, 92, 246, 0.85)';
    g.lineWidth = 1.5 * u;
    g.beginPath();
    g.moveTo(movePt.x, movePt.y);
    g.lineTo(rotPt.x, rotPt.y);
    g.stroke();

    // Rotate knob
    const rotR = (rotActive ? 7.5 : 6) * u;
    g.fillStyle = rotActive ? '#8b5cf6' : '#ffffff';
    g.strokeStyle = '#8b5cf6';
    g.lineWidth = 2 * u;
    g.beginPath();
    g.arc(rotPt.x, rotPt.y, rotR, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = rotActive ? '#ffffff' : '#8b5cf6';
    g.beginPath();
    g.arc(rotPt.x, rotPt.y, 2 * u, 0, Math.PI * 2);
    g.fill();

    // Center move grip with 4-way cross icon
    const moveR = (moveActive ? 12.5 : 10.5) * u;
    if (moveActive) {
      g.fillStyle = 'rgba(139, 92, 246, 0.22)';
      g.beginPath();
      g.arc(movePt.x, movePt.y, moveR + 4 * u, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#8b5cf6';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2 * u;
    g.beginPath();
    g.arc(movePt.x, movePt.y, moveR, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    // 4-way move crosshair inside move grip
    const arm = 5 * u;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.6 * u;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(movePt.x - arm, movePt.y);
    g.lineTo(movePt.x + arm, movePt.y);
    g.moveTo(movePt.x, movePt.y - arm);
    g.lineTo(movePt.x, movePt.y + arm);
    g.stroke();

    // Coordinate/angle pill while dragging
    if (this.symmetryDrag) {
      const deg = Math.round((((angle * 180) / Math.PI) % 180 + 180) % 180);
      const label =
        this.symmetryDrag.mode === 'rot' ? `${deg}°` : `X ${Math.round(cx)} · Y ${Math.round(cy)}`;
      const anchor = this.symmetryDrag.mode === 'rot' ? rotPt : movePt;
      g.font = `600 ${11 * u}px system-ui, sans-serif`;
      const tw = g.measureText(label).width;
      const px = anchor.x + 16 * u;
      const py = anchor.y - 12 * u;
      g.fillStyle = 'rgba(20, 21, 25, 0.88)';
      g.beginPath();
      g.roundRect(px, py - 10 * u, tw + 12 * u, 20 * u, 5 * u);
      g.fill();
      g.fillStyle = '#ffffff';
      g.textBaseline = 'middle';
      g.fillText(label, px + 6 * u, py);
    }
    g.restore();
  }

  toggleSymmetry(): void {
    this.symmetryOn = !this.symmetryOn;
    this.symmetryDrag = null;
    this.symmetryHover = null;
    this.drawUI();
    this.emit();
    this.toast(this.symmetryOn ? 'Mirror symmetry ON — drag violet handle to move or tilt' : 'Symmetry OFF');
  }

  resetSymmetryAxis(keepAngle = false): void {
    this.symmetryPos = { x: this.W / 2, y: this.H / 2 };
    if (!keepAngle) this.symmetryAngle = 0;
    this.drawUI();
    this.emit();
    this.toast('Mirror line centered');
  }

  setSymmetryOrientation(dir: 'vertical' | 'horizontal'): void {
    this.symmetryAngle = dir === 'horizontal' ? Math.PI / 2 : 0;
    this.drawUI();
    this.emit();
  }

  toggleSnapGuides(): void {
    this.snapGuidesOn = !this.snapGuidesOn;
    this.activeSnapLines = {};
    this.drawUI();
    this.emit();
    this.toast(this.snapGuidesOn ? 'Smart snap guides ON' : 'Smart snap guides OFF');
  }

  private computeSnapPosition(s: FloatingSelection, nx: number, ny: number): { cx: number; cy: number; lines: { x?: number; y?: number } } {
    const thresh = 9 / Math.max(0.25, this.zoom);
    const hw = (s.w * Math.abs(s.sx)) / 2;
    const hh = (s.h * Math.abs(s.sy)) / 2;
    const xTargets: number[] = [this.W / 2];
    const yTargets: number[] = [this.H / 2];

    const L = s.frame?.layers[s.li];
    if (L && L._objs) {
      L._objs.forEach((o) => {
        if (o.id === s.objectId) return;
        const b = nodeBounds(o);
        xTargets.push(o.cx, b.x0, b.x1);
        yTargets.push(o.cy, b.y0, b.y1);
      });
    }
    if (this.gridMode === 'grid') {
      const step = 40;
      const gnx = Math.round(nx / step) * step;
      const gny = Math.round(ny / step) * step;
      if (gnx > 0 && gnx < this.W) xTargets.push(gnx);
      if (gny > 0 && gny < this.H) yTargets.push(gny);
    }

    let bestX = nx;
    let bestDx = thresh;
    let lineX: number | undefined;
    for (const tx of xTargets) {
      const candidates: [number, number][] = [
        [nx, tx],
        [nx - hw, tx],
        [nx + hw, tx],
      ];
      for (const [edge, target] of candidates) {
        const diff = target - edge;
        if (Math.abs(diff) < bestDx) {
          bestDx = Math.abs(diff);
          bestX = nx + diff;
          lineX = target;
        }
      }
    }

    let bestY = ny;
    let bestDy = thresh;
    let lineY: number | undefined;
    for (const ty of yTargets) {
      const candidates: [number, number][] = [
        [ny, ty],
        [ny - hh, ty],
        [ny + hh, ty],
      ];
      for (const [edge, target] of candidates) {
        const diff = target - edge;
        if (Math.abs(diff) < bestDy) {
          bestDy = Math.abs(diff);
          bestY = ny + diff;
          lineY = target;
        }
      }
    }

    return { cx: bestX, cy: bestY, lines: { x: lineX, y: lineY } };
  }

  private paintCurveAnchors(
    g: CanvasRenderingContext2D,
    anchors: CurveAnchor[],
    color: string,
    size: number,
    closePreview: boolean,
  ): void {
    if (anchors.length === 0) return;
    g.save();
    g.strokeStyle = color;
    g.lineWidth = Math.max(1, size);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(anchors[0].x, anchors[0].y);
    for (let i = 1; i < anchors.length; i++) {
      const prev = anchors[i - 1];
      const curr = anchors[i];
      const cp1x = prev.hx ?? prev.x;
      const cp1y = prev.hy ?? prev.y;
      const cp2x = curr.hx != null ? curr.x * 2 - curr.hx : curr.x;
      const cp2y = curr.hy != null ? curr.y * 2 - curr.hy : curr.y;
      g.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, curr.x, curr.y);
    }
    if (anchors.length >= 2 && (this.outlineShape || !this.fillShape)) {
      g.stroke();
    }
    if (closePreview && anchors.length >= 1 && this.hoverPt && this.tool === 'curve' && !this.curveDraggingHandle) {
      const last = anchors[anchors.length - 1];
      const cp1x = last.hx ?? last.x;
      const cp1y = last.hy ?? last.y;
      const snapStart =
        anchors.length >= 3 && Math.hypot(this.hoverPt.x - anchors[0].x, this.hoverPt.y - anchors[0].y) <= 12 / this.zoom;
      const targetPt = snapStart ? anchors[0] : this.hoverPt;
      g.save();
      g.setLineDash([5, 4]);
      g.globalAlpha = 0.65;
      g.beginPath();
      g.moveTo(last.x, last.y);
      g.quadraticCurveTo(cp1x, cp1y, targetPt.x, targetPt.y);
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  finishCurveStroke(closePath = false): void {
    const pts = [...this.curveAnchors];
    this.curveAnchors = [];
    this.curveDraggingHandle = false;
    if (pts.length < 2) {
      this.drawUI();
      this.emit();
      return;
    }
    const drawBezier = (g: CanvasRenderingContext2D, list: CurveAnchor[]) => {
      g.save();
      g.globalAlpha = this.objMode ? 1 : this.penState.alpha;
      g.strokeStyle = this.color;
      g.lineWidth = Math.max(1, this.penState.size);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(list[0].x, list[0].y);
      for (let i = 1; i < list.length; i++) {
        const prev = list[i - 1];
        const curr = list[i];
        const cp1x = prev.hx ?? prev.x;
        const cp1y = prev.hy ?? prev.y;
        const cp2x = curr.hx != null ? curr.x * 2 - curr.hx : curr.x;
        const cp2y = curr.hy != null ? curr.y * 2 - curr.hy : curr.y;
        g.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, curr.x, curr.y);
      }
      const closed = closePath && list.length >= 3;
      if (closed) {
        const prev = list[list.length - 1];
        const curr = list[0];
        const cp1x = prev.hx ?? prev.x;
        const cp1y = prev.hy ?? prev.y;
        const cp2x = curr.hx != null ? curr.x * 2 - curr.hx : curr.x;
        const cp2y = curr.hy != null ? curr.y * 2 - curr.hy : curr.y;
        g.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, curr.x, curr.y);
        g.closePath();
        if (this.fillShape) {
          g.fillStyle = this.fillColor;
          g.fill();
        }
      }
      if (!closed || this.outlineShape || !this.fillShape) {
        g.stroke();
      }
      g.restore();
    };

    const g = this.liveC!.getContext('2d')!;
    g.clearRect(0, 0, this.W, this.H);
    drawBezier(g, pts);
    if (this.symmetryOn) {
      const mir = pts.map((a) => {
        const mp = this.mirrorPoint(a);
        const mhx = a.hx != null && a.hy != null ? this.mirrorPoint({ x: a.hx, y: a.hy }) : null;
        return {
          x: mp.x,
          y: mp.y,
          hx: mhx ? mhx.x : undefined,
          hy: mhx ? mhx.y : undefined,
        };
      });
      drawBezier(g, mir);
    }

    if (this.objMode) {
      const closed = closePath && pts.length >= 3;
      const makeVectorCurve = (list: CurveAnchor[]) => {
        let minX = 1e9;
        let minY = 1e9;
        let maxX = -1e9;
        let maxY = -1e9;
        list.forEach((a) => {
          minX = Math.min(minX, a.x);
          minY = Math.min(minY, a.y);
          maxX = Math.max(maxX, a.x);
          maxY = Math.max(maxY, a.y);
        });
        const mx = (minX + maxX) / 2;
        const my = (minY + maxY) / 2;
        const rel = list.map((a) => ({
          x: a.x - mx,
          y: a.y - my,
          hx: a.hx != null ? a.hx - mx : undefined,
          hy: a.hy != null ? a.hy - my : undefined,
        }));
        const sh: ShapeSpec = {
          t: 'curve',
          a: { x: minX - mx, y: minY - my },
          b: { x: maxX - mx, y: maxY - my },
          size: this.penState.size,
          color: this.color,
          fill: closed && this.fillShape,
          fillColor: this.fillColor,
          stroke: !closed || this.outlineShape || !this.fillShape,
          closed,
          cx0: mx,
          cy0: my,
          curveAnchors: rel,
        };
        const res = renderShapeToBitmap(sh);
        if (!res) return;
        this.addObject('Curve', res.bmp, mx + res.cx0, my + res.cy0, {
          alpha: this.penState.alpha,
          shape: sh,
        });
      };
      g.clearRect(0, 0, this.W, this.H);
      makeVectorCurve(pts);
      if (this.symmetryOn) {
        const mir = pts.map((a) => {
          const mp = this.mirrorPoint(a);
          const mhx = a.hx != null && a.hy != null ? this.mirrorPoint({ x: a.hx, y: a.hy }) : null;
          return {
            x: mp.x,
            y: mp.y,
            hx: mhx ? mhx.x : undefined,
            hy: mhx ? mhx.y : undefined,
          };
        });
        makeVectorCurve(mir);
      }
    } else {
      const L = this.curL();
      this.pushUndo({
        kind: 'layer',
        f: this.fi,
        l: this.li,
        d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
        b: snapObjs(L),
      });
      L.getContext('2d')!.drawImage(this.liveC!, 0, 0);
      L._d = 1;
      g.clearRect(0, 0, this.W, this.H);
      this.render();
      this.dirty();
      this.emit();
    }
    this.drawUI();
  }

  undoLastCurveAnchor(): void {
    if (!this.curveAnchors.length) return;
    this.curveAnchors.pop();
    this.curveDraggingHandle = false;
    this.drawUI();
    this.emit();
  }

  cancelCurveStroke(): void {
    this.curveAnchors = [];
    this.curveDraggingHandle = false;
    this.drawUI();
    this.emit();
  }

  private hitBSplineNode(p: Point, tol: number): number {
    for (let i = this.bsplineNodes.length - 1; i >= 0; i--) {
      const n = this.bsplineNodes[i];
      if (Math.hypot(p.x - n.x, p.y - n.y) <= tol) return i;
    }
    return -1;
  }

  private paintBSpline(
    g: CanvasRenderingContext2D,
    nodes: BSplineNode[],
    closed: boolean,
    color: string,
    size: number,
    isFinal: boolean,
  ): void {
    if (nodes.length < 2) return;
    g.save();
    g.globalAlpha = isFinal ? (this.objMode ? 1 : this.penState.alpha) : 0.92;
    g.strokeStyle = color;
    g.lineWidth = Math.max(1, size);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const isClosed = closed && nodes.length >= 3;
    if (traceBSplinePath(g, nodes, isClosed)) {
      if (isClosed && this.fillShape) {
        g.fillStyle = this.fillColor;
        g.fill();
      }
      if (!isClosed || this.outlineShape || !this.fillShape) {
        g.stroke();
      }
    }
    g.restore();
  }

  private drawBSplineOverlay(g: CanvasRenderingContext2D, u: number): void {
    const nodes = this.bsplineNodes;
    if (nodes.length === 0) return;
    g.save();

    const isClosed = this.bsplineClosed && nodes.length >= 3;
    this.paintBSpline(g, nodes, isClosed, this.color, this.penState.size, false);

    // Live rubber-band preview extending to hover cursor when open
    if (
      !isClosed &&
      this.hoverPt &&
      this.tool === 'bspline' &&
      this.bsplineDragIdx == null &&
      this.bsplineHoverIdx == null
    ) {
      const previewList: BSplineNode[] = [
        ...nodes,
        {
          x: this.hoverPt.x,
          y: this.hoverPt.y,
          corner: this.bsplineNextCorner || this.shiftDown,
        },
      ];
      g.save();
      g.globalAlpha = 0.45;
      g.strokeStyle = this.color;
      g.lineWidth = Math.max(1, this.penState.size);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.setLineDash([6 * u, 4 * u]);
      if (traceBSplinePath(g, previewList, false)) {
        g.stroke();
      }
      g.restore();
    }

    if (this.symmetryOn) {
      const mir = nodes.map((n) => {
        const mp = this.mirrorPoint(n);
        return { x: mp.x, y: mp.y, corner: n.corner };
      });
      this.paintBSpline(g, mir, isClosed, this.color, this.penState.size, false);
    }

    // Control polygon cage
    if (nodes.length >= 2) {
      g.save();
      g.strokeStyle = 'rgba(45, 108, 223, 0.58)';
      g.lineWidth = 1.2 * u;
      g.setLineDash([4 * u, 4 * u]);
      g.beginPath();
      g.moveTo(nodes[0].x, nodes[0].y);
      for (let i = 1; i < nodes.length; i++) {
        g.lineTo(nodes[i].x, nodes[i].y);
      }
      if (isClosed) g.closePath();
      g.stroke();
      g.restore();
    }

    // Control vertices (C2 smooth circles, clamped corner diamonds, start green node)
    const snapStartClose =
      !isClosed &&
      nodes.length >= 3 &&
      this.hoverPt != null &&
      Math.hypot(this.hoverPt.x - nodes[0].x, this.hoverPt.y - nodes[0].y) <= 12 * u;

    nodes.forEach((n, idx) => {
      const selected = idx === this.bsplineSelectedIdx;
      const hovered = idx === this.bsplineHoverIdx;
      const r = (selected || hovered ? 5.2 : 4.2) * u;

      if (selected || hovered) {
        g.save();
        g.strokeStyle = idx === 0 ? '#10b981' : n.corner ? '#f59e0b' : '#2d6cdf';
        g.lineWidth = 1.8 * u;
        g.beginPath();
        g.arc(n.x, n.y, r + 3.5 * u, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }

      g.save();
      g.fillStyle = idx === 0 ? '#10b981' : n.corner ? '#f59e0b' : '#2d6cdf';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.5 * u;
      if (n.corner) {
        // Clamped corner diamond
        g.beginPath();
        g.moveTo(n.x, n.y - r * 1.2);
        g.lineTo(n.x + r * 1.2, n.y);
        g.lineTo(n.x, n.y + r * 1.2);
        g.lineTo(n.x - r * 1.2, n.y);
        g.closePath();
        g.fill();
        g.stroke();
      } else {
        // Smooth CV circle
        g.beginPath();
        g.arc(n.x, n.y, r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.restore();

      if (idx === 0 && snapStartClose) {
        g.save();
        g.strokeStyle = '#10b981';
        g.lineWidth = 2 * u;
        g.beginPath();
        g.arc(n.x, n.y, 11 * u, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
    });

    g.restore();
  }

  finishBSplineStroke(closePath = this.bsplineClosed): void {
    const nodes = [...this.bsplineNodes];
    const shouldClose = (closePath || this.bsplineClosed) && nodes.length >= 3;
    this.bsplineNodes = [];
    this.bsplineRedoNodes = [];
    this.bsplineClosed = false;
    this.bsplineSelectedIdx = null;
    this.bsplineDragIdx = null;
    this.bsplineDragStart = null;
    this.bsplineDragMoved = false;
    this.bsplineHoverIdx = null;

    if (nodes.length < 2) {
      this.drawUI();
      this.emit();
      return;
    }

    const g = this.liveC!.getContext('2d')!;
    g.clearRect(0, 0, this.W, this.H);
    this.paintBSpline(g, nodes, shouldClose, this.color, this.penState.size, true);
    if (this.symmetryOn) {
      const mir = nodes.map((n) => {
        const mp = this.mirrorPoint(n);
        return { x: mp.x, y: mp.y, corner: n.corner };
      });
      this.paintBSpline(g, mir, shouldClose, this.color, this.penState.size, true);
    }

    if (this.objMode) {
      const makeVectorBSpline = (list: BSplineNode[]) => {
        let minX = 1e9;
        let minY = 1e9;
        let maxX = -1e9;
        let maxY = -1e9;
        list.forEach((n) => {
          minX = Math.min(minX, n.x);
          minY = Math.min(minY, n.y);
          maxX = Math.max(maxX, n.x);
          maxY = Math.max(maxY, n.y);
        });
        const mx = (minX + maxX) / 2;
        const my = (minY + maxY) / 2;
        const rel = list.map((n) => ({ x: n.x - mx, y: n.y - my, corner: n.corner }));
        const sh: ShapeSpec = {
          t: 'bspline',
          a: { x: minX - mx, y: minY - my },
          b: { x: maxX - mx, y: maxY - my },
          size: this.penState.size,
          color: this.color,
          fill: shouldClose && this.fillShape,
          fillColor: this.fillColor,
          stroke: !shouldClose || this.outlineShape || !this.fillShape,
          closed: shouldClose,
          cx0: mx,
          cy0: my,
          bsplineNodes: rel,
        };
        const res = renderShapeToBitmap(sh);
        if (!res) return;
        this.addObject('B-Spline', res.bmp, mx + res.cx0, my + res.cy0, {
          alpha: this.penState.alpha,
          shape: sh,
        });
      };
      g.clearRect(0, 0, this.W, this.H);
      makeVectorBSpline(nodes);
      if (this.symmetryOn) {
        const mir = nodes.map((n) => {
          const mp = this.mirrorPoint(n);
          return { x: mp.x, y: mp.y, corner: n.corner };
        });
        makeVectorBSpline(mir);
      }
    } else {
      const L = this.curL();
      this.pushUndo({
        kind: 'layer',
        f: this.fi,
        l: this.li,
        d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
        b: snapObjs(L),
      });
      L.getContext('2d')!.drawImage(this.liveC!, 0, 0);
      L._d = 1;
      g.clearRect(0, 0, this.W, this.H);
      this.render();
      this.dirty();
      this.emit();
    }
    this.drawUI();
  }

  undoLastBSplineNode(): void {
    if (this.bsplineNodes.length === 0) return;
    const popped = this.bsplineNodes.pop()!;
    this.bsplineRedoNodes.push(popped);
    if (this.bsplineNodes.length < 3) this.bsplineClosed = false;
    this.bsplineSelectedIdx =
      this.bsplineNodes.length > 0 ? Math.min(this.bsplineSelectedIdx ?? this.bsplineNodes.length - 1, this.bsplineNodes.length - 1) : null;
    this.bsplineDragIdx = null;
    this.bsplineDragStart = null;
    this.bsplineDragMoved = false;
    this.drawUI();
    this.emit();
  }

  redoLastBSplineNode(): void {
    if (this.bsplineRedoNodes.length === 0) return;
    const node = this.bsplineRedoNodes.pop()!;
    this.bsplineNodes.push(node);
    this.bsplineSelectedIdx = this.bsplineNodes.length - 1;
    this.drawUI();
    this.emit();
  }

  deleteSelectedBSplineNode(): void {
    if (this.bsplineNodes.length === 0) return;
    const idx =
      this.bsplineSelectedIdx != null && this.bsplineSelectedIdx < this.bsplineNodes.length
        ? this.bsplineSelectedIdx
        : this.bsplineNodes.length - 1;
    if (idx === this.bsplineNodes.length - 1) {
      this.undoLastBSplineNode();
      return;
    }
    this.bsplineNodes.splice(idx, 1);
    this.bsplineRedoNodes = [];
    if (this.bsplineNodes.length < 3) this.bsplineClosed = false;
    this.bsplineSelectedIdx =
      this.bsplineNodes.length > 0 ? Math.min(idx, this.bsplineNodes.length - 1) : null;
    this.drawUI();
    this.emit();
  }

  toggleBSplineNextCorner(): void {
    this.bsplineNextCorner = !this.bsplineNextCorner;
    this.emit();
  }

  toggleBSplineSelectedCorner(): void {
    if (this.bsplineNodes.length === 0) return;
    const idx =
      this.bsplineSelectedIdx != null && this.bsplineSelectedIdx < this.bsplineNodes.length
        ? this.bsplineSelectedIdx
        : this.bsplineNodes.length - 1;
    this.bsplineNodes[idx] = {
      ...this.bsplineNodes[idx],
      corner: !this.bsplineNodes[idx].corner,
    };
    this.drawUI();
    this.emit();
  }

  toggleBSplineClosed(): void {
    if (this.bsplineNodes.length < 3) return;
    this.bsplineClosed = !this.bsplineClosed;
    this.drawUI();
    this.emit();
  }

  cancelBSplineStroke(): void {
    this.bsplineNodes = [];
    this.bsplineRedoNodes = [];
    this.bsplineClosed = false;
    this.bsplineSelectedIdx = null;
    this.bsplineDragIdx = null;
    this.bsplineDragStart = null;
    this.bsplineDragMoved = false;
    this.bsplineHoverIdx = null;
    this.drawUI();
    this.emit();
  }

  applyObjTween(n: number, easeId: EasingId, customBezier: [number, number, number, number] = [0.25, 0.1, 0.25, 1]): void {
    const s = this.floatSel;
    if (!s || n < 1) return;
    const a = Object.assign({ alpha: 1 }, s.start);
    const b = { cx: s.cx, cy: s.cy, sx: s.sx, sy: s.sy, rot: s.rot, alpha: s.alpha ?? 1 };
    const useArc = this.motionArcOn;
    const ctrl = useArc ? Object.assign({}, this.getTweenCurveCtrl()) : null;
    const ez =
      easeId === 'custom'
        ? (t: number) => evalCubicBezier(t, customBezier[0], customBezier[1], customBezier[2], customBezier[3])
        : EASE_MAP[easeId] || EASE_MAP.inout;
    const fromFi = this.fi;
    const li = s.li;
    const L = s.frame.layers[li];
    const objId = s.objectId;
    const node = this.floatToNode(s);
    this.floatSel = null;
    this.tweenCurveCtrl = null;
    this.dropFloat(s, L);
    this.saveStructUndo();
    while (this.frames.length <= fromFi + n) {
      const f = this.curF();
      this.frames.push({
        layers: f.layers.map((_l, k) => (k === li ? makeCanvas(this.W, this.H) : cloneLayer(f.layers[k], this.W, this.H))),
        meta: cloneMetaList(f.meta),
        hold: 1,
        fx: null,
      });
    }
    const baseNode = (L._objs || []).find((o) => o.id === objId) || node;
    const sx0 = a.w && baseNode.w ? (a.w * a.sx) / baseNode.w : a.sx;
    const sy0 = a.h && baseNode.h ? (a.h * a.sy) / baseNode.h : a.sy;
    const alpha0 = a.alpha == null ? 1 : a.alpha;
    for (let k = 0; k <= n; k++) {
      const u = ez(k / n);
      let cx = a.cx + (b.cx - a.cx) * u;
      let cy = a.cy + (b.cy - a.cy) * u;
      if (ctrl) {
        const inv = 1 - u;
        cx = inv * inv * a.cx + 2 * inv * u * ctrl.x + u * u * b.cx;
        cy = inv * inv * a.cy + 2 * inv * u * ctrl.y + u * u * b.cy;
      }
      const tr = {
        cx,
        cy,
        sx: sx0 + (b.sx - sx0) * u,
        sy: sy0 + (b.sy - sy0) * u,
        rot: a.rot + (b.rot - a.rot) * u,
        alpha: clamp(alpha0 + (b.alpha - alpha0) * u, 0, 1),
        shadow: interpolateShadowSpec(a.shadow, node.shadow, u),
      };
      const f = this.frames[fromFi + k];
      const dst = f.layers[li];
      const obj = Object.assign(cloneNode(baseNode), tr);
      const arr = objsOf(dst);
      const idx = arr.findIndex((o) => o.id === objId);
      if (idx >= 0) arr[idx] = obj;
      else arr.push(obj);
      dst._d = 1;
    }
    this.fi = fromFi + n;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Tweened across ${n + 1} frames${ctrl ? ' along arc' : ''}`);
  }

  // ---------- Layers ----------
  selectLayer(i: number): void {
    this.commitFloat();
    this.li = clamp(i, 0, this.curF().layers.length - 1);
    this.render();
    this.emit();
  }

  toggleLayerMulti(i: number, on?: boolean): void {
    if (on === true || (on == null && !this.layMulti.has(i))) this.layMulti.add(i);
    else this.layMulti.delete(i);
    this.emit();
  }

  setLayMultiMode(v: boolean): void {
    this.layMultiMode = v;
    if (!v) this.layMulti.clear();
    this.emit();
  }

  groupSelectedLayers(): void {
    if (this.layMulti.size < 2) {
      this.toast('Select at least 2 layers first');
      return;
    }
    this.commitFloat();
    this.saveStructUndo();
    const gid = 'g' + Date.now().toString(36);
    const idxs = [...this.layMulti].sort((a, b) => a - b);
    const f = this.curF();
    const gname = `${f.meta[idxs[0]].name} group`;
    this.frames.forEach((fr) => {
      idxs.forEach((i) => {
        if (fr.meta[i]) {
          fr.meta[i].groupId = gid;
          fr.meta[i].groupName = gname;
        }
      });
    });
    this.layMulti.clear();
    this.layMultiMode = false;
    this.dirty();
    this.emit();
    this.toast('Layers grouped');
  }

  ungroupSelectedLayers(): void {
    const f = this.curF();
    const gid = f.meta[this.li]?.groupId;
    if (!gid && !this.layMulti.size) return;
    this.saveStructUndo();
    this.frames.forEach((fr) => {
      fr.meta.forEach((m, idx) => {
        if ((gid && m.groupId === gid) || this.layMulti.has(idx)) {
          delete m.groupId;
          delete m.groupName;
        }
      });
    });
    this.layMulti.clear();
    this.dirty();
    this.emit();
    this.toast('Layers ungrouped');
  }

  addLayer(allFrames = false): void {
    this.commitFloat();
    this.saveStructUndo();
    const name = `Layer ${this.curF().layers.length + 1}`;
    const list = allFrames ? this.frames : [this.curF()];
    list.forEach((f) => {
      f.layers.push(makeCanvas(this.W, this.H));
      f.meta.push({ name, visible: true, opacity: 1 });
    });
    this.li = this.curF().layers.length - 1;
    this.render();
    this.dirty();
    this.emit();
    this.toast(allFrames ? `${name} added to all frames` : `${name} added`);
  }

  deleteLayer(): void {
    const f = this.curF();
    if (f.layers.length <= 1) {
      this.toast('Cannot delete last layer');
      return;
    }
    this.commitFloat();
    this.saveStructUndo();
    const [removedLayer] = f.layers.splice(this.li, 1);
    disposeLayer(removedLayer);
    f.meta.splice(this.li, 1);
    if (this.soloLi === this.li) this.soloLi = null;
    else if (this.soloLi != null && this.soloLi > this.li) this.soloLi -= 1;
    if (this.li >= f.layers.length) this.li = f.layers.length - 1;
    this.render();
    this.dirty();
    this.emit();
  }

  duplicateLayer(i?: number): void {
    const f = this.curF();
    const idx = i == null ? this.li : i;
    if (!f.layers[idx] || !f.meta[idx]) return;
    this.commitFloat();
    this.saveStructUndo();
    const copyLayer = cloneLayer(f.layers[idx], this.W, this.H);
    const copyMeta = Object.assign({}, f.meta[idx], { name: `${f.meta[idx].name} copy`, visible: true });
    f.layers.splice(idx + 1, 0, copyLayer);
    f.meta.splice(idx + 1, 0, copyMeta);
    this.li = idx + 1;
    this.soloLi = null;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Duplicated "${f.meta[idx].name}"`);
  }

  private canvasHasInk(cv: HTMLCanvasElement): boolean {
    const g = cv.getContext('2d');
    if (!g) return false;
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    for (let i = 3; i < d.length; i += 4) {
      if (d[i] > 0) return true;
    }
    return false;
  }

  mergeLayerDown(i?: number): void {
    const f = this.curF();
    const idx = i == null ? this.li : i;
    if (idx <= 0 || !f.layers[idx] || !f.layers[idx - 1]) {
      this.toast('No layer below to merge into');
      return;
    }
    this.commitFloat();
    this.saveStructUndo();
    const upper = f.layers[idx];
    const upperMeta = f.meta[idx];
    const lower = f.layers[idx - 1];
    const upperBlend = upperMeta.blendMode && upperMeta.blendMode !== 'source-over';
    const upperAlpha = (upperMeta.opacity == null ? 1 : upperMeta.opacity) < 0.999;
    const upperHasInk = this.canvasHasInk(upper);

    if (upperHasInk || upperBlend || upperAlpha) {
      const lg = lower.getContext('2d')!;
      if (lower._objs && lower._objs.length) {
        lower._objs.forEach((o) => paintNode(lg, o, 1));
        lower._objs = [];
      }
      const tmp = makeCanvas(this.W, this.H);
      const tg = tmp.getContext('2d')!;
      tg.drawImage(upper, 0, 0);
      if (upper._objs && upper._objs.length) {
        upper._objs.forEach((o) => paintNode(tg, o, 1));
      }
      lg.save();
      lg.globalCompositeOperation = upperMeta.blendMode || 'source-over';
      lg.globalAlpha = upperMeta.opacity == null ? 1 : upperMeta.opacity;
      lg.drawImage(tmp, 0, 0);
      lg.restore();
      disposeCanvas(tmp);
      lower._d = 1;
    } else if (upper._objs && upper._objs.length) {
      const dest = objsOf(lower);
      upper._objs.forEach((o) => dest.push(cloneNode(o)));
      lower._d = 1;
    }

    const [removedUpper] = f.layers.splice(idx, 1);
    disposeLayer(removedUpper);
    f.meta.splice(idx, 1);
    this.soloLi = null;
    this.li = idx - 1;
    this.render();
    this.dirty();
    this.emit();
    this.toast('Layer merged down');
  }

  toggleLayerSolo(i: number): void {
    const f = this.curF();
    if (!f.meta[i]) return;
    this.soloLi = this.soloLi === i ? null : i;
    if (this.soloLi != null) this.li = i;
    this.render();
    this.emit();
    this.toast(this.soloLi != null ? `Solo: ${f.meta[i].name}` : 'Solo OFF');
  }

  toggleLayerVisible(i: number): void {
    const f = this.curF();
    if (!f.meta[i]) return;
    f.meta[i].visible = !f.meta[i].visible;
    this.render();
    this.dirty();
    this.emit();
  }

  toggleLayerLock(i: number): void {
    const cur = this.curF().meta[i];
    if (!cur) return;
    const locked = !cur.locked;
    this.frames.forEach((f) => {
      if (f.meta[i]) f.meta[i].locked = locked;
    });
    this.dirty();
    this.emit();
  }

  renameLayer(i: number, name: string): void {
    const clean = name.trim();
    if (!clean) return;
    this.frames.forEach((f) => {
      if (f.meta[i]) f.meta[i].name = clean;
    });
    this.dirty();
    this.emit();
  }

  setLayerOpacity(pct: number): void {
    const m = this.curF().meta[this.li];
    if (!m) return;
    m.opacity = clamp(pct, 0, 100) / 100;
    this.render();
    this.dirty();
    this.emit();
  }

  applyLayerOpacityToAllFrames(): void {
    const cur = this.curF().meta[this.li];
    if (!cur) return;
    const op = cur.opacity == null ? 1 : cur.opacity;
    this.saveStructUndo();
    this.frames.forEach((f) => {
      if (f.meta[this.li]) f.meta[this.li].opacity = op;
    });
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Layer opacity (${Math.round(op * 100)}%) synced to all frames`);
  }

  setLayerDepth(pct: number): void {
    const d = clamp(pct, 0, 200) / 100;
    this.frames.forEach((f) => {
      if (f.meta[this.li]) f.meta[this.li].depth = d;
    });
    this.render();
    this.dirty();
    this.emit();
  }

  setLayerBlendMode(mode: LayerBlendMode): void {
    this.frames.forEach((f) => {
      if (f.meta[this.li]) f.meta[this.li].blendMode = mode;
    });
    this.render();
    this.dirty();
    this.emit();
  }

  moveLayer(i: number, dir: -1 | 1): void {
    const f = this.curF();
    const j = i + dir;
    if (j < 0 || j >= f.layers.length) return;
    this.commitFloat();
    this.saveStructUndo();
    [f.layers[i], f.layers[j]] = [f.layers[j], f.layers[i]];
    [f.meta[i], f.meta[j]] = [f.meta[j], f.meta[i]];
    if (this.soloLi === i) this.soloLi = j;
    else if (this.soloLi === j) this.soloLi = i;
    this.li = j;
    this.render();
    this.dirty();
    this.emit();
  }

  // ---------- Frames & Timeline ----------
  selectFrame(i: number): void {
    if (this.playing) this.stop();
    if (this.bsplineNodes.length > 0) {
      if (this.bsplineNodes.length >= 2) this.finishBSplineStroke(this.bsplineClosed);
      else this.cancelBSplineStroke();
    }
    this.commitFloat();
    this.fi = clamp(i, 0, this.frames.length - 1);
    if (this.li >= this.curF().layers.length) this.li = this.curF().layers.length - 1;
    this.render();
    this.scrubAudioAtFrame(this.fi);
    this.emit();
  }

  stepFrame(delta: number): void {
    this.selectFrame(this.fi + delta);
  }

  jumpToFirstFrame(): void {
    this.selectFrame(0);
  }

  jumpToLastFrame(): void {
    this.selectFrame(this.frames.length - 1);
  }

  setFrameSelectMode(v: boolean): void {
    this.frameSelMode = v;
    if (!v) this.frameSel.clear();
    this.emit();
  }

  toggleFrameSelected(i: number, force?: boolean): void {
    const add = force != null ? force : !this.frameSel.has(i);
    if (add) this.frameSel.add(i);
    else this.frameSel.delete(i);
    this.emit();
  }

  selectAllFrames(): void {
    if (this.frameSel.size === this.frames.length) this.frameSel.clear();
    else this.frames.forEach((_, idx) => this.frameSel.add(idx));
    this.emit();
  }

  clearFrameSelection(): void {
    this.frameSel.clear();
    this.frameSelMode = false;
    this.emit();
  }

  addBlankFrame(at?: number): void {
    this.commitFloat();
    this.saveStructUndo();
    const idx = at == null ? this.fi + 1 : at;
    const ref = this.curF();
    this.frames.splice(idx, 0, {
      layers: ref.meta.map(() => makeCanvas(this.W, this.H)),
      meta: cloneMetaList(ref.meta),
      hold: 1,
      fx: null,
    });
    this.fi = idx;
    this.render();
    this.dirty();
    this.emit();
  }

  dupFrame(at?: number): void {
    this.commitFloat();
    this.saveStructUndo();
    const src = at == null ? this.fi : at;
    this.frames.splice(src + 1, 0, cloneFrame(this.frames[src], this.W, this.H));
    this.fi = src + 1;
    this.render();
    this.dirty();
    this.emit();
  }

  copyFrame(at?: number): void {
    this.commitFloat();
    const src = clamp(at == null ? this.fi : at, 0, this.frames.length - 1);
    if (this.frameClip) disposeFrame(this.frameClip);
    this.frameClip = cloneFrame(this.frames[src], this.W, this.H);
    this.emit();
    this.toast(`Copied Frame ${src + 1}`);
  }

  pasteFrame(after?: number): void {
    if (!this.frameClip) {
      this.toast('Copy a frame first');
      return;
    }
    this.commitFloat();
    this.saveStructUndo();
    const idx = clamp(after == null ? this.fi : after, 0, this.frames.length - 1);
    this.frames.splice(idx + 1, 0, cloneFrame(this.frameClip, this.W, this.H));
    this.fi = idx + 1;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Pasted frame at F${this.fi + 1}`);
  }

  private invalidateWaveCache(bumpVersion = true): void {
    this.frameWaveCache = null;
    if (bumpVersion) this.audioAnalysisVersion++;
  }

  private clampLoopRange(): void {
    if (!this.playbackRange) return;
    const maxI = Math.max(0, this.frames.length - 1);
    const startFrame = clamp(this.playbackRange.startFrame, 0, maxI);
    const endFrame = clamp(this.playbackRange.endFrame, 0, maxI);
    this.playbackRange =
      startFrame <= endFrame ? { startFrame, endFrame } : { startFrame: endFrame, endFrame: startFrame };
  }

  deleteFrame(at?: number): void {
    if (this.frames.length <= 1) {
      this.toast('Need at least 1 frame');
      return;
    }
    this.commitFloat();
    this.saveStructUndo();
    const idx = at == null ? this.fi : at;
    const [removed] = this.frames.splice(idx, 1);
    disposeFrame(removed);
    if (this.fi >= this.frames.length) this.fi = this.frames.length - 1;
    if (this.li >= this.curF().layers.length) this.li = this.curF().layers.length - 1;
    this.thumbFrameIdx = clamp(this.thumbFrameIdx, 0, this.frames.length - 1);
    this.pruneUnusedFrameGroups();
    this.clampLoopRange();
    this.render();
    this.dirty();
    this.emit();
  }

  deleteSelectedFrames(): void {
    if (!this.frameSel.size) return;
    if (this.frameSel.size >= this.frames.length) {
      this.toast('Keep at least 1 frame');
      return;
    }
    this.commitFloat();
    this.saveStructUndo();
    this.frames = this.frames.filter((f, i) => {
      if (this.frameSel.has(i)) {
        disposeFrame(f);
        return false;
      }
      return true;
    });
    this.frameSel.clear();
    this.frameSelMode = false;
    this.fi = clamp(this.fi, 0, this.frames.length - 1);
    this.li = clamp(this.li, 0, this.curF().layers.length - 1);
    this.thumbFrameIdx = clamp(this.thumbFrameIdx, 0, this.frames.length - 1);
    this.pruneUnusedFrameGroups();
    this.clampLoopRange();
    this.render();
    this.dirty();
    this.emit();
    this.toast('Selected frames deleted');
  }

  setSelectedFramesHold(hold: number): void {
    if (!this.frameSel.size) return;
    const h = clamp(hold, 1, 24);
    this.saveStructUndo();
    this.frameSel.forEach((i) => {
      if (this.frames[i]) this.frames[i].hold = h;
    });
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
    this.toast(`Hold ×${h} set on ${this.frameSel.size} frames`);
  }

  duplicateSelectedFrames(): void {
    const idxs = Array.from(this.frameSel)
      .filter((i) => i >= 0 && i < this.frames.length)
      .sort((a, b) => a - b);
    if (!idxs.length) return;
    this.commitFloat();
    this.saveStructUndo();
    const copies = idxs.map((i) => cloneFrame(this.frames[i], this.W, this.H));
    const insertAt = idxs[idxs.length - 1] + 1;
    this.frames.splice(insertAt, 0, ...copies);
    this.frameSel.clear();
    copies.forEach((_, k) => this.frameSel.add(insertAt + k));
    this.fi = insertAt;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Duplicated ${copies.length} frame${copies.length === 1 ? '' : 's'}`);
  }

  reverseSelectedFrames(): void {
    const idxs = Array.from(this.frameSel)
      .filter((i) => i >= 0 && i < this.frames.length)
      .sort((a, b) => a - b);
    if (idxs.length < 2) {
      this.toast('Select at least 2 frames to reverse order');
      return;
    }
    this.commitFloat();
    this.saveStructUndo();
    const reversed = [...idxs].reverse().map((i) => cloneFrame(this.frames[i], this.W, this.H));
    idxs.forEach((slot, k) => {
      this.frames[slot] = reversed[k];
    });
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Reversed ${idxs.length} selected frames`);
  }

  clearFrameArt(at?: number): void {
    const idx = at == null ? this.fi : at;
    const f = this.frames[idx];
    if (!f) return;
    this.commitFloat();
    this.saveStructUndo();
    const oldLayers = f.layers;
    f.layers = f.meta.map(() => makeCanvas(this.W, this.H));
    oldLayers.forEach((L) => disposeLayer(L));
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Cleared Frame ${idx + 1}`);
  }

  moveFrame(dir: -1 | 1): void {
    const j = this.fi + dir;
    if (j < 0 || j >= this.frames.length) return;
    this.commitFloat();
    this.saveStructUndo();
    [this.frames[this.fi], this.frames[j]] = [this.frames[j], this.frames[this.fi]];
    this.fi = j;
    this.invalidateWaveCache();
    this.render();
    this.dirty();
    this.emit();
  }

  moveFrameTo(fromIdx: number, toIdx: number): void {
    const len = this.frames.length;
    if (fromIdx < 0 || fromIdx >= len || toIdx < 0 || toIdx >= len || fromIdx === toIdx) return;
    this.commitFloat();
    this.saveStructUndo();
    const curFrameObj = this.frames[this.fi] || null;
    const thumbObj = this.frames[this.thumbFrameIdx] || null;
    const [moved] = this.frames.splice(fromIdx, 1);
    this.frames.splice(toIdx, 0, moved);
    if (curFrameObj) {
      const newCur = this.frames.indexOf(curFrameObj);
      this.fi = newCur >= 0 ? newCur : toIdx;
    } else {
      this.fi = toIdx;
    }
    if (thumbObj) {
      const newThumb = this.frames.indexOf(thumbObj);
      if (newThumb >= 0) this.thumbFrameIdx = newThumb;
    }
    this.invalidateWaveCache();
    this.render();
    this.dirty();
    this.emit();
  }

  setFrameHold(hold: number): void {
    const f = this.curF();
    if (!f) return;
    f.hold = clamp(hold, 1, 24);
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
  }

  setFrameHoldAt(idx: number, hold: number): void {
    const f = this.frames[idx];
    if (!f) return;
    f.hold = clamp(Math.round(hold), 1, 240);
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
  }

  setThumbnailFrame(idx: number): void {
    const safeIdx = clamp(idx, 0, Math.max(0, this.frames.length - 1));
    this.thumbFrameIdx = safeIdx;
    this.emit();
    void this.saveNow();
    this.toast(`Frame ${safeIdx + 1} set as project thumbnail`);
  }

  setAddFrameDragMode(on: boolean): void {
    if (!on && this.dragAddSession) {
      this.cancelAddFrameDrag();
    }
    this.addFrameDragMode = on;
    this.emit();
  }

  getFrameGroup(id: string | null | undefined): FrameGroup | null {
    if (!id) return null;
    return this.frameGroups.find((g) => g.id === id) || null;
  }

  getGroupBounds(groupId: string): { start: number; end: number; count: number; totalTicks: number } | null {
    let start = -1;
    let end = -1;
    let count = 0;
    let totalTicks = 0;
    for (let i = 0; i < this.frames.length; i++) {
      if (this.frames[i].groupId === groupId) {
        if (start < 0) start = i;
        end = i;
        count++;
        totalTicks += this.frames[i].hold || 1;
      }
    }
    if (start < 0) return null;
    return { start, end, count, totalTicks };
  }

  private pruneUnusedFrameGroups(): void {
    const used = new Set<string>();
    this.frames.forEach((f) => {
      if (f.groupId) used.add(f.groupId);
    });
    this.frameGroups = this.frameGroups.filter((g) => used.has(g.id));
  }

  beginAddFrameDrag(baseIdx: number): void {
    this.commitFloat();
    this.saveStructUndo();
    const safeBase = clamp(baseIdx, 0, Math.max(0, this.frames.length - 1));
    this.fi = safeBase;
    this.dragAddSession = {
      baseIdx: safeBase,
      insertStart: safeBase + 1,
      addedCount: 0,
    };
    this.emit();
  }

  updateAddFrameDragCount(targetCount: number): number {
    if (!this.dragAddSession) return 0;
    const next = clamp(Math.round(targetCount), 0, 48);
    const cur = this.dragAddSession.addedCount;
    const { baseIdx, insertStart } = this.dragAddSession;
    const srcFrame = this.frames[baseIdx];
    if (!srcFrame) return cur;

    if (next > cur) {
      const toAdd = next - cur;
      const clones: FrameData[] = [];
      for (let k = 0; k < toAdd; k++) {
        const cloned = cloneFrame(srcFrame, this.W, this.H);
        cloned.groupId = null;
        clones.push(cloned);
      }
      this.frames.splice(insertStart + cur, 0, ...clones);
    } else if (next < cur) {
      const toDel = cur - next;
      const removed = this.frames.splice(insertStart + next, toDel);
      removed.forEach((rf) => disposeFrame(rf));
    }

    this.dragAddSession.addedCount = next;
    this.fi = next > 0 ? insertStart + next - 1 : baseIdx;
    this.clampLoopRange();
    this.invalidateWaveCache();
    this.render();
    this.emit();
    return next;
  }

  commitAddFrameDrag(): FrameGroup | null {
    const sess = this.dragAddSession;
    this.dragAddSession = null;
    this.addFrameDragMode = false;
    if (!sess || sess.addedCount <= 0) {
      if (sess && sess.addedCount === 0) {
        const top = this.undoStack[this.undoStack.length - 1];
        if (top && top.kind === 'struct') this.undoStack.pop();
      }
      this.emit();
      return null;
    }

    const gid = 'fg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const grp: FrameGroup = {
      id: gid,
      name: `Loop ${this.frameGroups.length + 1}`,
      collapsed: false,
      hidden: false,
      opacity: 1,
      repeat: 1,
    };
    this.frameGroups.push(grp);

    const endIdx = Math.min(this.frames.length - 1, sess.insertStart + sess.addedCount - 1);
    for (let i = sess.baseIdx; i <= endIdx; i++) {
      if (this.frames[i]) this.frames[i].groupId = gid;
    }
    this.pruneUnusedFrameGroups();
    this.dirty();
    this.emit();
    this.toast(`${grp.name} · ${endIdx - sess.baseIdx + 1} frames grouped`);
    return grp;
  }

  cancelAddFrameDrag(): void {
    const sess = this.dragAddSession;
    this.dragAddSession = null;
    this.addFrameDragMode = false;
    if (sess && sess.addedCount > 0) {
      const removed = this.frames.splice(sess.insertStart, sess.addedCount);
      removed.forEach((rf) => disposeFrame(rf));
      const top = this.undoStack[this.undoStack.length - 1];
      if (top && top.kind === 'struct') this.undoStack.pop();
      this.fi = clamp(sess.baseIdx, 0, Math.max(0, this.frames.length - 1));
      this.clampLoopRange();
      this.invalidateWaveCache();
      this.render();
    }
    this.emit();
  }

  renameFrameGroup(groupId: string, name: string): void {
    const g = this.getFrameGroup(groupId);
    if (!g) return;
    g.name = name.trim() || g.name;
    this.dirty();
    this.emit();
  }

  setFrameGroupOpen(groupId: string, open: boolean): void {
    const g = this.getFrameGroup(groupId);
    if (!g) return;
    g.collapsed = !open;
    if (open) {
      const b = this.getGroupBounds(groupId);
      if (b) {
        this.fi = b.start;
        this.render();
      }
    }
    this.dirty();
    this.emit();
  }

  toggleFrameGroupHidden(groupId: string): void {
    const g = this.getFrameGroup(groupId);
    if (!g) return;
    g.hidden = !g.hidden;
    this.render();
    this.dirty();
    this.emit();
  }

  setFrameGroupOpacity(groupId: string, opacity: number): void {
    const g = this.getFrameGroup(groupId);
    if (!g) return;
    g.opacity = clamp(opacity, 0, 1);
    this.render();
    this.dirty();
    this.emit();
  }

  setFrameGroupRepeat(groupId: string, repeat: number): void {
    const g = this.getFrameGroup(groupId);
    if (!g) return;
    g.repeat = clamp(Math.round(repeat), 1, 20);
    this.dirty();
    this.emit();
  }

  setFrameGroupDurationTicks(groupId: string, targetTotalTicks: number): void {
    const indices: number[] = [];
    for (let i = 0; i < this.frames.length; i++) {
      if (this.frames[i].groupId === groupId) indices.push(i);
    }
    if (!indices.length) return;
    const target = clamp(Math.round(targetTotalTicks), indices.length, indices.length * 120);
    const base = Math.floor(target / indices.length);
    const rem = target % indices.length;
    indices.forEach((fi, k) => {
      this.frames[fi].hold = base + (k < rem ? 1 : 0);
    });
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
  }

  resetFrameGroupDuration(groupId: string): void {
    for (let i = 0; i < this.frames.length; i++) {
      if (this.frames[i].groupId === groupId) {
        this.frames[i].hold = 1;
      }
    }
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
    this.toast('Group duration reset to 1 frame each');
  }

  groupSelectedFrames(): FrameGroup | null {
    const indices = [...this.frameSel].filter((i) => i >= 0 && i < this.frames.length).sort((a, b) => a - b);
    if (indices.length < 2) {
      this.toast('Select at least 2 frames to group');
      return null;
    }
    this.saveStructUndo();
    const gid = 'fg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const grp: FrameGroup = {
      id: gid,
      name: `Loop ${this.frameGroups.length + 1}`,
      collapsed: false,
      hidden: false,
      opacity: 1,
      repeat: 1,
    };
    this.frameGroups.push(grp);
    indices.forEach((i) => {
      if (this.frames[i]) this.frames[i].groupId = gid;
    });
    this.pruneUnusedFrameGroups();
    this.dirty();
    this.emit();
    this.toast(`Grouped ${indices.length} frames into "${grp.name}"`);
    return grp;
  }

  ungroupSelectedFrames(): void {
    const gids = new Set<string>();
    this.frameSel.forEach((i) => {
      const gid = this.frames[i]?.groupId;
      if (gid) gids.add(gid);
    });
    if (!gids.size) return;
    this.saveStructUndo();
    for (let i = 0; i < this.frames.length; i++) {
      if (this.frames[i].groupId && gids.has(this.frames[i].groupId!)) {
        this.frames[i].groupId = null;
      }
    }
    this.frameGroups = this.frameGroups.filter((g) => !gids.has(g.id));
    this.dirty();
    this.emit();
    this.toast('Ungrouped selected frames');
  }

  ungroupFrameGroup(groupId: string): void {
    this.saveStructUndo();
    for (let i = 0; i < this.frames.length; i++) {
      if (this.frames[i].groupId === groupId) this.frames[i].groupId = null;
    }
    this.frameGroups = this.frameGroups.filter((g) => g.id !== groupId);
    this.dirty();
    this.emit();
    this.toast('Frames ungrouped');
  }

  setFps(fps: number): void {
    this.fps = clamp(fps, 1, 60);
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
  }

  setLoop(v: boolean): void {
    this.loop = v;
    this.dirty();
    this.emit();
  }

  setPlaybackRange(range: PlaybackRange | null): void {
    if (!range) {
      this.playbackRange = null;
      this.emit();
      return;
    }
    const maxI = Math.max(0, this.frames.length - 1);
    const a = clamp(Math.round(range.startFrame), 0, maxI);
    const b = clamp(Math.round(range.endFrame), 0, maxI);
    this.playbackRange = a <= b ? { startFrame: a, endFrame: b } : { startFrame: b, endFrame: a };
    this.emit();
  }

  ensurePlaybackRange(): void {
    if (this.playbackRange) {
      this.setPlaybackRange(null);
      return;
    }
    const maxI = Math.max(0, this.frames.length - 1);
    if (maxI === 0) {
      this.setPlaybackRange({ startFrame: 0, endFrame: 0 });
      return;
    }
    const startFrame = clamp(this.fi, 0, maxI);
    const endFrame = clamp(Math.max(startFrame + 1, Math.min(maxI, startFrame + 4)), startFrame, maxI);
    this.setPlaybackRange({ startFrame, endFrame });
  }

  setLoopRange(inIdx: number | null, outIdx: number | null): void {
    if (inIdx == null && outIdx == null) {
      this.setPlaybackRange(null);
      return;
    }
    const maxI = Math.max(0, this.frames.length - 1);
    const curStart = this.playbackRange ? this.playbackRange.startFrame : 0;
    const curEnd = this.playbackRange ? this.playbackRange.endFrame : maxI;
    const a = inIdx == null ? curStart : clamp(inIdx, 0, maxI);
    const b = outIdx == null ? curEnd : clamp(outIdx, 0, maxI);
    this.setPlaybackRange({ startFrame: a, endFrame: b });
  }

  private getEffectivePlaybackBounds(): { minF: number; maxF: number } {
    const lastIdx = Math.max(0, this.frames.length - 1);
    if (!this.playbackRange) return { minF: 0, maxF: lastIdx };
    const minF = clamp(this.playbackRange.startFrame, 0, lastIdx);
    const maxF = clamp(this.playbackRange.endFrame, minF, lastIdx);
    return { minF, maxF };
  }

  // ---------- Playback ----------
  togglePlay(): void {
    if (this.playing) this.stop();
    else this.play();
  }

  play(): void {
    if (this.bsplineNodes.length > 0) {
      if (this.bsplineNodes.length >= 2) this.finishBSplineStroke(this.bsplineClosed);
      else this.cancelBSplineStroke();
    }
    if (this.curveAnchors.length > 0) {
      if (this.curveAnchors.length >= 2) this.finishCurveStroke();
      else this.cancelCurveStroke();
    }
    this.commitFloat();
    if (this.playing) return;
    const { minF, maxF } = this.getEffectivePlaybackBounds();
    if (this.fi < minF || this.fi > maxF) this.fi = minF;
    this.groupRepeatTracker = null;
    this.playing = true;
    this.pausedSession = false;
    this.tickHold = 0;
    this.tickIndex = 0;
    this.playStartTime = performance.now();
    this.startAllAudioAt(this.fi);
    this.emit();
    const step = (now: number) => {
      if (!this.playing) return;
      const msPerTick = 1000 / Math.max(0.25, this.fps * this.playbackSpeed);
      const elapsedTicks = Math.floor((now - this.playStartTime) / msPerTick);
      if (elapsedTicks > this.tickHold) {
        this.tickHold = elapsedTicks;
        const f = this.curF();
        const hold = f ? f.hold || 1 : 1;
        this.tickIndex++;
        if (this.tickIndex >= hold) {
          this.tickIndex = 0;
          const bounds = this.getEffectivePlaybackBounds();
          const curGid = f?.groupId || null;
          const nextIdx = this.fi + 1;
          const leavingGroup =
            !!curGid &&
            (nextIdx > bounds.maxF || this.frames[nextIdx]?.groupId !== curGid);

          let handledRepeat = false;
          if (leavingGroup && curGid) {
            const grp = this.getFrameGroup(curGid);
            if (grp && grp.repeat > 1) {
              if (!this.groupRepeatTracker || this.groupRepeatTracker.groupId !== curGid) {
                this.groupRepeatTracker = { groupId: curGid, remaining: grp.repeat - 1 };
              }
              if (this.groupRepeatTracker.remaining > 0) {
                this.groupRepeatTracker.remaining--;
                let gStart = this.fi;
                while (gStart > bounds.minF && this.frames[gStart - 1]?.groupId === curGid) {
                  gStart--;
                }
                this.fi = gStart;
                handledRepeat = true;
              } else {
                this.groupRepeatTracker = null;
              }
            }
          }

          if (!handledRepeat) {
            if (this.fi < bounds.minF) {
              this.fi = bounds.minF;
              this.groupRepeatTracker = null;
              this.startAllAudioAt(bounds.minF);
            } else if (this.fi + 1 <= bounds.maxF) {
              this.fi++;
            } else if (this.loop) {
              this.fi = bounds.minF;
              this.groupRepeatTracker = null;
              this.startAllAudioAt(bounds.minF);
            } else {
              this.stop();
              return;
            }
          }
          this.render();
          this.emit();
        }
      }
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  stop(): void {
    if (this.rafId != null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.playing = false;
    this.groupRepeatTracker = null;
    this.stopAllAudio();
    this.render();
    this.emit();
  }

  togglePauseSession(): void {
    if (!this.playing && !this.pausedSession) {
      this.toast('Press Play first to pause');
      return;
    }
    if (!this.pausedSession) {
      this.pauseFrame = this.fi;
      this.pausedSession = true;
      this.stop();
      this.emit();
    } else {
      this.fi = clamp(this.pauseFrame, 0, this.frames.length - 1);
      this.pausedSession = false;
      this.play();
    }
  }

  // ---------- Frame FX, Camera & Loop Tween ----------
  setFxPreviewActive(on: boolean): void {
    if (this.fxPreviewActive === on) return;
    this.fxPreviewActive = on;
    this.render();
  }

  renderFxPreview(cv: HTMLCanvasElement, frameIdx: number, applyFx: boolean): void {
    const fr = this.frames[frameIdx];
    const g = cv.getContext('2d');
    if (!fr || !g) return;
    g.clearRect(0, 0, cv.width, cv.height);
    const paperHex = this.paperExportHex(false);
    if (paperHex) {
      g.fillStyle = paperHex;
      g.fillRect(0, 0, cv.width, cv.height);
    }
    const tmp = makeCanvas(this.W, this.H);
    const prevFlag = this.fxPreviewActive;
    this.fxPreviewActive = applyFx;
    try {
      this.drawFrame(fr, frameIdx, tmp, !applyFx, null);
      const sc = Math.min(cv.width / this.W, cv.height / this.H);
      const dw = this.W * sc;
      const dh = this.H * sc;
      g.drawImage(tmp, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
    } finally {
      this.fxPreviewActive = prevFlag;
      disposeCanvas(tmp);
    }
  }

  setFrameFx(patch: Partial<FrameFx>): void {
    const f = this.curF();
    if (!f) return;
    const base = Object.assign({}, FX_DEF, f.fx || {});
    Object.assign(base, patch);
    f.fx = fxActive(base) ? cleanFx(base) : null;
    this.render();
    this.dirty();
    this.emit();
  }

  resetFrameFx(): void {
    const f = this.curF();
    if (!f) return;
    f.fx = null;
    this.render();
    this.dirty();
    this.emit();
  }

  applyFxToAllFrames(): void {
    const f = this.curF();
    if (!f) return;
    this.saveStructUndo();
    const src = cloneFx(f.fx);
    this.frames.forEach((fr) => {
      fr.fx = cloneFx(src);
    });
    this.dirty();
    this.emit();
    this.toast('Effects applied to all frames');
  }

  setCamKey(cam: CameraKey | null): void {
    const f = this.curF();
    if (!f) return;
    f.cam = cam ? Object.assign({}, cam) : null;
    this.drawUI();
    this.dirty();
    this.emit();
  }

  setPickingMode(mode: null | 'pivot' | 'cam' | 'loop' | 'lip' | 'text' | 'bubble'): void {
    this.pickingMode = this.pickingMode === mode ? null : mode;
    this.drawUI();
    this.emit();
  }

  applyLoopTween(p: {
    x: number;
    y: number;
    w: number;
    h: number;
    n: number;
    dx: number;
    dy: number;
    rotDeg: number;
    scalePct: number;
    opFrom: number;
    opTo: number;
    ease: EasingId;
  }): void {
    const nFrames = clamp(Math.round(p.n || 1), 1, 240);
    const rx = clamp(Math.round(p.x), 0, this.W - 1);
    const ry = clamp(Math.round(p.y), 0, this.H - 1);
    const rw = clamp(Math.round(p.w), 1, this.W - rx);
    const rh = clamp(Math.round(p.h), 1, this.H - ry);

    const L = this.curL();
    const insideObjs: SceneNode[] = [];
    const outsideObjs: SceneNode[] = [];
    for (const o of objsOf(L)) {
      const b = nodeBounds(o);
      if (b.x1 >= rx && b.x0 <= rx + rw && b.y1 >= ry && b.y0 <= ry + rh) insideObjs.push(o);
      else outsideObjs.push(o);
    }
    const composite = makeCanvas(this.W, this.H);
    const cg = composite.getContext('2d')!;
    cg.drawImage(L, 0, 0);
    insideObjs.forEach((o) => paintNode(cg, o, 1));
    const tmp = makeCanvas(rw, rh);
    tmp.getContext('2d')!.drawImage(composite, rx, ry, rw, rh, 0, 0, rw, rh);
    const t = trimBitmap(tmp);
    disposeCanvas(tmp);
    if (!t) {
      disposeCanvas(composite);
      this.toast('That region is empty');
      return;
    }
    const cx0 = rx + t.x0 + t.c.width / 2;
    const cy0 = ry + t.y0 + t.c.height / 2;
    this.saveStructUndo();
    const base = makeCanvas(this.W, this.H);
    base.getContext('2d')!.drawImage(composite, 0, 0);
    base.getContext('2d')!.clearRect(rx, ry, rw, rh);
    disposeCanvas(composite);
    const ez = EASE_MAP[p.ease] || EASE_MAP.inout;
    const fromFi = this.fi;
    while (this.frames.length <= fromFi + nFrames) {
      const f = this.curF();
      this.frames.push({
        layers: f.layers.map((_l, k) => (k === this.li ? makeCanvas(this.W, this.H) : cloneLayer(f.layers[k], this.W, this.H))),
        meta: cloneMetaList(f.meta),
        hold: 1,
        fx: null,
      });
    }
    for (let k = 0; k <= nFrames; k++) {
      const u = ez(k / nFrames);
      const dst = this.frames[fromFi + k].layers[this.li];
      dst._objs = outsideObjs.map(cloneNode);
      const g = dst.getContext('2d')!;
      g.clearRect(0, 0, this.W, this.H);
      g.drawImage(base, 0, 0);
      g.save();
      g.globalAlpha = clamp((p.opFrom + (p.opTo - p.opFrom) * u) / 100, 0, 1);
      g.translate(cx0 + p.dx * u, cy0 + p.dy * u);
      g.rotate(((p.rotDeg * Math.PI) / 180) * u);
      const sc = Math.max(0.01, 1 + (p.scalePct / 100 - 1) * u);
      g.scale(sc, sc);
      g.drawImage(t.c, -t.c.width / 2, -t.c.height / 2);
      g.restore();
      dst._d = 1;
    }
    disposeCanvas(base);
    disposeCanvas(t.c);
    this.fi = fromFi + nFrames;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Loop tween built (${nFrames + 1} frames)`);
  }

  // ---------- Audio, Multi-Audio, Mic Record & Lip Sync ----------
  private ticksAt(fi: number): number {
    let t = 0;
    for (let i = 0; i < fi && i < this.frames.length; i++) t += this.frames[i].hold || 1;
    return t;
  }

  async setAudioFile(file: File): Promise<void> {
    const b = await shrinkAudioBlob(file);
    await this.loadAudioBlob(b, file.name);
    this.dirty();
    this.emit();
    this.toast(`Audio loaded: ${file.name}`);
  }

  async loadAudioBlob(blob: Blob, name: string): Promise<void> {
    if (this.audUrl) URL.revokeObjectURL(this.audUrl);
    this.audBlob = blob;
    this.audName = name;
    this.audUrl = URL.createObjectURL(blob);
    const el = new Audio(this.audUrl);
    el.preload = 'auto';
    el.volume = this.audMuted ? 0 : this.audVol;
    this.audEl = el;
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        this.audDuration = el.duration;
        this.invalidateWaveCache();
        this.emit();
      }
    };
    const { buf, peaks, envelope, envelopeRate } = await decodeAudioAndPeaks(blob);
    this.audBuf = buf;
    this.audPeaks = peaks;
    this.audEnvelope = envelope;
    this.audEnvelopeRate = envelopeRate;
    if ((!this.audDuration || !Number.isFinite(this.audDuration)) && buf?.duration) {
      this.audDuration = buf.duration;
    }
    if (!envelope && !buf) {
      this.toast('Loaded audio, but waveform decode was unavailable for this format');
    }
    this.invalidateWaveCache();
    this.drawWave();
    this.dirty();
    this.emit();
  }

  getMainAudioSnapshot(): { blob: Blob; name: string; duration: number; buf: AudioBuffer | null } | null {
    if (!this.audBlob) return null;
    return {
      blob: this.audBlob,
      name: this.audName || 'soundtrack',
      duration: this.audDuration || this.audBuf?.duration || 0,
      buf: this.audBuf,
    };
  }

  setWaveformStyle(style: WaveformStyle): void {
    this.waveformStyle = style;
    try {
      localStorage.setItem('tw-wave-style', style);
    } catch {
      // ignore
    }
    this.emit();
  }

  getTimelineWaveformData(samplesPerFrame = 16): Float32Array {
    const holdsSig = this.frames.map((f) => f.hold || 1).join(',');
    const extrasSig = this.extraTracks
      .map((t) => `${t.id}:${t.muted ? 0 : t.vol}:${t.offset}:${t.trim}:${t.trimEnd}:${t.envelope?.length || 0}`)
      .join('|');
    const mainDur = this.audDuration || this.audBuf?.duration || 0;
    const effMainVol = this.audMuted ? 0 : this.audVol;
    const key = `${this.audioAnalysisVersion}:${this.fps}:${samplesPerFrame}:${effMainVol}:${this.audStartFrame}:${this.audTrim}:${mainDur}:${this.audEnvelope?.length || 0}:${holdsSig}:${extrasSig}`;
    if (this.frameWaveCache && this.frameWaveCache.key === key && this.frameWaveCache.samplesPerFrame === samplesPerFrame) {
      return this.frameWaveCache.data;
    }
    const data = buildFrameWaveformData({
      frames: this.frames,
      fps: this.fps,
      samplesPerFrame,
      mainEnvelope: this.audEnvelope,
      mainEnvelopeRate: this.audEnvelopeRate,
      mainDuration: mainDur,
      mainVol: effMainVol,
      mainStartFrame: this.audStartFrame,
      mainTrim: this.audTrim,
      extraTracks: this.extraTracks.map((t) => (t.muted ? { ...t, vol: 0 } : t)),
    });
    this.frameWaveCache = { key, samplesPerFrame, data };
    return data;
  }

  scrubAudioAtFrameFraction(fi: number, fracInFrame: number): void {
    if (!this.audioScrubOn || !this.audBuf) return;
    const safeFi = clamp(fi, 0, Math.max(0, this.frames.length - 1));
    const hold = this.frames[safeFi]?.hold || 1;
    const playT = (this.ticksAt(safeFi) + clamp(fracInFrame, 0, 1) * hold) / Math.max(1, this.fps);
    const startSec = (this.audStartFrame - 1) / Math.max(1, this.fps);
    const t = playT - startSec + this.audTrim;
    if (t >= 0 && t < this.audBuf.duration) this.scrubAudioAtSec(t);
  }

  jumpToTimeSec(sec: number): void {
    const targetTick = Math.max(0, Math.round(sec * Math.max(1, this.fps)));
    let acc = 0;
    for (let i = 0; i < this.frames.length; i += 1) {
      const h = this.frames[i].hold || 1;
      if (targetTick < acc + h || i === this.frames.length - 1) {
        this.selectFrame(i);
        return;
      }
      acc += h;
    }
  }

  clearAudio(): void {
    this.stopAllAudio();
    if (this.audUrl) URL.revokeObjectURL(this.audUrl);
    this.audUrl = '';
    this.audEl = null;
    this.audBlob = null;
    this.audName = '';
    this.audDuration = 0;
    this.audBuf = null;
    this.audPeaks = null;
    this.audEnvelope = null;
    this.invalidateWaveCache();
    this.drawWave();
    this.dirty();
    this.emit();
  }

  setAudioVol(pct: number): void {
    this.audVol = clamp(pct, 0, 100) / 100;
    if (this.audVol > 0 && this.audMuted) this.audMuted = false;
    if (this.audEl) this.audEl.volume = this.audMuted ? 0 : this.audVol;
    if (this.previewAudioEl && this.previewingAudioId === 'main') {
      this.previewAudioEl.volume = this.audMuted ? 0 : this.audVol;
    }
    this.invalidateWaveCache();
    this.drawWave();
    this.dirty();
    this.emit();
  }

  toggleMainAudioMute(): void {
    this.audMuted = !this.audMuted;
    if (this.audEl) this.audEl.volume = this.audMuted ? 0 : this.audVol;
    if (this.previewAudioEl && this.previewingAudioId === 'main') {
      this.previewAudioEl.volume = this.audMuted ? 0 : this.audVol;
    }
    this.invalidateWaveCache();
    this.drawWave();
    this.dirty();
    this.emit();
  }

  toggleExtraAudioMute(id: string): void {
    const tr = this.extraTracks.find((x) => x.id === id);
    if (!tr) return;
    tr.muted = !tr.muted;
    tr.el.volume = tr.muted ? 0 : tr.vol;
    if (this.previewAudioEl && this.previewingAudioId === id) {
      this.previewAudioEl.volume = tr.muted ? 0 : tr.vol;
    }
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
  }

  toggleExtraAudioSolo(id: string): void {
    const tr = this.extraTracks.find((x) => x.id === id);
    if (!tr) return;
    tr.solo = !tr.solo;
    if (tr.solo) tr.muted = false;
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
  }

  setExtraAudioFade(id: string, patch: { fadeIn?: number; fadeOut?: number }): void {
    const tr = this.extraTracks.find((x) => x.id === id);
    if (!tr) return;
    if (patch.fadeIn != null) tr.fadeIn = clamp(Number.isFinite(patch.fadeIn) ? patch.fadeIn : 0, 0, 10);
    if (patch.fadeOut != null) tr.fadeOut = clamp(Number.isFinite(patch.fadeOut) ? patch.fadeOut : 0, 0, 10);
    this.dirty();
    this.emit();
  }

  stopAudioPreview(): void {
    if (this.previewAudioEl) {
      try {
        this.previewAudioEl.pause();
        this.previewAudioEl.onended = null;
      } catch {
        // ignore
      }
      this.previewAudioEl = null;
    }
    if (this.previewingAudioId !== null) {
      this.previewingAudioId = null;
      this.emit();
    }
  }

  togglePreviewMainAudio(): void {
    if (!this.audUrl) return;
    if (this.previewingAudioId === 'main') {
      this.stopAudioPreview();
      return;
    }
    this.stopAudioPreview();
    if (this.playing) this.stop();
    const el = new Audio(this.audUrl);
    el.currentTime = Math.max(0, this.audTrim || 0);
    el.volume = this.audMuted ? 0 : this.audVol;
    el.onended = () => {
      if (this.previewingAudioId === 'main') this.stopAudioPreview();
    };
    this.previewAudioEl = el;
    this.previewingAudioId = 'main';
    this.emit();
    el.play().catch(() => {
      this.stopAudioPreview();
      this.toast('Could not play audio preview');
    });
  }

  togglePreviewExtraAudio(id: string): void {
    const tr = this.extraTracks.find((x) => x.id === id);
    if (!tr || !tr.url) return;
    if (this.previewingAudioId === id) {
      this.stopAudioPreview();
      return;
    }
    this.stopAudioPreview();
    if (this.playing) this.stop();
    const el = new Audio(tr.url);
    el.currentTime = Math.max(0, tr.trim || 0);
    el.volume = tr.muted ? 0 : tr.vol;
    el.onended = () => {
      if (this.previewingAudioId === id) this.stopAudioPreview();
    };
    this.previewAudioEl = el;
    this.previewingAudioId = id;
    this.emit();
    el.play().catch(() => {
      this.stopAudioPreview();
      this.toast('Could not preview this audio track');
    });
  }

  fitFramesToAudio(): void {
    const rawDur = this.audDuration || this.audBuf?.duration || 0;
    if (!this.audEl || rawDur <= 0) {
      this.toast('Load a main audio file first');
      return;
    }
    const safeFps = Math.max(1, this.fps);
    const activeDur = Math.max(0.25, rawDur - (this.audTrim || 0));
    const startSec = Math.max(0, (this.audStartFrame - 1) / safeFps);
    const targetTicks = Math.max(1, Math.ceil((startSec + activeDur) * safeFps));
    const curTicks = this.getEffectiveTotalTicks();
    if (curTicks >= targetTicks) {
      this.toast(`Timeline already covers the audio (${(curTicks / safeFps).toFixed(1)}s)`);
      return;
    }
    const missingTicks = targetTicks - curTicks;
    const ci = importCap(this.frames, this.W, this.H, this.totalUndoBytes());
    const maxSafeExtra = Math.max(0, Math.min(180, ci.cap));
    this.saveStructUndo();
    const framesToAdd = Math.min(missingTicks, maxSafeExtra);
    const leftoverTicks = missingTicks - framesToAdd;
    if (framesToAdd > 0) {
      const last = this.frames[this.frames.length - 1];
      for (let i = 0; i < framesToAdd; i++) {
        this.frames.push(cloneFrame(last, this.W, this.H));
      }
    }
    if (leftoverTicks > 0 && this.frames.length > 0) {
      const last = this.frames[this.frames.length - 1];
      last.hold = Math.min(300, (last.hold || 1) + leftoverTicks);
    }
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
    this.toast(`Matched timeline to ${(this.getEffectiveTotalTicks() / safeFps).toFixed(1)}s audio`);
  }

  setAudioStartFrame(frameNum: number): void {
    this.audStartFrame = Math.max(1, Math.round(frameNum));
    this.invalidateWaveCache();
    this.drawWave();
    this.dirty();
    this.emit();
  }

  setAudioTrim(sec: number): void {
    this.audTrim = Math.max(0, sec);
    this.invalidateWaveCache();
    this.drawWave();
    this.dirty();
    this.emit();
  }

  toggleAudioScrub(): void {
    this.audioScrubOn = !this.audioScrubOn;
    this.emit();
  }

  scrubAudioAtSec(sec: number): void {
    if (!this.audioScrubOn || this.audMuted || !this.audBuf || this.audVol <= 0.01) return;
    if (sec < 0 || sec >= this.audBuf.duration) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (this.scrubAudioCtx && this.scrubAudioCtx.state === 'closed') {
        this.scrubAudioCtx = null;
      }
      if (!this.scrubAudioCtx) this.scrubAudioCtx = new AC();
      const ctx = this.scrubAudioCtx;
      if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
        void ctx.resume();
      }
      const src = ctx.createBufferSource();
      src.buffer = this.audBuf;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      const grain = 0.075;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(clamp(this.audVol * 0.85, 0.05, 1), now + 0.012);
      gain.gain.linearRampToValueAtTime(0.001, now + grain);
      src.connect(gain).connect(ctx.destination);
      src.start(now, sec, grain);
    } catch {
      // ignore audio scrub failures on locked contexts
    }
  }

  scrubAudioAtFrame(fi: number): void {
    if (!this.audioScrubOn || !this.audBuf) return;
    const playT = this.ticksAt(fi) / Math.max(1, this.fps);
    const startSec = (this.audStartFrame - 1) / Math.max(1, this.fps);
    const t = playT - startSec + this.audTrim;
    if (t >= 0 && t < this.audBuf.duration) this.scrubAudioAtSec(t);
  }

  seekAudio(frac: number): void {
    if (!this.audEl || !this.audDuration) return;
    const sec = clamp(frac, 0, 1) * this.audDuration;
    this.audEl.currentTime = sec;
    this.scrubAudioAtSec(sec);
  }

  private async addExtraAudioBlob(rawBlob: Blob, name: string, shrink = true, silent = false): Promise<AudioTrackClip> {
    const blob = shrink ? await shrinkAudioBlob(rawBlob) : rawBlob;
    const url = URL.createObjectURL(blob);
    const el = new Audio(url);
    el.preload = 'auto';
    el.volume = 1;
    const clip: AudioTrackClip = {
      id: 'tr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name,
      blob,
      url,
      el,
      vol: 1,
      offset: 0,
      trim: 0,
      trimEnd: 0,
    };
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) clip.duration = el.duration;
      this.invalidateWaveCache();
      this.emit();
    };
    this.extraTracks.push(clip);
    void decodeBlobEnvelope(blob, this.audEnvelopeRate).then((res) => {
      if (res.envelope) {
        clip.envelope = res.envelope;
        clip.envelopeRate = res.envelopeRate;
        if (res.duration > 0) clip.duration = res.duration;
        this.invalidateWaveCache();
        this.emit();
      }
    });
    if (!silent) {
      this.invalidateWaveCache();
      this.dirty();
      this.emit();
      this.toast(`Track added: ${name}`);
    }
    return clip;
  }

  async addExtraAudio(file: File): Promise<void> {
    await this.addExtraAudioBlob(file, file.name, true, false);
  }

  async addExtraAudioClip(blob: Blob, name: string): Promise<void> {
    await this.addExtraAudioBlob(blob, name, false, false);
  }

  updateExtraAudio(id: string, patch: Partial<Pick<AudioTrackClip, 'vol' | 'muted' | 'offset' | 'trim' | 'trimEnd'>>): void {
    const tr = this.extraTracks.find((x) => x.id === id);
    if (!tr) return;
    if (patch.vol != null) tr.vol = clamp(patch.vol, 0, 1);
    if (patch.muted != null) tr.muted = !!patch.muted;
    tr.el.volume = tr.muted ? 0 : tr.vol;
    if (patch.offset != null) tr.offset = Math.max(-30, patch.offset);
    if (patch.trim != null) tr.trim = Math.max(0, patch.trim);
    if (patch.trimEnd != null) tr.trimEnd = Math.max(0, patch.trimEnd);
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
  }

  removeExtraAudio(id: string): void {
    const i = this.extraTracks.findIndex((x) => x.id === id);
    if (i < 0) return;
    const tr = this.extraTracks[i];
    try {
      tr.el.pause();
    } catch {
      // ignore
    }
    if (tr.url) URL.revokeObjectURL(tr.url);
    this.extraTracks.splice(i, 1);
    this.invalidateWaveCache();
    this.dirty();
    this.emit();
  }

  private startAllAudioAt(fi: number): void {
    this.stopAllAudio();
    this.stopAudioPreview();
    const safeFps = Math.max(1, this.fps);
    const playT = this.ticksAt(fi) / safeFps;
    const rangeEndAnimT = this.playbackRange
      ? (this.ticksAt(this.playbackRange.endFrame) + (this.frames[this.playbackRange.endFrame]?.hold || 1)) / safeFps
      : null;
    const remainingRangeSec = rangeEndAnimT != null ? Math.max(0.02, rangeEndAnimT - playT) : null;

    const hasAnySolo = this.extraTracks.some((tr) => tr.solo);
    if (this.audEl && !hasAnySolo && !this.audMuted && this.audVol > 0) {
      const startSec = (this.audStartFrame - 1) / safeFps;
      const t = playT - startSec + this.audTrim;
      this.audEl.playbackRate = this.playbackSpeed;
      if (t >= 0) {
        if (t < (this.audDuration || this.audBuf?.duration || 9999)) {
          this.audEl.currentTime = t;
          this.audEl.volume = this.audVol;
          this.audEl.play().catch(() => {});
        }
      } else if (remainingRangeSec == null || -t < remainingRangeSec) {
        this.audDelayTimer = setTimeout(() => {
          if (!this.playing || !this.audEl) return;
          this.audEl.currentTime = this.audTrim;
          this.audEl.volume = this.audVol;
          this.audEl.play().catch(() => {});
        }, (-t * 1000) / Math.max(0.25, this.playbackSpeed));
      }
      if (remainingRangeSec != null) {
        this.audEndTimer = setTimeout(() => {
          try {
            this.audEl?.pause();
          } catch {
            // ignore
          }
        }, (remainingRangeSec * 1000) / Math.max(0.25, this.playbackSpeed));
      }
    }
    this.extraTracks.forEach((tr) => {
      const trackActive = hasAnySolo ? !!tr.solo : !tr.muted;
      if (!trackActive || tr.vol <= 0) return;
      const t = playT - tr.offset + tr.trim;
      tr.el.playbackRate = this.playbackSpeed;
      const dur = Number.isFinite(tr.el.duration) && tr.el.duration > 0 ? tr.el.duration : null;
      const maxEnd = dur != null ? Math.max(tr.trim, dur - (tr.trimEnd || 0)) : null;
      const scheduleStop = (remainingSec: number) => {
        if (remainingSec <= 0) return;
        tr._endTimer = setTimeout(() => {
          try {
            tr.el.pause();
          } catch {
            // ignore
          }
        }, (remainingSec * 1000) / Math.max(0.25, this.playbackSpeed));
      };

      if (t >= 0) {
        if (maxEnd != null && t >= maxEnd) return;
        tr.el.currentTime = t;
        tr.el.volume = tr.vol;
        tr.el.play().catch(() => {});
        const stopAfter =
          maxEnd != null && (tr.trimEnd || 0) > 0
            ? remainingRangeSec != null
              ? Math.min(maxEnd - t, remainingRangeSec)
              : maxEnd - t
            : remainingRangeSec;
        if (stopAfter != null) scheduleStop(stopAfter);
      } else if (remainingRangeSec == null || -t < remainingRangeSec) {
        tr._delayTimer = setTimeout(() => {
          if (!this.playing) return;
          if (maxEnd != null && tr.trim >= maxEnd) return;
          tr.el.currentTime = tr.trim;
          tr.el.volume = tr.vol;
          tr.el.play().catch(() => {});
          const afterStartRange = remainingRangeSec != null ? remainingRangeSec - -t : null;
          const stopAfter =
            maxEnd != null && (tr.trimEnd || 0) > 0
              ? afterStartRange != null
                ? Math.min(maxEnd - tr.trim, afterStartRange)
                : maxEnd - tr.trim
              : afterStartRange;
          if (stopAfter != null) scheduleStop(stopAfter);
        }, -t * 1000);
      }
    });
  }

  private stopAllAudio(): void {
    if (this.audDelayTimer) {
      clearTimeout(this.audDelayTimer);
      this.audDelayTimer = null;
    }
    if (this.audEndTimer) {
      clearTimeout(this.audEndTimer);
      this.audEndTimer = null;
    }
    if (this.audEl) {
      try {
        this.audEl.pause();
      } catch {
        // ignore
      }
    }
    this.extraTracks.forEach((tr) => {
      if (tr._delayTimer) {
        clearTimeout(tr._delayTimer);
        tr._delayTimer = null;
      }
      if (tr._endTimer) {
        clearTimeout(tr._endTimer);
        tr._endTimer = null;
      }
      try {
        tr.el.pause();
      } catch {
        // ignore
      }
    });
  }

  drawWave(): void {
    if (!this.waveC) return;
    const c = this.waveC;
    const g = c.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    if (!this.audPeaks) return;
    const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const effVol = this.audMuted ? 0 : this.audVol;
    g.fillStyle = this.audMuted
      ? isDark
        ? 'rgba(148,163,184,0.3)'
        : 'rgba(100,116,139,0.3)'
      : isDark
        ? '#38bdf8'
        : '#0284c7';
    const n = this.audPeaks.length;
    const bw = c.width / n;
    for (let i = 0; i < n; i++) {
      const amp = this.audPeaks[i] * (this.audMuted ? 0.35 : Math.max(0.15, effVol));
      const h = Math.max(2, amp * c.height * 0.9);
      g.fillRect(i * bw, (c.height - h) / 2, Math.max(1, bw - 0.5), h);
    }
  }

  async toggleRecordWhilePlaying(): Promise<void> {
    if (this.recording) {
      this.stopRecording();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.toast('Microphone access unavailable');
      return;
    }
    this.recordingPending = true;
    this.emit();
    try {
      this.recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.recChunks = [];
      this.recMedia = new MediaRecorder(this.recStream);
      this.recMedia.ondataavailable = (e) => {
        if (e.data.size) this.recChunks.push(e.data);
      };
      this.recMedia.onstop = async () => {
        const mime = this.recMedia?.mimeType || 'audio/webm';
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(this.recChunks, { type: mime });
        const f = new File([blob], `mic_recording.${ext}`, { type: mime });
        await this.addExtraAudio(f);
        if (this.recStream) this.recStream.getTracks().forEach((t) => t.stop());
        this.recStream = null;
        this.recording = false;
        this.recordingPending = false;
        this.emit();
      };
      this.recordingPending = false;
      this.recording = true;
      this.recMedia.start();
      this.play();
      this.emit();
      this.toast('Recording mic while playing… click again to stop');
    } catch {
      this.recordingPending = false;
      this.recording = false;
      this.emit();
      this.toast('Microphone permission denied');
    }
  }

  stopRecording(): void {
    if (this.recTimer) {
      clearInterval(this.recTimer);
      this.recTimer = null;
    }
    if (this.recMedia && this.recMedia.state !== 'inactive') this.recMedia.stop();
    if (this.playing) this.stop();
  }

  runLipSync(size: number, sens: number, color: string): void {
    if (!this.audBuf) {
      this.toast('Load a main audio file first');
      return;
    }
    this.commitFloat();
    this.saveStructUndo();
    const vis = computeVisemes(this.audBuf, this.frames, this.fps, this.audStartFrame, this.audTrim, sens);
    let li = this.frames[0].meta.findIndex((m) => m.name.toLowerCase() === 'mouth');
    if (li < 0) {
      this.frames.forEach((f) => {
        f.layers.push(makeCanvas(this.W, this.H));
        f.meta.push({ name: 'Mouth', visible: true, opacity: 1 });
      });
      li = this.frames[0].meta.length - 1;
    }
    this.frames.forEach((f, idx) => {
      const L = f.layers[li];
      const g = L.getContext('2d')!;
      g.clearRect(0, 0, this.W, this.H);
      drawMouth(g, vis[idx] || 'A', this.lipPos.x, this.lipPos.y, size, color);
      L._d = 1;
    });
    this.li = li;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Lip sync applied across ${this.frames.length} frames`);
  }

  // ---------- Templates, Stick Rig, Character & Script ----------
  insertTemplate(t: AnimTemplate, replaceAll: boolean): void {
    this.commitFloat();
    this.saveStructUndo();
    const built = buildTemplate(t, this.W, this.H);
    if (replaceAll) {
      const oldFrames = this.frames;
      this.frames = built;
      oldFrames.forEach((f) => disposeFrame(f));
      this.fi = 0;
      this.li = Math.min(1, built[0].layers.length - 1);
      this.fps = t.fps;
    } else {
      this.frames.splice(this.fi + 1, 0, ...built);
      this.fi++;
    }
    if (t.lip) {
      const fit = stageFit(this.W, this.H);
      this.lipPos = { x: Math.round(fit.tx + 480 * fit.s), y: Math.round(fit.ty + 360 * fit.s) };
    }
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Inserted "${t.title}"`);
  }

  insertTemplateAsObject(t: AnimTemplate): void {
    this.commitFloat();
    const built = buildTemplate(Object.assign({}, t, { n: t.pv + 1 }), this.W, this.H);
    const frame = built[built.length - 1];
    if (!frame) {
      built.forEach((f) => disposeFrame(f));
      return;
    }
    const layerIdx = Math.min(frame.layers.length - 1, Math.max(0, t.subjectLayer ?? 0));
    const src = frame.layers[layerIdx];
    const tr = trimBitmap(src);
    built.forEach((f) => disposeFrame(f));
    if (!tr) {
      this.toast('Nothing to drop from this template');
      return;
    }
    if (this.objMode) {
      this.makeFloat(tr.c, tr.x0 + tr.c.width / 2, tr.y0 + tr.c.height / 2, { objectName: t.title, _own: true });
      this.tool = 'sel';
      this.render();
      this.dirty();
      this.emit();
    } else {
      const L = this.curL();
      this.pushUndo({ kind: 'layer', f: this.fi, l: this.li, d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H) });
      L.getContext('2d')!.drawImage(tr.c, tr.x0, tr.y0);
      disposeCanvas(tr.c);
      L._d = 1;
      this.render();
      this.dirty();
      this.emit();
    }
    this.toast(`Dropped "${t.title}" onto Frame ${this.fi + 1}`);
  }

  private renderRigToBitmap(rig: RigState): { bmp: HTMLCanvasElement; x0: number; y0: number } | null {
    const c = makeCanvas(this.W, this.H);
    const g = c.getContext('2d')!;
    const T = rig.legLen;
    let d = 0;
    const th: [number, number] = [rig.thN, rig.thF];
    const sh: [number, number] = [rig.thN + rig.knN, rig.thF + rig.knF];
    for (let k = 0; k < 2; k++) d = Math.max(d, Math.cos(th[k]) * T + Math.cos(sh[k]) * T);
    stick(g, {
      x: rig.x,
      gy: rig.gy,
      f: rig.f,
      lean: rig.lean,
      hd: rig.hd,
      th,
      sh,
      ua: [rig.uaN, rig.uaF],
      fa: [rig.uaN + rig.elN, rig.uaF + rig.elF],
      hy: rig.gy - d - rig.lift,
      legLen: rig.legLen,
      armLen: rig.armLen,
      torsoLen: rig.torsoLen,
      headSize: rig.headSize,
    });
    const tr = trimBitmap(c);
    disposeCanvas(c);
    if (!tr) return null;
    return { bmp: tr.c, x0: tr.x0, y0: tr.y0 };
  }

  rigPlace(rig: RigState): void {
    this.commitFloat();
    const ren = this.renderRigToBitmap(rig);
    if (!ren) return;
    if (this.objMode) {
      this.addObject('Stick Figure', ren.bmp, ren.x0 + ren.bmp.width / 2, ren.y0 + ren.bmp.height / 2);
    } else {
      const L = this.curL();
      this.pushUndo({ kind: 'layer', f: this.fi, l: this.li, d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H) });
      L.getContext('2d')!.drawImage(ren.bmp, ren.x0, ren.y0);
      L._d = 1;
      this.render();
      this.dirty();
      this.emit();
    }
    this.toast('Pose placed');
  }

  rigTween(A: RigState, B: RigState, n: number): void {
    this.commitFloat();
    this.saveStructUndo();
    const keys = Object.keys(A) as (keyof RigState)[];
    const startFi = this.fi;
    while (this.frames.length <= startFi + n) {
      const f = this.curF();
      this.frames.push({
        layers: f.layers.map(() => makeCanvas(this.W, this.H)),
        meta: cloneMetaList(f.meta),
        hold: 1,
        fx: null,
      });
    }
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const pose: Record<string, number> = {};
      keys.forEach((k) => {
        pose[k] = k === 'f' ? (u < 0.5 ? A.f : B.f) : A[k] + (B[k] - A[k]) * e;
      });
      const ren = this.renderRigToBitmap(pose as unknown as RigState);
      if (ren) {
        const dst = this.frames[startFi + i].layers[this.li];
        if (this.objMode) {
          objsOf(dst).push({
            id: nextOid(),
            name: 'Stick Figure',
            bmp: ren.bmp,
            w: ren.bmp.width,
            h: ren.bmp.height,
            cx: ren.x0 + ren.bmp.width / 2,
            cy: ren.y0 + ren.bmp.height / 2,
            sx: 1,
            sy: 1,
            rot: 0,
            alpha: 1,
          });
        } else {
          dst.getContext('2d')!.drawImage(ren.bmp, ren.x0, ren.y0);
        }
        dst._d = 1;
      }
    }
    this.fi = startFi + n;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Tweened ${n + 1} frames`);
  }

  private placeCharOn(
    f: FrameData,
    li: number,
    P: CharacterLook,
    po: Partial<CharacterPose>,
    x: number,
    y: number,
    sc: number,
    prop: { k: string; on: boolean; pg: number } | null,
    charCache?: Map<string, RenderedChar>,
  ): void {
    const r = renderChar(P, po, sc, charCache);
    const dst = f.layers[li];
    const cx = x - r.ax + r.w / 2;
    const cy = y - r.ay + r.h / 2;
    if (this.objMode) {
      objsOf(dst).push({
        id: nextOid(),
        name: 'Character',
        bmp: r.bmp,
        w: r.w,
        h: r.h,
        cx,
        cy,
        sx: 1,
        sy: 1,
        rot: 0,
        alpha: 1,
      });
    } else {
      dst.getContext('2d')!.drawImage(r.bmp, x - r.ax, y - r.ay);
      dst._d = 1;
      dst._blank = false;
    }
    if (prop && prop.k) {
      const pc = propCanvas(prop.k === 'radioon' ? 'radio' : prop.k, { on: prop.on, pg: prop.pg });
      const info = r.info;
      const px =
        prop.k === 'bookopen'
          ? x + ((info.wA[0] + info.wB[0]) / 2) * sc
          : prop.k === 'book'
            ? x + info.wA[0] * sc
            : x + info.head[0] * sc + (['exclaim', 'question', 'zzz', 'heart'].includes(prop.k) ? 45 * sc : -70 * sc);
      const py =
        prop.k === 'bookopen'
          ? y + ((info.wA[1] + info.wB[1]) / 2) * sc - 16 * sc
          : prop.k === 'book'
            ? y + info.wA[1] * sc - 16 * sc
            : y + info.head[1] * sc - 55 * sc;
      if (this.objMode) {
        objsOf(dst).push({
          id: nextOid(),
          name: CHAR_PROPS[prop.k] || 'Prop',
          bmp: pc,
          w: pc.width,
          h: pc.height,
          cx: px,
          cy: py,
          sx: sc,
          sy: sc,
          rot: 0,
          alpha: 1,
        });
      } else {
        dst.getContext('2d')!.drawImage(pc, px - (pc.width * sc) / 2, py - (pc.height * sc) / 2, pc.width * sc, pc.height * sc);
        dst._d = 1;
        dst._blank = false;
      }
    }
  }

  charPlace(P: CharacterLook, po: CharacterPose, x: number, y: number, sc: number, prop: { k: string; on: boolean; pg: number } | null): void {
    this.commitFloat();
    this.saveStructUndo();
    this.placeCharOn(this.curF(), this.li, P, po, x, y, sc, prop);
    releaseCharScratch();
    this.render();
    this.dirty();
    this.emit();
    this.toast('Character placed');
  }

  async charTween(
    P: CharacterLook,
    A: { po: CharacterPose; x: number; y: number; s: number },
    B: { po: CharacterPose; x: number; y: number; s: number },
    n: number,
    ease: string,
  ): Promise<void> {
    this.commitFloat();
    this.saveStructUndo();
    const ez = CHAR_EASE[ease] || CHAR_EASE.inout;
    const startFi = this.fi;
    while (this.frames.length <= startFi + n) {
      const f = this.curF();
      this.frames.push({
        layers: f.layers.map((_l, k) => (k === this.li ? makeCanvas(this.W, this.H) : cloneLayer(f.layers[k], this.W, this.H))),
        meta: cloneMetaList(f.meta),
        hold: 1,
        fx: cloneFx(f.fx),
        cam: f.cam ? Object.assign({}, f.cam) : null,
      });
    }
    const charCache = new Map<string, RenderedChar>();
    try {
      for (let i = 0; i <= n; i++) {
        const t = ez(i / n);
        const po = lerpPose(A.po, B.po, t);
        this.placeCharOn(this.frames[startFi + i], this.li, P, po, lerp(A.x, B.x, t), lerp(A.y, B.y, t), lerp(A.s, B.s, t), null, charCache);
        if (i % 10 === 9 && i < n) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    } finally {
      charCache.clear();
      releaseCharScratch();
    }
    this.fi = startFi + n;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Character tweened (${n + 1} frames)`);
  }

  async charWalk(P: CharacterLook, basePo: CharacterPose, x1: number, x2: number, y: number, sc: number, n: number, run: boolean): Promise<void> {
    this.commitFloat();
    this.saveStructUndo();
    const dir = x2 >= x1 ? 1 : -1;
    const cycles = Math.max(1, Math.round(Math.abs(x2 - x1) / (run ? 170 : 130)));
    const startFi = this.fi;
    while (this.frames.length <= startFi + n) {
      const f = this.curF();
      this.frames.push({
        layers: f.layers.map((_l, k) => (k === this.li ? makeCanvas(this.W, this.H) : cloneLayer(f.layers[k], this.W, this.H))),
        meta: cloneMetaList(f.meta),
        hold: 1,
        fx: cloneFx(f.fx),
        cam: f.cam ? Object.assign({}, f.cam) : null,
      });
    }
    const charCache = new Map<string, RenderedChar>();
    try {
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const po = Object.assign({}, POSE0, charWalkPose(u * cycles * Math.PI * 2, run, { dir, eyes: basePo.eyes, mouth: basePo.mouth }));
        this.placeCharOn(this.frames[startFi + i], this.li, P, po, lerp(x1, x2, u), y, sc, null, charCache);
        if (i % 10 === 9 && i < n) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    } finally {
      charCache.clear();
      releaseCharScratch();
    }
    this.fi = startFi + n;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Walk cycle built (${n + 1} frames)`);
  }

  async charBuildNightScene(P: CharacterLook, hold: number): Promise<void> {
    this.commitFloat();
    const script = {
      fps: 12,
      background: 'nightroom',
      actions: [
        { do: 'wait', sec: 1 },
        { do: 'enter', to: 'table' },
        { do: 'radio', state: 'on' },
        { do: 'walk', to: 'chair' },
        { do: 'pickbook' },
        { do: 'read', sec: 6, pages: 2 },
      ],
    };
    const res = await this.buildFromScript(script, P, hold, false);
    if (!res.cancelled) {
      this.toast('Night-room scene built!');
    }
  }

  async buildFromScript(
    script: { fps?: number; background?: string; actions?: import('./character').ScriptAction[] },
    P: CharacterLook,
    hold: number,
    replaceAll = true,
  ) {
    this.commitFloat();
    const res = compileScript(script, P, { hold });
    const total = res.shots.length;
    if (!total) return Object.assign(res, { cancelled: false });

    this.exportCancelled = false;
    this.exportState = { label: 'Building Scene', pct: 0, detail: `Preparing backdrop…` };
    this.emit();

    let bgImg: HTMLImageElement | null = null;
    if (res.bg === 'nightroom') {
      try {
        bgImg = await loadImg(NIGHT_ROOM_BG);
      } catch {
        bgImg = null;
      }
    }

    const sharedBg = document.createElement('canvas') as HTMLCanvasElement & { _shared?: boolean; _url?: string };
    sharedBg.width = this.W;
    sharedBg.height = this.H;
    sharedBg._shared = true;
    const sbg = sharedBg.getContext('2d')!;
    if (bgImg) {
      sbg.drawImage(bgImg, 0, 0, this.W, this.H);
    } else {
      sbg.fillStyle = '#e7edf6';
      sbg.fillRect(0, 0, this.W, this.H);
    }

    const bgName = res.bg === 'nightroom' ? 'Night Room' : 'Backdrop';
    const charCache = new Map<string, RenderedChar>();
    const newFrames: FrameData[] = [];
    let cancelled = false;

    try {
      const CHUNK = 8;
      for (let i = 0; i < total; i++) {
        if (this.exportCancelled) {
          cancelled = true;
          break;
        }
        const sh = res.shots[i];
        const bg = makeCanvas(this.W, this.H);
        const ch = makeCanvas(this.W, this.H);
        bg._objs = [
          {
            id: nextOid(),
            name: bgName,
            bmp: sharedBg,
            w: this.W,
            h: this.H,
            cx: this.W / 2,
            cy: this.H / 2,
            sx: 1,
            sy: 1,
            rot: 0,
            alpha: 1,
          },
        ];
        const f: FrameData = {
          layers: [bg, ch],
          meta: [
            { name: 'Background', visible: true, opacity: 1 },
            { name: 'Character', visible: true, opacity: 1 },
          ],
          hold: sh.hold || 1,
          fx: null,
        };
        if (sh.po) {
          this.placeCharOn(f, 1, P, sh.po, (sh.x / 960) * this.W, (sh.y / 540) * this.H, (sh.s * this.W) / 960, null, charCache);
        }
        if (sh.ex && sh.ex.length) {
          sh.ex.forEach((ex) => {
            const pc = propCanvas(ex.k);
            const sc = ((ex.s || 1) * this.W) / 960;
            const cx = (ex.x / 960) * this.W;
            const cy = (ex.y / 540) * this.H;
            if (this.objMode) {
              objsOf(ch).push({
                id: nextOid(),
                name: CHAR_PROPS[ex.k] || ex.k,
                bmp: pc,
                w: pc.width,
                h: pc.height,
                cx,
                cy,
                sx: sc,
                sy: sc,
                rot: 0,
                alpha: ex.a == null ? 1 : ex.a,
              });
            } else {
              const cg = ch.getContext('2d')!;
              cg.save();
              cg.globalAlpha = ex.a == null ? 1 : ex.a;
              cg.drawImage(pc, cx - (pc.width * sc) / 2, cy - (pc.height * sc) / 2, pc.width * sc, pc.height * sc);
              cg.restore();
              ch._d = 1;
              ch._blank = false;
            }
          });
        }
        newFrames.push(f);
        if ((i + 1) % CHUNK === 0 || i + 1 === total) {
          this.exportState = {
            label: 'Building Scene',
            pct: Math.round(((i + 1) / total) * 100),
            detail: `Frame ${i + 1} / ${total}`,
          };
          this.emit();
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    } finally {
      charCache.clear();
      releaseCharScratch();
      this.exportState = null;
    }

    if (cancelled) {
      newFrames.forEach((f) => disposeFrame(f));
      this.emit();
      return Object.assign(res, { cancelled: true });
    }

    this.saveStructUndo();
    if (replaceAll) {
      const oldFrames = this.frames;
      this.frames = newFrames;
      oldFrames.forEach((f) => disposeFrame(f));
      this.fi = 0;
      this.li = 1;
      this.fps = res.fps;
    } else {
      this.frames.splice(this.fi + 1, 0, ...newFrames);
      this.fi++;
      this.li = 1;
    }
    this.render();
    this.dirty();
    this.emit();
    return Object.assign(res, { cancelled: false });
  }

  // ---------- Import & Export ----------
  async importImages(files: File[]): Promise<void> {
    if (!files.length) return;
    const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const { cap } = sorted.length > 1
      ? importCap(this.frames, this.W, this.H, this.totalUndoBytes())
      : { cap: 1 };
    const list = sorted.slice(0, Math.max(1, cap));

    // Decode everything before touching the project or undo history, so a
    // corrupt file cannot leave a half-imported sequence behind.
    const decoded: HTMLImageElement[] = [];
    for (const file of list) {
      try {
        decoded.push(await loadImg(await readURL(file)));
      } catch {
        this.toast(`Could not import "${file.name}" — the image could not be decoded`);
        return;
      }
    }

    this.commitFloat();
    this.saveStructUndo();
    if (list.length === 1) {
      const img = decoded[0];
      const k = Math.min((this.W * 0.8) / img.width, (this.H * 0.8) / img.height, 1);
      const c = makeCanvas(Math.max(2, Math.round(img.width * k)), Math.max(2, Math.round(img.height * k)));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      c._blank = false;
      c._d = 1;
      if (this.objMode) {
        this.makeFloat(c, this.W / 2, this.H / 2, { objectName: list[0].name.replace(/\.[^.]+$/, ''), _own: true });
        this.tool = 'sel';
      } else {
        const L = this.curL();
        this.pushUndo({ kind: 'layer', f: this.fi, l: this.li, d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H) });
        L.getContext('2d')!.drawImage(c, (this.W - c.width) / 2, (this.H - c.height) / 2);
        disposeCanvas(c);
        L._d = 1;
        L._blank = false;
      }
      this.render();
      this.dirty();
      this.emit();
      this.toast('Image imported');
      return;
    }

    const ref = this.curF();
    for (let i = 0; i < decoded.length; i++) {
      const img = decoded[i];
      const f: FrameData = {
        layers: ref.meta.map(() => makeCanvas(this.W, this.H)),
        meta: cloneMetaList(ref.meta),
        hold: 1,
        fx: null,
      };
      const k = Math.min(this.W / img.width, this.H / img.height);
      const dw = img.width * k;
      const dh = img.height * k;
      f.layers[this.li].getContext('2d')!.drawImage(img, (this.W - dw) / 2, (this.H - dh) / 2, dw, dh);
      f.layers[this.li]._d = 1;
      f.layers[this.li]._blank = false;
      this.frames.splice(this.fi + 1 + i, 0, f);
      if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0));
    }
    this.fi++;
    this.render();
    this.dirty();
    this.emit();
    this.toast(
      list.length < sorted.length
        ? `Imported ${list.length} image frames (memory cap reached)`
        : `Imported ${list.length} image frames`,
    );
  }

  async importVideoFile(file: File): Promise<void> {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.src = url;
    v.muted = true;
    v.playsInline = true;
    try {
      await new Promise<void>((res, rej) => {
        const timer = setTimeout(() => rej(new Error('Timed out reading video metadata')), 10000);
        v.onloadedmetadata = () => { clearTimeout(timer); res(); };
        v.onerror = () => { clearTimeout(timer); rej(new Error('Could not read video')); };
      });
      const ci = importCap(this.frames, this.W, this.H, this.totalUndoBytes());
      const choice = await this.onVideoDialog(
        {
          name: file.name,
          duration: v.duration || 0,
          videoWidth: v.videoWidth || this.W,
          videoHeight: v.videoHeight || this.H,
          maxFrames: ci.cap,
          estMbPerFrame: ci.per,
          memBudgetMb: ci.budget,
          usedMb: ci.used,
        },
        file,
      );
      if (!choice) return;
      this.commitFloat();
      this.saveStructUndo();
      const s = fitSize(v.videoWidth || this.W, v.videoHeight || this.H, this.W, this.H);
      const nF = clamp(Math.floor(choice.dur * choice.fps), 1, ci.cap);
      const ref = this.curF();
      for (let i = 0; i < nF; i++) {
        const tm = choice.start + i / choice.fps;
        v.currentTime = Math.min(Math.max(0, v.duration - 0.01), tm);
        await new Promise<void>((res, rej) => {
          const timer = setTimeout(() => rej(new Error('Timed out extracting a video frame')), 8000);
          v.onseeked = () => { clearTimeout(timer); res(); };
          v.onerror = () => { clearTimeout(timer); rej(new Error('Could not extract a video frame')); };
        });
        const f: FrameData = {
          layers: ref.meta.map(() => makeCanvas(this.W, this.H)),
          meta: cloneMetaList(ref.meta),
          hold: 1,
          fx: null,
        };
        f.layers[this.li].getContext('2d')!.drawImage(v, (this.W - s.w) / 2, (this.H - s.h) / 2, s.w, s.h);
        f.layers[this.li]._d = 1;
        this.frames.splice(this.fi + 1 + i, 0, f);
      }
      if (choice.audio) {
        await this.loadAudioBlob(await shrinkAudioBlob(file), `${file.name} audio`);
      }
      this.fi++;
      this.render();
      this.dirty();
      this.emit();
      this.toast(`Imported ${nF} video frames`);
    } catch (e) {
      this.toast((e as Error).message || 'Video import failed');
    } finally {
      v.pause();
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    }
  }

  private paperExportHex(opaqueFallback: boolean): string | null {
    if (this.paperBg === 'cream') return '#faf3e3';
    if (this.paperBg === 'slate') return '#1e2430';
    if (this.paperBg === 'white') return '#ffffff';
    return opaqueFallback ? '#ffffff' : null;
  }

  private getEffectiveTotalTicks(): number {
    let ticks = 0;
    let i = 0;
    while (i < this.frames.length) {
      const gid = this.frames[i]?.groupId || null;
      if (gid) {
        let j = i;
        let runTicks = 0;
        while (j < this.frames.length && this.frames[j]?.groupId === gid) {
          runTicks += this.frames[j].hold || 1;
          j++;
        }
        const grp = this.getFrameGroup(gid);
        const rep = grp ? clamp(Math.round(grp.repeat || 1), 1, 20) : 1;
        ticks += runTicks * rep;
        i = j;
      } else {
        ticks += this.frames[i]?.hold || 1;
        i++;
      }
    }
    return ticks;
  }

  private getExpandedFramesForExport(): { frames: FrameData[]; origIndices: number[] } {
    const frames: FrameData[] = [];
    const origIndices: number[] = [];
    let i = 0;
    while (i < this.frames.length) {
      const gid = this.frames[i]?.groupId || null;
      if (gid) {
        let j = i;
        while (j < this.frames.length && this.frames[j]?.groupId === gid) {
          j++;
        }
        const grp = this.getFrameGroup(gid);
        const rep = grp ? clamp(Math.round(grp.repeat || 1), 1, 20) : 1;
        for (let r = 0; r < rep; r++) {
          for (let k = i; k < j; k++) {
            frames.push(this.frames[k]);
            origIndices.push(k);
          }
        }
        i = j;
      } else {
        frames.push(this.frames[i]);
        origIndices.push(i);
        i++;
      }
    }
    return { frames, origIndices };
  }

  private makeExportRenderFn(opaqueFallback: boolean, origIndices?: number[]) {
    const bgHex = this.paperExportHex(opaqueFallback);
    return (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => {
      const realIdx = origIndices ? (origIndices[i] ?? i) : i;
      this.drawFrame(f, realIdx, cv, edit, bgHex);
    };
  }

  cancelExport(): void {
    if (!this.exportState) return;
    this.exportCancelled = true;
    this.exportState = null;
    this.emit();
    this.toast('Export cancelled');
  }

  exportPng(transparentBg?: boolean): void {
    this.commitFloat();
    const c = makeCanvas(this.W, this.H);
    const bgHex = transparentBg ? null : this.paperExportHex(false);
    this.drawFrame(this.curF(), this.fi, c, false, bgHex);
    const fname = `${this.projName || 'frame'}_f${this.fi + 1}.png`;
    c.toBlob((b) => {
      disposeCanvas(c);
      if (!b) return;
      void saveExportBlob(fname, b, 'PNG Image', 'png').then((res) => {
        if (res === 'saved') this.toast(`Saved ${fname}`);
      });
    }, 'image/png');
  }

  exportCurrentFramePngBase64(maxWidth = 960): string {
    this.commitFloat();
    const full = makeCanvas(this.W, this.H);
    this.drawFrame(this.curF(), this.fi, full, false, this.paperExportHex(true));
    try {
      if (this.W <= maxWidth) {
        const url = full.toDataURL('image/png');
        return url.replace(/^data:image\/png;base64,/, '');
      }
      const scale = maxWidth / this.W;
      const scaled = makeCanvas(Math.round(this.W * scale), Math.max(1, Math.round(this.H * scale)));
      try {
        scaled.getContext('2d')!.drawImage(full, 0, 0, scaled.width, scaled.height);
        const url = scaled.toDataURL('image/png');
        return url.replace(/^data:image\/png;base64,/, '');
      } finally {
        disposeCanvas(scaled);
      }
    } finally {
      disposeCanvas(full);
    }
  }

  async exportGif(opts?: { scale?: number; fps?: number }): Promise<void> {
    this.commitFloat();
    const { frames: expFrames, origIndices } = this.getExpandedFramesForExport();
    this.exportCancelled = false;
    this.exportState = { label: 'Building GIF', pct: 0, detail: `Frame 1 / ${expFrames.length}` };
    this.emit();
    try {
      const ok = await exportGifFromFrames(
        expFrames,
        this.makeExportRenderFn(true, origIndices),
        this.W,
        this.H,
        opts?.fps || this.fps,
        this.projName,
        (cur, total, detail) => {
          if (this.exportCancelled) return;
          this.exportState = {
            label: 'Building GIF',
            pct: Math.round((cur / Math.max(1, total)) * 100),
            detail: detail || `Frame ${cur} / ${total}`,
          };
          this.emit();
        },
        () => this.exportCancelled,
        (filename, blob) => saveExportBlob(filename, blob, 'Animated GIF', 'gif'),
        opts?.scale ?? 1,
      );
      if (ok) this.toast('GIF ready!');
    } finally {
      this.exportState = null;
      this.emit();
    }
  }

  async exportPngZip(opts?: { scale?: number; transparentBg?: boolean }): Promise<void> {
    this.commitFloat();
    const { frames: expFrames, origIndices } = this.getExpandedFramesForExport();
    this.exportCancelled = false;
    this.exportState = { label: 'Packing PNG Sequence', pct: 0, detail: `Frame 1 / ${expFrames.length}` };
    this.emit();
    try {
      const renderFn = opts?.transparentBg
        ? (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => {
            const realIdx = origIndices ? (origIndices[i] ?? i) : i;
            this.drawFrame(f, realIdx, cv, edit, null);
          }
        : this.makeExportRenderFn(false, origIndices);
      const ok = await exportPngZipFromFrames(
        expFrames,
        renderFn,
        this.W,
        this.H,
        this.projName,
        (cur, total) => {
          if (this.exportCancelled) return;
          this.exportState = {
            label: 'Packing PNG Sequence',
            pct: Math.round((cur / Math.max(1, total)) * 100),
            detail: `Frame ${cur} / ${total}`,
          };
          this.emit();
        },
        () => this.exportCancelled,
        (filename, blob) => saveExportBlob(filename, blob, 'ZIP Archive', 'zip'),
        opts?.scale ?? 1,
      );
      if (ok) this.toast('PNG ZIP ready!');
    } finally {
      this.exportState = null;
      this.emit();
    }
  }

  async exportSpriteSheet(): Promise<void> {
    this.commitFloat();
    const { frames: expFrames, origIndices } = this.getExpandedFramesForExport();
    this.exportCancelled = false;
    this.exportState = { label: 'Building Sprite Sheet', pct: 0, detail: `Frame 1 / ${expFrames.length}` };
    this.emit();
    try {
      const res = await exportSpriteSheetFromFrames(
        expFrames,
        this.makeExportRenderFn(false, origIndices),
        this.W,
        this.H,
        this.projName,
        (cur, total) => {
          if (this.exportCancelled) return;
          this.exportState = {
            label: 'Building Sprite Sheet',
            pct: Math.round((cur / Math.max(1, total)) * 100),
            detail: `Frame ${cur} / ${total}`,
          };
          this.emit();
        },
        () => this.exportCancelled,
        (filename, blob) => saveExportBlob(filename, blob, 'Sprite Sheet PNG', 'png'),
      );
      if (res) this.toast(`Sprite Sheet saved (${res.cols}×${res.rows}, ${res.tileW}×${res.tileH}px cells)`);
    } finally {
      this.exportState = null;
      this.emit();
    }
  }

  async exportVideo(
    fmt: 'webm' | 'mp4',
    opts?: {
      scale?: number;
      fps?: number;
      quality?: 'draft' | 'standard' | 'high';
      includeAudio?: boolean;
      transparentBg?: boolean;
    },
  ): Promise<void> {
    this.commitFloat();
    const { frames: expFrames, origIndices } = this.getExpandedFramesForExport();
    this.exportCancelled = false;
    const useNativeFfmpeg = fmt === 'mp4' && hasNativeFfmpeg();
    const recordFmt: 'webm' | 'mp4' = useNativeFfmpeg ? 'webm' : fmt;
    this.exportState = {
      label: `Rendering ${fmt.toUpperCase()}`,
      pct: 0,
      detail: `Frame 1 / ${expFrames.length}`,
    };
    this.emit();
    try {
      const allowAlpha = fmt === 'webm' && !!opts?.transparentBg;
      const renderFn = allowAlpha
        ? (f: FrameData, i: number, cv: HTMLCanvasElement, edit: boolean) => {
            const realIdx = origIndices ? (origIndices[i] ?? i) : i;
            this.drawFrame(f, realIdx, cv, edit, null);
          }
        : this.makeExportRenderFn(true, origIndices);
      const res = await exportVideoFromFrames({
        fmt: recordFmt,
        frames: expFrames,
        renderFn,
        w: this.W,
        h: this.H,
        fps: opts?.fps || this.fps,
        name: this.projName,
        audBlob: this.audBlob,
        audVol: this.audVol,
        audMuted: this.audMuted,
        audStartFrame: this.audStartFrame,
        audTrim: this.audTrim,
        extraTracks: this.extraTracks,
        scale: opts?.scale ?? 1,
        quality: opts?.quality ?? 'standard',
        includeAudio: opts?.includeAudio ?? true,
        onProgress: (cur, total) => {
          if (this.exportCancelled) return;
          this.exportState = {
            label: `Rendering ${fmt.toUpperCase()}`,
            pct: Math.round((cur / Math.max(1, total)) * (useNativeFfmpeg ? 85 : 100)),
            detail: `Frame ${cur} / ${total}`,
          };
          this.emit();
        },
        shouldCancel: () => this.exportCancelled,
        saveVideoFn: async (suggestedName, blob, recordedExt) => {
          if (fmt === 'mp4' && recordedExt !== 'mp4' && useNativeFfmpeg) {
            this.exportState = { label: 'Encoding MP4 (FFmpeg)', pct: 92, detail: 'Muxing H.264 + AAC...' };
            this.emit();
            const mp4Name = `${this.projName || 'animation'}.mp4`;
            const tr = await transcodeVideoWithNativeFfmpeg(blob, mp4Name);
            if (tr === 'saved') return { status: 'saved', ext: 'mp4' };
            if (tr === 'cancelled') return { status: 'cancelled', ext: 'mp4' };
            if (typeof tr === 'object' && tr.error) {
              this.toast(`FFmpeg note: ${tr.error} — saving ${recordedExt.toUpperCase()} instead`);
            }
          }
          const status = await saveExportBlob(
            suggestedName,
            blob,
            recordedExt === 'mp4' ? 'MP4 Video' : 'WebM Video',
            recordedExt,
          );
          return { status, ext: recordedExt };
        },
      });
      if (res === 'cancelled') return;
      if (!res) this.toast('Video recording not supported in this browser — try GIF or PNG ZIP');
      else if (res.fellBackFromMp4) this.toast('Browser lacks MP4 encoder — saved WebM instead');
      else this.toast(`Saved ${res.ext.toUpperCase()}!`);
    } finally {
      this.exportState = null;
      this.emit();
    }
  }

  private async buildSerializedProjectJson(): Promise<string> {
    this.commitFloat();
    let audData: string | null = null;
    if (this.audBlob) audData = await readURL(this.audBlob);
    const extraAudios = await Promise.all(
      this.extraTracks.map(async (t) => ({
        name: t.name,
        vol: t.vol,
        muted: !!t.muted,
        offset: t.offset,
        trim: t.trim,
        trimEnd: t.trimEnd,
        data: await readURL(t.blob),
      })),
    );
    const ser = serializeProject(
      {
        projId: this.projId,
        projName: this.projName,
        W: this.W,
        H: this.H,
        fps: this.fps,
        fi: this.fi,
        li: this.li,
        loop: this.loop,
        onion: this.onion,
        onionN: this.onionN,
        audStartFrame: this.audStartFrame,
        audVol: this.audVol,
        audMuted: this.audMuted,
        audTrim: this.audTrim,
        audName: this.audName,
        paperBg: this.paperBg,
        thumbFrameIdx: this.thumbFrameIdx,
        frameGroups: this.frameGroups,
        frames: this.frames,
      },
      { audData, extraAudios },
    );
    return JSON.stringify(ser);
  }

  async saveDiskProject(saveAs = false): Promise<boolean> {
    const json = await this.buildSerializedProjectJson();
    const res = await saveProjectToDisk(json, this.projName || 'animation', saveAs);
    if (res.status === 'cancelled') {
      if (res.error) this.toast(res.error);
      return false;
    }
    await this.saveNow();
    this.emit();
    this.toast(res.direct ? `Saved to ${res.fileName}` : `Downloaded ${res.fileName}`);
    return true;
  }

  async openDiskProject(): Promise<boolean> {
    const picked = await openProjectFromDisk();
    if (picked.status === 'unsupported') {
      this.onOpenFileFallback?.();
      return false;
    }
    if (picked.status === 'cancelled') return false;
    try {
      await this.applySerializedText(picked.text, true);
      this.toast(`Opened ${picked.fileName}`);
      return true;
    } catch (err) {
      this.toast((err as Error).message || 'Invalid project file');
      return false;
    }
  }

  async exportProjectJson(): Promise<void> {
    await this.saveDiskProject(true);
  }

  private async applySerializedText(rawJson: string, keepLinkedDiskFile = false): Promise<void> {
    const trimmed = String(rawJson || '').trim();
    if (/^(?:<!doctype|<html|<head|<script)/i.test(trimmed)) {
      throw new Error('This file is a browser webpage (.html), not a Tween Studio project. Press Ctrl+S or use "Save File" in Projects to save .tween.json.');
    }
    const raw = JSON.parse(trimmed) as Record<string, unknown>;
    if (raw && typeof raw === 'object' && raw.backup && Array.isArray(raw.items)) {
      const firstId = await importFullBackupPayload(raw);
      if (firstId) {
        if (!keepLinkedDiskFile) clearLinkedDiskFile();
        await this.loadProj(firstId);
        return;
      }
      throw new Error('Backup file has no projects.');
    }
    const d = raw as unknown as SerializedProject;
    if (!d || typeof d !== 'object' || !Array.isArray(d.frames) || !d.frames.length) {
      throw new Error('Invalid project file');
    }
    if (!keepLinkedDiskFile) clearLinkedDiskFile();
    await this.applySerialized(d, makeUniqueProjId());
    if (d.audio) {
      const b = dataURLtoBlob(d.audio);
      if (b) await this.loadAudioBlob(b, d.audName || 'audio');
    }
    if (d.extraAudios && d.extraAudios.length) {
      for (const ea of d.extraAudios) {
        const b = dataURLtoBlob(ea.data);
        if (b) {
          const f = new File([b], ea.name);
          await this.addExtraAudio(f);
          const tr = this.extraTracks[this.extraTracks.length - 1];
          if (tr) this.updateExtraAudio(tr.id, { vol: ea.vol, muted: !!ea.muted, offset: ea.offset, trim: ea.trim, trimEnd: ea.trimEnd });
        }
      }
    }
    this.fitZoom();
    await this.saveNow();
  }

  async importProjectJson(file: File): Promise<void> {
    await this.applySerializedText(await readText(file), false);
    this.toast(`Opened "${this.projName}"`);
  }

  // ---------- Canvas Size & Paper Background ----------
  setCanvasSizeAndBg(w: number, h: number, mode: 'scale' | 'center', bg: PaperBgMode): void {
    this.commitFloat();
    const nw = clamp(Math.round(w), 160, 3840);
    const nh = clamp(Math.round(h), 160, 2160);
    this.paperBg = bg;
    if (nw !== this.W || nh !== this.H) {
      this.saveStructUndo();
      const oldW = this.W;
      const oldH = this.H;
      const kx = nw / oldW;
      const ky = nh / oldH;
      const dx = (nw - oldW) / 2;
      const dy = (nh - oldH) / 2;
      this.frames.forEach((f) => {
        const oldLayers = f.layers;
        f.layers = f.layers.map((L) => {
          const nc = makeCanvas(nw, nh);
          const ng = nc.getContext('2d')!;
          if (mode === 'scale') ng.drawImage(L, 0, 0, nw, nh);
          else ng.drawImage(L, dx, dy);
          if (L._objs && L._objs.length) {
            nc._objs = L._objs.map((o) => {
              const c = cloneNode(o);
              if (mode === 'scale') scaleNode(c, kx, ky, 0, 0);
              else {
                c.cx += dx;
                c.cy += dy;
              }
              return c;
            });
          }
          nc._d = 1;
          nc._blank = false;
          return nc;
        });
        oldLayers.forEach((L) => disposeLayer(L));
      });
      this.W = nw;
      this.H = nh;
      this.resizeCanvasStack();
      this.fitZoom();
    } else {
      this.drawPaper();
    }
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Canvas ${this.W}×${this.H}`);
  }

  toggleCheckerBg(): void {
    if (this.paperBg === 'checker') {
      this.paperBg = this.lastNonCheckerBg || 'white';
    } else {
      this.lastNonCheckerBg = this.paperBg;
      this.paperBg = 'checker';
    }
    this.drawPaper();
    this.render();
    this.dirty();
    this.emit();
    this.toast(
      this.paperBg === 'checker'
        ? 'Transparency grid ON (white fills stay opaque)'
        : 'Transparency grid OFF',
    );
  }

  // ---------- Storage & Project Library ----------
  dirty(): void {
    this.saveStatus = 'unsaved';
    this.emit();
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      void this.saveNow();
    }, 900);
  }

  async saveNow(): Promise<boolean> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.saveStatus = 'saving';
    this.emit();
    const ser = serializeProject({
      projId: this.projId,
      projName: this.projName,
      W: this.W,
      H: this.H,
      fps: this.fps,
      fi: this.fi,
      li: this.li,
      loop: this.loop,
      onion: this.onion,
      onionN: this.onionN,
      audStartFrame: this.audStartFrame,
      audVol: this.audVol,
      audMuted: this.audMuted,
      audTrim: this.audTrim,
      audName: this.audName,
      paperBg: this.paperBg,
      thumbFrameIdx: this.thumbFrameIdx,
      frameGroups: this.frameGroups,
      frames: this.frames,
    });
    const thumbIdx = clamp(this.thumbFrameIdx, 0, Math.max(0, this.frames.length - 1));
    const thumb = makeFrameThumb(this.frames[thumbIdx] || this.frames[0], this.drawFrame, this.W, this.H, this.paperBg);
    const ok = await saveProjectToIDB(ser, thumb, this.audBlob, this.audName, this.extraTracks);
    this.saveStatus = ok ? 'saved' : 'unsaved';
    if (ok) {
      this.saveFailWarned = false;
    } else if (!this.saveFailWarned) {
      this.saveFailWarned = true;
      this.toast('Auto-save failed (browser storage full) — export a .json backup!');
    }
    this.emit();
    return ok;
  }

  private resetTransientState(): void {
    this.floatSel = null;
    this.soloLi = null;
    this.playbackRange = null;
    this.addFrameDragMode = false;
    this.dragAddSession = null;
    this.groupRepeatTracker = null;
    this.rigOverlay = null;
    this.rigDragJoint = null;
    this.curveAnchors = [];
    this.bsplineNodes = [];
    this.bsplineRedoNodes = [];
    this.bsplineClosed = false;
    this.bsplineSelectedIdx = null;
    this.bsplineDragIdx = null;
    this.bsplineDragStart = null;
    this.bsplineDragMoved = false;
    this.bsplineHoverIdx = null;
    this.symmetryPos = null;
    this.symmetryAngle = 0;
    this.symmetryDrag = null;
    this.symmetryHover = null;
    this.tweenCurveCtrl = null;
    this.motionArcOn = false;
    this.pickingMode = null;
    this.layMulti.clear();
    this.layMultiMode = false;
    this.frameSel.clear();
    this.frameSelMode = false;
    this.activeSnapLines = {};
  }

  private async applySerialized(d: SerializedProject, forceId?: string): Promise<void> {
    this.stop();
    this.resetTransientState();
    this.clearHistory();
    this.frames.forEach((f) => disposeFrame(f));
    this.frames = [];
    releaseCharScratch();
    this.W = d.w || 960;
    this.H = d.h || 540;
    this.paperBg = d.paperBg || 'white';
    this.resizeCanvasStack();
    this.projId = forceId || d.id || makeUniqueProjId();
    this.projName = d.name || 'Untitled';
    this.fps = d.fps || 12;
    this.loop = d.loop !== false;
    this.onion = !!d.onion;
    this.onionN = d.onionN || 2;
    this.audStartFrame = d.audStartFrame || 1;
    this.audVol = d.audVol == null ? 1 : d.audVol;
    this.audMuted = !!d.audMuted;
    this.audTrim = d.audTrim || 0;
    this.frameGroups = Array.isArray(d.frameGroups) ? d.frameGroups.map((g) => ({ ...g })) : [];
    this.frames = await deserializeFrames(d.frames, this.W, this.H, d.refs, (broken) => {
      this.toast(`Warning: ${broken} bitmap${broken > 1 ? 's' : ''} failed to decode while loading`);
    });
    this.thumbFrameIdx = clamp(d.thumbFrameIdx || 0, 0, Math.max(0, this.frames.length - 1));
    this.fi = clamp(d.fi || 0, 0, this.frames.length - 1);
    this.li = clamp(d.li || 0, 0, this.curF().layers.length - 1);
    this.pruneUnusedFrameGroups();
    this.render();
    this.emit();
  }

  async loadProj(id: string): Promise<boolean> {
    const d = await IDB.getK<SerializedProject>('proj:' + id);
    if (!d || !d.frames || !d.frames.length) return false;
    clearLinkedDiskFile();
    this.clearAudioStateOnly();
    await this.applySerialized(d);
    const au = await IDB.getK<{ blob: Blob; name: string }>('aud:' + id);
    if (au && au.blob) await this.loadAudioBlob(au.blob, au.name || 'audio');
    const ma = await IDB.getK<{ name: string; blob: Blob; vol: number; muted?: boolean; offset: number; trim: number; trimEnd: number }[]>('multiAud:' + id);
    if (ma && ma.length) {
      for (const item of ma) {
        const clip = await this.addExtraAudioBlob(item.blob, item.name, false, true);
        this.updateExtraAudio(clip.id, { vol: item.vol, muted: !!item.muted, offset: item.offset, trim: item.trim, trimEnd: item.trimEnd });
      }
      this.emit();
    }
    this.fitZoom();
    return true;
  }

  private clearAudioStateOnly(): void {
    this.stopAllAudio();
    if (this.audEl) {
      try {
        this.audEl.pause();
        this.audEl.removeAttribute('src');
        this.audEl.load();
      } catch {
        // ignore
      }
    }
    if (this.audUrl) URL.revokeObjectURL(this.audUrl);
    this.audUrl = '';
    this.audEl = null;
    this.audBlob = null;
    this.audName = '';
    this.audDuration = 0;
    this.audBuf = null;
    this.audPeaks = null;
    this.audEnvelope = null;
    this.audMuted = false;
    this.extraTracks.forEach((t) => {
      if (t.el && typeof t.el.pause === 'function') {
        try {
          t.el.pause();
          t.el.removeAttribute('src');
          t.el.load();
        } catch {
          // ignore
        }
      }
      if (t.url) URL.revokeObjectURL(t.url);
    });
    this.extraTracks = [];
    if (this.scrubAudioCtx) {
      const ctx = this.scrubAudioCtx;
      this.scrubAudioCtx = null;
      if (ctx.state !== 'closed') ctx.close().catch(() => {});
    }
    this.invalidateWaveCache();
  }

  newProject(name = 'Untitled'): void {
    clearLinkedDiskFile();
    this.stop();
    this.clearAudioStateOnly();
    this.resetTransientState();
    this.clearHistory();
    this.frames.forEach((f) => disposeFrame(f));
    this.releaseScratchCanvases();
    releaseCharScratch();
    this.projId = makeUniqueProjId();
    this.projName = name;
    this.thumbFrameIdx = 0;
    this.frameGroups = [];
    this.frames = [
      {
        layers: [makeCanvas(this.W, this.H), makeCanvas(this.W, this.H)],
        meta: [
          { name: 'Background', visible: true, opacity: 1 },
          { name: 'Layer 1', visible: true, opacity: 1 },
        ],
        hold: 1,
        fx: null,
      },
    ];
    this.fi = 0;
    this.li = 1;
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Created "${name}"`);
  }

  async createConfiguredProject(opts: {
    name: string;
    width: number;
    height: number;
    fps: number;
    paperBg: PaperBgMode;
    bgTemplateId?: BackgroundTemplateId;
    bgImageDataUrl?: string | null;
    bgFit?: BgFitMode;
    lockBackground?: boolean;
  }): Promise<void> {
    const nw = clamp(Math.round(opts.width) || 960, 160, 3840);
    const nh = clamp(Math.round(opts.height) || 540, 160, 2160);
    const nfps = clamp(Math.round(opts.fps) || 12, 1, 60);
    const name = (opts.name || '').trim() || 'Untitled';
    const hasCustomImg = !!opts.bgImageDataUrl;
    const tplId: BackgroundTemplateId = opts.bgTemplateId || 'none';
    const hasTemplate = !hasCustomImg && tplId !== 'none';
    const hasBgArt = hasCustomImg || hasTemplate;

    let loadedImg: HTMLImageElement | null = null;
    if (hasCustomImg && opts.bgImageDataUrl) {
      loadedImg = await loadImageElement(opts.bgImageDataUrl);
    } else if (tplId === 'night-room') {
      loadedImg = await loadImageElement(NIGHT_ROOM_BG);
    }

    clearLinkedDiskFile();
    this.stop();
    this.clearAudioStateOnly();
    this.resetTransientState();
    this.clearHistory();
    this.frames.forEach((f) => disposeFrame(f));
    this.releaseScratchCanvases();
    releaseCharScratch();

    this.W = nw;
    this.H = nh;
    this.fps = nfps;
    this.paperBg = opts.paperBg;
    if (opts.paperBg !== 'checker') this.lastNonCheckerBg = opts.paperBg;
    this.projId = makeUniqueProjId();
    this.projName = name;
    this.thumbFrameIdx = 0;
    this.frameGroups = [];

    const bgLayer = makeCanvas(nw, nh);
    if (hasBgArt) {
      const g = bgLayer.getContext('2d')!;
      if (hasCustomImg && loadedImg) {
        const rect = computeImageFitRect(
          loadedImg.naturalWidth || loadedImg.width,
          loadedImg.naturalHeight || loadedImg.height,
          nw,
          nh,
          opts.bgFit || 'cover',
        );
        g.drawImage(loadedImg, rect.x, rect.y, rect.w, rect.h);
      } else {
        drawBackgroundTemplate(g, tplId, nw, nh, loadedImg);
      }
      bgLayer._d = 1;
      bgLayer._blank = false;
    }

    const artLayer = makeCanvas(nw, nh);
    this.frames = [
      {
        layers: [bgLayer, artLayer],
        meta: [
          {
            name: 'Background',
            visible: true,
            opacity: 1,
            locked: hasBgArt ? opts.lockBackground !== false : false,
          },
          { name: 'Layer 1', visible: true, opacity: 1 },
        ],
        hold: 1,
        fx: null,
      },
    ];
    this.fi = 0;
    this.li = 1;
    this.resizeCanvasStack();
    this.fitZoom();
    this.render();
    this.dirty();
    this.emit();
    await this.saveNow();
    this.toast(`Created "${name}" (${nw}×${nh})`);
  }

  renameProject(name: string): void {
    this.projName = name.trim() || 'Untitled';
    this.dirty();
    this.emit();
  }

  async listSavedProjectsReadOnly(): Promise<ProjectMeta[]> {
    const list = await IDB.list<ProjectMeta>('meta:');
    return list.sort((a, b) => (b.updated || 0) - (a.updated || 0));
  }

  async listProjects(): Promise<ProjectMeta[]> {
    await this.saveNow();
    const list = await IDB.list<ProjectMeta>('meta:');
    return list.sort((a, b) => (b.updated || 0) - (a.updated || 0));
  }

  async duplicateProject(id: string): Promise<void> {
    const d = await IDB.getK<SerializedProject>('proj:' + id);
    if (!d) return;
    const nid = makeUniqueProjId();
    const copy = Object.assign({}, d, { id: nid, name: `${d.name} (copy)` });
    await IDB.putK('proj:' + nid, copy);
    const m = await IDB.getK<ProjectMeta>('meta:' + id);
    if (m) await IDB.putK('meta:' + nid, Object.assign({}, m, { id: nid, name: copy.name, updated: Date.now() }));
    const au = await IDB.getK('aud:' + id);
    if (au) await IDB.putK('aud:' + nid, au);
    const ma = await IDB.getK('multiAud:' + id);
    if (ma) await IDB.putK('multiAud:' + nid, ma);
    this.toast(`Duplicated "${d.name}"`);
  }

  async deleteProject(id: string, reloadIfActive = true): Promise<void> {
    await IDB.delK('proj:' + id);
    await IDB.delK('meta:' + id);
    await IDB.delK('aud:' + id);
    await IDB.delK('multiAud:' + id);
    if (reloadIfActive && id === this.projId) {
      const list = await IDB.list<ProjectMeta>('meta:');
      if (list.length) await this.loadProj(list[0].id);
      else this.newProject('Untitled');
    }
  }

  async exportBackup(): Promise<void> {
    await this.saveNow();
    await exportFullBackupJson();
    this.toast('Backup exported');
  }

  async importBackup(file: File): Promise<boolean> {
    try {
      const txt = await readText(file);
      const trimmed = txt.trim();
      if (/^(?:<!doctype|<html|<head|<script)/i.test(trimmed)) {
        this.toast('This file is a browser webpage (.html), not a Tween Studio project or backup.');
        return false;
      }
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.frames) && !parsed.backup) {
        await this.applySerializedText(trimmed, false);
        this.toast(`Opened project "${this.projName}"`);
        return true;
      }
      const firstId = await importFullBackupPayload(parsed);
      if (firstId) await this.loadProj(firstId);
      this.toast('Backup restored!');
      return true;
    } catch (err) {
      this.toast((err as Error).message || 'Invalid backup file');
      return false;
    }
  }

  async clearAllSaved(): Promise<void> {
    const metas = await IDB.list<ProjectMeta>('meta:');
    for (const m of metas) {
      await IDB.delK('proj:' + m.id);
      await IDB.delK('meta:' + m.id);
      await IDB.delK('aud:' + m.id);
      await IDB.delK('multiAud:' + m.id);
    }
    await IDB.delK('last');
    this.newProject('Untitled');
    this.toast('Cleared all saved projects');
  }

  // ---------- Keyboard Shortcuts ----------
  handleKeyDown(e: KeyboardEvent): void {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void this.saveDiskProject(e.shiftKey);
      return;
    }
    if (mod && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      void this.openDiskProject();
      return;
    }
    const tag = (e.target as HTMLElement)?.tagName;
    const editable = (e.target as HTMLElement)?.isContentEditable;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || editable) {
      if (e.key === 'Escape') (e.target as HTMLElement).blur();
      return;
    }
    this.shiftDown = e.shiftKey;
    this.ctrlDown = e.ctrlKey || e.metaKey;
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) this.toggleToolDrop();
      else if (e.shiftKey) this.togglePlay();
      else this.spaceDown = true;
      return;
    }
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      this.redo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'x') {
      e.preventDefault();
      this.cutSelection();
      return;
    }
    if (mod && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      this.copySelection();
      return;
    }
    if (mod && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      this.pasteSelection();
      return;
    }
    if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      this.duplicateSelection();
      return;
    }
    if (mod && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      if (e.shiftKey) this.ungroupSelection();
      else this.groupSelection();
      return;
    }
    if (e.key === 'Backspace') {
      if (this.bsplineNodes.length > 0) {
        e.preventDefault();
        this.undoLastBSplineNode();
        return;
      }
      if (this.curveAnchors.length > 0) {
        e.preventDefault();
        this.undoLastCurveAnchor();
        return;
      }
    }
    if (e.key === 'Delete' && this.bsplineNodes.length > 0) {
      e.preventDefault();
      this.deleteSelectedBSplineNode();
      return;
    }
    if (e.key === 'Delete' && this.curveAnchors.length > 0 && !this.floatSel) {
      e.preventDefault();
      this.undoLastCurveAnchor();
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.floatSel) {
      e.preventDefault();
      this.deleteSelection();
      return;
    }
    if (e.key === 'Escape') {
      if (this.bsplineNodes.length > 0) {
        this.cancelBSplineStroke();
        return;
      }
      if (this.curveAnchors.length > 0) {
        this.cancelCurveStroke();
        return;
      }
      if (this.rigOverlay) {
        this.closeCanvasRig();
        return;
      }
      if (this.pickingMode) {
        this.pickingMode = null;
        this.drawUI();
        this.emit();
        return;
      }
      if (this.floatSel) {
        this.cancelFloat();
        return;
      }
    }
    if (e.key === 'Enter') {
      if (this.bsplineNodes.length >= 2) {
        e.preventDefault();
        this.finishBSplineStroke(e.shiftKey || this.bsplineClosed);
        return;
      }
      if (this.curveAnchors.length >= 2) {
        e.preventDefault();
        this.finishCurveStroke(e.shiftKey);
        return;
      }
      if (this.floatSel) {
        e.preventDefault();
        this.commitFloat();
        return;
      }
    }
    const k = e.key.toLowerCase();
    for (const [tid, keyChar] of Object.entries(PT_MAP) as [ToolId, string][]) {
      if (k === keyChar && !mod) {
        this.setTool(tid);
        return;
      }
    }
    if (k === 'u' && !mod) {
      this.toggleRuler();
      return;
    }
    if (k === 'y' && !mod) {
      this.toggleSymmetry();
      return;
    }
    if (k === 'k' && !mod) {
      this.setOnion(!this.onion);
      return;
    }
    if (e.key === '[') {
      this.setToolProp({ size: this.curToolState().size - 2 });
      return;
    }
    if (e.key === ']') {
      this.setToolProp({ size: this.curToolState().size + 2 });
      return;
    }
    if (this.floatSel && !mod && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : e.altKey ? 1 : 2;
      if (e.key === 'ArrowLeft') this.setSelectionBox({ x: this.floatSel.cx - step });
      else if (e.key === 'ArrowRight') this.setSelectionBox({ x: this.floatSel.cx + step });
      else if (e.key === 'ArrowUp') this.setSelectionBox({ y: this.floatSel.cy - step });
      else if (e.key === 'ArrowDown') this.setSelectionBox({ y: this.floatSel.cy + step });
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.selectFrame(this.fi - 1);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.selectFrame(this.fi + 1);
      return;
    }
    if (e.key === 'Home' && !mod) {
      e.preventDefault();
      this.selectFrame(0);
      return;
    }
    if (e.key === 'End' && !mod) {
      e.preventDefault();
      this.selectFrame(this.frames.length - 1);
      return;
    }
    if (e.key === ',') {
      this.selectFrame(this.fi - 1);
      return;
    }
    if (e.key === '.') {
      this.selectFrame(this.fi + 1);
      return;
    }
    if (k === 'n' && !mod) {
      this.addBlankFrame();
      return;
    }
    if (e.key === '0' && mod) {
      e.preventDefault();
      this.fitZoom(true);
      return;
    }
    if ((e.key === '=' || e.key === '+') && mod) {
      e.preventDefault();
      this.zoomStep(1.25);
      return;
    }
    if (e.key === '-' && mod) {
      e.preventDefault();
      this.zoomStep(0.8);
    }
  }

  handleKeyUp(e: KeyboardEvent): void {
    this.shiftDown = e.shiftKey;
    this.ctrlDown = e.ctrlKey || e.metaKey;
    if (e.code === 'Space') this.spaceDown = false;
  }

  // ---------- Initial Seed (12-frame bouncing ball) ----------
  seed(): void {
    this.projId = 'p1';
    this.projName = 'Bouncing ball';
    this.frames = [];
    for (let i = 0; i < 12; i++) {
      const f: FrameData = {
        layers: [makeCanvas(this.W, this.H), makeCanvas(this.W, this.H)],
        meta: [
          { name: 'Ground', visible: true, opacity: 1 },
          { name: 'Ball', visible: true, opacity: 1 },
        ],
        hold: 1,
        fx: null,
      };
      const bg = f.layers[0].getContext('2d')!;
      bg.strokeStyle = '#cbd5e1';
      bg.lineWidth = 3;
      bg.beginPath();
      bg.moveTo(80, 440);
      bg.lineTo(880, 440);
      bg.stroke();
      const t = i / 11;
      const u = t < 0.5 ? t * 2 : (1 - t) * 2;
      const y = 120 + u * u * 290;
      const sq = u > 0.9 ? 1 + (u - 0.9) * 3.5 : 1;
      const x = 160 + i * 58;
      const sh = f.layers[0].getContext('2d')!;
      sh.fillStyle = `rgba(0,0,0,${0.08 + u * 0.14})`;
      sh.beginPath();
      sh.ellipse(x, 442, 32 * sq, 7, 0, 0, Math.PI * 2);
      sh.fill();
      const b = f.layers[1].getContext('2d')!;
      b.fillStyle = '#e8472f';
      b.strokeStyle = '#1b1f2a';
      b.lineWidth = 3;
      b.beginPath();
      b.ellipse(x, y, 28 * sq, 28 / sq, 0, 0, Math.PI * 2);
      b.fill();
      b.stroke();
      f.layers[0]._d = 1;
      f.layers[0]._blank = false;
      f.layers[1]._d = 1;
      f.layers[1]._blank = false;
      this.frames.push(f);
    }
    this.fi = 0;
    this.li = 1;
    this.clearHistory();
  }

  // ---------- On-Canvas IK Rig Overlay ----------
  startCanvasRigStick(rig: RigState, onSync?: (rig: RigState) => void): void {
    this.commitFloat();
    this.rigOverlay = {
      kind: 'stick',
      rig: Object.assign({}, rig),
      autoStamp: false,
      onSync,
    };
    this.tool = 'sel';
    this.drawUI();
    this.emit();
    this.toast('Drag colored joint pins directly on canvas!');
  }

  startCanvasRigChar(
    look: CharacterLook,
    pose: CharacterPose,
    x: number,
    y: number,
    sc: number,
    onSync?: (pose: CharacterPose, x: number, y: number) => void,
  ): void {
    this.commitFloat();
    this.rigOverlay = {
      kind: 'char',
      look: Object.assign({}, look),
      pose: Object.assign({}, POSE0, pose),
      x,
      y,
      sc,
      autoStamp: false,
      onSync,
    };
    this.tool = 'sel';
    this.drawUI();
    this.emit();
    this.toast('Drag joint pins on canvas to pose character!');
  }

  syncCanvasRigStick(rig: RigState): void {
    if (!this.rigOverlay || this.rigOverlay.kind !== 'stick') return;
    this.rigOverlay.rig = Object.assign({}, rig);
    this.drawUI();
  }

  syncCanvasRigChar(look: CharacterLook, pose: CharacterPose, x: number, y: number, sc: number): void {
    if (!this.rigOverlay || this.rigOverlay.kind !== 'char') return;
    this.rigOverlay.look = Object.assign({}, look);
    this.rigOverlay.pose = Object.assign({}, POSE0, pose);
    this.rigOverlay.x = x;
    this.rigOverlay.y = y;
    this.rigOverlay.sc = sc;
    this.drawUI();
  }

  toggleRigAutoStamp(): void {
    if (!this.rigOverlay) return;
    this.rigOverlay.autoStamp = !this.rigOverlay.autoStamp;
    this.emit();
  }

  stampCanvasRig(advanceFrame = false): void {
    if (!this.rigOverlay) return;
    const ov = this.rigOverlay;
    if (ov.kind === 'stick') {
      this.rigPlace(ov.rig);
    } else {
      this.charPlace(ov.look, ov.pose, ov.x, ov.y, ov.sc, null);
    }
    if (advanceFrame) {
      if (this.fi + 1 < this.frames.length) {
        this.selectFrame(this.fi + 1);
      } else {
        this.addBlankFrame();
      }
    }
    this.drawUI();
    this.emit();
  }

  closeCanvasRig(): void {
    this.rigOverlay = null;
    this.rigDragJoint = null;
    this.drawUI();
    this.emit();
  }

  private getRigOverlayPins(): RigJointPin[] {
    if (!this.rigOverlay) return [];
    if (this.rigOverlay.kind === 'stick') {
      return computeStickJoints(this.rigOverlay.rig);
    }
    return computeCharJoints(
      this.rigOverlay.look,
      this.rigOverlay.pose,
      this.rigOverlay.x,
      this.rigOverlay.y,
      this.rigOverlay.sc,
    );
  }

  private drawRigOverlay(g: CanvasRenderingContext2D, u: number): void {
    const ov = this.rigOverlay;
    if (!ov) return;
    g.save();
    g.globalAlpha = 0.88;
    if (ov.kind === 'stick') {
      const rig = ov.rig;
      const T = rig.legLen;
      const th: [number, number] = [rig.thN, rig.thF];
      const sh: [number, number] = [rig.thN + rig.knN, rig.thF + rig.knF];
      const d = Math.max(Math.cos(th[0]) * T + Math.cos(sh[0]) * T, Math.cos(th[1]) * T + Math.cos(sh[1]) * T);
      stick(g, {
        x: rig.x,
        gy: rig.gy,
        f: rig.f,
        lean: rig.lean,
        hd: rig.hd,
        th,
        sh,
        ua: [rig.uaN, rig.uaF],
        fa: [rig.uaN + rig.elN, rig.uaF + rig.elF],
        hy: rig.gy - d - rig.lift,
        legLen: rig.legLen,
        armLen: rig.armLen,
        torsoLen: rig.torsoLen,
        headSize: rig.headSize,
      });
    } else {
      drawChar(g, ov.look, ov.pose, ov.x, ov.y, ov.sc);
    }
    g.globalAlpha = 1;
    const pins = this.getRigOverlayPins();
    const hip = pins.find((p) => p.id === 'hip');
    if (hip) {
      g.strokeStyle = 'rgba(245, 158, 11, 0.4)';
      g.lineWidth = 1.4 * u;
      g.setLineDash([4 * u, 3 * u]);
      pins.forEach((pin) => {
        if (pin.id === 'hip') return;
        g.beginPath();
        g.moveTo(hip.x, hip.y);
        g.lineTo(pin.x, pin.y);
        g.stroke();
      });
      g.setLineDash([]);
    }
    pins.forEach((pin) => {
      const active = this.rigDragJoint === pin.id;
      const rad = (active ? 8.5 : 6.5) * u;
      g.fillStyle = pin.color;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.2 * u;
      g.beginPath();
      g.arc(pin.x, pin.y, rad, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.font = `600 ${Math.round(10 * u)}px sans-serif`;
      g.fillStyle = 'rgba(15, 23, 42, 0.85)';
      g.fillText(pin.label, pin.x + 9 * u, pin.y + 3 * u);
    });
    g.restore();
  }

  // ---------- Saved Assets, Speech Bubbles & Built-In SFX ----------
  async saveSelectionAsAsset(customName?: string): Promise<SavedAsset | null> {
    if (!this.floatSel) {
      this.toast('Select an object or drawing first');
      return null;
    }
    const s = this.floatSel;
    const rb = getNodeRenderBitmap(s);
    const asset = await saveObjectAssetToIDB(customName || s.objectName || 'Object', rb.bmp);
    this.toast(`Saved "${asset.name}" to My Assets`);
    return asset;
  }

  async saveCharacterAsAsset(name: string, look: CharacterLook, pose: CharacterPose, thumbUrl: string): Promise<SavedAsset> {
    const asset = await saveCharacterAssetToIDB(name, look, pose, thumbUrl);
    this.toast(`Saved "${asset.name}" to My Assets`);
    return asset;
  }

  async insertSavedAsset(asset: SavedAsset): Promise<void> {
    this.commitFloat();
    const img = await loadImg(asset.thumbUrl);
    const c = makeCanvas(Math.max(1, img.naturalWidth || asset.w), Math.max(1, img.naturalHeight || asset.h));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const tr = trimBitmap(c);
    disposeCanvas(c);
    if (!tr) return;
    const scale = Math.min(1, (this.W * 0.55) / tr.c.width, (this.H * 0.65) / tr.c.height);
    if (this.objMode) {
      this.makeFloat(tr.c, this.W / 2, this.H / 2, {
        sx: scale,
        sy: scale,
        objectName: asset.name,
        _own: true,
      });
      this.tool = 'sel';
      this.render();
      this.dirty();
      this.emit();
    } else {
      const L = this.curL();
      this.pushUndo({
        kind: 'layer',
        f: this.fi,
        l: this.li,
        d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
      });
      const dw = tr.c.width * scale;
      const dh = tr.c.height * scale;
      L.getContext('2d')!.drawImage(tr.c, this.W / 2 - dw / 2, this.H / 2 - dh / 2, dw, dh);
      disposeCanvas(tr.c);
      L._d = 1;
      this.render();
      this.dirty();
      this.emit();
    }
    this.toast(`Inserted "${asset.name}"`);
  }

  async insertCutoutSprite(
    src: string,
    name: string,
    options: { targetHeightRatio?: number; flipX?: boolean; x?: number; y?: number } = {},
  ): Promise<void> {
    this.commitFloat();
    const img = await loadImg(src);
    const nw = Math.max(1, img.naturalWidth || 200);
    const nh = Math.max(1, img.naturalHeight || 200);
    const raw = makeCanvas(nw, nh);
    const rg = raw.getContext('2d')!;
    if (options.flipX) {
      rg.translate(nw, 0);
      rg.scale(-1, 1);
    }
    rg.drawImage(img, 0, 0, nw, nh);
    const tr = trimBitmap(raw);
    disposeCanvas(raw);
    if (!tr) return;

    const ratio = clamp(options.targetHeightRatio ?? 0.65, 0.08, 0.92);
    const maxW = (this.W * 0.85) / tr.c.width;
    const idealH = (this.H * ratio) / tr.c.height;
    const scale = Math.min(1.6, maxW, idealH);
    const px = options.x ?? this.W / 2;
    const py = options.y ?? this.H / 2;

    if (this.objMode) {
      this.makeFloat(tr.c, px, py, {
        sx: scale,
        sy: scale,
        objectName: name,
        _own: true,
      });
      this.tool = 'sel';
      this.render();
      this.dirty();
      this.emit();
    } else {
      const L = this.curL();
      this.pushUndo({
        kind: 'layer',
        f: this.fi,
        l: this.li,
        d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
      });
      const dw = tr.c.width * scale;
      const dh = tr.c.height * scale;
      L.getContext('2d')!.drawImage(tr.c, px - dw / 2, py - dh / 2, dw, dh);
      disposeCanvas(tr.c);
      L._d = 1;
      this.render();
      this.dirty();
      this.emit();
    }
    this.toast(`Dropped "${name}" onto Frame ${this.fi + 1}`);
  }

  placeSpeechBubble(spec: SpeechBubbleSpec, pos: Point): void {
    this.commitFloat();
    const bmp = renderSpeechBubbleToCanvas(spec);
    const cx = clamp(pos.x, bmp.width / 2 + 8, this.W - bmp.width / 2 - 8);
    const cy = clamp(pos.y, bmp.height / 2 + 8, this.H - bmp.height / 2 - 8);
    const label = `Bubble: ${(spec.text || 'Text').trim().slice(0, 18)}`;
    if (this.objMode) {
      this.makeFloat(bmp, cx, cy, { objectName: label, _own: true });
      this.tool = 'sel';
      this.render();
      this.dirty();
      this.emit();
    } else {
      const L = this.curL();
      this.pushUndo({
        kind: 'layer',
        f: this.fi,
        l: this.li,
        d: L.getContext('2d')!.getImageData(0, 0, this.W, this.H),
      });
      L.getContext('2d')!.drawImage(bmp, cx - bmp.width / 2, cy - bmp.height / 2);
      disposeCanvas(bmp);
      L._d = 1;
      this.render();
      this.dirty();
      this.emit();
    }
    this.toast('Speech bubble placed');
  }

  async addSfxAtCurrentFrame(sfxId: string): Promise<boolean> {
    if (typeof OfflineAudioContext === 'undefined') {
      this.toast('Audio synthesis unavailable in this browser');
      return false;
    }
    try {
      const { blob, label } = await synthesizeSfxBlob(sfxId);
      const url = URL.createObjectURL(blob);
      const el = typeof Audio !== 'undefined' ? new Audio(url) : ({} as HTMLAudioElement);
      el.preload = 'auto';
      el.volume = 1;
      const offset = Math.round((this.ticksAt(this.fi) / Math.max(1, this.fps)) * 100) / 100;
      const clip: AudioTrackClip = {
        id: 'sfx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        name: `${label} @F${this.fi + 1}`,
        blob,
        url,
        el,
        vol: 1,
        offset,
        trim: 0,
        trimEnd: 0,
      };
      if (typeof Audio !== 'undefined') el.onloadedmetadata = () => this.emit();
      this.extraTracks.push(clip);
      this.dirty();
      this.emit();
      this.toast(`Added ${label} at Frame ${this.fi + 1}`);
      return true;
    } catch {
      this.toast('Could not synthesize SFX');
      return false;
    }
  }

  async applyTimedSkitBeats(
    beats: {
      startSec: number;
      endSec: number;
      speaker?: string;
      text: string;
      emotion?: string;
      sfx?: string;
    }[],
    options: { totalDurationSec?: number; keepExistingArtwork?: boolean; addSfx?: boolean } = {},
  ): Promise<{ frameCount: number; sfxCount: number }> {
    this.commitFloat();
    const cleanBeats = [...beats]
      .filter((b) => String(b.text || '').trim().length > 0)
      .sort((a, b) => (Number(a.startSec) || 0) - (Number(b.startSec) || 0));

    if (!cleanBeats.length) {
      throw new Error('No dialogue beats found to build timeline.');
    }

    this.saveStructUndo();
    const fps = Math.max(1, this.fps);
    const keepArtwork = options.keepExistingArtwork !== false;
    const totalSec = Math.max(
      Number(options.totalDurationSec) || 0,
      cleanBeats[cleanBeats.length - 1].endSec || cleanBeats[cleanBeats.length - 1].startSec + 1.2,
    );

    const templateBase = keepArtwork && this.frames[0]
      ? cloneFrame(this.frames[0], this.W, this.H)
      : {
          layers: [makeCanvas(this.W, this.H), makeCanvas(this.W, this.H)],
          meta: [
            { name: 'Background', visible: true, opacity: 1 },
            { name: 'Artwork', visible: true, opacity: 1 },
          ],
          hold: 1,
          fx: null,
        };

    let bubbleLayerIdx = templateBase.meta.findIndex((m) => m.name.toLowerCase() === 'dialogue bubbles');
    if (bubbleLayerIdx < 0) {
      templateBase.layers.push(makeCanvas(this.W, this.H));
      templateBase.meta.push({ name: 'Dialogue Bubbles', visible: true, opacity: 1 });
      bubbleLayerIdx = templateBase.layers.length - 1;
    } else {
      const clearCtx = templateBase.layers[bubbleLayerIdx].getContext('2d')!;
      clearCtx.clearRect(0, 0, this.W, this.H);
      templateBase.layers[bubbleLayerIdx]._objs = [];
      templateBase.layers[bubbleLayerIdx]._d = 0;
    }

    const speakers: string[] = [];
    cleanBeats.forEach((b) => {
      const sp = (b.speaker || '').trim();
      if (sp && !speakers.includes(sp)) speakers.push(sp);
    });
    const multiSpeakers = speakers.length > 1;

    const builtFrames: FrameData[] = [];
    const sfxTargets: { frameIdx: number; sfxId: string }[] = [];

    const firstStartTick = Math.max(0, Math.round((Number(cleanBeats[0].startSec) || 0) * fps));
    if (firstStartTick > 0) {
      const intro = cloneFrame(templateBase, this.W, this.H);
      intro.hold = firstStartTick;
      builtFrames.push(intro);
    }

    for (let i = 0; i < cleanBeats.length; i += 1) {
      const beat = cleanBeats[i];
      const startTick = Math.max(0, Math.round((Number(beat.startSec) || 0) * fps));
      const nextTick =
        i + 1 < cleanBeats.length
          ? Math.max(startTick + 1, Math.round((Number(cleanBeats[i + 1].startSec) || 0) * fps))
          : Math.max(startTick + 1, Math.round(totalSec * fps));
      const holdTicks = Math.max(1, nextTick - startTick);

      const frame = cloneFrame(templateBase, this.W, this.H);
      frame.hold = holdTicks;

      const spName = (beat.speaker || '').trim();
      const speakerIdx = spName ? Math.max(0, speakers.indexOf(spName)) : i % 2;
      const isRightSide = multiSpeakers && speakerIdx % 2 === 1;
      const emo = (beat.emotion || '').toLowerCase();
      const style: SpeechBubbleSpec['style'] =
        emo === 'angry' || emo === 'surprised' || /!{2,}/.test(beat.text) ? 'shout' : 'speech';
      const labelText = multiSpeakers && spName ? `${spName}: ${beat.text.trim()}` : beat.text.trim();

      const bmp = renderSpeechBubbleToCanvas({
        text: labelText,
        style,
        tail: isRightSide ? 'bottom-right' : 'bottom-left',
        fontSize: Math.max(16, Math.min(28, Math.round(this.W / 42))),
        fillColor: '#ffffff',
        strokeColor: '#1b1f2a',
        textColor: '#1b1f2a',
      });

      const targetLayer = frame.layers[bubbleLayerIdx];
      const maxScale = Math.min(1, (this.W * 0.44) / Math.max(1, bmp.width));
      const bx = clamp(
        isRightSide ? this.W * 0.72 : multiSpeakers ? this.W * 0.28 : this.W * 0.52,
        (bmp.width * maxScale) / 2 + 12,
        this.W - (bmp.width * maxScale) / 2 - 12,
      );
      const by = clamp(
        this.H * 0.22,
        (bmp.height * maxScale) / 2 + 12,
        this.H - (bmp.height * maxScale) / 2 - 12,
      );

      if (this.objMode) {
        objsOf(targetLayer).push({
          id: nextOid(),
          name: `Line ${i + 1}: ${beat.text.trim().slice(0, 16)}`,
          bmp,
          w: bmp.width,
          h: bmp.height,
          cx: bx,
          cy: by,
          sx: maxScale,
          sy: maxScale,
          rot: 0,
          alpha: 1,
        });
      } else {
        const g = targetLayer.getContext('2d')!;
        const dw = bmp.width * maxScale;
        const dh = bmp.height * maxScale;
        g.drawImage(bmp, bx - dw / 2, by - dh / 2, dw, dh);
      }
      targetLayer._d = 1;

      const frameIdx = builtFrames.length;
      builtFrames.push(frame);
      if (options.addSfx !== false && beat.sfx && beat.sfx !== 'none') {
        sfxTargets.push({ frameIdx, sfxId: beat.sfx });
      }
    }

    this.frames = builtFrames;
    this.fi = 0;
    this.li = bubbleLayerIdx;

    let sfxCount = 0;
    for (const item of sfxTargets) {
      this.fi = item.frameIdx;
      const added = await this.addSfxAtCurrentFrame(item.sfxId);
      if (added) sfxCount += 1;
    }

    this.fi = 0;
    this.drawWave();
    this.render();
    this.dirty();
    this.emit();
    this.toast(`Synced ${builtFrames.length} comedy beat frames!`);
    return { frameCount: builtFrames.length, sfxCount };
  }

  // Utilities exposed for React UI
  getMemBudget(): number {
    return memBudget();
  }

  // ---------- Universal AI Command Bridge Executor ----------
  async executeAiBundle(
    bundleOrRaw: AiCommandBundle | string,
    opts?: { resetTimeline?: boolean },
  ): Promise<{
    ok: boolean;
    appliedCount: number;
    framesCount: number;
    summary?: string;
    warnings: string[];
    errors: string[];
  }> {
    let commands: AiCommand[];
    let summary: string | undefined;
    const warnings: string[] = [];

    if (typeof bundleOrRaw === 'string') {
      const check = parseAndValidateAiBundle(bundleOrRaw);
      if (!check.ok) {
        return {
          ok: false,
          appliedCount: 0,
          framesCount: this.frames.length,
          summary: check.summary,
          warnings: check.warnings,
          errors: check.errors,
        };
      }
      commands = check.commands;
      summary = check.summary;
      warnings.push(...check.warnings);
    } else {
      commands = bundleOrRaw.commands || [];
      summary = bundleOrRaw.summary;
    }

    if (!commands.length) {
      return {
        ok: false,
        appliedCount: 0,
        framesCount: this.frames.length,
        summary,
        warnings,
        errors: ['No commands to execute.'],
      };
    }

    this.commitFloat();
    this.saveStructUndo();

    if (opts?.resetTimeline) {
      this.frames.forEach((fr) => disposeFrame(fr));
      this.frames = [
        {
          layers: [makeCanvas(this.W, this.H)],
          meta: [{ name: 'Ground', visible: true, opacity: 1 }],
          hold: 1,
          fx: null,
          cam: null,
        },
      ];
      this.fi = 0;
      this.li = 0;
      this.playbackRange = null;
      this.frameSel.clear();
    }

    const prevObjMode = this.objMode;
    const prevW = this.W;
    const prevH = this.H;
    const prevPaperBg = this.paperBg;
    const prevFps = this.fps;
    const prevLoop = this.loop;
    this.objMode = true;
    this.suppressUndo = true;

    let lastObjectId: string | null = null;
    let appliedCount = 0;

    const resolveLayerIdx = (ref: number | string | undefined): number => {
      const cur = this.curF();
      if (ref == null) return this.li;
      if (typeof ref === 'number' && Number.isFinite(ref)) {
        return clamp(Math.round(ref) - 1, 0, cur.layers.length - 1);
      }
      const key = String(ref).trim().toLowerCase();
      const idx = cur.meta.findIndex((m) => m.name.trim().toLowerCase() === key);
      if (idx >= 0) return idx;
      const partial = cur.meta.findIndex((m) => m.name.trim().toLowerCase().includes(key));
      if (partial >= 0) return partial;
      const num = Number(key);
      if (Number.isFinite(num) && num >= 1) return clamp(Math.round(num) - 1, 0, cur.layers.length - 1);
      return this.li;
    };

    const resolveObjectInLayer = (L: LayerCanvas, target: string | number | undefined): SceneNode | null => {
      const objs = L._objs;
      if (!objs || !objs.length) return null;
      if (target == null || String(target).trim().toLowerCase() === 'last') {
        if (lastObjectId) {
          const hit = objs.find((o) => o.id === lastObjectId);
          if (hit) return hit;
        }
        return objs[objs.length - 1];
      }
      if (typeof target === 'number' && Number.isFinite(target)) {
        const idx = clamp(Math.round(target) - 1, 0, objs.length - 1);
        return objs[idx] || null;
      }
      const key = String(target).trim().toLowerCase();
      return (
        objs.find((o) => o.id === target) ||
        objs.find((o) => o.name.trim().toLowerCase() === key) ||
        objs.find((o) => o.name.trim().toLowerCase().includes(key)) ||
        null
      );
    };

    const resolveLook = (preset?: string, override?: Partial<CharacterLook>): CharacterLook => {
      let base: CharacterLook = Object.assign({}, CHAR_DEF);
      if (preset) {
        const key = preset.trim().toLowerCase();
        const found = CHAR_PRESETS.find((c) => c.name.toLowerCase() === key);
        if (found) base = Object.assign(base, found.look);
        else warnings.push(`Unknown character preset "${preset}", using default look.`);
      }
      if (override && typeof override === 'object') {
        Object.assign(base, override);
      }
      return base;
    };

    const normalizeAlpha = (val: number | undefined, fallback = 1): number => {
      if (val == null || !Number.isFinite(val)) return fallback;
      if (val > 1) return clamp(val / 100, 0, 1);
      return clamp(val, 0, 1);
    };

    const cloneFrameWithoutNode = (f: FrameData, layerIdx: number, excludeObjId: string): FrameData => ({
      layers: f.layers.map((srcL, k) => {
        const c = cloneLayer(srcL, this.W, this.H);
        if (k === layerIdx && c._objs) {
          c._objs = c._objs.filter((o) => o.id !== excludeObjId);
        }
        return c;
      }),
      meta: cloneMetaList(f.meta),
      hold: 1,
      fx: null,
    });

    const jumpToCmdFrame = (frameOpt?: number) => {
      if (frameOpt == null || !Number.isFinite(frameOpt)) return;
      const idx = clamp(Math.round(frameOpt) - 1, 0, this.frames.length - 1);
      this.fi = idx;
      this.li = clamp(this.li, 0, this.curF().layers.length - 1);
    };

    try {
      for (const cmd of commands) {
        switch (cmd.op) {
          case 'set_canvas': {
            if (cmd.fps != null) this.fps = clamp(Math.round(cmd.fps), 1, 60);
            if (cmd.loop != null) this.loop = !!cmd.loop;
            if (cmd.width != null || cmd.height != null || cmd.paperBg != null) {
              const nw = cmd.width != null ? clamp(Math.round(cmd.width), 160, 3840) : this.W;
              const nh = cmd.height != null ? clamp(Math.round(cmd.height), 160, 2160) : this.H;
              const bg = cmd.paperBg || this.paperBg;
              if (nw !== this.W || nh !== this.H) {
                this.setCanvasSizeAndBg(nw, nh, 'center', bg);
              } else if (cmd.paperBg && cmd.paperBg !== this.paperBg) {
                this.paperBg = bg;
                this.drawPaper();
              }
            }
            appliedCount++;
            break;
          }

          case 'select_frame': {
            const idx = clamp(Math.round(cmd.frame) - 1, 0, this.frames.length - 1);
            if (Math.round(cmd.frame) - 1 !== idx) {
              warnings.push(`select_frame ${cmd.frame} clamped to frame ${idx + 1}.`);
            }
            this.fi = idx;
            this.li = clamp(this.li, 0, this.curF().layers.length - 1);
            appliedCount++;
            break;
          }

          case 'add_frame': {
            const count = clamp(Math.round(cmd.count ?? 1), 1, 120);
            if (cmd.afterFrame != null) {
              this.fi = clamp(Math.round(cmd.afterFrame) - 1, 0, this.frames.length - 1);
            }
            for (let i = 0; i < count; i++) {
              if (cmd.duplicate) {
                this.frames.splice(this.fi + 1, 0, cloneFrame(this.frames[this.fi], this.W, this.H));
                this.fi += 1;
              } else {
                const ref = this.curF();
                this.frames.splice(this.fi + 1, 0, {
                  layers: ref.meta.map(() => makeCanvas(this.W, this.H)),
                  meta: cloneMetaList(ref.meta),
                  hold: clamp(Math.round(cmd.hold ?? 1), 1, 24),
                  fx: null,
                });
                this.fi += 1;
              }
              if (cmd.hold != null) this.frames[this.fi].hold = clamp(Math.round(cmd.hold), 1, 24);
            }
            appliedCount++;
            break;
          }

          case 'delete_frame': {
            if (this.frames.length <= 1) {
              warnings.push('Skipped delete_frame: timeline must keep at least 1 frame.');
            } else {
              const idx = cmd.frame != null ? clamp(Math.round(cmd.frame) - 1, 0, this.frames.length - 1) : this.fi;
              const [removed] = this.frames.splice(idx, 1);
              disposeFrame(removed);
              this.fi = clamp(this.fi, 0, this.frames.length - 1);
              this.li = clamp(this.li, 0, this.curF().layers.length - 1);
              this.clampLoopRange();
            }
            appliedCount++;
            break;
          }

          case 'clear_frame': {
            const idx = cmd.frame != null ? clamp(Math.round(cmd.frame) - 1, 0, this.frames.length - 1) : this.fi;
            const f = this.frames[idx];
            if (f) {
              const old = f.layers;
              f.layers = f.meta.map(() => makeCanvas(this.W, this.H));
              old.forEach((L) => disposeLayer(L));
              f.fx = null;
              f.cam = null;
            }
            appliedCount++;
            break;
          }

          case 'set_hold': {
            const idx = cmd.frame != null ? clamp(Math.round(cmd.frame) - 1, 0, this.frames.length - 1) : this.fi;
            const f = this.frames[idx];
            if (f) f.hold = clamp(Math.round(cmd.hold), 1, 24);
            appliedCount++;
            break;
          }

          case 'add_layer': {
            const name = (cmd.name || `Layer ${this.curF().layers.length + 1}`).trim();
            const list = cmd.allFrames !== false ? this.frames : [this.curF()];
            list.forEach((f) => {
              f.layers.push(makeCanvas(this.W, this.H));
              f.meta.push({ name, visible: true, opacity: 1 });
            });
            this.li = this.curF().layers.length - 1;
            appliedCount++;
            break;
          }

          case 'select_layer': {
            this.li = resolveLayerIdx(cmd.layer);
            appliedCount++;
            break;
          }

          case 'set_layer': {
            const idx = resolveLayerIdx(cmd.layer);
            const curM = this.curF().meta[idx];
            if (curM) {
              if (cmd.name) {
                const clean = cmd.name.trim();
                this.frames.forEach((f) => {
                  if (f.meta[idx]) f.meta[idx].name = clean;
                });
              }
              if (cmd.visible != null) curM.visible = !!cmd.visible;
              if (cmd.opacity != null) curM.opacity = clamp(cmd.opacity, 0, 100) / 100;
              if (cmd.blendMode) {
                this.frames.forEach((f) => {
                  if (f.meta[idx]) f.meta[idx].blendMode = cmd.blendMode;
                });
              }
            }
            appliedCount++;
            break;
          }

          case 'draw_shape': {
            jumpToCmdFrame(cmd.frame);
            let a: Point;
            let b: Point;
            if (cmd.x1 != null && cmd.y1 != null && cmd.x2 != null && cmd.y2 != null) {
              a = { x: cmd.x1, y: cmd.y1 };
              b = { x: cmd.x2, y: cmd.y2 };
            } else {
              const cx = cmd.x ?? this.W / 2;
              const cy = cmd.y ?? this.H / 2;
              if (cmd.shape === 'line') {
                const lw = cmd.w ?? 200;
                const lh = cmd.h ?? 0;
                a = { x: cx - lw / 2, y: cy - lh / 2 };
                b = { x: cx + lw / 2, y: cy + lh / 2 };
              } else {
                const rw = Math.max(4, cmd.w ?? 140);
                const rh = Math.max(4, cmd.h ?? 100);
                a = { x: cx - rw / 2, y: cy - rh / 2 };
                b = { x: cx + rw / 2, y: cy + rh / 2 };
              }
            }
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const fillColor = cmd.fillColor || this.fillColor;
            const strokeColor = cmd.color || this.color;
            const fill = cmd.shape === 'line' ? false : cmd.fill ?? (cmd.fillColor != null ? true : this.fillShape);
            const stroke = cmd.shape === 'line' ? true : cmd.stroke ?? (fill ? false : true);
            const size = clamp(cmd.strokeWidth ?? this.penState.size, 1, 80);
            const sh: ShapeSpec = {
              t: cmd.shape,
              a: { x: a.x - mx, y: a.y - my },
              b: { x: b.x - mx, y: b.y - my },
              size,
              color: strokeColor,
              fill,
              fillColor,
              stroke,
              cx0: mx,
              cy0: my,
            };
            const res = renderShapeToBitmap(sh);
            if (res) {
              const label =
                cmd.name?.trim() || (cmd.shape === 'line' ? 'Line' : cmd.shape === 'rect' ? 'Rectangle' : 'Ellipse');
              const outline =
                cmd.outlineWidth && cmd.outlineWidth > 0
                  ? { color: cmd.outlineColor || '#1b1f2a', width: clamp(Math.round(cmd.outlineWidth), 1, 24) }
                  : null;
              const node = this.addObject(label, res.bmp, mx + res.cx0, my + res.cy0, {
                alpha: normalizeAlpha(cmd.alpha, 1),
                rot: ((cmd.rotDeg ?? 0) * Math.PI) / 180,
                shape: sh,
                outline,
              });
              lastObjectId = node.id;
            }
            appliedCount++;
            break;
          }

          case 'draw_stroke': {
            jumpToCmdFrame(cmd.frame);
            const pts = cmd.points.map(([x, y]) => ({ x, y }));
            if (pts.length >= 2) {
              const tmp = makeCanvas(this.W, this.H);
              const g = tmp.getContext('2d')!;
              const size = clamp(cmd.size ?? this.penState.size, 1, 80);
              const color = cmd.color || this.color;
              const brush = cmd.brush || 'round';
              if (cmd.closed || cmd.fill) {
                g.beginPath();
                g.moveTo(pts[0].x, pts[0].y);
                for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
                if (cmd.closed || cmd.fill) g.closePath();
                if (cmd.fill) {
                  g.fillStyle = cmd.fillColor || color;
                  g.fill();
                }
                if (cmd.stroke !== false || !cmd.fill) {
                  g.strokeStyle = color;
                  g.lineWidth = size;
                  g.lineCap = 'round';
                  g.lineJoin = 'round';
                  g.stroke();
                }
              } else {
                for (let i = 1; i < pts.length; i++) {
                  brushSeg(g, pts[i - 1], pts[i], size, color, brush);
                }
              }
              const tr = trimBitmap(tmp);
              disposeCanvas(tmp);
              if (tr) {
                const outline =
                  cmd.outlineWidth && cmd.outlineWidth > 0
                    ? { color: cmd.outlineColor || '#1b1f2a', width: clamp(Math.round(cmd.outlineWidth), 1, 24) }
                    : null;
                const node = this.addObject(cmd.name?.trim() || 'Path', tr.c, tr.x0 + tr.c.width / 2, tr.y0 + tr.c.height / 2, {
                  alpha: normalizeAlpha(cmd.alpha, 1),
                  outline,
                });
                lastObjectId = node.id;
              }
            }
            appliedCount++;
            break;
          }

          case 'add_text': {
            jumpToCmdFrame(cmd.frame);
            const spec: TextSpec = {
              text: cmd.text,
              fontSize: clamp(Math.round(cmd.fontSize ?? 40), 10, 220),
              fontFamily: cmd.fontFamily || 'Inter, system-ui, sans-serif',
              bold: cmd.bold ?? true,
              italic: cmd.italic ?? false,
              align: cmd.align || 'center',
              color: cmd.color || this.color,
              outlineColor: cmd.outlineColor || '#1b1f2a',
              outlineWidth: cmd.outlineWidth ?? 0,
            };
            const rendered = renderTextToBitmap(spec);
            if (rendered) {
              const cx = cmd.x != null ? cmd.x : this.W / 2;
              const cy = cmd.y != null ? cmd.y : this.H / 2;
              const node = this.addObject(
                cmd.name?.trim() || `Text: ${spec.text.split(/\r?\n/)[0].slice(0, 14)}`,
                rendered.bmp,
                cx,
                cy,
                {
                  alpha: normalizeAlpha(cmd.alpha, 1),
                  rot: ((cmd.rotDeg ?? 0) * Math.PI) / 180,
                  textSpec: spec,
                },
              );
              lastObjectId = node.id;
            }
            appliedCount++;
            break;
          }

          case 'add_bubble': {
            jumpToCmdFrame(cmd.frame);
            const spec: SpeechBubbleSpec = {
              text: cmd.text,
              style: cmd.style || 'speech',
              tail: cmd.tail || 'bottom-left',
              fontSize: clamp(Math.round(cmd.fontSize ?? 20), 12, 72),
              fillColor: cmd.fillColor || '#ffffff',
              strokeColor: cmd.strokeColor || '#1b1f2a',
              textColor: cmd.textColor || '#1b1f2a',
            };
            const bmp = renderSpeechBubbleToCanvas(spec);
            const padX = Math.min(bmp.width / 2 + 4, this.W / 2);
            const padY = Math.min(bmp.height / 2 + 4, this.H / 2);
            const cx = cmd.x != null ? clamp(cmd.x, padX, Math.max(padX, this.W - padX)) : this.W / 2;
            const cy = cmd.y != null ? clamp(cmd.y, padY, Math.max(padY, this.H - padY)) : this.H * 0.32;
            const node = this.addObject(cmd.name?.trim() || `Bubble: ${spec.text.slice(0, 16)}`, bmp, cx, cy, {
              alpha: normalizeAlpha((cmd as { alpha?: number }).alpha, 1),
            });
            lastObjectId = node.id;
            appliedCount++;
            break;
          }

          case 'edit_object': {
            jumpToCmdFrame(cmd.frame);
            const layerIdx = resolveLayerIdx(cmd.layer);
            const L = this.curF().layers[layerIdx];
            const node = resolveObjectInLayer(L, cmd.target);
            if (!node) {
              warnings.push(`edit_object: Could not find "${cmd.target}" on Frame ${this.fi + 1}.`);
              break;
            }
            lastObjectId = node.id;
            if (cmd.name) node.name = cmd.name.trim();
            if (cmd.x != null) node.cx = cmd.x;
            if (cmd.y != null) node.cy = cmd.y;
            if (cmd.dx != null) node.cx += cmd.dx;
            if (cmd.dy != null) node.cy += cmd.dy;
            if (cmd.sx != null) node.sx = cmd.sx;
            if (cmd.sy != null) node.sy = cmd.sy;
            if (cmd.w != null && node.w > 0) node.sx = Math.max(0.05, cmd.w / node.w) * Math.sign(node.sx || 1);
            if (cmd.h != null && node.h > 0) node.sy = Math.max(0.05, cmd.h / node.h) * Math.sign(node.sy || 1);
            if (cmd.rotDeg != null) node.rot = (cmd.rotDeg * Math.PI) / 180;
            if (cmd.alpha != null) node.alpha = normalizeAlpha(cmd.alpha, node.alpha);

            if (node.shape && !node.kids && (cmd.color || cmd.fillColor || cmd.fill != null || cmd.stroke != null || cmd.strokeWidth != null)) {
              if (cmd.color) node.shape.color = cmd.color;
              if (cmd.fillColor) node.shape.fillColor = cmd.fillColor;
              if (cmd.fill != null) node.shape.fill = node.shape.t === 'line' ? false : cmd.fill;
              if (cmd.stroke != null) node.shape.stroke = node.shape.t === 'line' ? true : cmd.stroke;
              if (cmd.strokeWidth != null) node.shape.size = clamp(cmd.strokeWidth, 1, 80);
              const ren = renderShapeToBitmap(node.shape);
              if (ren) {
                node.bmp = ren.bmp;
                node.w = ren.w;
                node.h = ren.h;
                node._outCache = null;
              }
            } else if (node.textSpec && !node.kids && (cmd.color || cmd.outlineColor || cmd.outlineWidth != null)) {
              if (cmd.color) node.textSpec.color = cmd.color;
              if (cmd.outlineColor) node.textSpec.outlineColor = cmd.outlineColor;
              if (cmd.outlineWidth != null) node.textSpec.outlineWidth = Math.max(0, cmd.outlineWidth);
              const ren = renderTextToBitmap(node.textSpec);
              if (ren) {
                node.bmp = ren.bmp;
                node.w = ren.w;
                node.h = ren.h;
                node._outCache = null;
              }
            } else if (cmd.color && !node.kids) {
              node.bmp = recolorCanvas(node.bmp, cmd.color);
              node._outCache = null;
            }

            if (cmd.outlineWidth != null || cmd.outlineColor) {
              if (cmd.outlineWidth === 0) {
                node.outline = null;
              } else {
                node.outline = {
                  color: cmd.outlineColor || node.outline?.color || '#1b1f2a',
                  width: clamp(Math.round(cmd.outlineWidth ?? node.outline?.width ?? 3), 1, 24),
                };
              }
              node._outCache = null;
            }

            if (cmd.zOrder && L._objs) {
              const arr = L._objs;
              const curIdx = arr.indexOf(node);
              if (curIdx >= 0) {
                arr.splice(curIdx, 1);
                if (cmd.zOrder === 'front') arr.push(node);
                else if (cmd.zOrder === 'back') arr.unshift(node);
                else if (cmd.zOrder === 'forward') arr.splice(Math.min(arr.length, curIdx + 1), 0, node);
                else arr.splice(Math.max(0, curIdx - 1), 0, node);
              }
            }
            L._d = 1;
            appliedCount++;
            break;
          }

          case 'delete_object': {
            jumpToCmdFrame(cmd.frame);
            const layerIdx = resolveLayerIdx(cmd.layer);
            const L = this.curF().layers[layerIdx];
            const node = resolveObjectInLayer(L, cmd.target);
            if (!node || !L._objs) {
              warnings.push(`delete_object: Could not find "${cmd.target}" on Frame ${this.fi + 1}.`);
            } else {
              L._objs = L._objs.filter((o) => o.id !== node.id);
              if (lastObjectId === node.id) lastObjectId = null;
              L._d = 1;
            }
            appliedCount++;
            break;
          }

          case 'tween_object': {
            jumpToCmdFrame(cmd.frame);
            const layerIdx = resolveLayerIdx(cmd.layer);
            const startFi = this.fi;
            const L = this.curF().layers[layerIdx];
            const baseNode = resolveObjectInLayer(L, cmd.target);
            if (!baseNode) {
              warnings.push(`tween_object: Could not find "${cmd.target ?? 'last'}" on Frame ${startFi + 1}.`);
              break;
            }
            lastObjectId = baseNode.id;
            const n = clamp(Math.round(cmd.frames), 1, 240);
            const a = {
              cx: baseNode.cx,
              cy: baseNode.cy,
              sx: baseNode.sx,
              sy: baseNode.sy,
              rot: baseNode.rot,
              alpha: baseNode.alpha,
            };
            const to = cmd.to;
            const targetCx = to.x != null ? to.x : to.dx != null ? a.cx + to.dx : a.cx;
            const targetCy = to.y != null ? to.y : to.dy != null ? a.cy + to.dy : a.cy;
            const targetSx =
              to.sx != null ? to.sx : to.w != null && baseNode.w > 0 ? (to.w / baseNode.w) * Math.sign(a.sx || 1) : a.sx;
            const targetSy =
              to.sy != null ? to.sy : to.h != null && baseNode.h > 0 ? (to.h / baseNode.h) * Math.sign(a.sy || 1) : a.sy;
            const targetRot = to.rotDeg != null ? (to.rotDeg * Math.PI) / 180 : a.rot;
            const targetAlpha = to.alpha != null ? normalizeAlpha(to.alpha, a.alpha) : a.alpha;

            let ctrl: Point | null = null;
            if (cmd.arc && typeof cmd.arc === 'object') {
              ctrl = { x: cmd.arc.x, y: cmd.arc.y };
            } else if (cmd.arc === true) {
              const mx = (a.cx + targetCx) / 2;
              const my = (a.cy + targetCy) / 2;
              const dx = targetCx - a.cx;
              const dy = targetCy - a.cy;
              const len = Math.hypot(dx, dy);
              ctrl =
                len > 4
                  ? { x: mx + (dy / len) * Math.min(140, Math.max(40, len * 0.28)), y: my - (dx / len) * Math.min(140, Math.max(40, len * 0.28)) }
                  : { x: mx, y: my - 60 };
            }

            const easeId = cmd.ease && EASE_MAP[cmd.ease] ? cmd.ease : 'inout';
            const ez = EASE_MAP[easeId] || EASE_MAP.inout;
            const srcFrame = this.frames[startFi];

            while (this.frames.length <= startFi + n) {
              this.frames.push(cloneFrameWithoutNode(srcFrame, layerIdx, baseNode.id));
            }

            const baseClone = cloneNode(baseNode);
            for (let k = 0; k <= n; k++) {
              const u = ez(k / n);
              let cx = a.cx + (targetCx - a.cx) * u;
              let cy = a.cy + (targetCy - a.cy) * u;
              if (ctrl) {
                const inv = 1 - u;
                cx = inv * inv * a.cx + 2 * inv * u * ctrl.x + u * u * targetCx;
                cy = inv * inv * a.cy + 2 * inv * u * ctrl.y + u * u * targetCy;
              }
              const obj = Object.assign(cloneNode(baseClone), {
                cx,
                cy,
                sx: a.sx + (targetSx - a.sx) * u,
                sy: a.sy + (targetSy - a.sy) * u,
                rot: a.rot + (targetRot - a.rot) * u,
                alpha: clamp(a.alpha + (targetAlpha - a.alpha) * u, 0, 1),
              });
              const dst = this.frames[startFi + k].layers[layerIdx];
              const arr = objsOf(dst);
              const existingIdx = arr.findIndex((o) => o.id === baseNode.id);
              if (existingIdx >= 0) arr[existingIdx] = obj;
              else arr.push(obj);
              dst._d = 1;
            }
            this.fi = startFi + n;
            this.li = layerIdx;
            appliedCount++;
            break;
          }

          case 'place_character': {
            jumpToCmdFrame(cmd.frame);
            const look = resolveLook(cmd.preset, cmd.look);
            let pose: CharacterPose = Object.assign({}, POSE0);
            if (typeof cmd.pose === 'string') {
              const key = cmd.pose.trim().toLowerCase();
              const matchKey = Object.keys(CHAR_POSES).find((k) => k.toLowerCase() === key || k.toLowerCase().includes(key));
              if (matchKey) Object.assign(pose, CHAR_POSES[matchKey]);
              else warnings.push(`Unknown character pose "${cmd.pose}", using default stance.`);
            } else if (cmd.pose && typeof cmd.pose === 'object') {
              Object.assign(pose, cmd.pose);
            }
            const x = cmd.x ?? this.W / 2;
            const y = cmd.y ?? this.H * 0.85;
            const sc = clamp(cmd.scale ?? 0.95, 0.2, 3);
            const effectiveProp = cmd.prop !== undefined ? cmd.prop : typeof pose.prop === 'string' ? pose.prop : undefined;
            const propArg = effectiveProp && effectiveProp !== 'none' ? { k: effectiveProp, on: effectiveProp === 'radioon', pg: 0 } : null;
            const L = this.curL();
            const beforeCount = (L._objs || []).length;
            this.placeCharOn(this.curF(), this.li, look, pose, x, y, sc, propArg);
            releaseCharScratch();
            const arr = L._objs || [];
            if (arr.length > beforeCount) {
              const added = arr[beforeCount];
              if (cmd.name) added.name = cmd.name.trim();
              lastObjectId = added.id;
            }
            appliedCount++;
            break;
          }

          case 'walk_character': {
            jumpToCmdFrame(cmd.frame);
            const look = resolveLook(cmd.preset, cmd.look);
            const x1 = cmd.x1 ?? this.W * 0.2;
            const x2 = cmd.x2 ?? this.W * 0.8;
            const y = cmd.y ?? this.H * 0.85;
            const sc = clamp(cmd.scale ?? 0.95, 0.2, 3);
            const n = clamp(Math.round(cmd.frames ?? 16), 2, 120);
            const run = !!cmd.run;
            const basePo: CharacterPose = Object.assign({}, POSE0, {
              eyes: cmd.eyes || POSE0.eyes,
              mouth: cmd.mouth || POSE0.mouth,
            });
            await this.charWalk(look, basePo, x1, x2, y, sc, n, run);
            appliedCount++;
            break;
          }

          case 'place_rig': {
            const defaultRig: RigState = {
              x: cmd.rig?.x ?? this.W / 2,
              gy: cmd.rig?.gy ?? this.H * 0.84,
              f: 1,
              lean: 0,
              hd: 0,
              thN: 0.08,
              knN: -0.1,
              thF: -0.08,
              knF: -0.1,
              uaN: 0.2,
              elN: 0.25,
              uaF: -0.15,
              elF: 0.25,
              lift: 0,
              legLen: 64,
              armLen: 52,
              torsoLen: 72,
              headSize: 22,
            };
            const merged = Object.assign(defaultRig, cmd.rig || {});
            const L = this.curL();
            const beforeCount = (L._objs || []).length;
            this.rigPlace(merged);
            const arr = L._objs || [];
            if (arr.length > beforeCount) lastObjectId = arr[arr.length - 1].id;
            appliedCount++;
            break;
          }

          case 'run_script': {
            const look = resolveLook(cmd.preset, cmd.look);
            const hold = clamp(Math.round(cmd.hold ?? 2), 1, 6);
            const replaceAll = cmd.replaceAll ?? false;
            const res = await this.buildFromScript(
              { fps: cmd.fps, background: cmd.background, actions: cmd.actions },
              look,
              hold,
              replaceAll,
            );
            if (res.warn.length) warnings.push(...res.warn);
            appliedCount++;
            break;
          }

          case 'set_camera': {
            const idx = cmd.frame != null ? clamp(Math.round(cmd.frame) - 1, 0, this.frames.length - 1) : this.fi;
            const f = this.frames[idx];
            if (f) {
              f.cam = cmd.clear
                ? null
                : {
                    x: Number(cmd.x ?? this.W / 2),
                    y: Number(cmd.y ?? this.H / 2),
                    z: clamp(Number(cmd.z ?? 1), 0.25, 4),
                    e: cmd.ease || 'inout',
                  };
            }
            appliedCount++;
            break;
          }

          case 'set_fx': {
            const prevFi = this.fi;
            const idx = cmd.frame != null ? clamp(Math.round(cmd.frame) - 1, 0, this.frames.length - 1) : this.fi;
            this.fi = idx;
            if (cmd.reset) {
              this.resetFrameFx();
            } else {
              const patch: Partial<FrameFx> = {};
              if (cmd.bri != null) patch.bri = clamp(cmd.bri, 0, 300);
              if (cmd.con != null) patch.con = clamp(cmd.con, 0, 300);
              if (cmd.sat != null) patch.sat = clamp(cmd.sat, 0, 300);
              if (cmd.hue != null) patch.hue = clamp(cmd.hue, -180, 180);
              if (cmd.blur != null) patch.blur = clamp(cmd.blur, 0, 30);
              if (cmd.fxOpacity != null) patch.op = clamp(cmd.fxOpacity, 0, 100);
              if (cmd.rot != null) patch.rot = clamp(cmd.rot, -180, 180);
              if (cmd.zoom != null) patch.zoom = clamp(cmd.zoom, 25, 300);
              if (cmd.fh != null) patch.fh = cmd.fh ? 1 : 0;
              if (cmd.fv != null) patch.fv = cmd.fv ? 1 : 0;
              if (cmd.inv != null) patch.inv = cmd.inv ? 1 : 0;
              this.setFrameFx(patch);
              if (cmd.applyAll) {
                const src = cloneFx(this.curF().fx);
                this.frames.forEach((fr) => {
                  fr.fx = cloneFx(src);
                });
              }
            }
            if (cmd.frame != null) this.fi = prevFi;
            appliedCount++;
            break;
          }

          case 'add_sfx': {
            const prevFi = this.fi;
            if (cmd.frame != null) {
              this.fi = clamp(Math.round(cmd.frame) - 1, 0, this.frames.length - 1);
            }
            const ok = await this.addSfxAtCurrentFrame(cmd.sfxId);
            if (!ok) warnings.push(`Skipped SFX "${cmd.sfxId}": audio synthesis unavailable.`);
            if (cmd.frame != null) this.fi = prevFi;
            appliedCount++;
            break;
          }
        }
      }
    } catch (err) {
      // Restore pre-batch snapshot so broken execution never corrupts the project
      const saved = this.undoStack.pop();
      if (saved && saved.kind === 'struct' && saved.frames.length > 0) {
        this.frames.forEach((f) => disposeFrame(f));
        this.frames = saved.frames;
        this.fi = clamp(saved.fi, 0, this.frames.length - 1);
        this.li = clamp(saved.li, 0, this.curF().layers.length - 1);
      }
      const sizeChanged = this.W !== prevW || this.H !== prevH;
      this.W = prevW;
      this.H = prevH;
      this.paperBg = prevPaperBg;
      this.fps = prevFps;
      this.loop = prevLoop;
      if (sizeChanged) this.resizeCanvasStack();
      else this.drawPaper();
      this.render();
      this.emit();
      return {
        ok: false,
        appliedCount,
        framesCount: this.frames.length,
        summary,
        warnings,
        errors: [(err as Error).message || 'Unexpected error executing AI commands'],
      };
    } finally {
      this.objMode = prevObjMode;
      this.suppressUndo = false;
    }

    this.render();
    this.dirty();
    this.emit();
    this.toast(`AI Bridge applied ${appliedCount} step${appliedCount === 1 ? '' : 's'}!`);

    return {
      ok: true,
      appliedCount,
      framesCount: this.frames.length,
      summary,
      warnings,
      errors: [],
    };
  }
}

export { BASE_SWATCHES };
