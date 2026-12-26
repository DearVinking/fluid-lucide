import type { Span, Stroke } from "./geometry";
import type {
  FluidTransitionOptions,
  FluidTransitionPlan,
  IconElement,
  IconNode,
} from "./types";

import { clamp, easeInOut, grow, mix } from "./easing";
import {
  alignStrokes,
  projectStroke,
  sharedSpans,
  splitIcons,
} from "./geometry";

export const defaultDuration = 0.36;

type Tween = (progress: number) => IconElement[];

interface Contour {
  base: Stroke;
  spans: Span[];
}

interface ColorPalette {
  from: string;
  to: string;
}

const planCache = new WeakMap<IconNode, WeakMap<IconNode, FluidTransitionPlan>>();

function ease(value: number): number {
  return easeInOut(clamp(0, 1, value));
}

function round5(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

function mixColor(from: string, to: string, amount: number): string {
  if (amount <= 0) return from;
  if (amount >= 1) return to;
  return `color-mix(in oklab, ${from} ${round5((1 - amount) * 100)}%, ${to})`;
}

function tint(nodes: readonly IconElement[], color: string): IconElement[] {
  return nodes.map(([tag, attrs]) => [
    tag,
    attrs.fill === "currentColor"
      ? { ...attrs, fill: color, stroke: color }
      : { ...attrs, stroke: color },
  ]);
}

function layer(nodes: readonly IconElement[], opacity: number): IconElement[] {
  if (opacity <= 0) return [];
  if (opacity >= 1) return [...nodes];
  return nodes.map(([tag, attrs]) => [tag, { ...attrs, opacity }]);
}

function interpolatePoints(
  source: Float64Array,
  target: Float64Array,
  amount: number,
  closed: boolean,
): string {
  let d = `M${round5(mix(source[0], target[0], amount))} ${round5(mix(source[1], target[1], amount))}`;
  for (let i = 2; i < source.length; i += 2) {
    d += ` ${round5(mix(source[i], target[i], amount))} ${round5(mix(source[i + 1], target[i + 1], amount))}`;
  }
  return closed ? `${d}Z` : d;
}

function matchContours(bases: Set<Stroke>, parts: Set<Stroke>) {
  const matches = new Map<Stroke, number[]>();
  const retained: IconElement[] = [];
  for (const part of parts) {
    const hits = projectStroke(part, bases);
    if (!hits) continue;
    parts.delete(part);
    retained.push(part.node);
    for (const [base, offsets] of hits) {
      const existing = matches.get(base);
      if (existing) existing.push(...offsets);
      else matches.set(base, offsets);
    }
  }

  const contours: Contour[] = [];
  for (const [base, offsets] of matches) {
    const spans = sharedSpans(base, offsets);
    if (!spans.length) continue;
    bases.delete(base);
    contours.push({ base, spans });
  }
  return { contours, retained };
}

function matchMotions(
  outgoing: Set<Stroke>,
  incoming: Set<Stroke>,
  colors?: ColorPalette,
): Tween[] {
  const candidates = [...outgoing]
    .flatMap((from) => [...incoming].map((to) => alignStrokes(from, to)))
    .filter((pair) => pair !== undefined)
    .sort((a, b) => a.cost - b.cost);
  const motions: Tween[] = [];
  for (const { from, source, target, to } of candidates) {
    if (!outgoing.has(from) || !incoming.has(to)) continue;
    outgoing.delete(from);
    incoming.delete(to);
    const fill = from.filled ? "currentColor" : undefined;
    motions.push((t) => {
      const amount = easeInOut(t);
      const curve: IconElement[] = [
        [
          "path",
          {
            d: interpolatePoints(source, target, amount, from.closed),
            fill,
          },
        ],
      ];
      const edge = Math.min(t, 1 - t);
      const nodes =
        edge >= 0.12
          ? curve
          : [
              ...layer([t < 0.5 ? from.node : to.node], ease((0.12 - edge) / 0.08)),
              ...layer(curve, ease(edge / 0.08)),
            ];
      return colors
        ? tint(nodes, mixColor(colors.from, colors.to, amount))
        : nodes;
    });
  }
  return motions;
}

function origin({ closed, points, slash, straight }: Stroke): number {
  if (closed) return 0;
  const first = points[0];
  const last = points[points.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const middle = points[(points.length - 1) / 2];
  if (slash) return dy > 0 ? 0 : 1;
  if (straight && Math.hypot(middle.x - 12, middle.y - 12) < 0.1) return 0.5;
  if (!straight && (Math.abs(dx) < 0.1 || Math.abs(dy) < 0.1)) return 0.5;
  return (Math.abs(dx) >= Math.abs(dy) ? dx : dy) > 0 ? 0 : 1;
}

function scaleAround(strokes: Stroke[], minimum: number) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { bounds } of strokes) {
    if (bounds.minX < minX) minX = bounds.minX;
    if (bounds.maxX > maxX) maxX = bounds.maxX;
    if (bounds.minY < minY) minY = bounds.minY;
    if (bounds.maxY > maxY) maxY = bounds.maxY;
  }
  const x = (minX + maxX) / 2;
  const y = (minY + maxY) / 2;
  return (visible: number) => {
    const scale = mix(minimum, 1, grow(visible));
    return `translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`;
  };
}

