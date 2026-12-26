import type { ParsedPath } from "./path";
import type { IconElement, IconNode } from "./types";

import { parseSvgPath } from "./path";

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
}

export type Span = [start: number, end: number];

export interface Stroke {
  bounds: Bounds;
  closed: boolean;
  d: string;
  filled: boolean;
  length: number;
  node: IconElement;
  points: Point[];
  slash: boolean;
  sliceCurve?: ParsedPath["sliceCurve"];
  straight: boolean;
}

const samples = 64;
const elementCache = new WeakMap<IconElement, Stroke[]>();

function pathData([tag, a]: IconElement): string {
  switch (tag) {
    case "path":
      return String(a.d);
    case "line":
      return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
    case "polyline":
      return `M${a.points}`;
    case "polygon":
      return `M${a.points}Z`;
    case "circle":
    case "ellipse": {
      const rx = Number(a.r ?? a.rx);
      const ry = Number(a.r ?? a.ry);
      const arc = `a${rx} ${ry} 0 1 1 0`;
      return `M${a.cx} ${Number(a.cy) - ry}${arc} ${2 * ry}${arc} ${-2 * ry}Z`;
    }
    case "rect": {
      const width = Number(a.width);
      const height = Number(a.height);
      const rx = Math.min(Number(a.rx ?? a.ry ?? 0), width / 2);
      const ry = Math.min(Number(a.ry ?? a.rx ?? 0), height / 2);
      const arc = `a${rx} ${ry} 0 0 1`;
      const dx = width - 2 * rx;
      const dy = height - 2 * ry;
      return `M${Number(a.x ?? 0) + rx} ${a.y ?? 0}h${dx}${arc} ${rx} ${ry}v${dy}${arc} ${-rx} ${ry}h${-dx}${arc} ${-rx} ${-ry}v${-dy}${arc} ${rx} ${-ry}Z`;
    }
    default:
      throw new Error(`Unsupported Lucide SVG element: ${tag}`);
  }
}

