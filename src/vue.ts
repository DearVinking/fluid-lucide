import type { IconNode } from "./types";
import type { PropType, SVGAttributes as VueSVGAttributes } from "vue";

import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";

import { playFluidTransition, SVG_NS } from "./dom";

export interface FluidIconProps extends Omit<
  VueSVGAttributes,
  "stroke-width" | "strokeWidth"
> {
  absoluteStrokeWidth?: boolean;
  color?: string;
  duration?: number;
  icon: IconNode;
  onTransitionEnd?: () => void;
  size?: number;
  strokeWidth?: number;
}

export const FluidIcon = defineComponent({
  name: "FluidIcon",
  props: {
    absoluteStrokeWidth: {
      default: false,
      type: Boolean,
    },
    color: {
      default: "currentColor",
      type: String,
    },
    duration: {
      default: undefined,
      type: Number,
    },
    icon: {
      required: true,
      type: Array as unknown as PropType<IconNode>,
    },
    size: {
      default: 24,
      type: Number,
    },
    strokeWidth: {
      default: 2,
      type: Number,
    },
  },
  emits: {
    transitionEnd: () => true,
  },
  setup(props, { attrs, emit }) {
    const svgRef = ref<SVGSVGElement | null>(null);
    const staticRef = ref<SVGGElement | null>(null);
    const animRef = ref<SVGGElement | null>(null);

    let prevIcon: IconNode = props.icon;
    let prevColor: string | undefined;
    let cancelTransition = () => {};

    onMounted(() => {
      const svg = svgRef.value;
      if (svg) prevColor = getComputedStyle(svg).stroke;
    });

    watch(
      () => props.icon,
      (nextIcon) => {
        const svg = svgRef.value;
        const staticGroup = staticRef.value;
        const animGroup = animRef.value;
        if (!svg || !staticGroup || !animGroup) {
          prevIcon = nextIcon;
          return;
        }

        const nextColor = getComputedStyle(svg).stroke;
        const fromColor = prevColor;
        prevColor = nextColor;

        const fromIcon = prevIcon;
        prevIcon = nextIcon;
        if (fromIcon === nextIcon) return;

        cancelTransition();
        cancelTransition = playFluidTransition(animGroup, fromIcon, nextIcon, {
          duration: props.duration,
          fromColor,
          onEnd: () => emit("transitionEnd"),
          staticGroup,
          toColor: nextColor,
        });
      },
      { flush: "post" },
    );

    watch(
      () => [props.color, attrs.class, attrs.style],
      () => {
        const svg = svgRef.value;
        if (svg) prevColor = getComputedStyle(svg).stroke;
      },
      { flush: "post" },
    );

    onBeforeUnmount(() => {
      cancelTransition();
    });

    const resolvedStrokeWidth = computed(() =>
      props.absoluteStrokeWidth
        ? (props.strokeWidth * 24) / props.size
        : props.strokeWidth,
    );

    return () =>
      h(
        "svg",
        {
          "aria-hidden": "true",
          fill: "none",
          height: props.size,
          ref: svgRef,
          stroke: props.color,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": resolvedStrokeWidth.value,
          viewBox: "0 0 24 24",
          width: props.size,
          xmlns: SVG_NS,
          ...attrs,
        },
        [
          h(
            "g",
            { ref: staticRef },
            props.icon.map(([tag, nodeAttrs], index) =>
              h(tag, { ...nodeAttrs, key: index }),
            ),
          ),
          h("g", { ref: animRef }),
        ],
      );
  },
});
