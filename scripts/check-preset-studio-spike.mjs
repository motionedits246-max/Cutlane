// Writes deterministic fixture PNGs and production staging batches; no extra packages.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { frameProgress, spikeSwatches, spikeRgba, spikeFrames, spikeSize } from '../src/preset-studio/frame-spike.ts';

const destination = process.argv[2];
assert.ok(destination, 'pass an existing output directory');
const { width, height } = spikeSize;
function u32(value) {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(value);
  return out;
}
function chunk(tag, bytes) {
  const data = Buffer.concat([Buffer.from(tag), bytes]);
  return Buffer.concat([u32(bytes.length), data, u32(crc32(data))]);
}
function png(rgba) {
  const stride = width * 4;
  const rows = Buffer.alloc((stride + 1) * height);
  const pixels = Buffer.from(rgba.buffer);
  for (let y = 0; y < height; y++) {
    pixels.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 6, 0, 0, 0])])),
    chunk('IDAT', deflateSync(rows, { level: 1 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function batch(frames) {
  return Buffer.concat(frames.flatMap((frame) => {
    const header = Buffer.alloc(4);
    header.writeUInt32LE(frame.length);
    return [header, frame];
  }));
}
assert.equal(frameProgress(0, 1), 1);
assert.throws(() => frameProgress(-1, 5), RangeError);
assert.throws(() => frameProgress(1.5, 5), RangeError);
assert.throws(() => frameProgress(5, 5), RangeError);
assert.deepEqual(spikeSwatches(0)[0], [240, 20, 12, 255]);
assert.deepEqual(spikeSwatches(2).slice(0, 3), [[126, 30, 126, 255], [255, 0, 255, 64], [0, 0, 0, 0]]);
assert.deepEqual(spikeSwatches(4)[0], [12, 40, 240, 255]);
const frames = Array.from({ length: spikeFrames }, (_, index) => png(spikeRgba(index)));
for (const index of [4, 1, 3, 0, 2, 4]) assert.deepEqual(png(spikeRgba(index)), frames[index]);
writeFileSync(join(destination, 'part0.batch'), batch(frames.slice(0, 2)));
writeFileSync(join(destination, 'part1.batch'), batch(frames.slice(2)));
for (const index of [0, 2, 4]) writeFileSync(join(destination, `expect${index}.rgba`), spikeRgba(index));
console.log('Preset Studio: five frame-indexed 1080p fixtures; deterministic seek and alpha checks passed.');
