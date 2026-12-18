import type { CharacterLook, CharacterPose, Point, RigState } from '../types/studio';
import { CHARACTER_DIMS, POSE0, charInfo, normalizeCharacterLook } from './character';
import { clamp } from '../utils/color';

export type JointId = 'head' | 'hip' | 'handN' | 'handF' | 'footN' | 'footF';

export interface RigJointPin {
  id: JointId;
  label: string;
  x: number;
  y: number;
  color: string;
}

/**
 * 2-bone inverse kinematics solver using the law of cosines.
 * Angles follow the studio rig convention: angle = 0 points straight down (0, +1),
 * positive angles swing forward along `dir` (+1 or -1).
 */
function solveArmAngles(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  L1: number,
  L2: number,
  dir: number,
  bendSign: number,
): { a1: number; a2: number } {
  const dx = (tx - sx) * dir;
  const dy = ty - sy;
  const dist = clamp(Math.hypot(dx, dy), Math.abs(L1 - L2) + 2, L1 + L2 - 1);
  const targetAng = Math.atan2(dx, dy);
  const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const offset = Math.acos(cosA);
  const a1 = targetAng - bendSign * offset;

  const ex = L1 * Math.sin(a1);
  const ey = L1 * Math.cos(a1);
  const a2Abs = Math.atan2(dx - ex, dy - ey);
  let el = a2Abs - a1;
  while (el > Math.PI) el -= Math.PI * 2;
  while (el < -Math.PI) el += Math.PI * 2;
  return { a1, a2: el };
}

export function computeStickJoints(rig: RigState): RigJointPin[] {
  const f = rig.f || 1;
  const T = rig.legLen;
  const TO = rig.torsoLen;
  const UA = rig.armLen;
  const FA = rig.armLen;
  const HR = rig.headSize;
  const th: [number, number] = [rig.thN, rig.thF];
  const sh: [number, number] = [rig.thN + rig.knN, rig.thF + rig.knF];
  const d = Math.max(Math.cos(th[0]) * T + Math.cos(sh[0]) * T, Math.cos(th[1]) * T + Math.cos(sh[1]) * T);
  const hy = rig.gy - d - rig.lift;
  const hip = { x: rig.x, y: hy };
  const sn = Math.sin(rig.lean);
  const cs = Math.cos(rig.lean);
  const neck = { x: hip.x + f * sn * TO, y: hip.y - cs * TO };
  const sho = { x: hip.x + f * sn * (TO - 8), y: hip.y - cs * (TO - 8) };
  const hd = rig.lean + rig.hd;
  const head = { x: neck.x + f * Math.sin(hd) * HR * 1.1, y: neck.y - Math.cos(hd) * HR * 1.1 };

  const footPt = (k: 0 | 1) => {
    const kn = { x: hip.x + f * Math.sin(th[k]) * T, y: hip.y + Math.cos(th[k]) * T };
    return { x: kn.x + f * Math.sin(sh[k]) * T, y: kn.y + Math.cos(sh[k]) * T };
  };
  const handPt = (ua: number, el: number) => {
    const elb = { x: sho.x + f * Math.sin(ua) * UA, y: sho.y + Math.cos(ua) * UA };
    return { x: elb.x + f * Math.sin(ua + el) * FA, y: elb.y + Math.cos(ua + el) * FA };
  };

  const fn = footPt(0);
  const ff = footPt(1);
  const hn = handPt(rig.uaN, rig.elN);
  const hf = handPt(rig.uaF, rig.elF);

  return [
    { id: 'hip', label: 'Hip', x: hip.x, y: hip.y, color: '#f59e0b' },
    { id: 'head', label: 'Head', x: head.x, y: head.y, color: '#10b981' },
    { id: 'handF', label: 'Far Hand', x: hf.x, y: hf.y, color: '#6366f1' },
    { id: 'footF', label: 'Far Foot', x: ff.x, y: ff.y, color: '#6366f1' },
    { id: 'handN', label: 'Near Hand', x: hn.x, y: hn.y, color: '#e8472f' },
    { id: 'footN', label: 'Near Foot', x: fn.x, y: fn.y, color: '#e8472f' },
  ];
}

