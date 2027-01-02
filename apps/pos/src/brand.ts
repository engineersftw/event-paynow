import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

function brandAsset(name: string, extension: string, type: string, width: number, height: number) {
  const content = readFileSync(new URL(`../public/${name}.${extension}`, import.meta.url));
  const version = createHash('sha256').update(content).digest('hex').slice(0, 16);
  return { content, path: `/assets/${name}.${version}.${extension}`, type, width, height };
}

export const posLogo = brandAsset('paynow-pos-logo', 'webp', 'image/webp', 480, 104);
export const posIcon = brandAsset('paynow-pos-icon', 'png', 'image/png', 64, 64);
export const posFont = brandAsset('geist-latin', 'woff2', 'font/woff2', 0, 0);
export const posPreview = brandAsset('paynow-pos-preview', 'jpg', 'image/jpeg', 1200, 630);
