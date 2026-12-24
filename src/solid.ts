import type { JSX } from "@solidjs/web";
import type { IconNode } from "./types";

import { getNextElement, isServer, ssrElement } from "@solidjs/web";
import { createEffect, isHydrating, onCleanup } from "solid-js";

import {
  playFluidTransition,
  renderIconToElement,
  SVG_NS,
  toDomAttr,
} from "./dom";

export interface FluidIconProps {
  absoluteStrokeWidth?: boolean;
  class?: string;
  className?: string;
  color?: string;
  duration?: number;
  icon: IconNode;
  onTransitionEnd?: () => void;
  size?: number;
  strokeWidth?: number;
  style?: string | Record<string, string | number | undefined>;
  [attr: string]: unknown;
}

const RESERVED_PROPS = new Set([
  "absoluteStrokeWidth",
  "children",
  "class",
  "className",
  "color",
  "duration",
  "icon",
  "onTransitionEnd",
  "size",
  "strokeWidth",
  "style",
]);

function resolveStrokeWidth(
  strokeWidth: number,
  size: number,
  absoluteStrokeWidth: boolean,
): number {
  return absoluteStrokeWidth ? (strokeWidth * 24) / size : strokeWidth;
}

function renderServerSvg(props: FluidIconProps): JSX.Element {
  const size = props.size ?? 24;
  const strokeWidth = props.strokeWidth ?? 2;
  const color = props.color ?? "currentColor";
  const resolvedStrokeWidth = resolveStrokeWidth(
    strokeWidth,
    size,
    props.absoluteStrokeWidth ?? false,
  );

  const svgAttrs: Record<string, unknown> = {
    "aria-hidden": "true",
    fill: "none",
    height: size,
    stroke: color,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "stroke-width": resolvedStrokeWidth,
    viewBox: "0 0 24 24",
    width: size,
    xmlns: SVG_NS,
  };

  const cls = props.class ?? props.className;
  if (cls !== undefined) svgAttrs.class = cls;
  if (props.style !== undefined) svgAttrs.style = props.style;

  for (const key of Object.keys(props)) {
    if (RESERVED_PROPS.has(key)) continue;
    const value = props[key];
    if (value !== undefined && value !== false) {
      svgAttrs[toDomAttr(key)] = value;
    }
  }

  const shapes = props.icon.map(([tag, attrs]) => {
    const domAttrs: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || key === "key") continue;
      domAttrs[toDomAttr(key)] = value;
    }
    return ssrElement(tag, domAttrs, undefined, false);
  });

  const staticGroup = ssrElement("g", {}, shapes, false);
  const animGroup = ssrElement("g", {}, undefined, false);
  return ssrElement("svg", svgAttrs, [staticGroup, animGroup], true);
}

function createClientSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("viewBox", "0 0 24 24");

  const staticGroup = document.createElementNS(SVG_NS, "g");
  const animGroup = document.createElementNS(SVG_NS, "g");
  svg.append(staticGroup, animGroup);
  return svg;
}

export function FluidIcon(props: FluidIconProps): JSX.Element {
  if (isServer) return renderServerSvg(props);

  const hydrating = isHydrating();
  const svg = hydrating
    ? (getNextElement(createClientSvg) as SVGSVGElement)
    : createClientSvg();

  const staticGroup = svg.children[0] as SVGGElement;
  const animGroup = svg.children[1] as SVGGElement;

  let prevIcon: IconNode = props.icon;
  let prevColor: string | undefined;
  let cancelTransition = () => {};
  let appliedExtras = new Set<string>();

  if (!hydrating) {
    renderIconToElement(staticGroup, props.icon);
  }

  createEffect(
    () => {
      const size = props.size ?? 24;
      const strokeWidth = props.strokeWidth ?? 2;
      const color = props.color ?? "currentColor";
      const cls = props.class ?? props.className;
      const style = props.style;
      const resolvedStrokeWidth = resolveStrokeWidth(
        strokeWidth,
        size,
        props.absoluteStrokeWidth ?? false,
      );

      const extras: Array<[string, unknown]> = [];
      for (const key of Object.keys(props)) {
        if (!RESERVED_PROPS.has(key)) extras.push([key, props[key]]);
      }

      return { cls, color, extras, resolvedStrokeWidth, size, style };
    },
    ({ cls, color, extras, resolvedStrokeWidth, size, style }) => {
      svg.setAttribute("width", String(size));
      svg.setAttribute("height", String(size));
      svg.setAttribute("stroke", color);
      svg.setAttribute("stroke-width", String(resolvedStrokeWidth));

      if (cls !== undefined) svg.setAttribute("class", cls);
      else svg.removeAttribute("class");

      if (typeof style === "string") {
        svg.setAttribute("style", style);
      } else if (style && typeof style === "object") {
        svg.removeAttribute("style");
        for (const [k, v] of Object.entries(style)) {
          if (v !== undefined) svg.style.setProperty(k, String(v));
        }
      } else {
        svg.removeAttribute("style");
      }

      const nextExtras = new Set<string>();
      for (const [key, value] of extras) {
        const attr = toDomAttr(key);
        if (value === undefined || value === false) continue;
        nextExtras.add(attr);
        svg.setAttribute(attr, value === true ? "" : String(value));
      }
      for (const oldAttr of appliedExtras) {
        if (!nextExtras.has(oldAttr)) svg.removeAttribute(oldAttr);
      }
      appliedExtras = nextExtras;

      if (svg.isConnected) prevColor = getComputedStyle(svg).stroke;
    },
  );

  createEffect(
    () => props.icon,
    (nextIcon) => {
      const nextColor = svg.isConnected
        ? getComputedStyle(svg).stroke
        : undefined;
      const fromColor = prevColor;
      prevColor = nextColor;

      const fromIcon = prevIcon;
      prevIcon = nextIcon;
      if (fromIcon === nextIcon) return;

      cancelTransition();
      renderIconToElement(staticGroup, nextIcon);
      cancelTransition = playFluidTransition(animGroup, fromIcon, nextIcon, {
        duration: props.duration,
        fromColor,
        onEnd: props.onTransitionEnd,
        staticGroup,
        toColor: nextColor,
      });
    },
  );

  onCleanup(() => {
    cancelTransition();
  });

  return svg;
}