function penStrokes(
  strokes: Set<Stroke>,
  entering: boolean,
  replacing: boolean,
  anchored: boolean,
  color?: string,
) {
  const ordered = [...strokes].sort((a, b) => b.length - a.length);
  const stagger = Math.min(0.22, (ordered.length - 1) * 0.08);
  const duration = entering ? (anchored ? 0.56 : 0.72) : anchored ? 0.52 : 0.66;
  const scale = replacing
    ? scaleAround(ordered, anchored ? 0.5 : 0.2)
    : undefined;
  return ordered.map((stroke, i) => {
    const anchor = origin(stroke);
    const delay = (stagger * i) / Math.max(1, ordered.length - 1);
    function visible(t: number) {
      const elapsed = entering ? 1 - t : t;
      if (!replacing || stroke.slash) return 1 - elapsed;
      return clamp(0, 1, 1 - elapsed / duration);
    }
    function amount(t: number) {
      return ease((visible(t) - delay) / (1 - stagger));
    }
    const frame: Tween = (t) => {
      const length = amount(t);
      if (length === 0) return [];
      const vis = visible(t);
      if (vis === 1) return color ? tint([stroke.node], color) : [stroke.node];
      const transform = stroke.slash ? undefined : scale?.(vis);
      if (stroke.filled || stroke.length < 0.1) {
        const [tag, attrs] = stroke.node;
        const node: IconElement = [
          tag,
          { ...attrs, opacity: length, transform },
        ];
        return color ? tint([node], color) : [node];
      }
      const start = anchor * (1 - length);
      const path = stroke.sliceCurve
        ? { d: stroke.sliceCurve(start, start + length) }
        : {
            d: stroke.d,
            pathLength: 1,
            strokeDasharray: `${length} 1`,
            strokeDashoffset: -start,
          };
      return [
        [
          "path",
          {
            ...path,
            opacity: Math.min(1, length * 10),
            stroke: color,
            transform,
          },
        ],
      ];
    };
    return { amount, anchor, frame, stroke };
  });
}

type Pen = ReturnType<typeof penStrokes>[number];

function trimContour({ base, spans }: Contour, slash: Pen | undefined) {
  let firstTrim = slash ? 1 : 0;

  function edge(full: number, trimmed: number) {
    if (!slash) return (amount: number) => mix(full, trimmed, amount);
    const { anchor, stroke } = slash;
    const point = base.points[Math.round(full * (base.points.length - 1))];
    const last = stroke.points.length - 1;
    const start = stroke.points[anchor * last];
    const end = stroke.points[(1 - anchor) * last];
    const position =
      ((point.x - start.x) * (end.x - start.x) +
        (point.y - start.y) * (end.y - start.y)) /
      stroke.length ** 2;
    const delay = Math.max(0, position - 0.12);
    firstTrim = Math.min(firstTrim, delay);
    return (amount: number) =>
      mix(full, trimmed, ease((amount - delay) / 0.2));
  }
  const ranges = spans.map(([left, right], i) => {
    const inset = Math.min(0.6 / base.length, (right - left) / 3);
    const start = edge(
      i === 0 ? 0 : (spans[i - 1][1] + left) / 2,
      left + inset,
    );
    const end = edge(
      i === spans.length - 1 ? 1 : (right + spans[i + 1][0]) / 2,
      right - inset,
    );
    return { end, start };
  });
  return (amount: number): IconElement => {
    if (amount <= firstTrim) return base.node;
    const offset = ranges[0].start(amount);
    if (base.sliceCurve) {
      let d = "";
      let left = offset;
      for (let i = 1; i < ranges.length; i++) {
        const right = ranges[i - 1].end(amount);
        const next = ranges[i].start(amount);
        if (next <= right) continue;
        d += base.sliceCurve(left, right);
        left = next;
      }
      d += base.sliceCurve(left, ranges[ranges.length - 1].end(amount));
      return ["path", { d }];
    }
    let dasharray = "";
    for (let i = 0; i < ranges.length; i++) {
      const startVal = i === 0 ? offset : ranges[i].start(amount);
      const right = ranges[i].end(amount);
      const gap =
        i + 1 < ranges.length ? ranges[i + 1].start(amount) - right : 1;
      dasharray +=
        i === 0 ? `${right - startVal} ${gap}` : ` ${right - startVal} ${gap}`;
    }
    return [
      "path",
      {
        d: base.d,
        pathLength: 1,
        strokeDasharray: dasharray,
        strokeDashoffset: -offset,
      },
    ];
  };
}

