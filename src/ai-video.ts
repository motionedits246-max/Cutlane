/** Cutlane's deliberately non-executable HTML scene subset. No markup is inserted into the DOM. */
export const CUTLANE_VIDEO_MARKUP_PROMPT = `Author a custom scene for each video request. Use assets.generate_video_code with { "title": "short file title", "html": "<cutlane-video width='960' height='540' fps='24' duration='5'>…</cutlane-video>" }. The html is one compact tag document, not backticks, JS, CSS or a link. Use user-facing copy only; never show the instruction or prompt itself on screen. Use XML-like syntax: quoted attributes, &amp; for literal ampersand, explicit closing tags or /> for empty layers.
Root: cutlane-video required width,height (even, 240–1920 wide and 240–1080 high, at most 1920×1080 pixels), fps 12–30, duration 1–12 seconds. Use project aspect ratio, including 540×960 for vertical. Inside use scene tags with required start,end seconds, optional bg,bg2 (#RRGGBB gradients), fade (fade-in seconds). Compose in paint order, with scene backgrounds, purposeful negative space, readable text, and 2–3 storyboard beats for an intro.
Scene layers (position x,y center in pixels, defaults to frame center; all inherit fill, stroke, stroke-width, opacity, start,end in scene-relative seconds, rotate in degrees, glow in px, and animated keys):
- text: actual words inside <text …>…</text>; size (px), weight 100–900, font sans|serif|mono, depth (extrusion px), max-width (px), optional fill2 for metallic/highlight gradient.
- rect: w,h,radius; circle: radius; line: x2,y2 are the endpoint relative to x,y; path: d (SVG numeric commands only, local coordinates), with optional stroke.
- box: w,h,depth, rx,ry,rz (initial Euler angles in degrees) and spin (degrees/sec around Y). Uses real perspective-projected shaded faces. Use 2–3 opaque boxes of different sizes for a genuinely 3D composition, rather than just putting '3D' in the title.
- particles: w,h,count,seed,speed,size for a moving field; grid: w,h,spacing,speed for a moving perspective floor.
- keys='time dx dy scale rotation opacity rx ry; time dx dy scale rotation opacity rx ry' with eight whitespace-separated numbers per key, relative to layer start, increasing. dx/dy are offsets, rotation is Z and rx/ry rotate in depth; scale 0.05–8, opacity 0–1; use two to six keys per moving layer with good entrance, hold and exit. Skip keys on static layers. Color attrs use #RGB/#RRGGBB or transparent only. Use at least one genuinely animated layer (different keys, spin, moving particles/grid, or multiple scene cuts). Do not use html/head/body, CSS style, scripts, event attributes, URLs, external assets, videos, or SVG elements. Leave enough room for clean typography. Example: <cutlane-video width='960' height='540' fps='24' duration='4'><scene start='0' end='4' bg='#080b14' bg2='#24284a'><grid x='480' y='330' w='1320' h='240' spacing='52' speed='55' stroke='#363d6a'/><box x='480' y='197' w='82' h='82' depth='42' rx='18' ry='-24' spin='45' fill='#43d9ff' keys='0 0 -35 .75 0 0 0 0; .55 0 0 1 0 1 0 0'/><text x='480' y='328' depth='12' size='105' weight='900' fill='#edf6ff' fill2='#839fd2' keys='0 0 30 .84 0 0 0 -35; .9 0 0 1 0 1 0 8; 3.4 0 0 1.03 0 1 0 -6'>CUTLANE</text></scene></cutlane-video>.`;

type MarkupTag = { name: string; attrs: Record<string, string>; children: MarkupTag[]; text: string };
type MotionKey = { time: number; dx: number; dy: number; scale: number; rotation: number; opacity: number; rx: number; ry: number };
type Layer = { tag: string; a: Record<string, string>; text: string; keys: MotionKey[]; start: number; end: number };
type Scene = { start: number; end: number; fade: number; bg: string; bg2: string; layers: Layer[] };
export type VideoMarkup = { width: number; height: number; fps: number; duration: number; scenes: Scene[] };

