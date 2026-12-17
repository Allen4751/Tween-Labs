import type {
  BrushId,
  CharacterLook,
  CharacterPose,
  EasingId,
  LayerBlendMode,
  PaperBgMode,
  RigState,
} from '../types/studio';
import type { ScriptAction } from './character';
import { CHAR_POSES, CHAR_PRESETS, CHAR_PROPS } from './character';
import { SFX_CATALOG } from './sfxLibrary';
import type { StudioEngine } from './studioEngine';
import { isValidHex } from '../utils/color';

export type AiShapeKind = 'rect' | 'ellipse' | 'line';

export type AiCommand =
  | {
      op: 'set_canvas';
      fps?: number;
      paperBg?: PaperBgMode;
      loop?: boolean;
      width?: number;
      height?: number;
    }
  | {
      op: 'select_frame';
      frame: number;
    }
  | {
      op: 'add_frame';
      count?: number;
      duplicate?: boolean;
      hold?: number;
      afterFrame?: number;
    }
  | {
      op: 'delete_frame';
      frame?: number;
    }
  | {
      op: 'clear_frame';
      frame?: number;
    }
  | {
      op: 'set_hold';
      frame?: number;
      hold: number;
    }
  | {
      op: 'add_layer';
      name?: string;
      allFrames?: boolean;
    }
  | {
      op: 'select_layer';
      layer: number | string;
    }
  | {
      op: 'set_layer';
      layer?: number | string;
      name?: string;
      visible?: boolean;
      opacity?: number;
      blendMode?: LayerBlendMode;
    }
  | {
      op: 'draw_shape';
      frame?: number;
      shape: AiShapeKind;
      x?: number;
      y?: number;
      w?: number;
      h?: number;
      x1?: number;
      y1?: number;
      x2?: number;
      y2?: number;
      color?: string;
      fill?: boolean;
      fillColor?: string;
      stroke?: boolean;
      strokeWidth?: number;
      alpha?: number;
      rotDeg?: number;
      outlineColor?: string;
      outlineWidth?: number;
      name?: string;
    }
  | {
      op: 'draw_stroke';
      frame?: number;
      points: [number, number][];
      color?: string;
      size?: number;
      brush?: BrushId;
      alpha?: number;
      closed?: boolean;
      fill?: boolean;
      fillColor?: string;
      stroke?: boolean;
      outlineColor?: string;
      outlineWidth?: number;
      name?: string;
    }
  | {
      op: 'add_text';
      frame?: number;
      text: string;
      x?: number;
      y?: number;
      fontSize?: number;
      fontFamily?: string;
      bold?: boolean;
      italic?: boolean;
      align?: 'left' | 'center' | 'right';
      color?: string;
      outlineColor?: string;
      outlineWidth?: number;
      alpha?: number;
      rotDeg?: number;
      name?: string;
    }
  | {
      op: 'add_bubble';
      frame?: number;
      text: string;
      style?: 'speech' | 'thought' | 'shout' | 'caption';
      tail?: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
      x?: number;
      y?: number;
      fontSize?: number;
      fillColor?: string;
      strokeColor?: string;
      textColor?: string;
      alpha?: number;
      name?: string;
    }
  | {
      op: 'edit_object';
      frame?: number;
      target: string | number;
      layer?: number | string;
      x?: number;
      y?: number;
      dx?: number;
      dy?: number;
      w?: number;
      h?: number;
      sx?: number;
      sy?: number;
      rotDeg?: number;
      alpha?: number;
      color?: string;
      fillColor?: string;
      fill?: boolean;
      stroke?: boolean;
      strokeWidth?: number;
      outlineColor?: string;
      outlineWidth?: number;
      zOrder?: 'front' | 'forward' | 'backward' | 'back';
      name?: string;
    }
  | {
      op: 'delete_object';
      frame?: number;
      target: string | number;
      layer?: number | string;
    }
  | {
      op: 'tween_object';
      frame?: number;
      target?: string | number;
      layer?: number | string;
      frames: number;
      to: {
        x?: number;
        y?: number;
        dx?: number;
        dy?: number;
        w?: number;
        h?: number;
        sx?: number;
        sy?: number;
        rotDeg?: number;
        alpha?: number;
      };
      ease?: EasingId;
      arc?: { x: number; y: number } | boolean;
    }
  | {
      op: 'place_character';
      frame?: number;
      preset?: string;
      look?: Partial<CharacterLook>;
      pose?: string | Partial<CharacterPose>;
      x?: number;
      y?: number;
      scale?: number;
      prop?: string;
      name?: string;
    }
  | {
      op: 'walk_character';
      frame?: number;
      preset?: string;
      look?: Partial<CharacterLook>;
      x1?: number;
      x2?: number;
      y?: number;
      scale?: number;
      frames?: number;
      run?: boolean;
      eyes?: string;
      mouth?: string;
    }
  | {
      op: 'place_rig';
      rig?: Partial<RigState>;
    }
  | {
      op: 'run_script';
      fps?: number;
      background?: string;
      hold?: number;
      replaceAll?: boolean;
      preset?: string;
      look?: Partial<CharacterLook>;
      actions: ScriptAction[];
    }
  | {
      op: 'set_camera';
      frame?: number;
      clear?: boolean;
      x?: number;
      y?: number;
      z?: number;
      ease?: string;
    }
  | {
      op: 'set_fx';
      frame?: number;
      reset?: boolean;
      applyAll?: boolean;
      bri?: number;
      con?: number;
      sat?: number;
      hue?: number;
      blur?: number;
      fxOpacity?: number;
      rot?: number;
      zoom?: number;
      fh?: boolean | number;
      fv?: boolean | number;
      inv?: boolean | number;
    }
  | {
      op: 'add_sfx';
      sfxId: string;
      frame?: number;
    };

export interface AiCommandBundle {
  version?: number;
  summary?: string;
  commands: AiCommand[];
}

export interface AiValidationResult {
  ok: boolean;
  summary?: string;
  commands: AiCommand[];
  warnings: string[];
  errors: string[];
  previewLines: string[];
}

