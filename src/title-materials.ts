import type { CanvasContext } from "./title-canvas";

export type TitleSurface = (OffscreenCanvas | HTMLCanvasElement) & {
  getContext(contextId: "2d", options?: CanvasRenderingContext2DSettings): CanvasContext | null;
};

export function titleSurface(width: number, height: number): TitleSurface {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height) as TitleSurface;
  const surface = document.createElement("canvas");
  surface.width = width;
  surface.height = height;
  return surface as TitleSurface;
}

type Word = { text: string; x: number; y: number };
type Tint = [number, number, number];

export const unit = (value: number) => Math.max(0, Math.min(1, value));
export const fraction = (value: number) => value - Math.floor(value);
export const random = (seed: number) => fraction(Math.sin(seed * 127.1 + 39.17) * 43758.5453);
const blend = (a: number, b: number, f: number) => a + (b - a) * f;
const spectrum = (phase: number): Tint => [0, 2, 4].map((i) => 128 + 112 * Math.cos(phase + i)) as Tint;
const eps = .00001;

function chroma(color: string): Tint {
  if (!/^#[a-f0-9]{6}$/i.test(color)) return [246, 224, 181];
  return [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16)) as Tint;
}

export function glyphSurface(ctx: CanvasContext, words: Word[], w: number, h: number) {
  const factor = Math.min(1.5, 640 / Math.max(w, h));
  const surface = titleSurface(Math.max(2, Math.ceil(w * factor)), Math.max(2, Math.ceil(h * factor)));
  const output = surface.getContext("2d")!;
  output.scale(factor, factor);
  output.translate(w / 2, h / 2);
  output.font = ctx.font;
  output.textAlign = "center";
  output.textBaseline = "middle";
  output.fillStyle = "#ffffff";
  words.forEach(({ text, x, y }) => output.fillText(text, x, y));
  return surface;
}

type Sample = { x: number; y: number; t: number; edge: number; light: number; n: number; tone: Tint };
type Finish = (sample: Sample) => { color: Tint; coverage?: number };

const lightened = (tone: Tint, exposure: number, light = 0): Tint =>
  tone.map((component) => component * exposure + light) as Tint;

const chrome: Finish = ({ y, edge, light }) => {
  const horizon = Math.exp(-((y - .5) ** 2) * 460);
  const sky = y < .51 ? .76 + y * .19 : .32 + (y - .51) * 1.67;
  return { color: lightened([143, 172, 198], sky + horizon * .83 + edge * light * .32, horizon * 55) };
};

