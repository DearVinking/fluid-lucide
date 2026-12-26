export interface PathPoint {
  x: number;
  y: number;
}

interface LineSegment {
  type: "L";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  length: number;
}

interface CubicSegment {
  type: "C";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  x3: number;
  y3: number;
  length: number;
  lut: Float64Array;
}

interface QuadSegment {
  type: "Q";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  lut: Float64Array;
}

interface ArcSegment {
  type: "A";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  cosPhi: number;
  sinPhi: number;
  theta1: number;
  dTheta: number;
  length: number;
  lut: Float64Array;
}

type Segment = LineSegment | CubicSegment | QuadSegment | ArcSegment;

export interface ParsedPath {
  readonly length: number;
  pointAt(distance: number): PathPoint;
  sliceCurve?: (start: number, end: number) => string;
}

const LUT_STEPS = 32;
const TOKEN_RE = /[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;

function cubicPoint(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  t: number,
): PathPoint {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const a = mt2 * mt;
  const b = 3 * mt2 * t;
  const c = 3 * mt * t2;
  const d = t2 * t;
  return {
    x: a * x0 + b * x1 + c * x2 + d * x3,
    y: a * y0 + b * y1 + c * y2 + d * y3,
  };
}

function quadPoint(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
): PathPoint {
  const mt = 1 - t;
  const a = mt * mt;
  const b = 2 * mt * t;
  const c = t * t;
  return {
    x: a * x0 + b * x1 + c * x2,
    y: a * y0 + b * y1 + c * y2,
  };
}

function arcPoint(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  cosPhi: number,
  sinPhi: number,
  theta1: number,
  dTheta: number,
  t: number,
): PathPoint {
  const angle = theta1 + dTheta * t;
  const px = rx * Math.cos(angle);
  const py = ry * Math.sin(angle);
  return {
    x: cosPhi * px - sinPhi * py + cx,
    y: sinPhi * px + cosPhi * py + cy,
  };
}

function buildLut(sample: (t: number) => PathPoint): {
  length: number;
  lut: Float64Array;
} {
  const lut = new Float64Array(LUT_STEPS + 1);
  let prev = sample(0);
  let total = 0;
  for (let i = 1; i <= LUT_STEPS; i++) {
    const pt = sample(i / LUT_STEPS);
    total += Math.hypot(pt.x - prev.x, pt.y - prev.y);
    lut[i] = total;
    prev = pt;
  }
  return { length: total, lut };
}

function lookupT(lut: Float64Array, distance: number): number {
  const total = lut[LUT_STEPS];
  if (total === 0 || distance <= 0) return 0;
  if (distance >= total) return 1;
  let lo = 0;
  let hi = LUT_STEPS;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (lut[mid] < distance) lo = mid;
    else hi = mid;
  }
  const span = lut[hi] - lut[lo];
  const frac = span > 0 ? (distance - lut[lo]) / span : 0;
  return (lo + frac) / LUT_STEPS;
}

function makeLine(x0: number, y0: number, x1: number, y1: number): LineSegment {
  return {
    length: Math.hypot(x1 - x0, y1 - y0),
    type: "L",
    x0,
    x1,
    y0,
    y1,
  };
}

function makeCubic(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
): CubicSegment {
  const { length, lut } = buildLut((t) =>
    cubicPoint(x0, y0, x1, y1, x2, y2, x3, y3, t),
  );
  return { length, lut, type: "C", x0, x1, x2, x3, y0, y1, y2, y3 };
}

function makeQuad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): QuadSegment {
  const { length, lut } = buildLut((t) => quadPoint(x0, y0, x1, y1, x2, y2, t));
  return { length, lut, type: "Q", x0, x1, x2, y0, y1, y2 };
}

function vectorAngle(ux: number, uy: number, vx: number, vy: number): number {
  const sign = ux * vy - uy * vx < 0 ? -1 : 1;
  const dot = ux * vx + uy * vy;
  const mag = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  return sign * Math.acos(Math.max(-1, Math.min(1, dot / mag)));
}

