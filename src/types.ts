export type SVGAttributes = Record<string, number | string | undefined>;
export type IconElement = readonly [tag: string, attrs: SVGAttributes];
export type IconNode = readonly IconElement[];

export interface FluidTransitionCounts {
  cut: number;
  draw: number;
  erase: number;
  keep: number;
  morph: number;
}

export interface FluidTransitionOptions {
  duration?: number;
  fromColor?: string;
  toColor?: string;
}

export interface FluidTransitionPlan {
  counts: FluidTransitionCounts;
  duration: number;
  frame(progress: number): IconNode;
}