const finishes: Record<number, Finish> = {
  117: ({ tone, edge, light }) => ({ color: lightened(tone, .74 + edge * light * .68) }),
  118: ({ tone, edge, light }) => ({ color: lightened(tone, edge > .2 ? .49 + light * .8 : .84) }),
  136: ({ x, y, t, edge, light }) => {
    const anisotropic = .75 + .23 * Math.sin(x * 42 + Math.sin(y * 22) * .47 - t);
    return { color: lightened([160, 180, 210], anisotropic + edge * light * .67) };
  },
  141: ({ x, y, t, edge, light }) => {
    const specular = .22 * Math.sin((x - y * .44) * 8 + t * .77) + .17 * Math.cos(y * 23);
    return { color: lightened([214, 148, 52], .69 + specular + edge * light * .55, 21) };
  },
  142: chrome,
  143: ({ x, y, tone, edge, light, t }) => {
    const grain = random(Math.floor(y * 800) * .79);
    const stripe = .25 * Math.exp(-((x - .44 - .19 * Math.sin(t)) ** 2) * 12);
    return { color: lightened(tone, .64 + stripe + grain * .24 + edge * light * .24) };
  },
  147: ({ x, y, t, edge }) => ({
    color: lightened(spectrum(12 * x - 8 * y + Math.sin(9 * y) + t * 1.35), .83 + edge * .22, 24),
  }),
  148: ({ x, y, n, t, edge }) => {
    const wrinkle = (.5 + .5 * Math.sin(41 * x + Math.sin(y * 26) * 5 + Math.sin(n * 2) + t * .3)) ** 12;
    return { color: lightened([184, 174, 152], .42 + n * .27 + wrinkle * 1.37 + edge * .13) };
  },
  149: ({ x, y, t, n, tone }) => {
    const sparkle = Math.max(0, Math.sin((x * 37 + y * 59) * n + t * 12)) ** 9;
    return { color: lightened(tone, .49 + n * .4 + sparkle * .77, sparkle * 72) };
  },
  151: ({ x, y, t, n, edge }) => {
    const tongue = .65 + .28 * Math.sin(x * 43 + Math.sin(y * 24 + t * 7) * .92 + t * 2);
    const heat = unit(1.34 * y + tongue * .46 - .30 + n * .11);
    return { color: [217 + 38 * heat, 36 + 208 * heat, 10 + 162 * heat ** 3], coverage: unit(.6 + heat - edge * .17) };
  },
  152: ({ x, y, t, n }) => {
    const haze = .5 + .5 * Math.sin(12 * x + 4 * Math.sin(11 * y + t) + 8 * y - t * 2.3);
    return { color: [169 + 68 * haze, 182 + 55 * haze, 197 + 54 * haze], coverage: .35 + haze * .55 + n * .10 };
  },
  153: ({ x, y, t, n, tone }) => ({
    color: lightened(tone, .60 + n * .53 + .11 * Math.sin(55 * y + 5 * x - t)),
    coverage: n < .10 && y > .38 ? .11 : 1,
  }),
  154: ({ x, y, n, edge, light }) => {
    const fracture = Math.abs(Math.sin(x * 121 + y * 24 + 4 * Math.sin(y * 17))) < .035;
    return { color: lightened([165, 160, 147], fracture ? .29 : .54 + n * .43 + edge * light * .34) };
  },
  155: ({ x, y, n, edge, light }) => {
    const grain = Math.sin(134 * y + 17 * Math.sin(x * 9) + 7 * Math.sin(x * 24 + 9 * y));
    return { color: lightened([175, 101, 51], .61 + .17 * grain + n * .2 + edge * light * .38) };
  },
  156: ({ x, y, n, tone }) => {
    const threadA = Math.cos(x * 508), threadB = Math.cos(y * 271);
    return { color: lightened(tone, .57 + .22 * Math.max(threadA, threadB) + n * .18) };
  },
  157: ({ tone, n, edge, light }) => ({ color: lightened(tone, .82 + n * .13 + edge * light * .13) }),
  158: ({ x, y, tone, n, edge }) => {
    const pool = .62 + .28 * Math.sin(x * 22 + 2.8 * Math.sin(y * 9));
    return { color: lightened(tone, pool - edge * .21 + n * .12, 8) };
  },
  159: ({ x, y, tone, n, edge }) => {
    const wash = .56 + .44 * Math.sin(x * 10 + 1.8 * Math.sin(y * 19));
    return { color: lightened(tone, .53 + wash * .3 + n * .18, 25), coverage: .29 + wash * .52 + edge * .17 };
  },
  160: ({ x, y, tone, n, edge, light }) => {
    const stroke = .5 + .5 * Math.sin(x * 36 + y * 127 + Math.sin(y * 32) * 1.8);
    return { color: lightened(tone, .57 + stroke * .37 + n * .13 + edge * light * .26, 12 * stroke) };
  },
  161: ({ tone, n, edge }) => ({ color: lightened(tone, .70 + n * .31), coverage: unit(n * 1.58 - edge * .2 + .08) }),
  162: ({ x, y, n, tone }) => {
    const hatch = .5 + .5 * Math.sin(x * 128 + y * 173);
    return { color: lightened(tone, .71 + n * .2), coverage: .14 + hatch * .57 + n * .29 };
  },
  163: ({ tone, n, edge, y }) => ({ color: lightened(tone, .79 + n * .2 - y * .12), coverage: unit(1.39 - edge * .89 - .29 * n) }),
  167: ({ tone, n, edge, light }) => ({ color: lightened(tone, .49 + n * .08 + edge * (1.18 - light) * .58) }),
};

