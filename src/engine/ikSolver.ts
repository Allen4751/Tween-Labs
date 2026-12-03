import type { CharacterLook, CharacterPose, Point, RigState } from '../types/studio';
import { POSE0, charInfo } from './character';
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
    const solved = solveArmAngles(sho.x, sho.y, pt.x, pt.y, UA, FA, f, -1);
    if (joint === 'handN') {
      next.uaN = clamp(Math.round(solved.a1 * 100) / 100, -2.8, 2.8);
      next.elN = clamp(Math.round(solved.a2 * 100) / 100, -0.2, 2.2);
    } else {
      next.uaF = clamp(Math.round(solved.a1 * 100) / 100, -2.8, 2.8);
      next.elF = clamp(Math.round(solved.a2 * 100) / 100, -0.2, 2.2);
    }
    return next;
  }

  if (joint === 'footN' || joint === 'footF') {
    const solved = solveArmAngles(hip.x, hip.y, pt.x, pt.y, T, T, f, 1);
    if (joint === 'footN') {
      next.thN = clamp(Math.round(solved.a1 * 100) / 100, -1.8, 1.8);
      next.knN = clamp(Math.round(solved.a2 * 100) / 100, -2.2, 0.2);
    } else {
      next.thF = clamp(Math.round(solved.a1 * 100) / 100, -1.8, 1.8);
      next.knF = clamp(Math.round(solved.a2 * 100) / 100, -2.2, 0.2);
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
  const fullPose = Object.assign({}, POSE0, pose);
  const info = charInfo(look, fullPose);
  const r = Math.PI / 180;
  const dir = fullPose.dir < 0 ? -1 : 1;
  const thLen = 62 * look.ll;
  const shLen = 60 * look.ll;
  const legAnkle = (L: [number, number], sg: number) => {
    if (fullPose.view === 'front') {
      const h = L[0] * r;
      const tl = thLen * (1 - 0.62 * fullPose.fs);
      const kx = sg * Math.sin(h) * tl;
      const ky = Math.cos(h) * tl;
      const h2 = (L[0] - L[1]) * r;
      const hx = sg * (14 * look.bw + 6);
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

  if (joint === 'head') {
    const dx = (lx - info.hip[0]) * (next.view === 'front' ? 1 : dir);
    const dy = info.hip[1] - ly;
    const deg = clamp((Math.atan2(dx, Math.max(25, dy)) * 180) / Math.PI, -30, 35);
    next.t = Math.round(deg * 0.65);
    next.hd = Math.round(clamp(deg * 0.35, -30, 30));
    return { pose: next, x, y };
  }

  if (joint === 'handN' || joint === 'handF') {
    const ua = 50 * look.al;
    const fa = 46 * look.al;
    const sw = 34 * look.bw + 3;
    const sg = joint === 'handN' ? -1 : 1;
    const shoX = next.view === 'front' ? info.sho[0] + sg * sw : info.sho[0];
    const shoY = info.sho[1];
    const effDir = next.view === 'front' ? sg : dir;
    const solved = solveArmAngles(shoX, shoY, lx, ly, ua, fa, effDir, -1);
    const deg1 = clamp(Math.round((solved.a1 * 180) / Math.PI), -90, 165);
    const deg2Raw = Math.round(((next.view === 'front' ? -solved.a2 : solved.a2) * 180) / Math.PI);
    const deg2 = clamp(deg2Raw, -30, 140);
    if (joint === 'handN') next.aA = [deg1, deg2];
    else next.aB = [deg1, deg2];
    return { pose: next, x, y };
  }

  if (joint === 'footN' || joint === 'footF') {
    const thL = 62 * look.ll;
    const shL = 60 * look.ll;
    const sg = joint === 'footN' ? -1 : 1;
    const hipX = next.view === 'front' ? info.hip[0] + sg * (14 * look.bw + 6) : info.hip[0];
    const hipY = info.hip[1];
    const effDir = next.view === 'front' ? sg : dir;
    const solved = solveArmAngles(hipX, hipY, lx, ly, thL, shL, effDir, 1);
    const thDeg = clamp(Math.round((solved.a1 * 180) / Math.PI), -85, 85);
    const knDeg = clamp(Math.round((-solved.a2 * 180) / Math.PI), -5, 130);
    if (joint === 'footN') next.lA = [thDeg, knDeg];
    else next.lB = [thDeg, knDeg];
    return { pose: next, x, y };
  }

  return { pose: next, x, y };
}
