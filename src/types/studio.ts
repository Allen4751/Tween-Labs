export type ToolId =
  | 'sel'
  | 'pen'
  | 'eraser'
  | 'curve'
  | 'bspline'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'text'
  | 'bubble'
  | 'fill'
  | 'pick'
  | 'lasso'
  | 'marq'
  | 'hand';

export type BrushId = 'round' | 'pencil' | 'soft' | 'chalk' | 'chisel' | 'calli' | 'marker' | 'highlighter';

export type EasingId =
  | 'linear'
  | 'inout'
  | 'in'
  | 'out'
  | 'back'
  | 'bounce'
  | 'elastic'
  | 'custom';

export type LayerBlendMode = 'source-over' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten';

export type PaperBgMode = 'white' | 'cream' | 'slate' | 'checker';

export type BgFitMode = 'cover' | 'contain' | 'stretch';

export type GridMode = 'off' | 'grid' | 'thirds';

export type WaveformStyle = 'bars' | 'line' | 'mirrored';

export interface PlaybackRange {
  startFrame: number;
  endFrame: number;
}

export type ThemeMode = 'dark' | 'light';

export interface ExportProgressState {
  label: string;
  pct: number;
  detail?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface OutlineSpec {
  color: string;
  width: number;
}

export interface ShapeSpec {
  t: 'line' | 'rect' | 'ellipse' | 'curve' | 'bspline';
  a: Point;
  b: Point;
  size: number;
  color: string;
  fill: boolean;
  fillColor?: string;
  stroke?: boolean;
  cx0: number;
  cy0: number;
  closed?: boolean;
  curveAnchors?: CurveAnchor[];
  bsplineNodes?: BSplineNode[];
}

export interface TextSpec {
  text: string;
  fontSize: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  color: string;
  outlineColor?: string;
  outlineWidth?: number;
}

export type ShadowKind = 'drop' | 'cast';

export interface ObjectShadowSpec {
  enabled: boolean;
  kind: ShadowKind;
  color: string;
  opacity: number;
  blur: number;
  offsetX: number;
  offsetY: number;
  scaleY: number;
  skewX: number;
}

export interface LayerObjectSummary {
  id: string;
  name: string;
  kind: 'shape' | 'text' | 'group' | 'art';
  locked: boolean;
  hasShadow: boolean;
  shadowKind?: ShadowKind;
  selected: boolean;
}

export interface SceneNode {
  id: string;
  name: string;
  bmp: HTMLCanvasElement & { _url?: string; _shared?: boolean };
  w: number;
  h: number;
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  rot: number;
  alpha: number;
  shape?: ShapeSpec | null;
  textSpec?: TextSpec | null;
  outline?: OutlineSpec | null;
  shadow?: ObjectShadowSpec | null;
  locked?: boolean;
  _outCache?: { key: string; bmp: HTMLCanvasElement } | null;
  _shadowCache?: { key: string; bmp: HTMLCanvasElement; src?: HTMLCanvasElement; pad?: number } | null;
  kids?: SceneNode[] | null;
  bx?: number;
  by?: number;
  temp?: boolean;
}

export type LayerCanvas = HTMLCanvasElement & {
  _d?: number;
  _png?: string;
  _objs?: SceneNode[];
  _blank?: boolean;
};

export interface LayerMeta {
  name: string;
  visible: boolean;
  opacity?: number;
  depth?: number;
  locked?: boolean;
  object?: boolean;
  groupId?: string | null;
  groupName?: string | null;
  blendMode?: LayerBlendMode;
}

export interface SpeechBubbleSpec {
  text: string;
  style: 'speech' | 'thought' | 'shout' | 'caption';
  tail: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
  fontSize: number;
  fillColor: string;
  strokeColor: string;
  textColor: string;
}

export interface SavedAsset {
  id: string;
  kind: 'object' | 'character';
  name: string;
  thumbUrl: string;
  w: number;
  h: number;
  look?: CharacterLook;
  pose?: CharacterPose;
  createdAt: number;
}

export interface CurveAnchor {
  x: number;
  y: number;
  hx?: number;
  hy?: number;
}

export interface BSplineNode {
  x: number;
  y: number;
  corner?: boolean;
}

export interface FrameFx {
  bri: number;
  con: number;
  sat: number;
  hue: number;
  blur: number;
  op: number;
  rot: number;
  zoom: number;
  fh: number;
  fv: number;
  inv: number;
}

export interface CameraKey {
  x: number;
  y: number;
  z: number;
  e: string;
}

export interface FrameGroup {
  id: string;
  name: string;
  collapsed?: boolean;
  hidden?: boolean;
  opacity: number;
  repeat: number;
}

export interface FrameData {
  layers: LayerCanvas[];
  meta: LayerMeta[];
  hold: number;
  fx: FrameFx | null;
  cam?: CameraKey | null;
  groupId?: string | null;
}

export interface FloatingSelection {
  bmp: HTMLCanvasElement;
  w: number;
  h: number;
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  rot: number;
  alpha: number;
  frame: FrameData;
  li: number;
  objectId: string;
  objectName: string;
  shape?: ShapeSpec | null;
  textSpec?: TextSpec | null;
  outline?: OutlineSpec | null;
  shadow?: ObjectShadowSpec | null;
  locked?: boolean;
  _outCache?: { key: string; bmp: HTMLCanvasElement } | null;
  _shadowCache?: { key: string; bmp: HTMLCanvasElement; src?: HTMLCanvasElement; pad?: number } | null;
  kids?: SceneNode[] | null;
  bx?: number;
  by?: number;
  temp?: boolean;
  zi?: number | null;
  rasterLift?: boolean;
  _own?: boolean;
  pivot?: { u: number; v: number } | null;
  start: { cx: number; cy: number; sx: number; sy: number; rot: number; alpha?: number; w?: number; h?: number; shadow?: ObjectShadowSpec | null };
}

export interface AudioTrackClip {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  el: HTMLAudioElement;
  vol: number;
  muted?: boolean;
  solo?: boolean;
  fadeIn?: number;
  fadeOut?: number;
  offset: number;
  trim: number;
  trimEnd: number;
  duration?: number;
  envelope?: Float32Array | null;
  envelopeRate?: number;
  _delayTimer?: ReturnType<typeof setTimeout> | null;
  _endTimer?: ReturnType<typeof setTimeout> | null;
}

export interface ProjectMeta {
  id: string;
  name: string;
  updated: number;
  thumb: string;
  frames: number;
  bytes: number;
}

export type CharacterHairstyle =
  | 'sweep'
  | 'crop'
  | 'bob'
  | 'long'
  | 'bun'
  | 'curly'
  | 'buzz'
  | 'none'
  // Legacy values from saved characters / AI bundles.
  | 'tuft'
  | 'short';

export interface CharacterLook {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes: string;
  frame: string;
  /** Accent used for outfit details, cap, scarf and shoe trim. */
  accent?: string;
  eyeColor?: string;
  outfit?: 'tee' | 'hoodie' | 'jacket' | 'sweater';
  accessory?: 'none' | 'cap' | 'headphones' | 'scarf';
  facialHair?: 'none' | 'beard' | 'mustache' | 'goatee';
  h: number;
  bw: number;
  belly: number;
  hs: number;
  al: number;
  at: number;
  ll: number;
  lt: number;
  chin: number;
  nose: number;
  glasses: number;
  hairstyle: CharacterHairstyle;
}

export interface CharacterPose {
  view: 'side' | 'front';
  dir: number;
  t: number;
  hd: number;
  aA: [number, number];
  aB: [number, number];
  lA: [number, number];
  lB: [number, number];
  eyes: string;
  mouth: string;
  brow: number;
  lx: number;
  ly: number;
  fs: number;
  air: number;
  tv: number;
  prop: string;
  pg: number;
}

export interface SavedPose {
  n: string;
  p: CharacterPose;
}

export interface RigState {
  x: number;
  gy: number;
  f: number;
  lean: number;
  hd: number;
  thN: number;
  knN: number;
  thF: number;
  knF: number;
  uaN: number;
  elN: number;
  uaF: number;
  elF: number;
  lift: number;
  legLen: number;
  armLen: number;
  torsoLen: number;
  headSize: number;
}

export interface VideoImportInfo {
  name: string;
  duration: number;
  videoWidth: number;
  videoHeight: number;
  maxFrames: number;
  estMbPerFrame: number;
  memBudgetMb: number;
  usedMb: number;
}

export interface SelectionPropsSnapshot {
  objectName: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotDeg: number;
  alphaPct: number;
  isGroup: boolean;
  isTempGroup: boolean;
  kidCount: number;
  hasShape: boolean;
  shapeType?: ShapeSpec['t'] | null;
  shapeClosed?: boolean;
  shapeEditable: boolean;
  shapeSize: number;
  shapeFill: boolean;
  shapeStroke: boolean;
  shapeColor: string;
  shapeFillColor: string;
  hasText: boolean;
  textColor: string;
  hasOutline: boolean;
  outlineColor: string;
  outlineWidth: number;
  locked: boolean;
  shadow: ObjectShadowSpec | null;
  hasPivot: boolean;
  zIndex: number;
  zCount: number;
}

export interface EngineSnapshot {
  width: number;
  height: number;
  paperBg: PaperBgMode;
  projectId: string;
  projectName: string;
  saveStatus: 'saved' | 'saving' | 'unsaved';
  tool: ToolId;
  color: string;
  fillColor: string;
  recentColors: string[];
  brush: BrushId;
  size: number;
  alphaPct: number;
  smooth: number;
  pressureOn: boolean;
  fillShape: boolean;
  outlineShape: boolean;
  penOutlineOn: boolean;
  penOutlineColor: string;
  penOutlineWidth: number;
  objMode: boolean;
  rulerOn: boolean;
  safeGuides: boolean;
  onion: boolean;
  onionN: number;
  onionPrevN: number;
  onionNextN: number;
  onionPrevColor: string;
  onionNextColor: string;
  onionOpacityPct: number;
  fillTol: number;
  fillGapClose: number;
  loop: boolean;
  fps: number;
  playbackSpeed: number;
  playing: boolean;
  sessionPaused: boolean;
  recording: boolean;
  recordingPending: boolean;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  frameIndex: number;
  frameCount: number;
  frameHold: number;
  layerIndex: number;
  layers: LayerMeta[];
  layerOpacityPct: number;
  layerDepthPct: number;
  multiLayerIndices: number[];
  layMultiMode: boolean;
  selectedFramesCount: number;
  frameSelectMode: boolean;
  selectedFrameIndices: number[];
  hasAudio: boolean;
  audioName: string;
  audioDuration: number;
  audVolPct: number;
  audMuted: boolean;
  audStartFrame: number;
  audTrimSec: number;
  previewingAudioId: string | null;
  extraTracks: {
    id: string;
    name: string;
    vol: number;
    muted?: boolean;
    solo?: boolean;
    fadeIn?: number;
    fadeOut?: number;
    offset: number;
    trim: number;
    trimEnd: number;
    duration: number;
  }[];
  totalDurationSec: number;
  hasSelection: boolean;
  selection: SelectionPropsSnapshot | null;
  layerObjects: LayerObjectSummary[];
  lockedObjectCount: number;
  hasShadowClipboard: boolean;
  hasClipboard: boolean;
  hasFrameClipboard: boolean;
  memMb: number;
  camKeysFrames: number[];
  currentFrameCam: CameraKey | null;
  currentFrameFx: FrameFx;
  filterSupported: boolean;
  lipPos: Point;
  estimatedTotalTimeSec: number;
  pickingMode: null | 'pivot' | 'cam' | 'loop' | 'lip' | 'text' | 'bubble';
  symmetryOn: boolean;
  symmetryX: number;
  symmetryY: number;
  symmetryAngleDeg: number;
  snapGuidesOn: boolean;
  layerBlendMode: LayerBlendMode;
  loopIn: number | null;
  loopOut: number | null;
  playbackRange: PlaybackRange | null;
  waveformStyle: WaveformStyle;
  audioAnalysisVersion: number;
  audioScrubOn: boolean;
  motionArcOn: boolean;
  curveAnchorCount: number;
  bsplineNodeCount: number;
  bsplineClosed: boolean;
  bsplineNextCorner: boolean;
  bsplineCanRedo: boolean;
  bsplineSelectedCorner: boolean | null;
  rigOverlayKind: null | 'stick' | 'char';
  rigOverlayAutoStamp: boolean;
  gridMode: GridMode;
  soloLayerIndex: number | null;
  exportState: ExportProgressState | null;
  frameGroups: FrameGroup[];
  thumbnailFrameIndex: number;
  addFrameDragMode: boolean;
  resumeSeq: number;
  dropFrameIdx: number | null;
  dragGhost: { x: number; y: number; name: string } | null;
  diskFileName: string | null;
  desktopMode: 'electron' | 'pwa' | 'web';
}
