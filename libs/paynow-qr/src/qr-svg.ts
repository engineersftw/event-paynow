import { isLogoOpaque, LOGO_COLOR, logoHeight, logoWidth } from './paynow-logo.js';
import { qrLayout } from './qr-layout.js';

/**
 * Render a payload as an SVG string: the same QR, quiet zone and centre logo as
 * `renderQrPng`, in module units. Built only from numbers and constants, never
 * from the payload text, with no script, style or external reference.
 */
export function renderQrSvg(payload: string): string {
  const { qr, moduleCount, margin, centerX, centerY, logoBoxW, logoBoxH, halfClearW, halfClearH } =
    qrLayout(payload);
  const size = moduleCount + margin * 2;
  const left = centerX - halfClearW;
  const top = centerY - halfClearH;

  // Dark modules as horizontal runs; the white clear box is drawn over them.
  let dark = '';
  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; ) {
      if (!qr.isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < moduleCount && qr.isDark(row, col)) col++;
      dark += `M${start + margin} ${row + margin}h${col - start}v1h-${col - start}z`;
    }
  }

  // Logo mask pixels as horizontal runs in mask units, scaled into the logo box.
  const num = (value: number) => Number(value.toFixed(4));
  let logo = '';
  for (let y = 0; y < logoHeight; y++) {
    for (let x = 0; x < logoWidth; ) {
      if (!isLogoOpaque(x, y)) {
        x++;
        continue;
      }
      const start = x;
      while (x < logoWidth && isLogoOpaque(x, y)) x++;
      logo += `M${start} ${y}h${x - start}v1h-${x - start}z`;
    }
  }
  const logoTransform = `translate(${num(centerX - logoBoxW / 2 + margin)} ${num(centerY - logoBoxH / 2 + margin)}) scale(${num(logoBoxW / logoWidth)} ${num(logoBoxH / logoHeight)})`;

  const [r, g, b] = LOGO_COLOR;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="#fff"/>` +
    `<path d="${dark}"/>` +
    `<rect x="${num(left + margin)}" y="${num(top + margin)}" width="${num(halfClearW * 2)}" height="${num(halfClearH * 2)}" fill="#fff"/>` +
    `<path transform="${logoTransform}" d="${logo}" fill="rgb(${r},${g},${b})"/></svg>`
  );
}
