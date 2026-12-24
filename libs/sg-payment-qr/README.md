# SG Payment QR

> PayNow is a registered trademark of ABS. This is an independent open-source project, not affiliated with or endorsed by ABS or any bank.

`@engineersftw/sg-payment-qr` generates standalone Singapore payment QR codes, compatible with PayNow, for mobile numbers and Unique Entity Numbers (UENs). Use it to show a QR at checkout, include one on an invoice, or send one with a payment request.

The package ships ES modules and TypeScript types. The main entry point works in Node.js, browser bundles, and Cloudflare Workers. A separate `/node` entry point renders directly to a PNG buffer.

## Install

```sh
npm install @engineersftw/sg-payment-qr
```

## Generate a PayNow QR

Pass the recipient's registered PayNow mobile number or UEN and the amount in SGD. The example below returns SVG markup you can serve as `image/svg+xml` or save to an `.svg` file.

```js
import { buildPayNowPayload, detectProxyType, parseAmount, renderQrSvg } from '@engineersftw/sg-payment-qr';

export function createPaymentQr(paynowProxy, amountSgd) {
  const recipient = detectProxyType(paynowProxy);
  const amountCents = parseAmount(amountSgd);

  if (!recipient || amountCents === null) {
    throw new Error('Enter a Singapore mobile number or UEN and a valid SGD amount.');
  }

  const payload = buildPayNowPayload({
    proxyType: recipient.type,
    proxyValue: recipient.normalized,
    amountCents,
    merchantName: 'Example Shop',
    reference: 'ORDER-1042',
  });

  return { payload, svg: renderQrSvg(payload) };
}
```

For example, pass `'12.50'` as `amountSgd` to encode a fixed SGD 12.50 payment. Omit `amountCents` from `buildPayNowPayload` to let the payer enter an amount, or set `editable: true` with an amount to suggest an editable value.

`detectProxyType` checks the format and normalizes the input. Confirm that the recipient has registered the proxy with PayNow. To confirm receipt, check the credit in your banking app.

## Save a PNG in Node.js

Pass the `payload` from the previous example to the Node.js renderer.

```js
import { writeFile } from 'node:fs/promises';
import { renderQrPngBuffer } from '@engineersftw/sg-payment-qr/node';

export async function savePaymentPng(payload) {
  await writeFile('paynow.png', await renderQrPngBuffer(payload));
}
```

For browsers or Workers, use `bmpToPng(await renderQrPng(payload))` from the main entry point. The portable `renderQrPng` function returns **BMP bytes** despite its name. Use `bmpToPng` before serving the result as `image/png`.

## Add your own logo

The default renders a plain QR. To add a centered, single-color logo, supply your own pixel mask with one byte per pixel in row order. Use zero for transparent pixels and any nonzero byte for opaque pixels. The default color is black.

```js
const logo = {
  width: 3,
  height: 3,
  mask: Uint8Array.of(
    0, 1, 0,
    1, 1, 1,
    0, 1, 0,
  ),
  color: [59, 35, 107],
};

const brandedSvg = renderQrSvg(payload, logo);
```

For the portable bitmap renderer, pass the logo as the third argument with `renderQrPng(payload, [], logo)`. For the Node.js PNG renderer, use `renderQrPngBuffer(payload, logo)`. The renderer scales the logo and adds white padding. Test the resulting QR with the banking apps and display sizes you support.

## What the QR contains

The QR uses an EMVCo payment payload with one payment scheme, PayNow (`SG.PAYNOW`). SGQR can combine several payment schemes in one merchant label. This package generates the PayNow code for a mobile number or UEN.

## Build from source

Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm --filter @engineersftw/sg-payment-qr build
cd libs/sg-payment-qr
npm pack --dry-run
```

The build writes JavaScript and type declarations to `dist/`. The pack dry run shows which files npm will include.

### Regenerate the font atlas

From the repository root, run `python3 libs/sg-payment-qr/scripts/generate-font.py /path/to/DejaVuSans.ttf 22` with Python 3 and Pillow.

Source code and issues are on [GitHub](https://github.com/engineersftw/event-paynow).

## License

The package code is available under the [MIT License](https://github.com/engineersftw/event-paynow/blob/main/libs/sg-payment-qr/LICENSE). See the [third-party notices](https://github.com/engineersftw/event-paynow/blob/main/libs/sg-payment-qr/THIRD_PARTY_NOTICES) for the embedded font.

## Releasing

Bump `version` in this `package.json` and merge to `main`. The **Publish sg-payment-qr** workflow builds the package, runs its tests and publishes it to npm over npm trusted publishing, with provenance and no stored token. A version that is already on npm is skipped. The package's **Trusted Publisher** setting on npmjs.com must name the `engineersftw/event-paynow` repository and the workflow file `publish-sg-payment-qr.yml`. To publish by hand, run `pnpm build` and `pnpm publish --no-git-checks` in this folder.
