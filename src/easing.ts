export function clamp(min: number, max: number, value: number): number {
  if (value > max) return max;
  if (value < min) return min;
  return value;
}

export function mix(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

function calcBezier(t: number, a1: number, a2: number): number {
  return (((1 - 3 * a2 + 3 * a1) * t + (3 * a2 - 6 * a1)) * t + 3 * a1) * t;
}

function getSlope(t: number, a1: number, a2: number): number {
  return (
    3 * (1 - 3 * a2 + 3 * a1) * t * t + 2 * (3 * a2 - 6 * a1) * t + 3 * a1
  );
}

const tableSize = 11;
const tableStep = 1 / (tableSize - 1);

export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): (x: number) => number {
  const sampleValues = new Float64Array(tableSize);
  for (let i = 0; i < tableSize; i++) {
    sampleValues[i] = calcBezier(i * tableStep, x1, x2);
  }

  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;

    let interval = 0;
    while (interval < tableSize - 2 && sampleValues[interval + 1] <= x) {
      interval++;
    }
    const dist =
      (x - sampleValues[interval]) /
      (sampleValues[interval + 1] - sampleValues[interval]);
    let t = (interval + dist) * tableStep;

    let lower = interval * tableStep;
    let upper = (interval + 1) * tableStep;
    for (let i = 0; i < 8; i++) {
      const currentX = calcBezier(t, x1, x2) - x;
      if (currentX * currentX < 1e-24) break;
      if (currentX > 0) upper = t;
      else lower = t;
      const slope = getSlope(t, x1, x2);
      if (Math.abs(slope) > 1e-6) {
        const next = t - currentX / slope;
        t = next >= lower && next <= upper ? next : (lower + upper) / 2;
      } else {
        t = (lower + upper) / 2;
      }
    }
    return calcBezier(t, y1, y2);
  };
}

export const easeInOut = cubicBezier(0.42, 0, 0.58, 1);
export const grow = cubicBezier(0.48, 0.06, 0.32, 1.22);