const VALID_OPS = new Set([
  'set_canvas',
  'select_frame',
  'add_frame',
  'delete_frame',
  'clear_frame',
  'set_hold',
  'add_layer',
  'select_layer',
  'set_layer',
  'draw_shape',
  'draw_stroke',
  'add_text',
  'add_bubble',
  'edit_object',
  'delete_object',
  'tween_object',
  'place_character',
  'walk_character',
  'place_rig',
  'run_script',
  'set_camera',
  'set_fx',
  'add_sfx',
]);

const OP_ALIASES: Record<string, string> = {
  canvas: 'set_canvas',
  setup: 'set_canvas',
  frame: 'select_frame',
  goto_frame: 'select_frame',
  go_to_frame: 'select_frame',
  new_frame: 'add_frame',
  duplicate_frame: 'add_frame',
  dup_frame: 'add_frame',
  remove_frame: 'delete_frame',
  hold: 'set_hold',
  new_layer: 'add_layer',
  layer: 'select_layer',
  shape: 'draw_shape',
  rect: 'draw_shape',
  ellipse: 'draw_shape',
  circle: 'draw_shape',
  line: 'draw_shape',
  stroke: 'draw_stroke',
  add_stroke: 'draw_stroke',
  path: 'draw_stroke',
  polygon: 'draw_stroke',
  add_shape: 'draw_shape',
  text: 'add_text',
  draw_text: 'add_text',
  add_text_node: 'add_text',
  bubble: 'add_bubble',
  add_speech_bubble: 'add_bubble',
  speech_bubble: 'add_bubble',
  transform: 'edit_object',
  move_object: 'edit_object',
  modify_object: 'edit_object',
  remove_object: 'delete_object',
  tween: 'tween_object',
  animate: 'tween_object',
  animate_object: 'tween_object',
  character: 'place_character',
  walk: 'walk_character',
  rig: 'place_rig',
  stick_rig: 'place_rig',
  script: 'run_script',
  camera: 'set_camera',
  fx: 'set_fx',
  effects: 'set_fx',
  sfx: 'add_sfx',
  sound: 'add_sfx',
};

function stripJsonCommentsAndTrailingCommas(input: string): string {
  let out = '';
  let inStr = false;
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (inStr) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < input.length && input[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) i++;
      i++;
      continue;
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}

function extractBalancedJson(text: string): string {
  const startObj = text.indexOf('{');
  const startArr = text.indexOf('[');
  let start = -1;
  if (startObj >= 0 && startArr >= 0) start = Math.min(startObj, startArr);
  else start = Math.max(startObj, startArr);
  if (start < 0) return text.trim();

  const stack: string[] = [];
  let inStr = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') {
      if (stack.length && stack[stack.length - 1] === ch) {
        stack.pop();
        if (stack.length === 0) return text.slice(start, i + 1);
      }
    }
  }
  return text.slice(start);
}

export function tolerantParseAiBundle(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) throw new Error('Paste the JSON reply from your AI chat first.');

  // Prefer fenced markdown JSON blocks if present
  const fenceMatches = [...trimmed.matchAll(/```(?:json|jsonc)?\s*([\s\S]*?)```/gi)];
  const candidate =
    fenceMatches.length > 0
      ? fenceMatches.reduce((best, cur) => (cur[1].length > best.length ? cur[1] : best), '').trim()
      : extractBalancedJson(trimmed);

  const cleaned = stripJsonCommentsAndTrailingCommas(candidate)
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    // Retry on balanced extraction inside the candidate just in case
    const balanced = stripJsonCommentsAndTrailingCommas(extractBalancedJson(cleaned));
    try {
      return JSON.parse(balanced);
    } catch {
      throw new Error(`Invalid JSON syntax: ${(err as Error).message}`);
    }
  }
}

function normalizeHexOpt(v: unknown, fallback?: string): string | undefined {
  if (typeof v !== 'string') return fallback;
  const s = v.trim().toLowerCase();
  if (isValidHex(s)) return s;
  if (/^[0-9a-f]{6}$/i.test(s)) return `#${s}`;
  return fallback;
}