export function paintMaterial(ctx: CanvasContext, source: TitleSurface, w: number, h: number, id: number, ink: string,
  time: number, bevel: number) {
  const shader = finishes[id];
  if (!shader) return false;
  const canvas = titleSurface(source.width, source.height);
  const raster = canvas.getContext("2d", { willReadFrequently: true })!;
  raster.drawImage(source, 0, 0);
  const pixels = raster.getImageData(0, 0, canvas.width, canvas.height);
  const { data, width, height } = pixels;
  const step = Math.max(1, Math.round(bevel * width / Math.max(1, w)));
  const alpha = new Uint8Array(width * height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
  const a = (x: number, y: number) => x < 0 || x >= width || y < 0 || y >= height ? 0 : alpha[y * width + x] / 255;
  const tone = chroma(ink);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (!alpha[index]) continue;
      const east = a(x + step, y), west = a(x - step, y), south = a(x, y + step), north = a(x, y - step);
      const edge = 1 - Math.min(east, west, south, north);
      const light = unit(.56 + (east - west) * .24 + (south - north) * .44);
      const texel = shader({ x: x / width, y: y / height, t: time, edge, light, n: random(index), tone });
      const offset = index * 4;
      data[offset] = texel.color[0];
      data[offset + 1] = texel.color[1];
      data[offset + 2] = texel.color[2];
      data[offset + 3] = alpha[index] * (texel.coverage ?? 1);
    }
  }
  raster.putImageData(pixels, 0, 0);
  ctx.save();
  if (id === 151 || id === 152 || id === 157 || id === 161 || id === 163) {
    ctx.shadowColor = id === 151 ? "#ff4d1c" : id === 157 ? "#0c0a146e" : id === 163 ? ink : "#e3e7ed4c";
    ctx.shadowBlur = Math.max(1, h * (id === 157 ? .10 : .15));
    ctx.shadowOffsetY = id === 157 ? h * .08 : 0;
  }
  ctx.drawImage(canvas, -w / 2, -h / 2, w, h);
  ctx.restore();
  return true;
}

type Point = { x: number; y: number; z: number };
type Vertex = Point & { u: number; v: number };
type Project = (u: number, v: number) => Point | null;

function triangle(ctx: CanvasContext, image: TitleSurface, first: Vertex, second: Vertex, third: Vertex) {
  const [u1, v1, u2, v2] = [second.u - first.u, second.v - first.v, third.u - first.u, third.v - first.v];
  const det = u1 * v2 - u2 * v1;
  if (Math.abs(det) < eps) return;
  const [x1, y1, x2, y2] = [second.x - first.x, second.y - first.y, third.x - first.x, third.y - first.y];
  const a = (x1 * v2 - x2 * v1) / det, c = (x2 * u1 - x1 * u2) / det;
  const b = (y1 * v2 - y2 * v1) / det, d = (y2 * u1 - y1 * u2) / det;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  ctx.lineTo(second.x, second.y);
  ctx.lineTo(third.x, third.y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, first.x - a * first.u - c * first.v, first.y - b * first.u - d * first.v);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

export function paintMesh(ctx: CanvasContext, source: TitleSurface, columns: number, rows: number, project: Project,
  faceCull = false) {
  const points = Array.from({ length: rows + 1 }, (_, y) =>
    Array.from({ length: columns + 1 }, (_, x): Vertex | null => {
      const point = project(x / columns, y / rows);
      return point && { ...point, u: x * source.width / columns, v: y * source.height / rows };
    }));
  const patches: { points: [Vertex, Vertex, Vertex]; depth: number }[] = [];
  const add = (a: Vertex | null, b: Vertex | null, c: Vertex | null) => {
    if (!a || !b || !c) return;
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (faceCull && cross <= 0) return;
    patches.push({ points: [a, b, c], depth: a.z + b.z + c.z });
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const a = points[y][x], b = points[y][x + 1], c = points[y + 1][x], d = points[y + 1][x + 1];
      add(a, b, d);
      add(a, d, c);
    }
  }
  patches.sort((a, b) => a.depth - b.depth);
  for (const { points } of patches) triangle(ctx, source, ...points);
}

