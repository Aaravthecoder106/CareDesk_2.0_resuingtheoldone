// Shared primitives for the dotted 3D thought-orbs. Ported from inkform
// (PlotterLab's HalftoneSphere lineage): honestly 3D — rotated,
// depth-shaded, z-sorted. Depth is carried by dot size and ink weight
// alone. Plain 2D canvas fills only: no ctx.filter, no SVG filters, so
// every mode renders identically in Chrome, Safari and Firefox.

export interface Dot {
  x: number;
  y: number;
  z: number;
  r: number;
  /** Ink value: 0 = darkest ink on paper. Mirrored on dark themes. */
  white: number;
  a?: number;
}

/** A stroked edge between two projected points (the `connecting` web). */
export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Ink value, same convention as `Dot.white`. */
  white: number;
  a?: number;
  w: number;
}

/**
 * One rendered instant: a complete, final set of draw instructions.
 * `dots` is already z-sorted into draw order and radius-clamped; `lines`
 * are drawn first. Nothing here needs further interpretation, which is what
 * makes a frame portable to any 2D renderer.
 */
export interface OrbFrame {
  dots: Dot[];
  lines: Line[];
}

export type Projector = (x: number, y: number, z: number) => [number, number, number];

export function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

export function frac(x: number): number {
  return x - Math.floor(x);
}

/** Value noise on a 2D lattice — smooth, deterministic, cheap. */
export function vnoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hashD(xi, yi);
  const b = hashD(xi + 1, yi);
  const c = hashD(xi, yi + 1);
  const d = hashD(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Deterministic hash in [0, 1). */
export function hashD(a: number, b: number): number {
  const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return h - Math.floor(h);
}

/** Stable directions on a unit sphere (Fibonacci lattice). */
export function fibDir(i: number, n: number): [number, number, number] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - (2 * (i + 0.5)) / n;
  const rad = Math.sqrt(1 - y * y);
  const a = i * golden;
  return [rad * Math.cos(a), y, rad * Math.sin(a)];
}

/** Shortest signed angular distance, wrapped to (-π, π]. */
export function angleDelta(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/** Shared spin + tilt + orthographic projection. */
export function makeProj(yaw: number, tilt: number, cx: number, cy: number, scale: number): Projector {
  const st = Math.sin(tilt);
  const ct = Math.cos(tilt);
  const sy = Math.sin(yaw);
  const cyw = Math.cos(yaw);
  return (x, y, z) => {
    const x1 = x * cyw + z * sy;
    const z1 = -x * sy + z * cyw;
    const y1 = y * ct - z1 * st;
    const z2 = y * st + z1 * ct;
    return [cx + x1 * scale, cy - y1 * scale, z2];
  };
}

const TAU = Math.PI * 2;
const EMPTY_LINES: Line[] = [];
const rgbaCache = new Map<number, string>();

function cachedRgba(g: number, alphaQ: number): string {
  // Pack 0..255 gray (8 bits) + 0..20 alpha step (5 bits) into a single integer key
  const key = (g << 5) | alphaQ;
  let style = rgbaCache.get(key);
  if (style === undefined) {
    style = `rgba(${g},${g},${g},${(alphaQ / 20).toFixed(2)})`;
    rgbaCache.set(key, style);
  }
  return style;
}

/**
 * High-throughput painter: z-sorted far→near dots batched by quantized
 * (gray, alpha) runs so 400+ dots flush in ~15–25 fill() calls instead of
 * 400+ separate canvas path flushes and string allocations per frame.
 */
export function paint(ctx: CanvasRenderingContext2D, dots: Dot[], dark: boolean): void {
  const n = dots.length;
  if (n === 0) return;

  let activeKey = -1;
  let pathOpen = false;

  for (let i = 0; i < n; i++) {
    const d = dots[i];
    const alpha = d.a ?? 1;
    const alphaQ = Math.min(20, Math.max(0, Math.round(alpha * 20)));
    if (alphaQ === 0) continue;

    const w = d.white < 0 ? 0 : d.white > 1 ? 1 : d.white;
    const gRaw = (dark ? 1 - w : w) * 255;
    // Quantize to step 4 (64 smooth shades) to maximize path batching
    const g = Math.min(255, (Math.round(gRaw / 4) * 4));
    const key = (g << 5) | alphaQ;

    if (key !== activeKey) {
      if (pathOpen) ctx.fill();
      ctx.fillStyle = cachedRgba(g, alphaQ);
      ctx.beginPath();
      activeKey = key;
      pathOpen = true;
    }

    ctx.moveTo(d.x + d.r, d.y);
    ctx.arc(d.x, d.y, d.r, 0, TAU);
  }

  if (pathOpen) ctx.fill();
}

/** Batched stroke pass for edge-based modes. Runs before `paint` so nodes sit on top. */
export function paintLines(ctx: CanvasRenderingContext2D, lines: Line[], dark: boolean): void {
  const n = lines.length;
  if (n === 0) return;

  let activeKey = -1;
  let activeW = -1;
  let pathOpen = false;

  for (let i = 0; i < n; i++) {
    const l = lines[i];
    const alpha = l.a ?? 1;
    const alphaQ = Math.min(20, Math.max(0, Math.round(alpha * 20)));
    if (alphaQ === 0) continue;

    const w = l.white < 0 ? 0 : l.white > 1 ? 1 : l.white;
    const gRaw = (dark ? 1 - w : w) * 255;
    const g = Math.min(255, Math.round(gRaw / 4) * 4);
    const wQ = Math.round(l.w * 4) / 4;
    const key = (g << 5) | alphaQ;

    if (key !== activeKey || wQ !== activeW) {
      if (pathOpen) ctx.stroke();
      if (key !== activeKey) ctx.strokeStyle = cachedRgba(g, alphaQ);
      if (wQ !== activeW) ctx.lineWidth = wQ;
      ctx.beginPath();
      activeKey = key;
      activeW = wQ;
      pathOpen = true;
    }

    ctx.moveTo(l.x1, l.y1);
    ctx.lineTo(l.x2, l.y2);
  }

  if (pathOpen) ctx.stroke();
}

/**
 * Turn raw mode output into a finished frame: drop invisible marks, clamp
 * radii to the mode's floor, and z-sort far→near into draw order.
 */
export function finalizeFrame(dots: Dot[], lines: Line[], rMin = 0.3): OrbFrame {
  const visible: Dot[] = [];
  for (let i = 0; i < dots.length; i++) {
    const d = dots[i];
    if ((d.a ?? 1) < 0.02) continue;
    if (d.r < rMin) d.r = rMin;
    visible.push(d);
  }
  visible.sort((a, b) => a.z - b.z);
  return {
    dots: visible,
    lines: lines.length === 0 ? EMPTY_LINES : lines.filter((l) => (l.a ?? 1) >= 0.02),
  };
}

/** Paint a finished frame. Lines first, so nodes sit on top of their edges. */
export function paintFrame(ctx: CanvasRenderingContext2D, frame: OrbFrame, dark: boolean): void {
  if (frame.lines.length) paintLines(ctx, frame.lines, dark);
  paint(ctx, frame.dots, dark);
}

/**
 * Dot radii were tuned for a 300pt frame; sub-linear scaling keeps small
 * spinners legible. Lower pow = radii shrink less with size.
 */
export function radiusScale(size: number, pow: number): number {
  return (size / 300) ** pow;
}
