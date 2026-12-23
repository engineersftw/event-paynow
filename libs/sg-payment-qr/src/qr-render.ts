import { logoLayout, type QrLogo, qrLayout } from './qr-layout.js';
import { bandHeight, renderTextBand } from './text-band.js';

/**
 * Render a payload as a BMP image. Optional detail lines appear below the QR.
 * Uses error correction level H and works in Node.js and Workers.
 */
export async function renderQrPng(
  payload: string,
  lines: string[] = [],
  logo?: QrLogo
): Promise<Uint8Array> {
  const { qr, moduleCount, margin } = qrLayout(payload);
  const artwork = logo && logoLayout(logo, moduleCount);
  const scale = 8;

  const imageSize = moduleCount + margin * 2;
  const pixelSize = imageSize * scale;

  // Build BMP file
  // BMP header: 14 bytes
  // DIB header (BITMAPINFOHEADER): 40 bytes
  // Pixel data: pixelSize * pixelSize * 3 bytes (24-bit BGR)
  // Row padding: each row must be multiple of 4 bytes

  // Text band below the QR (outside its quiet zone), anti-aliased. shortcut: lines are shortened
  // with an ellipsis, not wrapped.
  const bandH = bandHeight(lines.length);
  const textBand = renderTextBand(lines, pixelSize, margin * scale);
  const height = pixelSize + bandH;

  const rowBytes = pixelSize * 3;
  const padding = (4 - (rowBytes % 4)) % 4;
  const paddedRowBytes = rowBytes + padding;
  const pixelDataSize = paddedRowBytes * height;
  const fileSize = 14 + 40 + pixelDataSize;

  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BMP file header
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true); // file size
  view.setUint32(6, 0, true); // reserved
  view.setUint32(10, 14 + 40, true); // pixel data offset

  // DIB header (BITMAPINFOHEADER)
  view.setUint32(14, 40, true); // header size
  view.setInt32(18, pixelSize, true); // width
  view.setInt32(22, -height, true); // height (negative = top-down)
  view.setUint16(26, 1, true); // color planes
  view.setUint16(28, 24, true); // bits per pixel
  view.setUint32(30, 0, true); // compression (0 = none)
  view.setUint32(34, pixelDataSize, true); // image size
  view.setInt32(38, 2835, true); // X pixels per meter
  view.setInt32(42, 2835, true); // Y pixels per meter
  view.setUint32(46, 0, true); // colors in palette
  view.setUint32(50, 0, true); // important colors

  // Pixel data (24-bit BGR, top-down)
  let offset = 54;
  for (let y = 0; y < height; y++) {
    if (y >= pixelSize) {
      for (let x = 0; x < pixelSize; x++) {
        const c = 255 - textBand[(y - pixelSize) * pixelSize + x]!;
        view.setUint8(offset++, c);
        view.setUint8(offset++, c);
        view.setUint8(offset++, c);
      }
      offset += padding;
      continue;
    }
    const fy = y / scale - margin; // fractional module coordinate
    const moduleY = Math.floor(fy);
    for (let x = 0; x < pixelSize; x++) {
      const fx = x / scale - margin;
      const moduleX = Math.floor(fx);

      // Default to the QR module value (black on white).
      let r = 255;
      let g = 255;
      let b = 255;

      if (
        artwork &&
        fx >= artwork.x - 1 &&
        fx < artwork.x - 1 + artwork.clearWidth &&
        fy >= artwork.y - 1 &&
        fy < artwork.y - 1 + artwork.clearHeight
      ) {
        const lx = Math.floor((fx - artwork.x) / artwork.scale);
        const ly = Math.floor((fy - artwork.y) / artwork.scale);
        if (
          lx >= 0 &&
          lx < artwork.width &&
          ly >= 0 &&
          ly < artwork.height &&
          artwork.mask[ly * artwork.width + lx]
        ) {
          [r, g, b] = artwork.color;
        }
      } else if (
        moduleY >= 0 &&
        moduleY < moduleCount &&
        moduleX >= 0 &&
        moduleX < moduleCount &&
        qr.isDark(moduleY, moduleX)
      ) {
        r = g = b = 0;
      }

      // BMP is BGR
      view.setUint8(offset++, b);
      view.setUint8(offset++, g);
      view.setUint8(offset++, r);
    }
    // Row padding
    for (let p = 0; p < padding; p++) {
      view.setUint8(offset++, 0);
    }
  }

  return new Uint8Array(buffer);
}
