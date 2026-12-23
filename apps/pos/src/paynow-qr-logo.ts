import type { QrLogo } from '@engineersftw/sg-payment-qr';

// Existing PayNow brand PNG mask from the QR renderer. The 963×596 opaque
// bounds were downsampled to 128×79 and packed row by row, most significant bit first.
const packed = Uint8Array.from(
  atob(
    '///gAAfwD/wAf+AAAAAAAP//+AAP+A/8AP/AAAAAAAD///4AD/gH/gD/wAAAAAAA////AB/8B/4A/4AAAAAAAP///wAf/AP/Af+AAAAAAAD///+AH/4B/wH/AAAAAAAA////wD/+Af8D/wAAAAAAAP+B/8A//gD/g/4AAAAAAAD/gH/Af/8A/4f8AAAAAAAA/4B/wH//AH/H/AAAAAAAAP+Af+B//wB/z/gAAAAAAAD/gH/g//+AP+/4AAAAAAAA/4B/wP9/gB//8AAAAAAAAP+Af8D/P8Af//AAAAAAAAD/gP/B/j/AD//gAAAAAAAA////wf4/wA//wAAAAAAAAP///4P+H+AH/8AAAAAAAAD///+D/B/gB/+AAAAAAAAA////A/wf8AP/gAAAAAAAAP///gf8H/AB/wAAAAAAAAD///wH+A/wAf8AAAAAAAAA///wD///+AH/AAAAAAAAAP+AAA////gB/wAAAAAAAAD/gAAP///8Af8AAAAAAAAA/4AAH////AH/AAAAAAAAAP+AAB////wB/wAAAAAAAAD/gAA////+Af8AAAAAAAAA/4AAP////gH/AAAAAAAAAP+AAD////8B/wAAAAAAAAD/gAB/wAH/Af8AAAAAAAAA/4AAf8AB/wH/AAAAAAAAAP+AAH+AAP///wAAAAAAAAD/gAD/gAD///8AAAAAAAAA/4AA/wAH////AAAAAAAAAAAAAAAAD///8AAAAAAAAAAAAAAAAD////AAAAAAAAAAAAAAAAB////jgAAAAAAAAAAAAAAA//9/w8AAAAAAAAAAAAAAAf/gAcfgAAAAAAAA/8AD/AP/gAAP8P+AAf8B///gB/wH/gAAH/D/gAP/A///4Af8B/wAAB/4/8AD/wP+//AH/A/4AAA//H/AA/4D/v/wB/wf8AAAf/x/wAf+B/7/+Af8H+AAAH/+P+AH/gf8//wH/D/AAAD//j/gB/wH/P/8B/w/wMAB//8/8A/8D/j//gf8P4DgA///H/AP/A/4//8H/H+B8AP+fx/wD/gf+P//B/x/A/AH/n+P+B/4H/D//4f8fwf4D/w/j/gf8B/w///H/H8H/B/4P4/4H/A/4P//x/x/B/4f8D+H/B/4P+D/v+f8fgP/P/A/h/w/+D/g/7/n/P4D/3/gP4f8P/h/wP+f9/x+Af//wD+D/j/8f8D/n//8fwD//4A/g/5//H+A/4///H8Af/+AP4H+f/z/gP+H//x/AD//AD+B/3/+/4D/h//8fwAf/gA/gf////8A/4P//H8AH/4AfwD/////AP+D//x/gA/8AH8A/////gD/gf/8P4AH+AD/AP////4A/4D//D/AA/AA/wB//v/+AP+A//wfwAHwAf4Af/7//AD/gH/8H+AB4AH+AD/+f/wA/4B//B/wAMAD/AA//H/4AP+AP/wP+AAAB/wAP/w/+AD/gB/8B/wAAA/4AB/4P/gA/4Af/Af+AAA/8AAf+D/wAP+AD/wD/4AA/+AAD/gf8AD/gAf8Af/wA//AAA/wH+AAfwAD+AD/////gAAH4A/AAAAAAAAAf////wAAAAAAAAAAAAAAAB////4AAAAAAAAAAAAAAAAP///8AAAAAAAAAAAAAAAAA///8AAAAAAAAAAAAAAAAAD//8AAAAAAAAAAAAAAAAAAD/wAAAAAAAAAAA=='
  ),
  (byte) => byte.charCodeAt(0)
);
const width = 128;
const height = 79;

export const payNowQrLogo: QrLogo = {
  width,
  height,
  mask: new Uint8Array(width * height).map(
    (_, bit) => ((packed[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1
  ),
  color: [148, 28, 128],
};
