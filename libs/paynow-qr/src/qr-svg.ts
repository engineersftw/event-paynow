import { logoLayout, type QrLogo, qrLayout } from './qr-layout.js';

/** Render a payload as SVG using only generated geometry and optional mask pixels. */
export function renderQrSvg(payload: string, logo?: QrLogo): string {
  const { qr, moduleCount, margin } = qrLayout(payload);
  const size = moduleCount + margin * 2;

  // Dark modules as horizontal runs.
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

  const artwork = logo && logoLayout(logo, moduleCount);
  let overlay = '';
  if (artwork) {
    const { width, height, mask, x, y, scale, clearWidth, clearHeight, color } = artwork;
    let path = '';
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; ) {
        if (!mask[row * width + col]) {
          col++;
          continue;
        }
        const start = col;
        while (col < width && mask[row * width + col]) col++;
        path += `M${start} ${row}h${col - start}v1h-${col - start}z`;
      }
    }
    const num = (value: number) => Number(value.toFixed(6));
    overlay =
      `<rect x="${num(x + margin - 1)}" y="${num(y + margin - 1)}" width="${num(clearWidth)}" height="${num(clearHeight)}" fill="#fff"/>` +
      `<path transform="translate(${num(x + margin)} ${num(y + margin)}) scale(${num(scale)})" d="${path}" fill="rgb(${color.join(',')})"/>`;
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="#fff"/>` +
    `<path d="${dark}"/>${overlay}</svg>`
  );
}