function distanceSquared(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function samplePath(path: ParsedPath, length: number): Point[] {
  const last = samples * Math.max(1, Math.ceil(length / 12));
  const points = new Array<Point>(last + 1);
  function measure(index: number) {
    points[index] = path.pointAt((index / last) * length);
  }
  function subdivide(left: number, right: number) {
    const steps = right - left;
    if (steps === 1) return;
    const a = points[left];
    const b = points[right];
    const arc = (steps / last) * length;
    if (arc * arc - distanceSquared(a, b) > 0.04) {
      const mid = (left + right) >> 1;
      measure(mid);
      subdivide(left, mid);
      subdivide(mid, right);
      return;
    }
    const dx = (b.x - a.x) / steps;
    const dy = (b.y - a.y) / steps;
    for (let i = 1; i < steps; i++) {
      points[left + i] = { x: a.x + dx * i, y: a.y + dy * i };
    }
  }
  measure(0);
  measure(last);
  subdivide(0, last);
  return points;
}

function computeBounds(points: readonly Point[]): Bounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const { x, y } = points[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { maxX, maxY, minX, minY };
}

function measureElement(node: IconElement): Stroke[] {
  const cached = elementCache.get(node);
  if (cached) return cached;

  let cursor: Point = { x: 0, y: 0 };
  const parts = pathData(node).split(/(?=[Mm])/);
  const strokes = parts.map((part, index): Stroke => {
    const d =
      index === 0
        ? part
        : part.replace(
            /^m(-?\d*\.?\d+)[ ,]*(-?\d*\.?\d+)/,
            (_, x, y) => `m${cursor.x + Number(x)} ${cursor.y + Number(y)} `,
          );
    const parsed = parseSvgPath(d);
    const length = parsed.length;
    const points = samplePath(parsed, length);
    cursor = points[points.length - 1];
    const chord = Math.sqrt(distanceSquared(points[0], cursor));
    const straight = length - chord < 0.01;
    return {
      bounds: computeBounds(points),
      closed: length > 0.1 && chord < 0.05,
      d,
      filled: node[1].fill === "currentColor",
      length,
      node: parts.length === 1 ? node : ["path", { d }],
      points,
      slash: straight && length > 27,
      sliceCurve: parsed.sliceCurve,
      straight,
    };
  });

  elementCache.set(node, strokes);
  return strokes;
}

export function splitIcons(from: IconNode, to: IconNode) {
  const fixed: IconElement[] = [];
  const target = [...to];
  const source = from.filter((node) => {
    const d = pathData(node);
    const index = target.findIndex(
      (part) => part[1].fill === node[1].fill && pathData(part) === d,
    );
    if (index < 0) return true;
    fixed.push(...target.splice(index, 1));
    return false;
  });
  return {
    fixed,
    incoming: new Set(target.flatMap(measureElement)),
    outgoing: new Set(source.flatMap(measureElement)),
  };
}

export function projectStroke(part: Stroke, bases: Set<Stroke>) {
  if (part.length < 0.25) return;
  const pb = part.bounds;
  const candidates: Stroke[] = [];
  for (const base of bases) {
    if (part.filled !== base.filled || part.slash !== base.slash) continue;
    const bb = base.bounds;
    if (
      pb.maxX + 0.25 < bb.minX ||
      pb.minX - 0.25 > bb.maxX ||
      pb.maxY + 0.25 < bb.minY ||
      pb.minY - 0.25 > bb.maxY
    )
      continue;
    candidates.push(base);
  }
  if (candidates.length === 0) return;

  const hits = new Map<Stroke, number[]>();
  const partPoints = part.points;
  for (let p = 0; p < partPoints.length; p++) {
    const point = partPoints[p];
    const px = point.x;
    const py = point.y;
    let nearest: Stroke | undefined;
    let index = 0;
    let distance = 0.0625;
    for (let c = 0; c < candidates.length; c++) {
      const base = candidates[c];
      const bb = base.bounds;
      if (
        px < bb.minX - 0.25 ||
        px > bb.maxX + 0.25 ||
        py < bb.minY - 0.25 ||
        py > bb.maxY + 0.25
      )
        continue;
      const bPoints = base.points;
      for (let i = 0; i < bPoints.length; i++) {
        const dx = px - bPoints[i].x;
        const dy = py - bPoints[i].y;
        const squared = dx * dx + dy * dy;
        if (squared >= distance) continue;
        distance = squared;
        nearest = base;
        index = i;
      }
    }
    if (!nearest) return;
    const offsets = hits.get(nearest);
    if (offsets) offsets.push(index);
    else hits.set(nearest, [index]);
  }
  return hits;
}

export function sharedSpans(base: Stroke, offsets: number[]): Span[] {
  const spans: Span[] = [];
  const last = base.points.length - 1;
  offsets.sort((a, b) => a - b);
  for (let i = 0; i < offsets.length; i++) {
    const offset = offsets[i] / last;
    const previous = spans.at(-1);
    if (previous && (offset - previous[1]) * base.length < 0.5) {
      previous[1] = offset;
    } else {
      spans.push([offset, offset]);
    }
  }
  const visible = spans.filter(
    ([start, end]) => (end - start) * base.length > 0.15,
  );
  for (const span of visible) {
    if (span[0] * base.length < 0.25) span[0] = 0;
    if ((1 - span[1]) * base.length < 0.25) span[1] = 1;
  }
  return visible;
}

function landmarks(stroke: Stroke): Point[] {
  const stride = (stroke.points.length - 1) / samples;
  const result = new Array<Point>(samples + 1);
  for (let i = 0; i <= samples; i++) {
    result[i] = stroke.points[i * stride];
  }
  return result;
}

function packPoints(points: readonly Point[]): Float64Array {
  const packed = new Float64Array(points.length * 2);
  for (let i = 0; i < points.length; i++) {
    packed[i * 2] = points[i].x;
    packed[i * 2 + 1] = points[i].y;
  }
  return packed;
}

export function alignStrokes(from: Stroke, to: Stroke) {
  const length = Math.min(from.length, to.length);
  if (
    from.closed !== to.closed ||
    from.straight !== to.straight ||
    from.slash !== to.slash ||
    from.filled !== to.filled ||
    length < 0.72 * Math.max(from.length, to.length) ||
    length < 0.1
  )
    return;

  const source = landmarks(from);
  const target = landmarks(to);
  const count = from.closed ? samples : samples + 1;
  const maxOffset = from.closed ? samples : 1;
  let bestSum = Infinity;
  let bestOffset = 0;
  let bestReversed = false;

  for (let dir = 0; dir < 2; dir++) {
    const reversed = dir === 1;
    for (let offset = 0; offset < maxOffset; offset++) {
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const idx = (i + offset) % count;
        const tPt = reversed ? target[samples - idx] : target[idx];
        const dx = source[i].x - tPt.x;
        const dy = source[i].y - tPt.y;
        sum += dx * dx + dy * dy;
        if (sum >= bestSum) break;
      }
      if (sum < bestSum) {
        bestSum = sum;
        bestOffset = offset;
        bestReversed = reversed;
      }
    }
  }

  const cost = bestSum / count;
  const aligned = new Array<Point>(samples + 1);
  for (let i = 0; i <= samples; i++) {
    const idx = (i + bestOffset) % count;
    aligned[i] = bestReversed ? target[samples - idx] : target[idx];
  }

  const limit = from.closed ? 2 : Math.min(4.5, length * 0.26);
  if (cost > limit * limit) {
    const dx = aligned[0].x - source[0].x;
    const dy = aligned[0].y - source[0].y;
    for (let i = 0; i <= samples; i++) {
      const ex = source[i].x + dx - aligned[i].x;
      const ey = source[i].y + dy - aligned[i].y;
      if (ex * ex + ey * ey >= 0.01) return;
    }
    if (cost > 6.1 * 6.1) return;
  }

  const sourceVertices = from.straight ? [source[0], source[samples]] : source;
  const targetVertices = from.straight
    ? [aligned[0], aligned[samples]]
    : aligned;

  return {
    cost,
    from,
    source: packPoints(sourceVertices),
    target: packPoints(targetVertices),
    to,
  };
}