function numOpt(v: unknown): number | undefined {
  if (v == null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function normalizePoints(raw: unknown): [number, number][] | null {
  if (!Array.isArray(raw)) return null;
  const pts: [number, number][] = [];
  for (const item of raw) {
    if (Array.isArray(item) && item.length >= 2 && Number.isFinite(Number(item[0])) && Number.isFinite(Number(item[1]))) {
      pts.push([Number(item[0]), Number(item[1])]);
    } else if (item && typeof item === 'object' && 'x' in item && 'y' in item) {
      const ox = Number((item as { x: unknown }).x);
      const oy = Number((item as { y: unknown }).y);
      if (Number.isFinite(ox) && Number.isFinite(oy)) pts.push([ox, oy]);
    }
  }
  return pts.length >= 2 ? pts : null;
}

function normalizeCommand(raw: unknown, index: number, errors: string[], warnings: string[]): AiCommand | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push(`Step #${index + 1}: Command must be a JSON object.`);
    return null;
  }
  const obj = Object.assign({}, raw as Record<string, unknown>);
  const rawOp = String(obj.op ?? obj.cmd ?? obj.type ?? obj.command ?? obj.action ?? '').trim().toLowerCase();
  if (!rawOp) {
    errors.push(`Step #${index + 1}: Missing "op" field.`);
    return null;
  }

  let op = OP_ALIASES[rawOp] || rawOp;
  if ((rawOp === 'rect' || rawOp === 'ellipse' || rawOp === 'circle' || rawOp === 'line') && !obj.shape) {
    obj.shape = rawOp === 'circle' ? 'ellipse' : rawOp;
  }
  if ((rawOp === 'duplicate_frame' || rawOp === 'dup_frame') && obj.duplicate == null) {
    obj.duplicate = true;
  }
  if (!VALID_OPS.has(op)) {
    errors.push(`Step #${index + 1}: Unknown command "${rawOp}".`);
    return null;
  }

  if (op === 'draw_shape') {
    const shRaw = String(obj.shape ?? 'rect').trim().toLowerCase();
    const shape: AiShapeKind = shRaw === 'circle' || shRaw === 'oval' ? 'ellipse' : (shRaw as AiShapeKind);
    if (shape !== 'rect' && shape !== 'ellipse' && shape !== 'line') {
      errors.push(`Step #${index + 1} (draw_shape): "shape" must be "rect", "ellipse", or "line".`);
      return null;
    }
    const color = normalizeHexOpt(obj.color);
    const fillColor = normalizeHexOpt(obj.fillColor);
    const outlineColor = normalizeHexOpt(obj.outlineColor);
    if (obj.color != null && !color) warnings.push(`Step #${index + 1}: Ignored invalid hex color "${String(obj.color)}".`);
    return {
      op: 'draw_shape',
      frame: numOpt(obj.frame),
      shape,
      x: numOpt(obj.x),
      y: numOpt(obj.y),
      w: numOpt(obj.w),
      h: numOpt(obj.h),
      x1: numOpt(obj.x1),
      y1: numOpt(obj.y1),
      x2: numOpt(obj.x2),
      y2: numOpt(obj.y2),
      color,
      fill: typeof obj.fill === 'boolean' ? obj.fill : fillColor != null ? true : undefined,
      fillColor,
      stroke: typeof obj.stroke === 'boolean' ? obj.stroke : undefined,
      strokeWidth: numOpt(obj.strokeWidth) ?? numOpt(obj.size),
      alpha: numOpt(obj.alpha),
      rotDeg: numOpt(obj.rotDeg),
      outlineColor,
      outlineWidth: numOpt(obj.outlineWidth),
      name: typeof obj.name === 'string' ? obj.name : undefined,
    };
  }

  if (op === 'draw_stroke') {
    const pts = normalizePoints(obj.points);
    if (!pts) {
      errors.push(`Step #${index + 1} (draw_stroke): "points" must contain at least 2 [x, y] pairs.`);
      return null;
    }
    return {
      op: 'draw_stroke',
      frame: numOpt(obj.frame),
      points: pts,
      color: normalizeHexOpt(obj.color),
      size: numOpt(obj.size) ?? numOpt(obj.strokeWidth),
      brush: typeof obj.brush === 'string' ? (obj.brush as BrushId) : undefined,
      alpha: numOpt(obj.alpha),
      closed: typeof obj.closed === 'boolean' ? obj.closed : undefined,
      fill: typeof obj.fill === 'boolean' ? obj.fill : undefined,
      fillColor: normalizeHexOpt(obj.fillColor),
      stroke: typeof obj.stroke === 'boolean' ? obj.stroke : undefined,
      outlineColor: normalizeHexOpt(obj.outlineColor),
      outlineWidth: numOpt(obj.outlineWidth),
      name: typeof obj.name === 'string' ? obj.name : undefined,
    };
  }

  if (op === 'add_text') {
    const text = String(obj.text ?? '').trim();
    if (!text) {
      errors.push(`Step #${index + 1} (add_text): Missing non-empty "text".`);
      return null;
    }
    return {
      op: 'add_text',
      frame: numOpt(obj.frame),
      text,
      x: numOpt(obj.x),
      y: numOpt(obj.y),
      fontSize: numOpt(obj.fontSize),
      fontFamily: typeof obj.fontFamily === 'string' ? obj.fontFamily : undefined,
      bold: typeof obj.bold === 'boolean' ? obj.bold : undefined,
      italic: typeof obj.italic === 'boolean' ? obj.italic : undefined,
      align: obj.align === 'left' || obj.align === 'right' || obj.align === 'center' ? obj.align : undefined,
      color: normalizeHexOpt(obj.color),
      outlineColor: normalizeHexOpt(obj.outlineColor),
      outlineWidth: numOpt(obj.outlineWidth),
      alpha: numOpt(obj.alpha),
      rotDeg: numOpt(obj.rotDeg),
      name: typeof obj.name === 'string' ? obj.name : undefined,
    };
  }

  if (op === 'add_bubble') {
    const text = String(obj.text ?? '').trim();
    if (!text) {
      errors.push(`Step #${index + 1} (add_bubble): Missing non-empty "text".`);
      return null;
    }
    return {
      op: 'add_bubble',
      frame: numOpt(obj.frame),
      text,
      style:
        obj.style === 'thought' || obj.style === 'shout' || obj.style === 'caption' || obj.style === 'speech'
          ? obj.style
          : undefined,
      tail:
        obj.tail === 'bottom-left' || obj.tail === 'bottom-right' || obj.tail === 'top-left' || obj.tail === 'top-right'
          ? obj.tail
          : undefined,
      x: numOpt(obj.x),
      y: numOpt(obj.y),
      fontSize: numOpt(obj.fontSize),
      fillColor: normalizeHexOpt(obj.fillColor),
      strokeColor: normalizeHexOpt(obj.strokeColor),
      textColor: normalizeHexOpt(obj.textColor),
      alpha: numOpt(obj.alpha),
      name: typeof obj.name === 'string' ? obj.name : undefined,
    };
  }

  if (op === 'edit_object') {
    const target = obj.target ?? obj.name;
    if (target == null || (typeof target !== 'string' && typeof target !== 'number')) {
      errors.push(`Step #${index + 1} (edit_object): Provide "target" object name or index.`);
      return null;
    }
    return {
      op: 'edit_object',
      frame: numOpt(obj.frame),
      target,
      layer: typeof obj.layer === 'string' || typeof obj.layer === 'number' ? obj.layer : undefined,
      x: numOpt(obj.x),
      y: numOpt(obj.y),
      dx: numOpt(obj.dx),
      dy: numOpt(obj.dy),
      w: numOpt(obj.w),
      h: numOpt(obj.h),
      sx: numOpt(obj.sx),
      sy: numOpt(obj.sy),
      rotDeg: numOpt(obj.rotDeg),
      alpha: numOpt(obj.alpha),
      color: normalizeHexOpt(obj.color),
      fillColor: normalizeHexOpt(obj.fillColor),
      fill: typeof obj.fill === 'boolean' ? obj.fill : undefined,
      stroke: typeof obj.stroke === 'boolean' ? obj.stroke : undefined,
      strokeWidth: numOpt(obj.strokeWidth),
      outlineColor: normalizeHexOpt(obj.outlineColor),
      outlineWidth: numOpt(obj.outlineWidth),
      zOrder:
        obj.zOrder === 'front' || obj.zOrder === 'forward' || obj.zOrder === 'backward' || obj.zOrder === 'back'
          ? obj.zOrder
          : undefined,
      name: typeof obj.newName === 'string' ? obj.newName : typeof obj.rename === 'string' ? obj.rename : undefined,
    };
  }

  if (op === 'delete_object') {
    const target = obj.target ?? obj.name;
    if (target == null || (typeof target !== 'string' && typeof target !== 'number')) {
      errors.push(`Step #${index + 1} (delete_object): Provide "target" object name or index.`);
      return null;
    }
    return {
      op: 'delete_object',
      frame: numOpt(obj.frame),
      target,
      layer: typeof obj.layer === 'string' || typeof obj.layer === 'number' ? obj.layer : undefined,
    };
  }

  if (op === 'tween_object') {
    const frames = Math.round(Number(obj.frames ?? 0));
    if (!Number.isFinite(frames) || frames < 1) {
      errors.push(`Step #${index + 1} (tween_object): "frames" must be >= 1.`);
      return null;
    }
    const toRaw = obj.to;
    if (!toRaw || typeof toRaw !== 'object' || Array.isArray(toRaw)) {
      errors.push(`Step #${index + 1} (tween_object): Missing "to" transform object.`);
      return null;
    }
    const toObj = toRaw as Record<string, unknown>;
    return {
      op: 'tween_object',
      frame: numOpt(obj.frame),
      target: typeof obj.target === 'string' || typeof obj.target === 'number' ? obj.target : 'last',
      layer: typeof obj.layer === 'string' || typeof obj.layer === 'number' ? obj.layer : undefined,
      frames,
      to: {
        x: numOpt(toObj.x),
        y: numOpt(toObj.y),
        dx: numOpt(toObj.dx),
        dy: numOpt(toObj.dy),
        w: numOpt(toObj.w),
        h: numOpt(toObj.h),
        sx: numOpt(toObj.sx),
        sy: numOpt(toObj.sy),
        rotDeg: numOpt(toObj.rotDeg),
        alpha: numOpt(toObj.alpha),
      },
      ease: typeof obj.ease === 'string' ? (obj.ease as EasingId) : undefined,
      arc:
        typeof obj.arc === 'boolean'
          ? obj.arc
          : obj.arc &&
              typeof obj.arc === 'object' &&
              'x' in obj.arc &&
              'y' in obj.arc &&
              numOpt((obj.arc as { x: unknown }).x) != null &&
              numOpt((obj.arc as { y: unknown }).y) != null
            ? {
                x: numOpt((obj.arc as { x: unknown }).x)!,
                y: numOpt((obj.arc as { y: unknown }).y)!,
              }
            : undefined,
    };
  }

  if (op === 'select_frame') {
    const frame = Math.round(Number(obj.frame));
    if (!Number.isFinite(frame) || frame < 1) {
      errors.push(`Step #${index + 1} (select_frame): "frame" must be a 1-based number >= 1.`);
      return null;
    }
    return { op: 'select_frame', frame };
  }

  if (op === 'select_layer') {
    if (typeof obj.layer !== 'number' && typeof obj.layer !== 'string') {
      errors.push(`Step #${index + 1} (select_layer): Provide 1-based "layer" number or layer name.`);
      return null;
    }
    return { op: 'select_layer', layer: obj.layer };
  }

  if (op === 'run_script') {
    if (!Array.isArray(obj.actions) || obj.actions.length === 0) {
      errors.push(`Step #${index + 1} (run_script): "actions" must be a non-empty array.`);
      return null;
    }
    return {
      op: 'run_script',
      fps: obj.fps != null ? Number(obj.fps) : undefined,
      background: typeof obj.background === 'string' ? obj.background : undefined,
      hold: obj.hold != null ? Number(obj.hold) : undefined,
      replaceAll: typeof obj.replaceAll === 'boolean' ? obj.replaceAll : undefined,
      preset: typeof obj.preset === 'string' ? obj.preset : undefined,
      look: obj.look && typeof obj.look === 'object' ? (obj.look as Partial<CharacterLook>) : undefined,
      actions: obj.actions as ScriptAction[],
    };
  }

  if (op === 'add_sfx') {
    const sfxId = String(obj.sfxId ?? obj.id ?? '').trim().toLowerCase();
    if (!sfxId) {
      errors.push(`Step #${index + 1} (add_sfx): Missing "sfxId".`);
      return null;
    }
    if (!SFX_CATALOG.some((s) => s.id === sfxId)) {
      warnings.push(`Step #${index + 1}: Unknown sfxId "${sfxId}" will fall back to "${SFX_CATALOG[0].id}".`);
    }
    return {
      op: 'add_sfx',
      sfxId,
      frame: obj.frame != null ? Number(obj.frame) : undefined,
    };
  }

  if (op === 'set_hold') {
    const hold = Math.round(Number(obj.hold));
    if (!Number.isFinite(hold) || hold < 1) {
      errors.push(`Step #${index + 1} (set_hold): "hold" must be >= 1.`);
      return null;
    }
    return { op: 'set_hold', frame: obj.frame != null ? Number(obj.frame) : undefined, hold };
  }

  if (op === 'set_fx') {
    const fxOpacity = obj.fxOpacity ?? obj.opacity;
    return {
      op: 'set_fx',
      frame: obj.frame != null ? Number(obj.frame) : undefined,
      reset: typeof obj.reset === 'boolean' ? obj.reset : undefined,
      applyAll: typeof obj.applyAll === 'boolean' ? obj.applyAll : undefined,
      bri: obj.bri != null ? Number(obj.bri) : undefined,
      con: obj.con != null ? Number(obj.con) : undefined,
      sat: obj.sat != null ? Number(obj.sat) : undefined,
      hue: obj.hue != null ? Number(obj.hue) : undefined,
      blur: obj.blur != null ? Number(obj.blur) : undefined,
      fxOpacity: fxOpacity != null ? Number(fxOpacity) : undefined,
      rot: obj.rot != null ? Number(obj.rot) : undefined,
      zoom: obj.zoom != null ? Number(obj.zoom) : undefined,
      fh: obj.fh != null ? (obj.fh as boolean | number) : undefined,
      fv: obj.fv != null ? (obj.fv as boolean | number) : undefined,
      inv: obj.inv != null ? (obj.inv as boolean | number) : undefined,
    };
  }

  return Object.assign(obj, { op }) as AiCommand;
}

