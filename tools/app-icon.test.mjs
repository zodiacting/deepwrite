import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const BUILD_ICON = new URL("../apps/desktop/build/icon.png", import.meta.url);
const RENDERER_ICON = new URL(
  "../apps/desktop/src/renderer/public/app-icon.png",
  import.meta.url
);
const WINDOWS_ICON = new URL("../apps/desktop/build/icon.ico", import.meta.url);
const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256];

function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toUpLeft = Math.abs(estimate - upLeft);
  if (toLeft <= toUp && toLeft <= toUpLeft) return left;
  return toUp <= toUpLeft ? up : upLeft;
}

function decodePng(png) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  expect([...png.subarray(0, 8)]).toEqual(signature);
  const header = png.subarray(16, 29);
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  // The app icons are plain 8-bit RGBA; anything else needs a general decoder.
  expect([header[8], header[9], header[12]]).toEqual([8, 6, 0]);
  const data = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    if (png.toString("ascii", offset + 4, offset + 8) === "IDAT") {
      data.push(png.subarray(offset + 8, offset + 8 + length));
    }
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * 4;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0, offset = 0; y < height; y++) {
    const filter = raw[offset++];
    const row = y * stride;
    const previousRow = row - stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[offset++];
      const left = x >= 4 ? pixels[row + x - 4] : 0;
      const up = y > 0 ? pixels[previousRow + x] : 0;
      const upLeft = y > 0 && x >= 4 ? pixels[previousRow + x - 4] : 0;
      let predictor;
      if (filter === 0) predictor = 0;
      else if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) predictor = paeth(left, up, upLeft);
      else throw new Error(`unsupported PNG filter ${filter}`);
      pixels[row + x] = (byte + predictor) & 0xff;
    }
  }
  return { width, height, pixels, stride };
}

function opaqueInsets({ width, height, pixels, stride }) {
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[y * stride + x * 4 + 3] <= 128) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return { left, top, right, bottom };
  return { left, top, right: width - 1 - right, bottom: height - 1 - bottom };
}

function expectFullBleed(icon, ratio) {
  const insets = opaqueInsets(icon);
  const limit = Math.floor(icon.width * ratio);
  expect({
    insets,
    fullBleed:
      insets.left <= limit &&
      insets.top <= limit &&
      insets.right <= limit &&
      insets.bottom <= limit
  }).toEqual({ insets, fullBleed: true });
}

describe("application icon artwork", () => {
  it("draws the logo edge to edge on the app icon canvas", () => {
    const icon = decodePng(readFileSync(BUILD_ICON));
    expect([icon.width, icon.height]).toEqual([1024, 1024]);
    // A transparent ring makes the Dock, taskbar and shortcut icon look smaller.
    expectFullBleed(icon, 0.02);
  });

  it("keeps the runtime window icon identical to the packaging icon", () => {
    expect(readFileSync(RENDERER_ICON).equals(readFileSync(BUILD_ICON))).toBe(
      true
    );
  });

  it("draws the logo edge to edge in every Windows icon size", () => {
    const icon = readFileSync(WINDOWS_ICON);
    expect([icon.readUInt16LE(0), icon.readUInt16LE(2)]).toEqual([0, 1]);
    const sizes = [];
    for (let i = 0; i < icon.readUInt16LE(4); i++) {
      const entry = 6 + i * 16;
      const width = icon[entry] || 256;
      const height = icon[entry + 1] || 256;
      const offset = icon.readUInt32LE(entry + 12);
      const png = icon.subarray(offset, offset + icon.readUInt32LE(entry + 8));
      const decoded = decodePng(png);
      expect([decoded.width, decoded.height]).toEqual([width, height]);
      expectFullBleed(decoded, 0.08);
      sizes.push(width);
    }
    expect(sizes).toEqual(ICON_SIZES);
  });
});
