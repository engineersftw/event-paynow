import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { crc16, paymentReferenceFromPayload, renderQrSvg } from '@engineersftw/sg-payment-qr';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { test } from 'vitest';
import { payNowQrLogo } from '../src/paynow-qr-logo';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)(
  'checkout issues one persisted, fixed-amount QR and snapshots the store destination',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo);
    const session = await app.signIn('owner');
    const outsider = await app.signIn('outsider');
    const owner = await repo.session(session.split('=')[1]!);
    assert.ok(owner);
    const store = (proxy: string) =>
      app.post(
        '/store',
        { name: 'Shop', proxy, registered: 'yes', recipient: 'Recipient name' },
        session
      );
    await store('91234567');
    for (const amount of ['', '0', '-1', '100000.01', '1.234']) {
      assert.equal(
        (await app.post('/payments', { amount, submission: randomUUID() }, session)).status,
        422
      );
    }
    const tooLong = '😀'.repeat(121);
    const invalid = await app.post(
      '/payments',
      { amount: '12.50', description: tooLong, submission: randomUUID() },
      session
    );
    assert.equal(invalid.status, 422);
    const invalidPage = await invalid.text();
    assert.ok(invalidPage.includes(tooLong));
    assert.match(invalidPage, /value="12\.50"/);
    assert.equal((await repo.recent(owner)).length, 0);
    const description = '<b>Tea & cake</b>';
    const form = { amount: '12.50', description: `  ${description}  `, submission: randomUUID() };
    const first = await app.post('/payments', form, session);
    const path = first.headers.get('location')!;
    assert.equal(first.status, 303);
    assert.equal((await app.post('/payments', form, session)).headers.get('location'), path);
    assert.equal(
      (await app.post('/payments', { ...form, description }, session)).headers.get('location'),
      path
    );
    assert.equal((await app.post('/payments', { ...form, amount: '10' }, session)).status, 409);
    assert.equal(
      (await app.post('/payments', { ...form, description: 'Other sale' }, session)).status,
      409
    );
    assert.equal((await repo.recent(owner))[0]?.description, description);
    for (const page of [path, '/']) {
      const html = await (await app.get(page, session)).text();
      assert.ok(html.includes('&lt;b&gt;Tea &amp; cake&lt;/b&gt;'));
      assert.ok(!html.includes(description));
    }
    assert.equal((await app.get(path, outsider)).status, 404);
    assert.equal((await app.get(`${path}/qr.png`, outsider)).status, 404);

    const image = await app.get(`${path}/qr.png`, session);
    assert.equal(image.headers.get('content-type'), 'image/png');
    const bytes = Buffer.from(await image.arrayBuffer());
    const detail = await app.get(path, session);
    assert.equal(detail.headers.get('cache-control'), 'no-store');
    assert.match(detail.headers.get('content-security-policy') ?? '', /img-src 'self';/);
    const { data, width, height } = PNG.sync.read(bytes);
    const payload = jsQR(Uint8ClampedArray.from(data), width, height)?.data;
    assert.ok(payload);
    assert.ok(
      data.some(
        (value, i) => i % 4 === 0 && value === 148 && data[i + 1] === 28 && data[i + 2] === 128
      )
    );
    assert.equal(payload, (await repo.payment(owner, path.split('/').at(-1)!))?.payload);
    // The page draws the same QR inline as SVG, with no raster image.
    const detailHtml = await detail.text();
    assert.ok(detailHtml.includes(renderQrSvg(payload, payNowQrLogo)));
    assert.doesNotMatch(detailHtml, /data:image/);
    assert.match(detailHtml, /aria-label="Scan with a banking app to pay SGD 12\.50"/);
    assert.match(payload, /0211\+6591234567/);
    assert.match(payload, /03010/);
    assert.match(payload, /5303702540512\.50/);
    const reference = path.split('/').at(-1)!;
    assert.equal(paymentReferenceFromPayload(payload), reference);
    assert.ok(payload.includes(`62140110${reference}`));
    assert.ok(!payload.includes('Tea'));
    assert.equal(payload.slice(-4), crc16(payload.slice(0, -4)));

    await store('201234567A');
    const retry = await app.post('/payments', form, session);
    assert.equal(retry.headers.get('location'), path);
    assert.deepEqual(
      Buffer.from(await (await app.get(`${path}/qr.png`, session)).arrayBuffer()),
      bytes
    );
    const edit = (amount: string, revision = '0') =>
      app.post(`${path}/amount`, { amount, revision }, session);
    assert.equal(
      (await app.post(`${path}/amount`, { amount: '10.00', revision: '0' }, outsider)).status,
      404
    );
    assert.equal((await edit('1.234')).status, 422);
    assert.equal((await edit('12.50')).status, 303);
    assert.equal((await repo.payment(owner, reference))?.revision, 0);
    const results = await Promise.all([edit('10.00'), edit('11.00')]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [303, 409]);
    assert.match(
      await results.find((result) => result.status === 409)!.text(),
      /payment has changed/
    );
    const corrected = (await repo.payment(owner, reference))!;
    const amount = results[0]!.status === 303 ? '10.00' : '11.00';
    assert.equal(corrected.revision, 1);
    assert.equal(corrected.original_amount_cents, 1250);
    assert.equal(corrected.description, description);
    assert.equal((await app.post(`${path}/receive`, { revision: '0' }, session)).status, 409);
    assert.equal((await repo.payment(owner, reference))?.status, 'pending');
    assert.equal((await app.get(`${path}/qr.png?revision=0`, session)).status, 404);
    const editedImage = await app.get(`${path}/qr.png?revision=1`, session);
    const editedBytes = Buffer.from(await editedImage.arrayBuffer());
    const editedPng = PNG.sync.read(editedBytes);
    const editedPayload = jsQR(
      Uint8ClampedArray.from(editedPng.data),
      editedPng.width,
      editedPng.height
    )?.data;
    assert.ok(editedPayload);
    assert.ok(editedPayload.includes(`53037025405${amount}`));
    assert.match(editedPayload, /0211\+6591234567/);
    assert.equal(paymentReferenceFromPayload(editedPayload), reference);
    const editedDetail = await (await app.get(path, session)).text();
    assert.match(editedDetail, /Use this QR in place of any earlier copy/);
    assert.ok(editedDetail.includes(renderQrSvg(editedPayload, payNowQrLogo)));
    assert.ok((await (await app.get('/', session)).text()).includes(`SGD ${amount}`));
    assert.equal((await app.post('/payments', form, session)).headers.get('location'), path);
    assert.equal((await app.post('/payments', { ...form, amount }, session)).status, 409);

    await app.post('/payments', { amount: form.amount, submission: randomUUID() }, session);
    assert.deepEqual((await repo.recent(owner)).map((payment) => payment.proxy_value).sort(), [
      '+6591234567',
      '201234567A',
    ]);
    assert.equal(
      (await repo.recent(owner)).find((payment) => payment.proxy_type === 'uen')?.description,
      null
    );
  }
);