export function applyStickJointDrag(rig: RigState, joint: JointId, pt: Point): RigState {
  const next = Object.assign({}, rig);
  const f = next.f || 1;
  const T = next.legLen;
  const TO = next.torsoLen;
  const UA = next.armLen;
  const FA = next.armLen;
  const th: [number, number] = [next.thN, next.thF];
  const sh: [number, number] = [next.thN + next.knN, next.thF + next.knF];
  const d = Math.max(Math.cos(th[0]) * T + Math.cos(sh[0]) * T, Math.cos(th[1]) * T + Math.cos(sh[1]) * T);
  const hy = next.gy - d - next.lift;

  if (joint === 'hip') {
    next.x = Math.round(pt.x);
    next.gy = Math.round(pt.y + d + next.lift);
    return next;
  }

  const hip = { x: next.x, y: hy };
  if (joint === 'head') {
    const dx = (pt.x - hip.x) * f;
    const dy = hip.y - pt.y;
    const ang = clamp(Math.atan2(dx, Math.max(20, dy)), -1.2, 1.2);
    next.lean = Math.round(ang * 0.72 * 100) / 100;
    next.hd = Math.round(clamp(ang * 0.35, -0.8, 0.8) * 100) / 100;
    return next;
  }

  if (joint === 'handN' || joint === 'handF') {
    const sn = Math.sin(next.lean);
    const cs = Math.cos(next.lean);
    const sho = { x: hip.x + f * sn * (TO - 8), y: hip.y - cs * (TO - 8) };
    const evalArm = (bend: number) => {
      const s = solveArmAngles(sho.x, sho.y, pt.x, pt.y, UA, FA, f, bend);
      const ua = clamp(Math.round(s.a1 * 100) / 100, -2.8, 2.8);
      const el = clamp(Math.round(s.a2 * 100) / 100, -0.2, 2.2);
      const px = sho.x + f * (Math.sin(ua) * UA + Math.sin(ua + el) * FA);
      const py = sho.y + Math.cos(ua) * UA + Math.cos(ua + el) * FA;
      return { ua, el, rawA1: s.a1, rawA2: s.a2, err: Math.hypot(px - pt.x, py - pt.y) };
    };
    let best = evalArm(1);
    if (best.rawA1 < -2.8 || best.rawA1 > 2.8 || best.rawA2 < -0.2 || best.rawA2 > 2.2) {
      const alt = evalArm(-1);
      if (alt.err + 1 < best.err) best = alt;
    }
    if (joint === 'handN') {
      next.uaN = best.ua;
      next.elN = best.el;
    } else {
      next.uaF = best.ua;
      next.elF = best.el;
    }
    return next;
  }

  if (joint === 'footN' || joint === 'footF') {
    const evalLeg = (bend: number) => {
      const s = solveArmAngles(hip.x, hip.y, pt.x, pt.y, T, T, f, bend);
      const thV = clamp(Math.round(s.a1 * 100) / 100, -1.8, 1.8);
      const knV = clamp(Math.round(s.a2 * 100) / 100, -2.2, 0.2);
      const px = hip.x + f * (Math.sin(thV) * T + Math.sin(thV + knV) * T);
      const py = hip.y + Math.cos(thV) * T + Math.cos(thV + knV) * T;
      return { thV, knV, rawA1: s.a1, rawA2: s.a2, err: Math.hypot(px - pt.x, py - pt.y) };
    };
    let best = evalLeg(-1);
    if (best.rawA1 < -1.8 || best.rawA1 > 1.8 || best.rawA2 < -2.2 || best.rawA2 > 0.2) {
      const alt = evalLeg(1);
      if (alt.err + 1 < best.err) best = alt;
    }
    if (joint === 'footN') {
      next.thN = best.thV;
      next.knN = best.knV;
    } else {
      next.thF = best.thV;
      next.knF = best.knV;
    }
    return next;
  }

  return next;
}

