import type { Key } from "./model";

export type Landmark = { x: number; y: number };
type Eye = { x: number; y: number; rx: number; ry: number; dx: number; dy: number };
export type FaceSample = { at: number; x: number; y: number; width: number; height: number; mouth: number; eyes: Eye[] };
export type FaceTrack = FaceSample[];

const clamp = (value: number, lower: number, upper: number) => Math.min(upper, Math.max(lower, value));
const distance = (a: Landmark, b: Landmark, aspect: number) => Math.hypot(a.x - b.x, (a.y - b.y) / aspect);

export function describeFace(at: number, points: Landmark[], aspect: number): FaceSample | undefined {
  if (points.length < 478 || points.some(({x, y}) => !Number.isFinite(x) || !Number.isFinite(y))) return;
  const minX = Math.min(...points.map(({x}) => x));
  const maxX = Math.max(...points.map(({x}) => x));
  const minY = Math.min(...points.map(({y}) => y));
  const maxY = Math.max(...points.map(({y}) => y));
  const width = maxX - minX, height = maxY - minY;
  if (width < .035 || height < .055) return;
  const eyes: Eye[] = [];
  for (const [cornerA, cornerB, lidA, lidB, iris] of [[33, 133, 159, 145, 468], [362, 263, 386, 374, 473]]) {
    const left = points[cornerA], right = points[cornerB];
    const x = (left.x + right.x) / 2;
    const upper = points[lidA], lower = points[lidB];
    const y = (upper.y + lower.y) / 2;
    const rx = Math.abs(right.x - left.x) * .5;
    const ry = (Math.abs(lower.y - upper.y) + Math.abs(right.y - left.y) * .7) * .55;
    const pupil = points[iris];
    // Refrain from shifting pixels on a blink, extreme pose or hidden iris.
    if (rx < .006 || ry < .003 || Math.abs(right.y - left.y) > rx * aspect * .7 ||
        Math.abs(pupil.x - x) > rx * .78 || Math.abs(pupil.y - y) > ry * .7) continue;
    eyes.push({ x, y, rx, ry, dx: clamp(x - pupil.x, -rx * .37, rx * .37), dy: clamp(y - pupil.y, -ry * .27, ry * .27) });
  }
  const mouthWidth = distance(points[61], points[291], aspect);
  const mouth = mouthWidth > .003 ? Math.min(1, distance(points[13], points[14], aspect) / mouthWidth) : 0;
  return { at, x: (minX + maxX) / 2, y: (minY + maxY) / 2, width, height, mouth, eyes };
}

export function linkFaceSamples(tracks: FaceTrack[], faces: FaceSample[], aspect: number, maximumGap: number) {
  const used = new Set<FaceTrack>();
  for (const face of [...faces].sort((a, b) => b.width * b.height - a.width * a.height)) {
    let best: FaceTrack | undefined;
    let difference = Infinity;
    for (const track of tracks) {
      const last = track.at(-1)!;
      if (used.has(track) || last.at >= face.at || face.at - last.at > maximumGap) continue;
      const change = distance(last, face, aspect);
      const scale = Math.max(last.width, face.width);
      if (change > scale * .7 || face.width / last.width < .56 || last.width / face.width < .56) continue;
      if (change < difference) { difference = change; best = track; }
    }
    if (best) {
      best.push(face);
      used.add(best);
    } else tracks.push([face]);
  }
}

export function speakerKeys(tracks: FaceTrack[]): Key[] {
  const samples = [...new Set(tracks.flatMap((track) => track.map(({at}) => at)))].sort((a,b) => a-b);
  let speaker: FaceTrack | undefined;
  let switchedAt = -1;
  let x = 0, y = 0;
  const positions = tracks.map((track) => new Map(track.map((face, i) => [face.at, i])));
  const keys: Key[] = [];
  for (const at of samples) {
    const contenders = tracks.flatMap((track, id) => {
      const index = positions[id].get(at);
      if (index === undefined) return [];
      const face = track[index];
      const future = track[Math.min(index + 2, track.length - 1)];
      const prior = track[Math.max(0, index - 3)];
      const motion = track.slice(Math.max(0, index - 3), Math.min(index + 3, track.length))
        .reduce((sum, sample, i, near) => i ? sum + Math.abs(sample.mouth - near[i - 1].mouth) : 0, 0);
      return [{ track, face, activity: motion / Math.max(.24, future.at - prior.at) }];
    });
    contenders.sort((a, b) => b.activity - a.activity);
    const best = contenders[0];
    if (!best) continue;
    const current = contenders.find(({track}) => track === speaker);
    // Hold the current framing during pauses and require a clear change before switching.
    if (!current || (best.track !== speaker && at - switchedAt > .65 && best.activity > Math.max(.13, current.activity * 1.65))) {
      speaker = best.track;
      switchedAt = at;
    }
    const face = (contenders.find(({track}) => track === speaker) ?? best).face;
    const nextX = (face.x - .5) * 100, nextY = (face.y - .5) * 100;
    x = keys.length ? x * .46 + nextX * .54 : nextX;
    y = keys.length ? y * .46 + nextY * .54 : nextY;
    keys.push({at, x, y});
  }
  if (keys[0]?.at > 0) keys.unshift({ ...keys[0], at: 0 });
  return keys;
}

export function faceRows(track: FaceTrack, eyes = false) {
  return track.map((face) => eyes
    ? [face.at, ...face.eyes.flatMap(({x,y,rx,ry,dx,dy}) => [x,y,rx,ry,dx,dy])]
    : [face.at, face.x, face.y, face.width * 1.24, face.height * 1.24]);
}

export function rowAt(rows: number[][], at: number, gap: number) {
  let low = 0, high = rows.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (rows[middle][0] < at) low = middle + 1;
    else high = middle;
  }
  const before = rows[low - 1], after = rows[low];
  if (!before || !after || after[0] - before[0] > gap || before.length !== after.length) {
    const closest = after && (!before || after[0] - at < at - before[0]) ? after : before;
    return closest && Math.abs(closest[0] - at) <= gap / 2 ? closest : undefined;
  }
  const mix = (at - before[0]) / (after[0] - before[0]);
  return before.map((value, index) => value + (after[index] - value) * mix);
}
