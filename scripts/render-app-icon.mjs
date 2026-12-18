import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const size = 1024;

function crc32(buffer) {
  let crc = ~0;
  for (let index = 0; index < buffer.length; index += 1) {
    crc ^= buffer[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function coverage(distance, edge) {
  const blur = 1.15;
  if (distance <= edge - blur) return 1;
  if (distance >= edge + blur) return 0;
  return 1 - (distance - (edge - blur)) / (blur * 2);
}

function roundBox(px, py, half, radius) {
  const qx = Math.abs(px) - half + radius;
  const qy = Math.abs(py) - half + radius;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

const raw = Buffer.alloc(size * (size * 4 + 1));
for (let y = 0; y < size; y += 1) {
  const row = y * (size * 4 + 1);
  raw[row] = 0;
  for (let x = 0; x < size; x += 1) {
    const px = x + 0.5 - size / 2;
    const py = y + 0.5 - size / 2;
    const box = coverage(roundBox(px, py, 430, 188), 0);
    const circle = coverage(Math.hypot(px, py) - 210, 0);
    const alpha = box;
    const red = 23 * (1 - circle) + 226 * circle;
    const green = 25 * (1 - circle) + 59 * circle;
    const blue = 31 * (1 - circle) + 52 * circle;
    const offset = row + 1 + x * 4;
    raw[offset] = Math.round(red);
    raw[offset + 1] = Math.round(green);
    raw[offset + 2] = Math.round(blue);
    raw[offset + 3] = Math.round(alpha * 255);
  }
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw)),
  chunk("IEND", Buffer.alloc(0)),
]);

writeFileSync(new URL("../src-tauri/app-icon.png", import.meta.url), png);