export function computeCharJoints(
  look: CharacterLook,
  pose: CharacterPose,
  ox: number,
  oy: number,
  sc: number,
): RigJointPin[] {
  look = normalizeCharacterLook(look);
  const fullPose = Object.assign({}, POSE0, pose);
  const info = charInfo(look, fullPose);
  const r = Math.PI / 180;
  const dir = fullPose.dir < 0 ? -1 : 1;
  const thLen = CHARACTER_DIMS.thigh * look.ll;
  const shLen = CHARACTER_DIMS.shin * look.ll;
  const legAnkle = (L: [number, number], sg: number) => {
    if (fullPose.view === 'front') {
      const h = L[0] * r;
      const tl = thLen * (1 - 0.62 * fullPose.fs);
      const kx = sg * Math.sin(h) * tl;
      const ky = Math.cos(h) * tl;
      const h2 = (L[0] - L[1]) * r;
      const hx = sg * (14 * look.bw + 5);
      return {
        x: info.hip[0] + hx + kx + sg * Math.sin(h2) * shLen,
        y: info.hip[1] + ky + Math.cos(h2) * shLen,
      };
    }
    const kX = Math.sin(L[0] * r) * dir * thLen;
    const kY = Math.cos(L[0] * r) * thLen;
    const a2 = (L[0] - L[1]) * r;
    return {
      x: (info.hip[0] + kX + Math.sin(a2) * dir * shLen) * fullPose.tv,
      y: info.hip[1] + kY + Math.cos(a2) * shLen,
    };
  };

  const fA = legAnkle(fullPose.lA, -1);
  const fB = legAnkle(fullPose.lB, 1);

  return [
    { id: 'hip', label: 'Root', x: ox + info.hip[0] * sc, y: oy + info.hip[1] * sc, color: '#f59e0b' },
    { id: 'head', label: 'Head', x: ox + info.head[0] * sc, y: oy + info.head[1] * sc, color: '#10b981' },
    { id: 'handF', label: 'Far Hand', x: ox + info.wB[0] * sc, y: oy + info.wB[1] * sc, color: '#6366f1' },
    { id: 'footF', label: 'Far Foot', x: ox + fB.x * sc, y: oy + fB.y * sc, color: '#6366f1' },
    { id: 'handN', label: 'Near Hand', x: ox + info.wA[0] * sc, y: oy + info.wA[1] * sc, color: '#e8472f' },
    { id: 'footN', label: 'Near Foot', x: ox + fA.x * sc, y: oy + fA.y * sc, color: '#e8472f' },
  ];
}

