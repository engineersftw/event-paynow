import { expect, it } from 'vitest';
import { payNowQrLogo as posLogo } from '../../../pos/src/paynow-qr-logo';
import { payNowQrLogo as telegramLogo } from '../../src/payments/paynow-qr-logo';

it('uses the same QR logo artwork in the POS and Telegram apps', () => {
  expect(telegramLogo).toEqual(posLogo);
});