const ROOT = "cutlane-video";
const COMMON = "x y fill fill2 stroke stroke-width opacity start end rotate glow keys";
const ATTRS: Record<string, string> = {
  [ROOT]: "width height fps duration",
  scene: "start end bg bg2 fade",
  text: COMMON + " size weight font depth max-width",
  rect: COMMON + " w h radius",
  circle: COMMON + " radius",
  line: COMMON + " x2 y2",
  path: COMMON + " d",
  box: COMMON + " w h depth rx ry rz spin",
  particles: COMMON + " w h count seed speed size",
  grid: COMMON + " w h spacing speed",
};
const COLOR = /^(?:#[\da-f]{3}|#[\da-f]{6}|transparent)$/i;
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const COLOR_ATTRS = new Set(["fill", "fill2", "stroke", "bg", "bg2"]);
const invalid = (why: string): never => { throw new Error("Invalid Cutlane video markup: " + why); };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const radians = (degrees: number) => degrees * Math.PI / 180;

function entities(text: string): string {
  if (/&(?!amp;|lt;|gt;|quot;|apos;|#(?:x[\da-fA-F]{1,6}|\d{1,7});)/.test(text)) invalid("unknown entity; escape ampersands as &amp;.");
  return text.replace(/&(amp|lt|gt|quot|apos|#(?:x[\da-fA-F]{1,6}|\d{1,7}));/g, (_, e: string) => {
    if (e === "amp") return "&";
    if (e === "lt") return "<";
    if (e === "gt") return ">";
    if (e === "quot") return '"';
    if (e === "apos") return "'";
    const n = e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    if (!Number.isInteger(n) || n < 32 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) invalid("invalid character reference.");
    return String.fromCodePoint(n);
  });
}

function readMarkup(raw: unknown): MarkupTag {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 22_000) return invalid("provide a <cutlane-video> document under 22,000 characters.");
  const tags: MarkupTag[] = [];
  const stack: MarkupTag[] = [];
  let pos = 0;
  let nodes = 0;
  while (pos < raw.length) {
    if (raw[pos] !== "<") {
      const next = raw.indexOf("<", pos);
      const end = next < 0 ? raw.length : next;
      const rawText = raw.slice(pos, end);
      if (rawText.trim()) {
        const target = stack.at(-1);
        if (!target || target.name !== "text") return invalid("put on-screen copy inside a <text> layer.");
        target.text += entities(rawText);
        if (target.text.length > 180) return invalid("a text layer is limited to 180 characters.");
      } else if (stack.at(-1)?.name === "text") stack.at(-1)!.text += rawText;
      pos = end;
      continue;
    }
    const close = /^<\/([a-z][a-z0-9-]*)\s*>/.exec(raw.slice(pos));
    if (close) {
      if (stack.pop()?.name !== close[1]) return invalid("unbalanced tags.");
      pos += close[0].length;
      continue;
    }
    const open = /^<([a-z][a-z0-9-]*)(?=\s|\/?>)/.exec(raw.slice(pos));
    if (!open || !Object.hasOwn(ATTRS, open[1])) return invalid("an unsupported tag was supplied.");
    if (++nodes > 65) return invalid("too many scene layers.");
    const name = open[1];
    const parent = stack.at(-1);
    if ((!parent && name !== ROOT) || (parent?.name === ROOT && name !== "scene") ||
        (parent?.name === "scene" && (name === ROOT || name === "scene")) ||
        (parent && parent.name !== ROOT && parent.name !== "scene")) return invalid("expected <cutlane-video> → <scene> → layers.");
    const attrs: Record<string, string> = Object.create(null);
    const allowed = ATTRS[name].split(" ");
    const attr = /\s+([a-z][a-z0-9-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
    attr.lastIndex = pos + open[0].length;
    let m: RegExpExecArray | null;
    let cursor = attr.lastIndex;
    while ((m = attr.exec(raw))) {
      const key = m[1];
      if (!allowed.includes(key) || Object.hasOwn(attrs, key)) return invalid("unsupported or duplicate attribute " + key + ".");
      const value = entities(m[2] ?? m[3]);
      if (COLOR_ATTRS.has(key)) {
        if (!COLOR.test(value)) return invalid("only hex or transparent colours are allowed.");
      } else if (key === "d") {
        if (value.length > 1200 || !/^[\d.,\s+\-MmZzLlHhVvCcSsQqTtAa]+$/.test(value) || !/^\s*[mM]/.test(value)) return invalid("invalid drawing path.");
      } else if (key === "font") {
        if (!["sans", "serif", "mono"].includes(value)) return invalid("font must be sans, serif or mono.");
      } else if (key !== "keys" && (!NUMBER.test(value) || !Number.isFinite(Number(value)))) {
        return invalid(key + " must be a finite number.");
      }
      attrs[key] = COLOR_ATTRS.has(key) ? value.toLowerCase() : value;
      cursor = attr.lastIndex;
    }
    const end = /^\s*(\/?)>/.exec(raw.slice(cursor));
    if (!end) return invalid("attribute values must be quoted and supported.");
    const current = { name, attrs, children: [], text: "" };
    (parent?.children ?? tags).push(current);
    if (end[1] !== "/") stack.push(current);
    pos = cursor + end[0].length;
  }
  if (stack.length || tags.length !== 1 || tags[0].name !== ROOT) return invalid("use exactly one closed <cutlane-video> root.");
  return tags[0];
}

function range(a: Record<string, string>, attr: string, low: number, high: number, fallback?: number): number {
  const n = a[attr] === undefined ? fallback : Number(a[attr]);
  if (n === undefined || n < low || n > high) return invalid(attr + " must be between " + low + " and " + high + ".");
  return n;
}

function readKeys(raw: string | undefined, duration: number): MotionKey[] {
  if (!raw) return [];
  const keys = raw.trim().split(";");
  if (keys.length > 8 || raw.length > 900) return invalid("use at most eight motion keyframes per layer.");
  let prev = -1;
  return keys.map((key) => {
    const values = key.trim().split(/\s+/);
    if (values.length !== 8 || values.some((v) => !NUMBER.test(v))) return invalid("each key requires eight numeric values.");
    const [time, dx, dy, scale, rotation, opacity, rx, ry] = values.map(Number);
    if (time < 0 || time > duration || time <= prev || Math.abs(dx) > 4096 || Math.abs(dy) > 4096 ||
        scale < .05 || scale > 8 || Math.abs(rotation) > 1440 || opacity < 0 || opacity > 1 ||
        Math.abs(rx) > 1440 || Math.abs(ry) > 1440) return invalid("motion keyframe values are out of range or unsorted.");
    prev = time;
    return { time, dx, dy, scale, rotation, opacity, rx, ry };
  });
}

export function parseVideoMarkup(raw: unknown): VideoMarkup {
  const root = readMarkup(raw);
  const width = range(root.attrs, "width", 240, 1920);
  const height = range(root.attrs, "height", 240, 1080);
  const fps = range(root.attrs, "fps", 12, 30);
  const duration = range(root.attrs, "duration", 1, 12);
  if (width % 2 || height % 2 || fps % 1) return invalid("width and height must be even numbers and fps an integer.");
  if (!root.children.length || root.children.length > 6) return invalid("use one to six scenes.");
  let hasMotion = false;
  const scenes = root.children.map(({ attrs: a, children }): Scene => {
    const start = range(a, "start", 0, duration);
    const end = range(a, "end", start, duration);
    const length = end - start;
    if (length <= 0 || !children.length) return invalid("each scene needs layers and positive duration.");
    const layers = children.map(({ name: tag, attrs: a, text }): Layer => {
      const start = range(a, "start", 0, length, 0);
      const end = range(a, "end", start, length, length);
      if (end <= start) return invalid("each layer needs positive duration.");
      if (tag === "text" && (!text.trim() || text.length > 180)) return invalid("a text layer needs 1–180 characters.");
      if (tag === "path" && !a.d) return invalid("path requires d.");
      const limits: Record<string, [number, number]> = {
        x: [-4096, 4096], y: [-4096, 4096], x2: [-4096, 4096], y2: [-4096, 4096],
        w: [1, 4096], h: [1, 4096], radius: [0, 2400], glow: [0, 35], "stroke-width": [.25, 128],
        opacity: [0, 1], rotate: [-1440, 1440], rx: [-1440, 1440], ry: [-1440, 1440], rz: [-1440, 1440],
        depth: [0, tag === "text" ? 48 : 1000], "max-width": [10, 2048],
        size: [1, tag === "particles" ? 12 : 400], weight: [100, 900], count: [1, 160],
        seed: [0, 1_000_000], speed: [-400, 400], spin: [-720, 720], spacing: [8, 600],
      };
      for (const [key, [low, high]] of Object.entries(limits)) if (a[key] !== undefined) range(a, key, low, high);
      const keys = readKeys(a.keys, end - start);
      const motion = keys.length >= 2 && keys.some((key) =>
        ["dx", "dy", "scale", "rotation", "opacity", "rx", "ry"].some((prop) =>
          key[prop as keyof MotionKey] !== keys[0][prop as keyof MotionKey]));
      hasMotion ||= motion || start > 0 || end < length || (tag === "box" && Number(a.spin) !== 0 && a.spin !== undefined) ||
        ((tag === "grid" || tag === "particles") && (a.speed === undefined || Number(a.speed) !== 0));
      return { tag, a, text: text.trim(), keys, start, end };
    });
    const fade = range(a, "fade", 0, Math.min(length, 2), 0);
    hasMotion ||= fade > 0;
    const bg = a.bg ?? "#080c17";
    return { start, end, fade, bg, bg2: a.bg2 ?? bg, layers };
  });
  for (let i = 1; i < scenes.length; ++i) if (scenes[i].start < scenes[i - 1].start) return invalid("scenes must be ordered by start time.");
  if (scenes[0].start > .05 || Math.max(...scenes.map((s) => s.end)) < duration - .05) return invalid("scenes must cover the beginning and end of the video.");
  let coveredUntil = 0;
  for (const s of scenes) {
    if (s.start > coveredUntil + .05) return invalid("remove gaps between scenes.");
    coveredUntil = Math.max(coveredUntil, s.end);
  }
  if (!hasMotion && !scenes.some((s) => s.start > 0 || s.end < duration)) return invalid("add actual animation, not just a still frame.");
  return { width, height, fps, duration, scenes };
}

const DEFAULT_KEY: MotionKey = { time: 0, dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1, rx: 0, ry: 0 };
function sample(keys: MotionKey[], t: number): MotionKey {
  if (!keys.length) return DEFAULT_KEY;
  if (t <= keys[0].time) return keys[0];
  for (let i = 1; i < keys.length; ++i) if (t <= keys[i].time) {
    const a = keys[i - 1], b = keys[i];
    const u = (t - a.time) / (b.time - a.time), f = u * u * (3 - 2 * u);
    return {
      time: t, dx: lerp(a.dx, b.dx, f), dy: lerp(a.dy, b.dy, f), scale: lerp(a.scale, b.scale, f),
      opacity: lerp(a.opacity, b.opacity, f), rotation: lerp(a.rotation, b.rotation, f),
      rx: lerp(a.rx, b.rx, f), ry: lerp(a.ry, b.ry, f),
    };
  }
  return keys[keys.length - 1];
}

type Vertex = [number, number, number];
function orient(x: number, y: number, z: number, rx: number, ry: number, rz: number): Vertex {
  const a = radians(rx), b = radians(ry), c = radians(rz);
  let u = y * Math.cos(a) - z * Math.sin(a), v = y * Math.sin(a) + z * Math.cos(a);
  y = u; z = v;
  u = x * Math.cos(b) + z * Math.sin(b); v = z * Math.cos(b) - x * Math.sin(b);
  x = u; z = v;
  return [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c), z];
}

function shade(hex: string, gain: number): string {
  if (hex === "transparent") return hex;
  const value = hex.length === 4 ? hex.slice(1).split("").map((c) => c + c).join("") : hex.slice(1);
  const rgb = [0, 2, 4].map((i) => Math.round(clamp(parseInt(value.slice(i, i + 2), 16) * gain, 0, 255)));
  return "rgb(" + rgb.join(",") + ")";
}

function box(ctx: CanvasRenderingContext2D, w: number, h: number, d: number, rx: number, ry: number, rz: number, fill: string, stroke?: string) {
  const vertices = [
    [-w, -h, -d], [w, -h, -d], [w, h, -d], [-w, h, -d],
    [-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d],
  ].map(([x, y, z]) => orient(x / 2, y / 2, z / 2, rx, ry, rz));
  const faces = [
    [[3, 2, 1, 0], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]],
    [[0, 4, 7, 3], [-1, 0, 0]], [[1, 2, 6, 5], [1, 0, 0]],
    [[0, 1, 5, 4], [0, -1, 0]], [[3, 7, 6, 2], [0, 1, 0]],
  ].map(([face, norm]) => ({
    points: face.map((i) => vertices[i]),
    n: orient(norm[0], norm[1], norm[2], rx, ry, rz),
  })).sort((a, b) => a.points.reduce((s, p) => s + p[2], 0) - b.points.reduce((s, p) => s + p[2], 0));
  const distance = Math.max(480, .9 * Math.hypot(w, h, d));
  for (const { points, n } of faces) {
    if (n[2] < -.05) continue;
    ctx.beginPath();
    points.forEach(([x, y, z], i) => {
      const p = distance / Math.max(distance - z, distance * .18);
      if (!i) ctx.moveTo(x * p, y * p); else ctx.lineTo(x * p, y * p);
    });
    ctx.closePath();
    ctx.fillStyle = shade(fill, .57 + .55 * Math.max(0, -.43 * n[0] - .66 * n[1] + .48 * n[2]));
    ctx.fill();
    ctx.strokeStyle = stroke ?? shade(fill, 1.2);
    ctx.stroke();
  }
}

function random(seed: number): number {
  const x = Math.sin(seed * 174.273 + 49.61) * 43758.5453123;
  return x - Math.floor(x);
}

function drawLayer(ctx: CanvasRenderingContext2D, l: Layer, s: number, width: number, height: number) {
  if (s < l.start || s >= l.end) return;
  const t = s - l.start, k = sample(l.keys, t), a = l.a;
  const n = (attr: string, def: number) => a[attr] === undefined ? def : Number(a[attr]);
  const fill = a.fill ?? "#e7eeff";
  ctx.save();
  try {
    ctx.translate(n("x", width / 2) + k.dx, n("y", height / 2) + k.dy);
    ctx.rotate(radians(n("rotate", 0) + k.rotation));
    ctx.scale(k.scale, k.scale);
    ctx.globalAlpha *= n("opacity", 1) * k.opacity;
    ctx.fillStyle = fill;
    ctx.strokeStyle = a.stroke ?? fill;
    ctx.lineWidth = n("stroke-width", 1);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (a.glow) { ctx.shadowColor = a.stroke ?? fill; ctx.shadowBlur = n("glow", 0); }
    const w = n("w", l.tag === "particles" || l.tag === "grid" ? width : 100);
    const h = n("h", l.tag === "particles" ? height : 100);
    if (l.tag === "box") {
      box(ctx, w, h, n("depth", 50), n("rx", 12) + k.rx, n("ry", -24) + k.ry + n("spin", 0) * t, n("rz", 0), fill, a.stroke);
      return;
    }
    if (l.tag === "text") {
      const size = n("size", 52), depth = n("depth", 0);
      const font = a.font === "serif" ? "Georgia, serif" : a.font === "mono" ? "Consolas, monospace" : "Arial, system-ui, sans-serif";
      ctx.font = n("weight", 750) + " " + size + "px " + font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const max = n("max-width", width * .92);
      const [skewX, skewY] = [Math.sin(radians(k.rx)) * .23, -Math.sin(radians(k.ry)) * .22];
      ctx.transform(Math.cos(radians(k.ry)), skewY, skewX, Math.cos(radians(k.rx)), 0, 0);
      if (depth > 0) {
        ctx.shadowBlur = 0;
        const steps = Math.min(12, Math.ceil(depth));
        for (let i = steps; i > 0; --i) {
          const f = i / steps;
          ctx.fillStyle = shade(a.fill2 ?? fill, .2 + (1 - f) * .35);
          ctx.fillText(l.text, f * depth * (.5 + Math.sin(radians(k.ry))), f * depth * .65, max);
        }
        ctx.shadowBlur = n("glow", 0);
      }
      if (a.fill2) {
        const g = ctx.createLinearGradient(0, -size * .46, 0, size * .42);
        g.addColorStop(0, fill); g.addColorStop(.48, a.fill2); g.addColorStop(.56, fill); g.addColorStop(1, a.fill2);
        ctx.fillStyle = g;
      } else ctx.fillStyle = fill;
      ctx.fillText(l.text, 0, 0, max);
      if (a.stroke) ctx.strokeText(l.text, 0, 0, max);
      return;
    }
    if (l.tag === "particles") {
      const count = Math.floor(n("count", 50)), seed = n("seed", 14), speed = n("speed", 20);
      const alpha = ctx.globalAlpha;
      for (let i = 0; i < count; ++i) {
        const key = seed + i * 3, z = .25 + .75 * random(key + 2);
        const x = random(key) * w - w / 2;
        const y = ((random(key + 1) * h - t * speed * z) % h + h) % h - h / 2;
        ctx.globalAlpha = alpha * (.25 + z * .65);
        ctx.beginPath(); ctx.arc(x, y, n("size", 2) * z, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }
    if (l.tag === "grid") {
      const spacing = n("spacing", 48), speed = n("speed", 50);
      const gradient = ctx.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, "transparent"); gradient.addColorStop(1, a.stroke ?? fill);
      ctx.strokeStyle = gradient;
      ctx.beginPath();
      const columns = clamp(Math.ceil(w / spacing / 2), 3, 36);
      for (let i = -columns; i <= columns; ++i) { ctx.moveTo(i * spacing * .07, 0); ctx.lineTo(i * spacing, h); }
      for (let i = 0; i < 18; ++i) {
        const f = (((i + t * speed / spacing) % 18) + 18) % 18 / 18;
        const y = h * f * f;
        ctx.moveTo(-w / 2 * f, y); ctx.lineTo(w / 2 * f, y);
      }
      ctx.stroke(); return;
    }
    if (l.tag === "path") {
      const path = new Path2D(a.d);
      ctx.fill(path); if (a.stroke) ctx.stroke(path); return;
    }
    ctx.beginPath();
    if (l.tag === "line") { ctx.moveTo(0, 0); ctx.lineTo(n("x2", 100), n("y2", 0)); ctx.stroke(); return; }
    if (l.tag === "rect") ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w / 2, h / 2, n("radius", 0)));
    else ctx.arc(0, 0, n("radius", 50), 0, Math.PI * 2);
    ctx.fill();
    if (a.stroke) ctx.stroke();
  } finally { ctx.restore(); }
}

export function drawVideoMarkupFrame(ctx: CanvasRenderingContext2D, spec: VideoMarkup, seconds: number): void {
  const { width, height, duration, scenes } = spec;
  const t = clamp(seconds, 0, Math.max(0, duration - 0.0001));
  ctx.fillStyle = "#070a10";
  ctx.fillRect(0, 0, width, height);
  for (const scene of scenes) {
    if (t < scene.start || t >= scene.end) continue;
    const local = t - scene.start;
    ctx.save();
    try {
      ctx.globalAlpha = scene.fade > 0 ? clamp(local / scene.fade, 0, 1) : 1;
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, scene.bg); bg.addColorStop(1, scene.bg2);
      ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height);
      for (const layer of scene.layers) drawLayer(ctx, layer, local, width, height);
    } finally { ctx.restore(); }
  }
}