function describeCommand(cmd: AiCommand, idx: number): string {
  const n = idx + 1;
  switch (cmd.op) {
    case 'set_canvas':
      return `${n}. Configure canvas (${[
        cmd.width && cmd.height ? `${cmd.width}×${cmd.height}` : null,
        cmd.fps ? `${cmd.fps} FPS` : null,
        cmd.paperBg ? `bg: ${cmd.paperBg}` : null,
        cmd.loop != null ? `loop: ${cmd.loop ? 'on' : 'off'}` : null,
      ]
        .filter(Boolean)
        .join(', ') || 'settings'})`;
    case 'select_frame':
      return `${n}. Jump to Frame ${cmd.frame}`;
    case 'add_frame':
      return `${n}. Add ${cmd.count || 1} ${cmd.duplicate ? 'duplicated' : 'blank'} frame(s)`;
    case 'delete_frame':
      return `${n}. Delete ${cmd.frame ? `Frame ${cmd.frame}` : 'current frame'}`;
    case 'clear_frame':
      return `${n}. Clear ${cmd.frame ? `Frame ${cmd.frame}` : 'current frame'}`;
    case 'set_hold':
      return `${n}. Set hold ×${cmd.hold}${cmd.frame ? ` on Frame ${cmd.frame}` : ''}`;
    case 'add_layer':
      return `${n}. Add layer "${cmd.name || 'New Layer'}"`;
    case 'select_layer':
      return `${n}. Select layer ${cmd.layer}`;
    case 'set_layer':
      return `${n}. Update layer${cmd.name ? ` → "${cmd.name}"` : ''}`;
    case 'draw_shape':
      return `${n}. Draw ${cmd.shape}${cmd.name ? ` "${cmd.name}"` : ''}`;
    case 'draw_stroke':
      return `${n}. Draw ${cmd.closed ? 'closed ' : ''}path (${cmd.points.length} pts)${cmd.name ? ` "${cmd.name}"` : ''}`;
    case 'add_text':
      return `${n}. Add text "${cmd.text.slice(0, 24)}"`;
    case 'add_bubble':
      return `${n}. Add ${cmd.style || 'speech'} bubble "${cmd.text.slice(0, 24)}"`;
    case 'edit_object':
      return `${n}. Edit object "${cmd.target}"`;
    case 'delete_object':
      return `${n}. Delete object "${cmd.target}"`;
    case 'tween_object':
      return `${n}. Tween "${cmd.target || 'last'}" across ${cmd.frames} frames (${cmd.ease || 'inout'})`;
    case 'place_character':
      return `${n}. Place character (${cmd.preset || 'custom'}${typeof cmd.pose === 'string' ? ` · ${cmd.pose}` : ''})`;
    case 'walk_character':
      return `${n}. Walk character across ${cmd.frames || 16} frames`;
    case 'place_rig':
      return `${n}. Place Stick Rig`;
    case 'run_script':
      return `${n}. Run character shot script (${cmd.actions.length} actions)`;
    case 'set_camera':
      return `${n}. ${cmd.clear ? 'Clear camera keyframe' : `Set camera (${cmd.z ?? 1}x)`}${cmd.frame ? ` @F${cmd.frame}` : ''}`;
    case 'set_fx':
      return `${n}. ${cmd.reset ? 'Reset frame FX' : 'Apply frame FX'}${cmd.frame ? ` @F${cmd.frame}` : ''}`;
    case 'add_sfx':
      return `${n}. Add SFX "${cmd.sfxId}"${cmd.frame ? ` @F${cmd.frame}` : ''}`;
  }
}

