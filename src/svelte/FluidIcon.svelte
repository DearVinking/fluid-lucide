<script lang="ts">
  import type { SVGAttributes } from "svelte/elements";
  import type { IconNode } from "../index.js";

  import { playFluidTransition } from "../index.js";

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

  let {
    absoluteStrokeWidth = false,
    class: className,
    color = "currentColor",
    duration,
    icon,
    onTransitionEnd,
    size = 24,
    strokeWidth = 2,
    style,
    ...rest
  }: FluidIconProps = $props();

  let svgEl: SVGSVGElement | undefined = $state();
  let staticGroup: SVGGElement | undefined = $state();
  let animGroup: SVGGElement | undefined = $state();

  let prevIcon: IconNode = icon;
  let prevColor: string | undefined;

  const resolvedStrokeWidth = $derived(
    absoluteStrokeWidth ? (strokeWidth * 24) / size : strokeWidth,
  );

  $effect(() => {
    const currentIcon = icon;
    if (!svgEl || !staticGroup || !animGroup) {
      prevIcon = currentIcon;
      return;
    }

    const nextColor = getComputedStyle(svgEl).stroke;
    const fromColor = prevColor;
    prevColor = nextColor;

    const fromIcon = prevIcon;
    prevIcon = currentIcon;
    if (fromIcon === currentIcon) return;

    return playFluidTransition(animGroup, fromIcon, currentIcon, {
      duration,
      fromColor,
      onEnd: onTransitionEnd,
      staticGroup,
      toColor: nextColor,
    });
  });

  $effect(() => {
    void className;
    void color;
    void style;
    if (svgEl) prevColor = getComputedStyle(svgEl).stroke;
  });
</script>

<svg
  aria-hidden="true"
  bind:this={svgEl}
  class={className}
  fill="none"
  height={size}
  stroke={color}
  stroke-linecap="round"
  stroke-linejoin="round"
  stroke-width={resolvedStrokeWidth}
  {style}
  viewBox="0 0 24 24"
  width={size}
  xmlns="http://www.w3.org/2000/svg"
  {...rest}
>
  <g bind:this={staticGroup}>
    {#each icon as [tag, attrs], index (index)}
      <svelte:element this={tag} {...attrs} />
    {/each}
  </g>
  <g bind:this={animGroup}></g>
</svg>
