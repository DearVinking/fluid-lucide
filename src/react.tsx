import type { IconNode } from "./types";
import type { ReactElement, SVGProps } from "react";

import { createElement, useLayoutEffect, useRef } from "react";

import { playFluidTransition, SVG_NS } from "./dom";

export interface FluidIconProps extends Omit<
  SVGProps<SVGSVGElement>,
  "children" | "strokeWidth"
> {
  absoluteStrokeWidth?: boolean;
  color?: string;
  duration?: number;
  icon: IconNode;
  onTransitionEnd?: () => void;
  size?: number;
  strokeWidth?: number;
}

export function FluidIcon({
  absoluteStrokeWidth = false,
  className,
  color = "currentColor",
  duration,
  icon,
  onTransitionEnd,
  size = 24,
  strokeWidth = 2,
  style,
  ...props
}: Readonly<FluidIconProps>): ReactElement {
  const svgRef = useRef<SVGSVGElement>(null);
  const staticRef = useRef<SVGGElement>(null);
  const animRef = useRef<SVGGElement>(null);
  const prevIconRef = useRef<IconNode>(icon);
  const prevColorRef = useRef<string | undefined>(undefined);
  const durationRef = useRef(duration);
  const onEndRef = useRef(onTransitionEnd);

  durationRef.current = duration;
  onEndRef.current = onTransitionEnd;

  useLayoutEffect(() => {
    const svg = svgRef.current;
    const staticGroup = staticRef.current;
    const animGroup = animRef.current;
    if (!svg || !staticGroup || !animGroup) return;

    const nextColor = getComputedStyle(svg).stroke;
    const fromColor = prevColorRef.current;
    prevColorRef.current = nextColor;

    const prevIcon = prevIconRef.current;
    prevIconRef.current = icon;
    if (prevIcon === icon) return;

    return playFluidTransition(animGroup, prevIcon, icon, {
      duration: durationRef.current,
      fromColor,
      onEnd: () => onEndRef.current?.(),
      staticGroup,
      toColor: nextColor,
    });
  }, [icon]);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    prevColorRef.current = getComputedStyle(svg).stroke;
  }, [className, color, style]);

  const resolvedStrokeWidth = absoluteStrokeWidth
    ? (strokeWidth * 24) / size
    : strokeWidth;

  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      ref={svgRef}
      stroke={color}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={resolvedStrokeWidth}
      style={style}
      viewBox="0 0 24 24"
      width={size}
      xmlns={SVG_NS}
      {...props}
    >
      <g ref={staticRef}>
        {icon.map(([tag, attrs], index) =>
          createElement(tag, { ...attrs, key: index }),
        )}
      </g>
      <g ref={animRef} />
    </svg>
  );
}