export function paintSolidText(ctx: CanvasContext, source: TitleSurface, w: number, h: number, id: number,
  degrees: number, time: number) {
  const angle = degrees * Math.PI / 180;
  const t = time * 1.5;
  const camera = Math.max(w * 1.05, h * 3.8);
  const turn = (x: number, y: number, z: number, yaw: number, pitch: number): Point => {
    const nx = x * Math.cos(yaw) + z * Math.sin(yaw);
    const zz = z * Math.cos(yaw) - x * Math.sin(yaw);
    const ny = y * Math.cos(pitch) - zz * Math.sin(pitch);
    const nz = zz * Math.cos(pitch) + y * Math.sin(pitch);
    const lens = camera / Math.max(camera * .39, camera - nz);
    return { x: nx * lens, y: ny * lens, z: nz };
  };
  if (id === 122) {
    const r = Math.min(w * .40, h * 1.05), side = r * 2;
    const yaw = t * .71 + angle, pitch = -.28;
    const planes: ((u: number, v: number) => Point)[] = [
      (u, v) => turn(u * side - r, v * side - r, r, yaw, pitch),
      (u, v) => turn(r, v * side - r, r - u * side, yaw, pitch),
      (u, v) => turn(r - u * side, v * side - r, -r, yaw, pitch),
      (u, v) => turn(-r, v * side - r, u * side - r, yaw, pitch),
      (u, v) => turn(u * side - r, -r, u * 0 + v * side - r, yaw, pitch),
      (u, v) => turn(u * side - r, r, r - v * side, yaw, pitch),
    ];
    for (const face of planes) paintMesh(ctx, source, 3, 3, face, true);
    return true;
  }
  const wrap = id === 123 || id === 124 || id === 125;
  if (wrap) {
    const radius = Math.max(w * .39, h * .61), twist = Math.sin(t * .68) * .36;
    paintMesh(ctx, source, 20, 10, (u, v) => {
      const longitude = (u - .5) * (id === 125 ? Math.PI * 2 : angle) + twist;
      if (id === 123) return turn(Math.sin(longitude) * radius, (v - .5) * h, Math.cos(longitude) * radius - radius, 0, -.14);
      const latitude = (v - .5) * (id === 125 ? Math.PI * 2 : Math.min(2.4, h / radius * 1.1));
      const ring = id === 125 ? radius + Math.cos(latitude) * h * .27 : radius * Math.cos(latitude);
      const y = Math.sin(latitude) * (id === 125 ? h * .37 : radius);
      return turn(Math.sin(longitude) * ring, y, Math.cos(longitude) * ring - radius, 0, id === 125 ? angle + .91 : -.15);
    }, true);
    return true;
  }
  const plane = [120, 121, 126, 127, 132, 133, 137].includes(id);
  if (!plane) return false;
  paintMesh(ctx, source, id === 137 ? 18 : 6, id === 137 ? 7 : 3, (u, v) => {
    let x = (u - .5) * w, y = (v - .5) * h;
    let yaw = 0, pitch = 0, z = 0;
    if (id === 120) { yaw = Math.sin(t) * angle; pitch = Math.cos(t * .72) * .41; }
    if (id === 121) { yaw = Math.min(1, time) * angle; }
    if (id === 126) { yaw = angle; pitch = -.12; }
    if (id === 127) { yaw = Math.sin(t * .89) * angle; pitch = Math.cos(t * .89) * .29; }
    if (id === 132) { pitch = angle; y += h * .08; }
    if (id === 133) { yaw = angle; y += x * .11; }
    if (id === 137) {
      z = h * .34 * Math.sin(u * 15 + t * 2 + Math.sin(v * 8 + t));
      x += Math.sin(v * 19 + u * 11 + t * 2.5) * h * .078;
      y += z * .34;
      pitch = -.22;
    }
    return turn(x, y, z, yaw, pitch);
  });
  return true;
}

export function maskSamples(source: TitleSurface, columns: number, rows: number) {
  const dots = titleSurface(columns, rows);
  const sampler = dots.getContext("2d", { willReadFrequently: true })!;
  sampler.drawImage(source, 0, 0, columns, rows);
  const { data } = sampler.getImageData(0, 0, columns, rows);
  return Array.from({ length: columns * rows }, (_, index) =>
    ({ x: (index % columns + .5) / columns - .5, y: (Math.floor(index / columns) + .5) / rows - .5,
      alpha: data[index * 4 + 3] / 255, index })).filter(({ alpha }) => alpha > .15);
}
