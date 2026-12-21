import qrcode from 'qrcode-generator';
import { logoHeight, logoWidth } from './paynow-logo.js';

/**
 * The module matrix and the centre-logo geometry (in modules) shared by the
 * BMP and SVG renderers, so they cannot disagree about the picture.
 *
 * Type 0 = auto-detect version, "H" = 30% error correction (headroom for the
 * centre logo overlay).
 */
export function qrLayout(payload: string) {
  const qr = qrcode(0, 'H');
  qr.addData(payload);
  qr.make();

  const moduleCount = qr.getModuleCount();
  const margin = 2; // modules of white border

  // Center logo geometry (in modules), preserving the logo's aspect ratio.
  const logoAspect = logoWidth / logoHeight;
  const logoBoxW = Math.max(4, Math.floor(moduleCount * 0.24));
  const logoBoxH = Math.max(2, Math.floor(logoBoxW / logoAspect));
  const logoPad = 1; // modules of white padding around the logo
  const halfLogoW = logoBoxW / 2;
  const halfLogoH = logoBoxH / 2;
  return {
    qr,
    moduleCount,
    margin,
    centerX: moduleCount / 2,
    centerY: moduleCount / 2,
    logoBoxW,
    logoBoxH,
    halfLogoW,
    halfLogoH,
    halfClearW: halfLogoW + logoPad,
    halfClearH: halfLogoH + logoPad,
  };
}