function makeArc(
  x0: number,
  y0: number,
  rxIn: number,
  ryIn: number,
  rotationDeg: number,
  largeArc: boolean,
  sweep: boolean,
  x1: number,
  y1: number,
): Segment {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0 || (x0 === x1 && y0 === y1)) {
    return makeLine(x0, y0, x1, y1);
  }

  const phi = (rotationDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (x0 - x1) / 2;
  const dy2 = (y0 - y1) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const scale = Math.sqrt(lambda);
    rx *= scale;
    ry *= scale;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(num / den);
  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (x0 + x1) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y0 + y1) / 2;

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;

  const theta1 = vectorAngle(1, 0, ux, uy);
  let dTheta = vectorAngle(ux, uy, vx, vy);
  if (!sweep && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweep && dTheta < 0) dTheta += 2 * Math.PI;

  const { length, lut } = buildLut((t) =>
    arcPoint(cx, cy, rx, ry, cosPhi, sinPhi, theta1, dTheta, t),
  );
  return {
    cosPhi,
    cx,
    cy,
    dTheta,
    length,
    lut,
    rx,
    ry,
    sinPhi,
    theta1,
    type: "A",
  };
}

function parameterAt(seg: Segment, distance: number): number {
  if (seg.type !== "L") return lookupT(seg.lut, distance);
  return seg.length > 0 ? distance / seg.length : 0;
}

function segmentPoint(seg: Segment, t: number): PathPoint {
  switch (seg.type) {
    case "L": {
      return {
        x: seg.x0 + (seg.x1 - seg.x0) * t,
        y: seg.y0 + (seg.y1 - seg.y0) * t,
      };
    }
    case "C": {
      return cubicPoint(
        seg.x0,
        seg.y0,
        seg.x1,
        seg.y1,
        seg.x2,
        seg.y2,
        seg.x3,
        seg.y3,
        t,
      );
    }
    case "Q": {
      return quadPoint(seg.x0, seg.y0, seg.x1, seg.y1, seg.x2, seg.y2, t);
    }
    case "A": {
      return arcPoint(
        seg.cx,
        seg.cy,
        seg.rx,
        seg.ry,
        seg.cosPhi,
        seg.sinPhi,
        seg.theta1,
        seg.dTheta,
        t,
      );
    }
  }
}

function controlPoint(
  seg: CubicSegment | QuadSegment,
  point: PathPoint,
  t: number,
  interval: number,
): string {
  const u = 1 - t;
  let dx = u * (seg.x1 - seg.x0) + t * (seg.x2 - seg.x1);
  let dy = u * (seg.y1 - seg.y0) + t * (seg.y2 - seg.y1);
  if (seg.type === "C") {
    dx = u * dx + t * (u * (seg.x2 - seg.x1) + t * (seg.x3 - seg.x2));
    dy = u * dy + t * (u * (seg.y2 - seg.y1) + t * (seg.y3 - seg.y2));
  }
  return `${point.x + interval * dx} ${point.y + interval * dy}`;
}

function segmentCommand(seg: Segment, start: number, end: number): string {
  const last = segmentPoint(seg, end);
  const to = `${last.x} ${last.y}`;
  if (seg.type === "L") return `L${to}`;
  if (seg.type === "A") {
    const angle = (Math.atan2(seg.sinPhi, seg.cosPhi) * 180) / Math.PI;
    const largeArc = Math.abs(seg.dTheta * (end - start)) > Math.PI ? 1 : 0;
    const sweep = seg.dTheta > 0 ? 1 : 0;
    return `A${seg.rx} ${seg.ry} ${angle} ${largeArc} ${sweep} ${to}`;
  }
  const first = segmentPoint(seg, start);
  const c1 = controlPoint(seg, first, start, end - start);
  if (seg.type === "Q") return `Q${c1} ${to}`;
  const c2 = controlPoint(seg, last, end, start - end);
  return `C${c1} ${c2} ${to}`;
}