export function parseAndValidateAiBundle(rawText: string): AiValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: unknown;
  try {
    parsed = tolerantParseAiBundle(rawText);
  } catch (e) {
    return {
      ok: false,
      commands: [],
      warnings: [],
      errors: [(e as Error).message],
      previewLines: [],
    };
  }

  let summary: string | undefined;
  let rawCommands: unknown[] = [];

  if (Array.isArray(parsed)) {
    rawCommands = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.summary === 'string') summary = obj.summary;
    if (Array.isArray(obj.commands)) {
      rawCommands = obj.commands;
    } else if (Array.isArray(obj.steps)) {
      rawCommands = obj.steps;
    } else if (Array.isArray(obj.actions)) {
      // Friendly auto-adapter if the AI gave a Script Studio payload
      rawCommands = [
        {
          op: 'run_script',
          fps: obj.fps,
          background: obj.background,
          actions: obj.actions,
        },
      ];
      warnings.push('Auto-detected Script Studio payload and wrapped it in run_script.');
    } else if (obj.op || obj.cmd || obj.type) {
      rawCommands = [obj];
    } else {
      errors.push('JSON must have a "commands": [...] array (or be an array of command objects).');
    }
  } else {
    errors.push('Top-level JSON must be an object with "commands" or an array of commands.');
  }

  if (rawCommands.length === 0 && errors.length === 0) {
    errors.push('The "commands" array is empty.');
  }

  const commands: AiCommand[] = [];
  rawCommands.forEach((item, idx) => {
    const norm = normalizeCommand(item, idx, errors, warnings);
    if (norm) commands.push(norm);
  });

  const previewLines = commands.map((cmd, idx) => describeCommand(cmd, idx));

  return {
    ok: errors.length === 0 && commands.length > 0,
    summary,
    commands,
    warnings,
    errors,
    previewLines,
  };
}

