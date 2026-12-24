import type { FluidTransitionOptions, IconNode } from "./types";

import { createFluidTransition } from "./transition";

export const SVG_NS = "http://www.w3.org/2000/svg";

export interface PlayTransitionOptions extends FluidTransitionOptions {
  onEnd?: () => void;
  staticGroup?: SVGGElement;
}

export interface FluidIconControllerOptions {
  absoluteStrokeWidth?: boolean;
  className?: string;
  color?: string;
  duration?: number;
  icon: IconNode;
  onTransitionEnd?: () => void;
  size?: number;
  strokeWidth?: number;
}

export interface FluidIconController {
  readonly element: SVGSVGElement;
  destroy(): void;
  update(next: Partial<FluidIconControllerOptions>): void;
}

export function toDomAttr(key: string): string {
  if (key.startsWith("stroke")) {
    return key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
  }
  return key;
}

export function renderIconToElement(
  container: SVGElement,
  frame: IconNode,
): void {
  const fragment = document.createDocumentFragment();
  for (const [tag, attrs] of frame) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || key === "key") continue;
      el.setAttribute(toDomAttr(key), String(value));
    }
    fragment.appendChild(el);
  }
  container.replaceChildren(fragment);
}

export function playFluidTransition(
  target: SVGElement,
  from: IconNode,
  to: IconNode,
  options?: PlayTransitionOptions,
): () => void {
  const staticGroup = options?.staticGroup;
  const onEnd = options?.onEnd;

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    if (staticGroup) {
      target.replaceChildren();
      staticGroup.style.display = "";
    } else {
      renderIconToElement(target, to);
    }
    onEnd?.();
    return () => {};
  }

  const plan = createFluidTransition(from, to, options);
  const totalMs = plan.duration * 1000;
  const startTime = performance.now();
  let rafId = 0;

  if (staticGroup) staticGroup.style.display = "none";
  renderIconToElement(target, plan.frame(0));

  function tick(now: number): void {
    const progress = Math.min(1, (now - startTime) / totalMs);
    if (progress >= 1) {
      rafId = 0;
      if (staticGroup) {
        target.replaceChildren();
        staticGroup.style.display = "";
      } else {
        renderIconToElement(target, to);
      }
      onEnd?.();
      return;
    }
    renderIconToElement(target, plan.frame(progress));
    rafId = requestAnimationFrame(tick);
  }

  rafId = requestAnimationFrame(tick);

  return () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (staticGroup) {
      target.replaceChildren();
      staticGroup.style.display = "";
    }
  };
}

export function createFluidIcon(
  initial: FluidIconControllerOptions,
): FluidIconController {
  let state: Required<
    Pick<
      FluidIconControllerOptions,
      "absoluteStrokeWidth" | "color" | "size" | "strokeWidth"
    >
  > &
    FluidIconControllerOptions = {
    absoluteStrokeWidth: false,
    color: "currentColor",
    size: 24,
    strokeWidth: 2,
    ...initial,
  };

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("viewBox", "0 0 24 24");

  const staticGroup = document.createElementNS(SVG_NS, "g");
  const animGroup = document.createElementNS(SVG_NS, "g");
  svg.append(staticGroup, animGroup);

  let cancelTransition = () => {};
  let prevColor: string | undefined;

  function applyAttributes(): void {
    const resolvedStrokeWidth = state.absoluteStrokeWidth
      ? (state.strokeWidth * 24) / state.size
      : state.strokeWidth;
    svg.setAttribute("width", String(state.size));
    svg.setAttribute("height", String(state.size));
    svg.setAttribute("stroke", state.color);
    svg.setAttribute("stroke-width", String(resolvedStrokeWidth));
    if (state.className !== undefined) {
      svg.setAttribute("class", state.className);
    } else {
      svg.removeAttribute("class");
    }
  }

  applyAttributes();
  renderIconToElement(staticGroup, state.icon);

  return {
    element: svg,
    destroy() {
      cancelTransition();
      svg.remove();
    },
    update(next) {
      const prevIcon = state.icon;
      const fromColor =
        prevColor ?? (svg.isConnected ? getComputedStyle(svg).stroke : undefined);

      state = { ...state, ...next };
      applyAttributes();

      const nextColor = svg.isConnected
        ? getComputedStyle(svg).stroke
        : undefined;
      prevColor = nextColor;

      if (state.icon === prevIcon) return;

      cancelTransition();
      renderIconToElement(staticGroup, state.icon);
      cancelTransition = playFluidTransition(animGroup, prevIcon, state.icon, {
        duration: state.duration,
        fromColor,
        onEnd: state.onTransitionEnd,
        staticGroup,
        toColor: nextColor,
      });
    },
  };
}