export function parseSvgPath(d: string): ParsedPath {
  const tokens = d.match(TOKEN_RE) ?? [];
  const segments: Segment[] = [];
  let i = 0;
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let lastCx = 0;
  let lastCy = 0;
  let prevCmd = "";

  const nextNum = (): number => Number(tokens[i++]);
  const nextFlag = (): boolean => {
    const token = tokens[i++];
    if (token.length > 1) {
      tokens.splice(i, 0, token.slice(1));
    }
    return token[0] !== "0";
  };
  const isCmd = (token: string | undefined): boolean =>
    token !== undefined && /^[a-zA-Z]$/.test(token);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    } else if (cmd === "M") {
      cmd = "L";
    } else if (cmd === "m") {
      cmd = "l";
    }

    const rel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    switch (upper) {
      case "M": {
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        cx = x;
        cy = y;
        startX = x;
        startY = y;
        break;
      }
      case "L": {
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        segments.push(makeLine(cx, cy, x, y));
        cx = x;
        cy = y;
        break;
      }
      case "H": {
        const x = nextNum() + (rel ? cx : 0);
        segments.push(makeLine(cx, cy, x, cy));
        cx = x;
        break;
      }
      case "V": {
        const y = nextNum() + (rel ? cy : 0);
        segments.push(makeLine(cx, cy, cx, y));
        cy = y;
        break;
      }
      case "C": {
        const x1 = nextNum() + (rel ? cx : 0);
        const y1 = nextNum() + (rel ? cy : 0);
        const x2 = nextNum() + (rel ? cx : 0);
        const y2 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        segments.push(makeCubic(cx, cy, x1, y1, x2, y2, x, y));
        lastCx = x2;
        lastCy = y2;
        cx = x;
        cy = y;
        break;
      }
      case "S": {
        const hasPrev = prevCmd === "C" || prevCmd === "S";
        const x1 = hasPrev ? 2 * cx - lastCx : cx;
        const y1 = hasPrev ? 2 * cy - lastCy : cy;
        const x2 = nextNum() + (rel ? cx : 0);
        const y2 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        segments.push(makeCubic(cx, cy, x1, y1, x2, y2, x, y));
        lastCx = x2;
        lastCy = y2;
        cx = x;
        cy = y;
        break;
      }
      case "Q": {
        const x1 = nextNum() + (rel ? cx : 0);
        const y1 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        segments.push(makeQuad(cx, cy, x1, y1, x, y));
        lastCx = x1;
        lastCy = y1;
        cx = x;
        cy = y;
        break;
      }
      case "T": {
        const hasPrev = prevCmd === "Q" || prevCmd === "T";
        const x1 = hasPrev ? 2 * cx - lastCx : cx;
        const y1 = hasPrev ? 2 * cy - lastCy : cy;
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        segments.push(makeQuad(cx, cy, x1, y1, x, y));
        lastCx = x1;
        lastCy = y1;
        cx = x;
        cy = y;
        break;
      }
      case "A": {
        const rx = nextNum();
        const ry = nextNum();
        const rot = nextNum();
        const largeArc = nextFlag();
        const sweep = nextFlag();
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        segments.push(makeArc(cx, cy, rx, ry, rot, largeArc, sweep, x, y));
        cx = x;
        cy = y;
        break;
      }
      case "Z": {
        if (cx !== startX || cy !== startY) {
          segments.push(makeLine(cx, cy, startX, startY));
        }
        cx = startX;
        cy = startY;
        break;
      }
      default:
        throw new Error(`Unsupported SVG path command: ${cmd}`);
    }
    prevCmd = upper;
  }

  const cumulative = new Float64Array(segments.length + 1);
  for (let s = 0; s < segments.length; s++) {
    cumulative[s + 1] = cumulative[s] + segments[s].length;
  }
  const totalLength = cumulative[segments.length];

  function sliceCurve(start: number, end: number): string {
    const from = start * totalLength;
    const to = end * totalLength;
    let d = "";
    for (let i = 0; i < segments.length && cumulative[i] < to; i++) {
      const seg = segments[i];
      if (!seg.length || cumulative[i + 1] <= from) continue;
      const left =
        from <= cumulative[i] ? 0 : parameterAt(seg, from - cumulative[i]);
      const right =
        to >= cumulative[i + 1] ? 1 : parameterAt(seg, to - cumulative[i]);
      if (!d) {
        const point = segmentPoint(seg, left);
        d = `M${point.x} ${point.y}`;
      }
      d += segmentCommand(seg, left, right);
    }
    return d;
  }

  return {
    length: totalLength,
    sliceCurve: segments.some((s) => s.type !== "L") ? sliceCurve : undefined,
    pointAt(distance: number): PathPoint {
      if (segments.length === 0) return { x: startX, y: startY };
      if (distance <= 0) return segmentPoint(segments[0], 0);
      if (distance >= totalLength) {
        return segmentPoint(segments[segments.length - 1], 1);
      }
      let lo = 0;
      let hi = segments.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cumulative[mid + 1] < distance) lo = mid + 1;
        else hi = mid;
      }
      const seg = segments[lo];
      return segmentPoint(seg, parameterAt(seg, distance - cumulative[lo]));
    },
  };
}