/** Encode a real video. Never substitutes a PNG or template after an encoding error. */
export async function renderVideoMarkup(spec: VideoMarkup, title = "AI motion video", signal?: AbortSignal): Promise<File> {
  if (signal?.aborted) throw new DOMException("Video generation canceled.", "AbortError");
  if (typeof document === "undefined" || typeof MediaRecorder === "undefined") throw new Error("Video encoding is unavailable here. Open Cutlane on a browser or desktop build with WebM recording support.");
  const canvas = document.createElement("canvas");
  canvas.width = spec.width; canvas.height = spec.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  const mimeType = ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
  if (!ctx || !mimeType || typeof canvas.captureStream !== "function") throw new Error("This build cannot encode a WebM video.");
  let stream = canvas.captureStream(0);
  let manualTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  if (!manualTrack || typeof manualTrack.requestFrame !== "function") {
    stream.getTracks().forEach((track) => track.stop());
    stream = canvas.captureStream(spec.fps);
    manualTrack = undefined;
  }
  const draw = (frame: number) => {
    // Manual capture avoids a second independent frame scheduler dropping updates.
    manualTrack?.requestFrame();
    drawVideoMarkupFrame(ctx, spec, frame / spec.fps);
  };
  try {
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: clamp(spec.width * spec.height * 6, 800_000, 8_000_000) });
    const blob = await new Promise<Blob>((resolve, reject) => {
      const parts: Blob[] = [];
      let started = 0, frame = 0, total = 0, failure: unknown, settled = false;
      let timer: ReturnType<typeof setTimeout>, watchdog: ReturnType<typeof setTimeout>;
      const clear = () => { clearTimeout(timer); clearTimeout(watchdog); signal?.removeEventListener("abort", cancel); };
      const finish = (error?: unknown) => {
        if (settled) return; settled = true;
        clear();
        if (error) reject(error);
        else if (!total) reject(new Error("The encoder returned an empty video."));
        else resolve(new Blob(parts, { type: "video/webm" }));
      };
      const stop = (error?: unknown) => {
        failure = error;
        clearTimeout(timer);
        if (recorder.state !== "inactive") {
          try { recorder.stop(); } catch (err) { finish(err); }
        } else finish(error);
      };
      const cancel = () => stop(new DOMException("Video generation canceled.", "AbortError"));
      const frames = Math.ceil(spec.duration * spec.fps);
      const tick = () => {
        try {
          const elapsed = performance.now() - started;
          if (elapsed >= spec.duration * 1000) { stop(); return; }
          const due = Math.min(frames - 1, Math.floor(elapsed * spec.fps / 1000));
          if (due > frame) { frame = due; draw(frame); }
          timer = setTimeout(tick, Math.max(2, Math.min(spec.duration * 1000, (frame + 1) * 1000 / spec.fps) - elapsed));
        } catch (error) { stop(error); }
      };
      recorder.ondataavailable = (e) => {
        if (!e.data.size || failure || settled) return;
        total += e.data.size;
        if (total > 24 * 1024 * 1024) stop(new Error("Generated video exceeded the 24 MB output limit."));
        else parts.push(e.data);
      };
      recorder.onerror = () => finish(new Error("The browser encoder could not create this WebM video."));
      recorder.onstop = () => finish(failure);
      signal?.addEventListener("abort", cancel, { once: true });
      try {
        recorder.start(250);
        started = performance.now();
        draw(0);
        timer = setTimeout(tick, 1000 / spec.fps);
        watchdog = setTimeout(() => {
          if (recorder.state !== "inactive") try { recorder.stop(); } catch { /* finisher rejects */ }
          finish(new Error("Video encoding timed out. Keep the Cutlane window visible and try again."));
        }, spec.duration * 1000 + 5000);
      } catch (error) { stop(error); }
    });
    const slug = title.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 56) || "ai-motion-video";
    return new File([blob], slug + ".webm", { type: "video/webm" });
  } finally { stream.getTracks().forEach((track) => track.stop()); }
}
