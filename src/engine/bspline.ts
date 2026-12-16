import type { BSplineNode, Point } from '../types/studio';

function evalClampedCubicBSpline(span: BSplineNode[], t: number): Point {
  const m = span.length;
  const p = 3;
  const maxT = m - p;
  if (t <= 0) return { x: span[0].x, y: span[0].y };
  if (t >= maxT) return { x: span[m - 1].x, y: span[m - 1].y };

  const knot = (idx: number): number => {
    if (idx <= p) return 0;
    if (idx >= m) return maxT;
    return idx - p;
  };

  const k = Math.min(m - 1, Math.floor(t) + p);
  const dx = [span[k - 3].x, span[k - 2].x, span[k - 1].x, span[k].x];
  const dy = [span[k - 3].y, span[k - 2].y, span[k - 1].y, span[k].y];

  for (let r = 1; r <= p; r++) {
    for (let j = p; j >= r; j--) {
      const left = knot(k - p + j);
      const right = knot(k + j + 1 - r);
      const denom = right - left;
      const alpha = denom > 0 ? (t - left) / denom : 0;
      const inv = 1 - alpha;
      dx[j] = inv * dx[j - 1] + alpha * dx[j];
      dy[j] = inv * dy[j - 1] + alpha * dy[j];
    }
  }

  return { x: dx[p], y: dy[p] };
}

function splitAtCorners(seq: BSplineNode[]): BSplineNode[][] {
  if (seq.length < 2) return [];
  const spans: BSplineNode[][] = [];
  let cur: BSplineNode[] = [seq[0]];
  for (let i = 1; i < seq.length; i++) {
    const pt = seq[i];
    cur.push(pt);
    if (pt.corner && i < seq.length - 1) {
      spans.push(cur);
      cur = [pt];
    }
  }
  if (cur.length >= 2) {
    spans.push(cur);
  }
  return spans;
}

function buildSpans(nodes: BSplineNode[], closed: boolean): { periodic: boolean; spans: BSplineNode[][] } {
  if (nodes.length < 2) return { periodic: false, spans: [] };
  const isClosed = closed && nodes.length >= 3;
  if (!isClosed) {
    return { periodic: false, spans: splitAtCorners(nodes) };
  }
  const firstCorner = nodes.findIndex((n) => !!n.corner);
  if (firstCorner === -1) {
    return { periodic: true, spans: [] };
  }
  const rotated = [...nodes.slice(firstCorner), ...nodes.slice(0, firstCorner), nodes[firstCorner]];
  return { periodic: false, spans: splitAtCorners(rotated) };
}

export function traceBSplinePath(
  g: CanvasRenderingContext2D,
  nodes: BSplineNode[],
  closed: boolean,
  stepsPerSpan = 24,
): boolean {
  if (nodes.length < 2) return false;
  const { periodic, spans } = buildSpans(nodes, closed);

  g.beginPath();
  if (periodic) {
    const n = nodes.length;
    const pLast = nodes[n - 1];
    const p0 = nodes[0];
    const p1 = nodes[1];
    const sx = (pLast.x + 4 * p0.x + p1.x) / 6;
    const sy = (pLast.y + 4 * p0.y + p1.y) / 6;
    g.moveTo(sx, sy);

    for (let i = 0; i < n; i++) {
      const q1 = nodes[i];
      const q2 = nodes[(i + 1) % n];
      const q3 = nodes[(i + 2) % n];
      const b1x = (2 * q1.x + q2.x) / 3;
      const b1y = (2 * q1.y + q2.y) / 3;
      const b2x = (q1.x + 2 * q2.x) / 3;
      const b2y = (q1.y + 2 * q2.y) / 3;
      const b3x = (q1.x + 4 * q2.x + q3.x) / 6;
      const b3y = (q1.y + 4 * q2.y + q3.y) / 6;
      g.bezierCurveTo(b1x, b1y, b2x, b2y, b3x, b3y);
    }
    g.closePath();
    return true;
  }

  if (spans.length === 0) return false;
  g.moveTo(spans[0][0].x, spans[0][0].y);

  for (const span of spans) {
    const m = span.length;
    if (m === 2) {
      g.lineTo(span[1].x, span[1].y);
    } else if (m === 3) {
      g.quadraticCurveTo(span[1].x, span[1].y, span[2].x, span[2].y);
    } else if (m === 4) {
      g.bezierCurveTo(span[1].x, span[1].y, span[2].x, span[2].y, span[3].x, span[3].y);
    } else {
      const maxT = m - 3;
      const totalSteps = Math.max(stepsPerSpan, maxT * stepsPerSpan);
      for (let s = 1; s <= totalSteps; s++) {
        const t = (s / totalSteps) * maxT;
        const pt = evalClampedCubicBSpline(span, t);
        g.lineTo(pt.x, pt.y);
      }
    }
  }

  if (closed && nodes.length >= 3) {
    g.closePath();
  }
  return true;
}

export function sampleBSplinePoints(nodes: BSplineNode[], closed: boolean, stepsPerSpan = 20): Point[] {
  if (nodes.length < 2) return nodes.map((n) => ({ x: n.x, y: n.y }));
  const { periodic, spans } = buildSpans(nodes, closed);
  const out: Point[] = [];

  if (periodic) {
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      const q0 = nodes[(i - 1 + n) % n];
      const q1 = nodes[i];
      const q2 = nodes[(i + 1) % n];
      const q3 = nodes[(i + 2) % n];
      const startIdx = i === 0 ? 0 : 1;
      for (let s = startIdx; s <= stepsPerSpan; s++) {
        const u = s / stepsPerSpan;
        const u2 = u * u;
        const u3 = u2 * u;
        const inv = 1 - u;
        const w0 = (inv * inv * inv) / 6;
        const w1 = (3 * u3 - 6 * u2 + 4) / 6;
        const w2 = (-3 * u3 + 3 * u2 + 3 * u + 1) / 6;
        const w3 = u3 / 6;
        out.push({
          x: w0 * q0.x + w1 * q1.x + w2 * q2.x + w3 * q3.x,
          y: w0 * q0.y + w1 * q1.y + w2 * q2.y + w3 * q3.y,
        });
      }
    }
    return out;
  }

  if (spans.length === 0) return [];
  out.push({ x: spans[0][0].x, y: spans[0][0].y });
  for (const span of spans) {
    const m = span.length;
    if (m === 2) {
      out.push({ x: span[1].x, y: span[1].y });
    } else if (m === 3) {
      for (let s = 1; s <= stepsPerSpan; s++) {
        const u = s / stepsPerSpan;
        const inv = 1 - u;
        out.push({
          x: inv * inv * span[0].x + 2 * inv * u * span[1].x + u * u * span[2].x,
          y: inv * inv * span[0].y + 2 * inv * u * span[1].y + u * u * span[2].y,
        });
      }
    } else {
      const maxT = m - 3;
      const totalSteps = maxT * stepsPerSpan;
      for (let s = 1; s <= totalSteps; s++) {
        const t = (s / totalSteps) * maxT;
        out.push(evalClampedCubicBSpline(span, t));
      }
    }
  }
  return out;
}
