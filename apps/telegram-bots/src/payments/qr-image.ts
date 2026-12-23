import { bmpToPng, renderQrPng } from '@engineersftw/sg-payment-qr';
import { payNowQrLogo } from './paynow-qr-logo';

/** Render the branded PayNow QR with its detail lines for chat and web delivery. */
export async function renderPaymentQrPng(payload: string, lines: string[]): Promise<Uint8Array> {
  return bmpToPng(await renderQrPng(payload, lines, payNowQrLogo));
}