export function snapshotSceneForAi(engine: StudioEngine) {
  const curF = engine.curF();
  const curL = engine.curL();
  const layers = curF.meta.map((m, idx) => ({
    layer: idx + 1,
    name: m.name,
    visible: m.visible,
    opacityPct: Math.round((m.opacity == null ? 1 : m.opacity) * 100),
    blendMode: m.blendMode || 'source-over',
    objectCount: (curF.layers[idx]?._objs || []).length,
  }));

  const currentLayerObjects = (curL?._objs || []).map((o, idx) => ({
    index: idx + 1,
    name: o.name,
    x: Math.round(o.cx),
    y: Math.round(o.cy),
    w: Math.round(o.w * Math.abs(o.sx)),
    h: Math.round(o.h * Math.abs(o.sy)),
    rotDeg: Math.round(((o.rot || 0) * 180) / Math.PI),
    alpha: Number((o.alpha ?? 1).toFixed(2)),
    kind: o.shape ? `shape:${o.shape.t}` : o.textSpec ? 'text' : 'object',
  }));

  return {
    canvas: {
      width: engine.W,
      height: engine.H,
      fps: engine.fps,
      paperBg: engine.paperBg,
      loop: engine.loop,
    },
    timeline: {
      totalFrames: engine.frames.length,
      currentFrame: engine.fi + 1,
      currentFrameHold: curF.hold || 1,
      currentLayer: engine.li + 1,
      selectedObjectName: engine.floatSel?.objectName || null,
      camera: curF.cam || null,
      fx: curF.fx || null,
    },
    layers,
    currentLayerObjects,
  };
}

export type AiPromptScope = 'scene' | 'frame' | 'followup';

export function buildAiBridgePrompt(
  goal: string,
  engine: StudioEngine,
  scopeOrCompact: AiPromptScope | boolean = 'scene',
): string {
  const scope: AiPromptScope =
    typeof scopeOrCompact === 'boolean' ? (scopeOrCompact ? 'followup' : 'scene') : scopeOrCompact;
  const sceneJson = JSON.stringify(snapshotSceneForAi(engine), null, 2);
  const cleanGoal = goal.trim() || 'Create a cool animated scene on this canvas.';

  if (scope === 'followup') {
    return `Here is the UPDATED Tween Studio scene state:
\`\`\`json
${sceneJson}
\`\`\`

Next task: ${cleanGoal}

Reply with ONLY a single \`\`\`json ... \`\`\` block using the Tween Studio AI Command Bridge schema (1-based frame/layer indices, coordinates within 0..${engine.W} × 0..${engine.H}). Keep every step concise.`;
  }

  const sfxList = SFX_CATALOG.map((s) => s.id).join(', ');
  const charList = CHAR_PRESETS.map((c) => c.name).join(', ');
  const poseList = Object.keys(CHAR_POSES).join(', ');
  const propList = Object.keys(CHAR_PROPS).filter((k) => k !== 'none').join(', ');

  const scopeNote =
    scope === 'frame'
      ? `\n### Mode: Edit Current Frame (Frame ${engine.fi + 1})\n- Do NOT clear the frame, delete other layers, or reset canvas background/FPS unless explicitly asked.\n- Inspect \`currentLayerObjects\` above and use \`edit_object\`, \`tween_object\`, or add new elements cleanly around existing ones.\n`
      : '';

  return `You are acting as an animation director & vector/timeline artist inside **Tween Studio** (2D animation & tweening software).
Return ONLY a single valid JSON object wrapped in \`\`\`json ... \`\`\` so the user can paste and execute your commands directly.

### Current Project Scene Snapshot
\`\`\`json
${sceneJson}
\`\`\`
${scopeNote}
### AI Command Bridge JSON Schema
Top level:
\`\`\`json
{
  "summary": "Short description of what this builds",
  "commands": [ /* ordered array of command objects */ ]
}
\`\`\`

Conventions & Critical Rules:
- Coordinates: \`x\` in \`0..${engine.W}\`, \`y\` in \`0..${engine.H}\` (center is \`${Math.round(engine.W / 2)}, ${Math.round(engine.H / 2)}\`).
- Frame numbers and layer indices are **1-based** (\`frame: 1\` is the first frame).
- **Scene Quality & Staging (important!)**:
  1. In \`scene\` mode, start with \`set_canvas\` (choosing \`paperBg\` that contrasts well with your subject, e.g. \`slate\` for night/space/neon, \`cream\` for warm cartoons, \`white\` for bright outdoor scenes) and \`select_frame: 1\`, \`clear_frame: 1\`.
  2. Put static scenery (sky backdrop rectangle, ground strip, hills, clouds, stars) on Layer 1 (\`Ground\`). Note: background shapes must cover their area with clean solid \`fill: true\` colors and stay stationary unless the camera moves.
  3. Call \`add_layer\` (\`"allFrames": true\`) BEFORE placing characters or animated foreground props so the scenery remains cleanly visible behind every frame!
  4. Use crisp silhouettes: closed polygons (\`draw_stroke\` with \`"closed": true, "fill": true\`), solid shapes (\`draw_shape\`), or built-in animated characters (\`place_character\` / \`walk_character\`). Give shapes clean contrast & outlines (\`strokeWidth: 3..4\`). Keep total scene commands focused and cohesive (~8–20 commands across \`10..24\` frames).
- **CRITICAL Parallel Timing Rule**: \`tween_object\` and \`walk_character\` **automatically create frames and advance the active frame cursor to the end of the tween**. Whenever you draw/tween a **second** simultaneous object on the same beat, you MUST pass \`"frame": 1\` (or call \`select_frame: 1\`) so it animates alongside the first object instead of starting after it!
- For multi-part vehicles/items (e.g., car body + 2 wheels), give every part the same \`frame\`, \`frames\`, \`ease\`, and \`dx\`/\`dy\` offsets so they move together as one solid unit.
- Give created shapes/strokes/text a unique \`"name"\` so \`tween_object\` / \`edit_object\` can target them reliably.
- \`alpha\` is \`0..1\`. Colors are 6-digit hex like \`"#e8472f"\`.

Available \`op\` commands:
1. \`{ "op": "set_canvas", "fps": 12, "paperBg": "white|cream|slate|checker", "loop": true }\`
2. \`{ "op": "select_frame", "frame": 1 }\`
3. \`{ "op": "add_frame", "count": 1, "duplicate": false, "hold": 1 }\` (use \`duplicate: true\` when continuing a scene into the next beat, or \`duplicate: false\` when cutting to a brand-new setting)
4. \`{ "op": "delete_frame", "frame": 1 }\` | \`{ "op": "clear_frame", "frame": 1 }\` | \`{ "op": "set_hold", "frame": 1, "hold": 6 }\`
5. \`{ "op": "add_layer", "name": "Action", "allFrames": true }\` | \`{ "op": "select_layer", "layer": 2 }\` (or layer name) | \`{ "op": "set_layer", "name": "Sky", "opacity": 80, "blendMode": "source-over|multiply|screen|overlay|darken|lighten", "visible": true }\`
6. \`{ "op": "draw_shape", "frame": 1, "shape": "rect|ellipse|line", "x": ${Math.round(engine.W / 2)}, "y": ${Math.round(engine.H / 2)}, "w": 120, "h": 120, "color": "#1b1f2a", "fill": true, "fillColor": "#e8472f", "stroke": true, "strokeWidth": 4, "rotDeg": 0, "alpha": 1, "name": "Ball" }\` (or \`x1,y1,x2,y2\` for lines)
7. \`{ "op": "draw_stroke", "frame": 1, "points": [[100,${Math.round(engine.H * 0.74)}],[${Math.round(engine.W * 0.31)},${Math.round(engine.H * 0.6)}],[${Math.round(engine.W * 0.52)},${Math.round(engine.H * 0.74)}]], "color": "#2d6cdf", "size": 6, "brush": "round|pencil|soft|chalk|chisel|calli", "closed": false, "fill": false, "fillColor": "#ffffff", "outlineColor": "#1b1f2a", "outlineWidth": 3, "name": "Hill" }\`
8. \`{ "op": "add_text", "frame": 1, "text": "HELLO", "x": ${Math.round(engine.W / 2)}, "y": ${Math.round(engine.H * 0.28)}, "fontSize": 52, "bold": true, "italic": false, "align": "center", "color": "#ffffff", "outlineColor": "#1b1f2a", "outlineWidth": 5, "name": "Title" }\`
9. \`{ "op": "add_bubble", "frame": 1, "text": "Whoa!", "style": "speech|thought|shout|caption", "tail": "bottom-left|bottom-right|top-left|top-right", "x": ${Math.round(engine.W * 0.56)}, "y": ${Math.round(engine.H * 0.33)}, "fontSize": 22, "name": "Bubble1" }\`
10. \`{ "op": "edit_object", "frame": 1, "target": "Ball", "dx": 20, "dy": -10, "w": 140, "h": 140, "rotDeg": 15, "alpha": 0.9, "color": "#...", "fillColor": "#...", "zOrder": "front|forward|backward|back" }\`
11. \`{ "op": "delete_object", "frame": 1, "target": "Ball" }\`
12. \`{ "op": "tween_object", "frame": 1, "target": "Ball", "frames": 12, "to": { "x": ${Math.round(engine.W * 0.8)}, "y": ${Math.round(engine.H * 0.78)}, "rotDeg": 360, "sx": 1.15, "sy": 0.85, "alpha": 1 }, "ease": "linear|inout|in|out|back|bounce|elastic", "arc": true }\` (or \`arc: {"x": ${Math.round(engine.W / 2)}, "y": ${Math.round(engine.H * 0.16)}}\`)
13. \`{ "op": "place_character", "frame": 1, "preset": "${charList}", "pose": "${poseList}", "x": ${Math.round(engine.W / 2)}, "y": ${Math.round(engine.H * 0.85)}, "scale": 0.95, "prop": "${propList}" }\` (Note: \`place_character\` places on that frame only; combine with \`tween_object\` to animate a character smoothly across frames, or \`walk_character\` for full leg-stride walk cycles)
14. \`{ "op": "walk_character", "frame": 1, "preset": "Alex", "x1": ${Math.round(engine.W * 0.16)}, "x2": ${Math.round(engine.W * 0.82)}, "y": ${Math.round(engine.H * 0.85)}, "scale": 0.95, "frames": 16, "run": false }\`
15. \`{ "op": "run_script", "fps": 12, "background": "nightroom|blank", "replaceAll": false, "preset": "Maya", "actions": [{"do":"enter","to":"table"},{"do":"say","text":"Hi!","emotion":"happy","gesture":"hands"}] }\`
16. \`{ "op": "set_camera", "frame": 1, "x": ${Math.round(engine.W / 2)}, "y": ${Math.round(engine.H / 2)}, "z": 1.25, "ease": "inout" }\` (Always set a neutral key \`z: 1\` on Frame 1 before zooming later!)
17. \`{ "op": "set_fx", "frame": 1, "bri": 100, "con": 105, "sat": 120, "hue": 0, "blur": 0, "fxOpacity": 100, "zoom": 100, "inv": false }\`
18. \`{ "op": "add_sfx", "frame": 1, "sfxId": "${sfxList}" }\`

### User Request
${cleanGoal}

Remember: output ONLY valid JSON wrapped in \`\`\`json ... \`\`\`. No extra explanation outside the JSON block.`;
}