export function applyCharJointDrag(
  look: CharacterLook,
  pose: CharacterPose,
  x: number,
  y: number,
  sc: number,
  joint: JointId,
  pt: Point,
): { pose: CharacterPose; x: number; y: number } {
  look = normalizeCharacterLook(look);
  const next = Object.assign({}, POSE0, pose);
  const dir = next.dir < 0 ? -1 : 1;
  const info = charInfo(look, next);

  if (joint === 'hip') {
    const dx = pt.x - (x + info.hip[0] * sc);
    const dy = pt.y - (y + info.hip[1] * sc);
    return { pose: next, x: Math.round(x + dx), y: Math.round(y + dy) };
  }

  const lx = (pt.x - x) / Math.max(0.15, sc);
  const ly = (pt.y - y) / Math.max(0.15, sc);
  const r = Math.PI / 180;

  if (joint === 'head') {
    const dx = (lx - info.hip[0]) * (next.view === 'front' ? 1 : dir);
    const dy = info.hip[1] - ly;
    const deg = clamp((Math.atan2(dx, Math.max(25, dy)) * 180) / Math.PI, -30, 35);
    next.t = Math.round(deg * 0.65);
    next.hd = Math.round(clamp(deg * 0.35, -30, 30));
    return { pose: next, x, y };
  }

  if (joint === 'handN' || joint === 'handF') {
    const isFront = next.view === 'front';
    const ua = CHARACTER_DIMS.upperArm * look.al;
    const fa = CHARACTER_DIMS.forearm * look.al + (!isFront && joint === 'handN' ? 4 : 0);
    const sg = joint === 'handN' ? -1 : 1;
    const shO = 33 * look.bw - 1;
    const tr = next.t * r;
    const shoX = isFront ? info.sho[0] - 2 * Math.sin(tr) + sg * shO * Math.cos(tr) : info.sho[0];
    const shoY = isFront ? info.sho[1] + 2 * Math.cos(tr) + sg * shO * Math.sin(tr) : info.sho[1];
    const tx = isFront || Math.abs(next.tv) < 0.1 ? lx : lx / next.tv;
    const effDir = isFront ? sg : dir;
    const prefBend = isFront ? -1 : 1;
    const evalArm = (bend: number) => {
      const s = solveArmAngles(shoX, shoY, tx, ly, ua, fa, effDir, bend);
      const rawDeg1 = (s.a1 * 180) / Math.PI;
      const rawDeg2 = ((isFront ? -s.a2 : s.a2) * 180) / Math.PI;
      const deg1 = clamp(Math.round(rawDeg1), -90, 165);
      const deg2 = clamp(Math.round(rawDeg2), -30, 140);
      const a1r = deg1 * r;
      const a2r = (isFront ? deg1 - deg2 : deg1 + deg2) * r;
      const px = shoX + (Math.sin(a1r) * ua + Math.sin(a2r) * fa) * effDir;
      const py = shoY + Math.cos(a1r) * ua + Math.cos(a2r) * fa;
      return { deg1, deg2, rawDeg1, rawDeg2, err: Math.hypot(px - tx, py - ly) };
    };
    let best = evalArm(prefBend);
    if (best.rawDeg1 < -90 || best.rawDeg1 > 165 || best.rawDeg2 < -30 || best.rawDeg2 > 140) {
      const alt = evalArm(-prefBend);
      if (alt.err + 1 < best.err) best = alt;
    }
    if (joint === 'handN') next.aA = [best.deg1, best.deg2];
    else next.aB = [best.deg1, best.deg2];
    return { pose: next, x, y };
  }

  if (joint === 'footN' || joint === 'footF') {
    const isFront = next.view === 'front';
    const thL = CHARACTER_DIMS.thigh * look.ll * (isFront ? 1 - 0.62 * next.fs : 1);
    const shL = CHARACTER_DIMS.shin * look.ll;
    const sg = joint === 'footN' ? -1 : 1;
    const hipX = isFront ? info.hip[0] + sg * (14 * look.bw + 5) : info.hip[0];
    const hipY = info.hip[1];
    const tx = isFront || Math.abs(next.tv) < 0.1 ? lx : lx / next.tv;
    const effDir = isFront ? sg : dir;
    const evalLeg = (bend: number) => {
      const s = solveArmAngles(hipX, hipY, tx, ly, thL, shL, effDir, bend);
      const rawTh = (s.a1 * 180) / Math.PI;
      const rawKn = (-s.a2 * 180) / Math.PI;
      const thDeg = clamp(Math.round(rawTh), -85, 85);
      const knDeg = clamp(Math.round(rawKn), -5, 130);
      const h1 = thDeg * r;
      const h2 = (thDeg - knDeg) * r;
      const px = hipX + (Math.sin(h1) * thL + Math.sin(h2) * shL) * effDir;
      const py = hipY + Math.cos(h1) * thL + Math.cos(h2) * shL;
      return { thDeg, knDeg, rawTh, rawKn, err: Math.hypot(px - tx, py - ly) };
    };
    let best = evalLeg(-1);
    if (best.rawTh < -85 || best.rawTh > 85 || best.rawKn < -5 || best.rawKn > 130) {
      const alt = evalLeg(1);
      if (alt.err + 1 < best.err) best = alt;
    }
    if (joint === 'footN') next.lA = [best.thDeg, best.knDeg];
    else next.lB = [best.thDeg, best.knDeg];
    return { pose: next, x, y };
  }

  return { pose: next, x, y };
}
