import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { buildPayNowPayload } from '../src/paynow.js';
import { renderQrSvg } from '../src/qr-svg.js';

const payload = buildPayNowPayload({
  proxyType: 'mobile',
  proxyValue: '+6591234567',
  amountCents: 580,
  reference: 'XDNXFQPTM5',
});

/** Paint the SVG's rectangles (white background, black modules, white box, logo) at 8 px per module. */
function rasterize(svg: string) {
  const size = Number(/viewBox="0 0 (\d+) /.exec(svg)![1]);
  const scale = 8;
  const width = size * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  const paint = (x: number, y: number, w: number, h: number, value: number) => {
    for (let py = Math.round(y * scale); py < Math.round((y + h) * scale); py++) {
      for (let px = Math.round(x * scale); px < Math.round((x + w) * scale); px++) {
        const i = (py * width + px) * 4;
        data[i] = data[i + 1] = data[i + 2] = value;
      }
    }
  };
  const [darkPath] = svg.match(/<path d="([^"]*)"\/>/)!.slice(1);
  for (const [, x, y, w] of darkPath!.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) {
    paint(Number(x), Number(y), Number(w), 1, 0);
  }
  const box =
    /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="#fff"\/>/.exec(svg)!;
  paint(Number(box[1]), Number(box[2]), Number(box[3]), Number(box[4]), 255);
  return { data, width, size };
}

describe('renderQrSvg', () => {
  const svg = renderQrSvg(payload);

  it('decodes to the payload once the clear box and logo are drawn', () => {
    const { data, width } = rasterize(svg);
    expect(jsQR(data, width, width)?.data).toBe(payload);
  });

  it('is built from numbers and constants only', () => {
    expect(svg).not.toMatch(/<script|style=|href=|<style|on\w+=/i);
    expect(svg).not.toContain(payload);
    expect(svg).not.toContain('XDNXFQPTM5');
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  });

  it('draws the PayNow logo in its brand colour', () => {
    expect(svg).toContain('fill="rgb(148,28,128)"');
  });

  it('gives the same picture for the same payload and different ones for different payloads', () => {
    expect(renderQrSvg(payload)).toBe(svg);
    expect(renderQrSvg(`${payload}0`)).not.toBe(svg);
  });
});