export function getAiBridgeDemos(W = 960, H = 540): { name: string; badge: string; bundle: AiCommandBundle }[] {
  const sx = W / 960;
  const sy = H / 540;
  const u = Math.min(sx, sy);
  const px = (x: number) => Math.round(x * sx);
  const py = (y: number) => Math.round(y * sy);
  const sz = (v: number) => Math.max(4, Math.round(v * u));

  return [
    {
      name: 'Neon Bouncing Ball',
      badge: 'Arc Tween + SFX',
      bundle: {
        summary: 'Dark stage with neon ball arcing across 14 frames with bounce ease and SFX',
        commands: [
          { op: 'set_canvas', fps: 12, paperBg: 'slate', loop: true },
          { op: 'select_frame', frame: 1 },
          { op: 'clear_frame', frame: 1 },
          { op: 'draw_shape', shape: 'rect', x: px(480), y: py(468), w: px(860), h: sz(12), fill: true, fillColor: '#334155', stroke: false, name: 'Floor' },
          { op: 'draw_shape', shape: 'ellipse', x: px(150), y: py(424), w: sz(68), h: sz(68), fill: true, fillColor: '#e8472f', color: '#ffd166', strokeWidth: 4, name: 'NeonBall' },
          { op: 'add_sfx', frame: 1, sfxId: 'whoosh' },
          { op: 'tween_object', target: 'NeonBall', frames: 14, to: { x: px(800), y: py(424), rotDeg: 540 }, ease: 'bounce', arc: { x: px(475), y: py(70) } },
          { op: 'add_sfx', frame: 8, sfxId: 'boing' },
          { op: 'select_frame', frame: 1 },
        ],
      },
    },
    {
      name: 'Hero Title + Camera Zoom',
      badge: 'Typography + Cam',
      bundle: {
        summary: 'Crisp animated title card with accent bar and smooth camera push-in',
        commands: [
          { op: 'set_canvas', fps: 12, paperBg: 'slate', loop: true },
          { op: 'select_frame', frame: 1 },
          { op: 'clear_frame', frame: 1 },
          { op: 'draw_shape', shape: 'rect', x: px(480), y: py(315), w: sz(40), h: sz(8), fill: true, fillColor: '#e8472f', stroke: false, name: 'AccentBar' },
          { op: 'tween_object', target: 'AccentBar', frames: 10, to: { w: Math.round(W * 0.48) }, ease: 'out' },
          { op: 'select_frame', frame: 1 },
          { op: 'add_text', text: 'TWEEN STUDIO', x: px(480), y: py(245), fontSize: sz(58), bold: true, color: '#ffffff', outlineColor: '#e8472f', outlineWidth: 4, alpha: 0.25, name: 'HeroTitle' },
          { op: 'tween_object', target: 'HeroTitle', frames: 10, to: { y: py(255), sx: 1.08, sy: 1.08, alpha: 1 }, ease: 'back' },
          { op: 'set_camera', frame: 1, x: px(480), y: py(270), z: 1.0, ease: 'inout' },
          { op: 'set_camera', frame: 11, x: px(480), y: py(270), z: 1.18, ease: 'inout' },
          { op: 'set_hold', frame: 11, hold: 8 },
          { op: 'add_sfx', frame: 1, sfxId: 'chime' },
        ],
      },
    },
    {
      name: 'Character Wave & Comic Bubble',
      badge: 'Character + Pop',
      bundle: {
        summary: 'Maya waves cheerfully with an animated speech bubble pop-in',
        commands: [
          { op: 'set_canvas', fps: 12, paperBg: 'cream', loop: true },
          { op: 'select_frame', frame: 1 },
          { op: 'clear_frame', frame: 1 },
          { op: 'place_character', preset: 'Maya', pose: 'Wave (front)', x: px(400), y: py(458), scale: Number((0.95 * u).toFixed(2)), name: 'MayaHero' },
          { op: 'add_bubble', text: 'Ready to animate!', style: 'speech', tail: 'bottom-left', x: px(630), y: py(175), fontSize: Math.max(15, sz(20)), name: 'MayaBubble' },
          { op: 'tween_object', target: 'MayaBubble', frames: 8, to: { dy: -sz(14), sx: 1.05, sy: 1.05 }, ease: 'elastic' },
          { op: 'set_hold', frame: 9, hold: 10 },
          { op: 'add_sfx', frame: 1, sfxId: 'pop' },
        ],
      },
    },
    {
      name: 'Rocket Liftoff',
      badge: 'Shapes + Thrust',
      bundle: {
        summary: 'Stylized rocket launches skyward with exhaust flame and whoosh SFX',
        commands: [
          { op: 'set_canvas', fps: 12, paperBg: 'slate', loop: true },
          { op: 'select_frame', frame: 1 },
          { op: 'clear_frame', frame: 1 },
          { op: 'draw_shape', shape: 'rect', x: px(480), y: py(485), w: Math.round(W * 0.6), h: sz(14), fill: true, fillColor: '#475569', stroke: false, name: 'LaunchPad' },
          { op: 'draw_stroke', points: [[px(460), py(450)], [px(500), py(450)], [px(480), py(505)]], closed: true, fill: true, fillColor: '#f59e0b', color: '#fef08a', size: 3, name: 'Flame' },
          { op: 'tween_object', target: 'Flame', frames: 14, to: { y: py(145), sx: 1.3, sy: 1.7, alpha: 0.9 }, ease: 'in' },
          { op: 'select_frame', frame: 1 },
          { op: 'draw_shape', shape: 'ellipse', x: px(480), y: py(395), w: sz(54), h: sz(118), fill: true, fillColor: '#f8fafc', color: '#e8472f', strokeWidth: 4, name: 'RocketBody' },
          { op: 'tween_object', target: 'RocketBody', frames: 14, to: { y: py(65), sx: 0.85, sy: 0.95 }, ease: 'in' },
          { op: 'add_sfx', frame: 1, sfxId: 'whoosh' },
          { op: 'select_frame', frame: 1 },
        ],
      },
    },
    {
      name: 'Sunrise Hills Scene',
      badge: 'Multi-Layer',
      bundle: {
        summary: 'Layered sky, rising sun tween, and vector rolling hills',
        commands: [
          { op: 'set_canvas', fps: 12, paperBg: 'white', loop: true },
          { op: 'select_frame', frame: 1 },
          { op: 'clear_frame', frame: 1 },
          { op: 'draw_shape', shape: 'rect', x: px(480), y: py(270), w: W, h: H, fill: true, fillColor: '#1e293b', stroke: false, name: 'SkyBackdrop' },
          { op: 'draw_shape', shape: 'ellipse', x: px(480), y: py(430), w: sz(130), h: sz(130), fill: true, fillColor: '#f59e0b', color: '#fde68a', strokeWidth: 4, name: 'RisingSun' },
          { op: 'tween_object', target: 'RisingSun', frames: 14, to: { y: py(145), sx: 1.15, sy: 1.15 }, ease: 'out' },
          { op: 'select_frame', frame: 1 },
          { op: 'add_layer', name: 'Foreground Hills', allFrames: true },
          { op: 'draw_stroke', points: [[0, py(420)], [px(220), py(340)], [px(490), py(405)], [px(760), py(330)], [W, py(395)], [W, H], [0, H]], closed: true, fill: true, fillColor: '#15803d', color: '#14532d', size: 4, name: 'GreenHills' },
          { op: 'add_sfx', frame: 1, sfxId: 'sparkle' },
        ],
      },
    },
  ];
}

export const AI_BRIDGE_DEMOS = getAiBridgeDemos(960, 540);

