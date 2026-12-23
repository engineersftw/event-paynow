import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import type { QrLogo } from '../src/qr-layout.js';
import { renderQrPng } from '../src/qr-render.js';
import { renderQrPngBuffer } from '../src/qr-render-node.js';

/**
 * BMP (24-bit) → RGBA, mirroring test/workers/harness.ts so jsQR can decode
 * the isolate-rendered QR.
 */
function bmpToRgba(bytes: Uint8Array): {
  data: Uint8ClampedArray;
  width: number;
  height: number;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== 0x42 || view.getUint8(1) !== 0x4d) {
    throw new Error('not a BMP');
  }
  const dataOffset = view.getUint32(10, true);
  const width = view.getInt32(18, true);
  const heightRaw = view.getInt32(22, true);
  const height = Math.abs(heightRaw);
  const paddedRow = Math.ceil((width * 3) / 4) * 4;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const srcRow = dataOffset + (heightRaw < 0 ? y * paddedRow : (height - 1 - y) * paddedRow);
    for (let x = 0; x < width; x++) {
      const i = srcRow + x * 3;
      const j = (y * width + x) * 4;
      data[j] = bytes[i + 2] ?? 0; // R
      data[j + 1] = bytes[i + 1] ?? 0; // G
      data[j + 2] = bytes[i] ?? 0; // B
      data[j + 3] = 255; // A
    }
  }
  return { data, width, height };
}

const logo: QrLogo = {
  width: 3,
  height: 2,
  mask: Uint8Array.of(1, 0, 1, 0, 1, 0),
  color: [90, 20, 120],
};

function isLogoColor(r: number, g: number, b: number): boolean {
  const [lr, lg, lb] = logo.color!;
  return Math.abs(r - lr) < 40 && Math.abs(g - lg) < 40 && Math.abs(b - lb) < 40;
}

describe('consumer-provided QR overlay', () => {
  const payload =
    '00020101021226490009SG.PAYNOW010100211+6591234567030100507INV-001520400005303702540512.505802SG5912ACME PTE LTD6009Singapore62160112Dinner split63041AAF';

  it('overlays the supplied logo in the center without breaking jsQR decoding', async () => {
    const bmp = await renderQrPng(payload, [], logo);
    const { data, width, height } = bmpToRgba(bmp);

    // Still decodes back to the exact payload with the logo overlaid.
    const decoded = jsQR(data, width, height);
    expect(decoded).not.toBeNull();
    expect(decoded!.data).toBe(payload);
  });

  it('places logo-colored pixels in the center region', async () => {
    const bmp = await renderQrPng(payload, [], logo);
    const { data, width, height } = bmpToRgba(bmp);

    // Count logo-colored pixels within the central quarter.
    let logoPixels = 0;
    const cx = width / 2;
    const cy = height / 2;
    for (let y = Math.floor(cy - height / 8); y < Math.ceil(cy + height / 8); y++) {
      for (let x = Math.floor(cx - width / 8); x < Math.ceil(cx + width / 8); x++) {
        const j = (y * width + x) * 4;
        if (isLogoColor(data[j] ?? 0, data[j + 1] ?? 0, data[j + 2] ?? 0)) {
          logoPixels++;
        }
      }
    }

    // The logo occupies a meaningful (but small) part of the center.
    expect(logoPixels).toBeGreaterThan(200);
  });

  it('keeps the surrounding QR black/white outside the logo clear box', async () => {
    const bmp = await renderQrPng(payload, [], logo);
    const { data, width, height } = bmpToRgba(bmp);

    // Top-left corner region should contain only pure black/white (no overlay color).
    let brand = 0;
    for (let y = 0; y < height / 5; y++) {
      for (let x = 0; x < width / 5; x++) {
        const j = (y * width + x) * 4;
        if (isLogoColor(data[j] ?? 0, data[j + 1] ?? 0, data[j + 2] ?? 0)) {
          brand++;
        }
      }
    }
    expect(brand).toBe(0);
  });

  it('leaves the default BMP unbranded and ignores a transparent mask', async () => {
    const plain = await renderQrPng(payload);
    expect(await renderQrPng(payload, [], { ...logo, mask: new Uint8Array(6) })).toEqual(plain);
    const { data, width, height } = bmpToRgba(plain);
    expect(data.every((value) => value === 0 || value === 255)).toBe(true);
    expect(jsQR(data, width, height)?.data).toBe(payload);
  });

  it('renders a supplied logo into a decodable Node PNG', async () => {
    const { data, width, height } = PNG.sync.read(await renderQrPngBuffer(payload, logo));
    expect(jsQR(Uint8ClampedArray.from(data), width, height)?.data).toBe(payload);
    expect(data.some((value) => value === 90)).toBe(true);
  });

  it('rejects mismatched mask dimensions', async () => {
    await expect(renderQrPng(payload, [], { ...logo, height: 1 })).rejects.toThrow(RangeError);
  });

  it('still decodes for short, medium and long payloads', async () => {
    for (const extra of [0, 40, 120]) {
      const long = payload.slice(0, -4) + 'x'.repeat(extra);
      const { data, width, height } = bmpToRgba(await renderQrPng(long, [], logo));
      expect(jsQR(data, width, height)?.data, `extra=${extra}`).toBe(long);
    }
  });
});
