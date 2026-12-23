import QRCode from 'qrcode';
import { bmpToPng } from './png.js';
import type { QrLogo } from './qr-layout.js';
import { renderQrPng } from './qr-render.js';

/**
 * Render a payload string as a QR code PNG (Buffer) using Node-mode qrcode.
 * This uses toBuffer which requires Node Buffer — use renderQrPng (BMP) for Workers.
 */
export async function renderQrPngBuffer(payload: string, logo?: QrLogo): Promise<Buffer> {
  if (logo) return Buffer.from(await bmpToPng(await renderQrPng(payload, [], logo)));
  return await QRCode.toBuffer(payload, {
    type: 'png',
    errorCorrectionLevel: 'H',
    scale: 10,
    margin: 2,
  });
}