function contourMotion(
  { contours, retained }: ReturnType<typeof matchContours>,
  pens: Pen[],
  cutting: boolean,
  colors?: ColorPalette,
): Tween {
  const slash = pens.find(({ stroke }) => stroke.slash);
  const clips = contours.map((contour) => trimContour(contour, slash));
  return (t) => {
    const amount = slash ? slash.amount(t) : easeInOut(cutting ? t : 1 - t);
    const overlay = clips.map((clip) => clip(amount));
    const nodes = [
      ...layer(retained, ease(amount / 0.3)),
      ...layer(overlay, ease((1 - amount) / 0.35)),
    ];
    return colors
      ? tint(nodes, mixColor(colors.from, colors.to, easeInOut(t)))
      : nodes;
  };
}

export function createFluidTransition(
  from: IconNode,
  to: IconNode,
  options?: FluidTransitionOptions,
): FluidTransitionPlan {
  const baseDuration = options?.duration ?? defaultDuration;
  const fromColor = options?.fromColor;
  const toColor = options?.toColor;
  const colors: ColorPalette | undefined =
    fromColor && toColor && fromColor !== toColor
      ? { from: fromColor, to: toColor }
      : undefined;
  const useCache = baseDuration === defaultDuration && !colors;

  if (useCache) {
    const cached = planCache.get(from)?.get(to);
    if (cached) return cached;
  }

  const { fixed, incoming, outgoing } = splitIcons(from, to);
  const cut = matchContours(outgoing, incoming);
  const join = matchContours(incoming, outgoing);
  const morphs = matchMotions(outgoing, incoming, colors);
  const replacing = outgoing.size > 0 && incoming.size > 0;
  const contours = [...cut.contours, ...join.contours];
  const anchored = fixed.length + contours.length + morphs.length > 0;
  const erase = penStrokes(outgoing, false, replacing, anchored, colors?.from);
  const draw = penStrokes(incoming, true, replacing, anchored, colors?.to);
  const tweens: Tween[] = [
    ...(cut.contours.length || cut.retained.length
      ? [contourMotion(cut, draw, true, colors)]
      : []),
    ...(join.contours.length || join.retained.length
      ? [contourMotion(join, erase, false, colors)]
      : []),
    ...morphs,
    ...erase.map((pen) => pen.frame),
    ...draw.map((pen) => pen.frame),
  ];
  const trims = contours.filter(
    ({ spans }) => spans.length > 1 || spans[0][0] > 0 || spans[0][1] < 1,
  );

  const plan: FluidTransitionPlan = {
    counts: {
      cut: trims.length,
      draw: draw.length,
      erase: erase.length,
      keep: fixed.length + contours.length - trims.length,
      morph: morphs.length,
    },
    duration: replacing ? (baseDuration * 4) / 3 : baseDuration,
    frame(progress: number): IconNode {
      const base = colors
        ? tint(fixed, mixColor(colors.from, colors.to, easeInOut(progress)))
        : fixed;
      if (tweens.length === 0) return base;
      const result: IconElement[] = [...base];
      for (const tween of tweens) {
        const nodes = tween(progress);
        for (const node of nodes) result.push(node);
      }
      return result;
    },
  };

  if (useCache) {
    let inner = planCache.get(from);
    if (!inner) {
      inner = new WeakMap();
      planCache.set(from, inner);
    }
    inner.set(to, plan);
  }

  return plan;
}
