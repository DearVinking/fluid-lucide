import type { Component } from "svelte";
import type { SVGAttributes } from "svelte/elements";
import type { IconNode } from "../index.js";

export interface FluidIconProps extends Omit<
  SVGAttributes<SVGSVGElement>,
  "children" | "stroke-width"
> {
  absoluteStrokeWidth?: boolean;
  color?: string;
  duration?: number;
  icon: IconNode;
  onTransitionEnd?: () => void;
  size?: number;
  strokeWidth?: number;
}

export declare const FluidIcon: Component<FluidIconProps>;
