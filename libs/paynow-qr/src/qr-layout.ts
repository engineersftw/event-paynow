import qrcode from 'qrcode-generator';

export type QrLogo = {
  width: number;
  height: number;
  /** One byte per pixel, row by row. Zero is transparent, nonzero is opaque. */
  mask: Uint8Array;
  color?: readonly [red: number, green: number, blue: number];
};

export function qrLayout(payload: string) {
  const qr = qrcode(0, 'H');
  qr.addData(payload);
  qr.make();

  return { qr, moduleCount: qr.getModuleCount(), margin: 2 };
}

export function logoLayout(logo: QrLogo, moduleCount: number) {
  const { width, height, mask, color = [0, 0, 0] } = logo;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    mask.length !== width * height
  ) {
    throw new RangeError('Logo dimensions must match the mask length.');
  }
  if (
    color.length !== 3 ||
    color.some((channel) => !Number.isInteger(channel) || channel < 0 || channel > 255)
  ) {
    throw new RangeError('Logo color must contain three RGB bytes.');
  }
  if (!mask.some(Boolean)) return undefined;

  const scale = Math.floor(moduleCount * 0.24) / Math.max(width, height);
  const x = (moduleCount - width * scale) / 2;
  const y = (moduleCount - height * scale) / 2;
  const clearWidth = width * scale + 2;
  const clearHeight = height * scale + 2;
  return { width, height, mask, color, scale, x, y, clearWidth, clearHeight };
}
