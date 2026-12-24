import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { expect, test } from 'vitest';
import { readConfig } from '../src/config';
import { imageType, maxPhotoBytes } from '../src/photo-storage';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { fakeS3 } from './fake-s3';
import { setFeature } from './features';
import { httpApp } from './http';

const store = { name: 'Tea stall', proxy: '91234567', registered: 'yes', recipient: 'Recipient' };
const png = (size = 2) => {
  const image = new PNG({ width: size, height: size });
  image.data.fill(180);
  return PNG.sync.write(image);
};

test('image type comes from the bytes, not the name', () => {
  assert.equal(imageType(png()), 'image/png');
  assert.equal(imageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0])), 'image/jpeg');
  const webp = Buffer.from('RIFF\0\0\0\0WEBPVP8 ');
  assert.equal(imageType(webp), 'image/webp');
  assert.equal(imageType(Buffer.from('<html><script>alert(1)</script>')), undefined);
  assert.equal(imageType(Buffer.from('GIF89a')), undefined);
});

test('photo settings are all or nothing', () => {
  const base = {
    DATABASE_URL: 'postgres://x',
    GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 'secret',
    POS_ORIGIN: 'https://pos.example',
  };
  assert.equal(readConfig(base).photos, undefined);
  assert.throws(() => readConfig({ ...base, POS_PHOTOS_BUCKET: 'photos' }), /all of/);
  const full = {
    ...base,
    POS_PHOTOS_ENDPOINT: 'https://acct.r2.cloudflarestorage.com',
    POS_PHOTOS_BUCKET: 'photos',
    POS_PHOTOS_ACCESS_KEY_ID: 'key',
    POS_PHOTOS_SECRET_ACCESS_KEY: 'secret',
  };
  assert.equal(readConfig(full).photos?.bucket, 'photos');
  assert.throws(
    () => readConfig({ ...full, POS_PHOTOS_ENDPOINT: 'http://acct.example.com' }),
    /HTTPS origin/
  );
});

test.skipIf(!testDatabaseUrl)('a shop member attaches, replaces and removes a photo', async (t) => {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const s3 = await fakeS3(t);
  const app = await httpApp(t, repo, undefined, true, s3.storage);
  const founder = await app.signIn('founder');
  const stranger = await app.signIn('stranger');
  await app.post('/shops/new', store, founder);
  const shop = (await repo.shops(await repo.account('https://identity.example', 'founder')))[0]!;
  await setFeature(pool, shop.id);
  const sale = await app.post(
    '/payments',
    { shop: shop.id, submission: randomUUID(), amount: '5.00' },
    founder
  );
  const path = sale.headers.get('location')!;
  const fields = { shop: shop.id };

  const before = await (await app.get(path, founder)).text();
  assert.match(before, /<summary>Add photo<\/summary>/);
  assert.doesNotMatch(before, /<img src="\/payments\/[A-Z2-7]{10}\/photo"/);

  // The name and declared type lie; the bytes decide.
  const first = png(2);
  const added = await app.upload(
    `${path}/photo`,
    fields,
    { bytes: first, name: 'evil.html', type: 'text/html' },
    founder
  );
  assert.equal(added.status, 303);
  assert.equal(s3.objects.size, 1);
  assert.equal([...s3.objects.values()][0]!.type, 'image/png');
  assert.deepEqual(s3.unsigned, []);
  const [oldKey] = [...s3.objects.keys()];
  assert.match(oldKey!, new RegExp(`^shops/${shop.id}/[0-9a-f-]{36}$`));

  const shown = await (await app.get(path, founder)).text();
  assert.match(shown, /<img src="\/payments\/[A-Z2-7]{10}\/photo"/);
  assert.match(shown, /<summary>Replace photo<\/summary>/);
  const image = await app.get(`${path}/photo`, founder);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.match(image.headers.get('cache-control') ?? '', /no-store/);
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), first);

  // Outsiders and signed-out visitors never get the image.
  const outsider = await app.get(`${path}/photo`, stranger);
  assert.notEqual(outsider.headers.get('content-type'), 'image/png');
  assert.equal(outsider.status, 404);
  const anonymous = await app.get(`${path}/photo`);
  assert.notEqual(anonymous.headers.get('content-type'), 'image/png');
  const refused = await app.upload(
    `${path}/photo`,
    fields,
    { bytes: png(), name: 'a.png', type: 'image/png' },
    stranger
  );
  assert.notEqual(refused.status, 303);
  assert.equal(s3.objects.size, 1);

  // Rejected files change nothing.
  for (const file of [
    { bytes: Buffer.from('<html>not an image</html>'), name: 'photo.png', type: 'image/png' },
    { bytes: Buffer.alloc(maxPhotoBytes + 1, 0xff), name: 'big.jpg', type: 'image/jpeg' },
  ]) {
    const rejected = await app.upload(`${path}/photo`, fields, file, founder);
    assert.equal(rejected.status, 422);
    assert.match(await rejected.text(), /Choose a JPEG, PNG or WebP photo up to 10 MB\./);
  }
  assert.equal((await app.upload(`${path}/photo`, fields, undefined, founder)).status, 422);
  assert.deepEqual([...s3.objects.keys()], [oldKey]);

  // Replacing deletes the old file.
  assert.equal(
    (
      await app.upload(
        `${path}/photo`,
        fields,
        { bytes: png(3), name: 'new.png', type: 'image/png' },
        founder
      )
    ).status,
    303
  );
  assert.equal(s3.objects.size, 1);
  assert.ok(!s3.objects.has(oldKey!));

  // Remove empties both the row and the storage.
  assert.equal((await app.post(`${path}/photo/remove`, fields, founder)).status, 303);
  assert.equal(s3.objects.size, 0);
  assert.match(await (await app.get(path, founder)).text(), /<summary>Add photo<\/summary>/);
  assert.equal((await app.get(`${path}/photo`, founder)).status, 404);
});

test.skipIf(!testDatabaseUrl)(
  'voided payments keep a viewable photo that cannot change',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const s3 = await fakeS3(t);
    const app = await httpApp(t, repo, undefined, true, s3.storage);
    const founder = await app.signIn('founder');
    await app.post('/shops/new', store, founder);
    const shop = (await repo.shops(await repo.account('https://identity.example', 'founder')))[0]!;
    await setFeature(pool, shop.id);
    const sale = await app.post(
      '/payments',
      { shop: shop.id, submission: randomUUID(), amount: '5.00' },
      founder
    );
    const path = sale.headers.get('location')!;
    const fields = { shop: shop.id };
    const file = { bytes: png(), name: 'a.png', type: 'image/png' };
    await app.upload(`${path}/photo`, fields, file, founder);
    const payment = (await repo.payment(
      { account: await repo.account('https://identity.example', 'founder'), shopId: shop.id },
      path.split('/').at(-1)!
    ))!;
    assert.equal(
      (await app.post(`${path}/void`, { ...fields, revision: String(payment.revision) }, founder))
        .status,
      303
    );
    const before = [...s3.objects.keys()];
    assert.equal((await app.upload(`${path}/photo`, fields, file, founder)).status, 409);
    assert.equal((await app.post(`${path}/photo/remove`, fields, founder)).status, 409);
    assert.deepEqual([...s3.objects.keys()], before);
    assert.equal((await app.get(`${path}/photo`, founder)).status, 200);
    const page = await (await app.get(path, founder)).text();
    assert.match(page, /<img src="\/payments\//);
    assert.doesNotMatch(page, /Replace photo/);
  }
);

test.skipIf(!testDatabaseUrl)(
  'a storage failure keeps the payment page and leaves no row',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const s3 = await fakeS3(t, { failPuts: () => true });
    const app = await httpApp(t, repo, undefined, true, s3.storage);
    const founder = await app.signIn('founder');
    await app.post('/shops/new', store, founder);
    const shop = (await repo.shops(await repo.account('https://identity.example', 'founder')))[0]!;
    await setFeature(pool, shop.id);
    const sale = await app.post(
      '/payments',
      { shop: shop.id, submission: randomUUID(), amount: '5.00' },
      founder
    );
    const path = sale.headers.get('location')!;
    const failed = await app.upload(
      `${path}/photo`,
      { shop: shop.id },
      { bytes: png(), name: 'a.png', type: 'image/png' },
      founder
    );
    assert.equal(failed.status, 503);
    assert.match(await failed.text(), /The photo could not be saved\./);
    assert.equal((await app.get(`${path}/photo`, founder)).status, 404);
  }
);

test.skipIf(!testDatabaseUrl)('resetting sales deletes the stored photos', async (t) => {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const s3 = await fakeS3(t);
  const app = await httpApp(t, repo, undefined, true, s3.storage);
  const founder = await app.signIn('founder');
  await app.post('/shops/new', store, founder);
  const shop = (await repo.shops(await repo.account('https://identity.example', 'founder')))[0]!;
  await setFeature(pool, shop.id);
  for (const amount of ['5.00', '6.00']) {
    const sale = await app.post(
      '/payments',
      { shop: shop.id, submission: randomUUID(), amount },
      founder
    );
    await app.upload(
      `${sale.headers.get('location')}/photo`,
      { shop: shop.id },
      { bytes: png(), name: 'a.png', type: 'image/png' },
      founder
    );
  }
  assert.equal(s3.objects.size, 2);
  assert.equal(
    (await app.post('/store/reset', { shop: shop.id, confirm: store.name }, founder)).status,
    303
  );
  assert.equal(s3.objects.size, 0);
});

test.skipIf(!testDatabaseUrl)(
  'without photo storage there are no photo controls or routes',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const founder = await app.signIn('founder');
    await app.post('/shops/new', store, founder);
    const shop = (await repo.shops(await repo.account('https://identity.example', 'founder')))[0]!;
    const sale = await app.post(
      '/payments',
      { shop: shop.id, submission: randomUUID(), amount: '5.00' },
      founder
    );
    const path = sale.headers.get('location')!;
    expect(await (await app.get(path, founder)).text()).not.toMatch(/photo/i);
    assert.equal((await app.get(`${path}/photo`, founder)).status, 404);
    assert.notEqual(
      (
        await app.upload(
          `${path}/photo`,
          { shop: shop.id },
          { bytes: png(), name: 'a.png', type: 'image/png' },
          founder
        )
      ).status,
      303
    );
  }
);

test.skipIf(!testDatabaseUrl)('adding a photo works at 320 px with Extra large text', async (t) => {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const s3 = await fakeS3(t);
  const app = await httpApp(t, repo, undefined, true, s3.storage);
  const founder = await app.signIn('founder');
  await app.post('/shops/new', store, founder);
  const shop = (await repo.shops(await repo.account('https://identity.example', 'founder')))[0]!;
  await setFeature(pool, shop.id);
  const sale = await app.post(
    '/payments',
    { shop: shop.id, submission: randomUUID(), amount: '5.00' },
    founder
  );
  const [name, value] = founder.split('=') as [string, string];
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    await context.addCookies([
      { name, value, url: app.origin },
      { name: 'pos_text_size', value: 'larger', url: app.origin },
    ]);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(app.origin + sale.headers.get('location'));
    await page.getByText('Add photo').click();
    await page.getByLabel('Choose a photo').setInputFiles({
      name: 'camera.png',
      mimeType: 'image/png',
      buffer: png(8),
    });
    await page.getByRole('button', { name: 'Save photo' }).click();
    const image = page.getByRole('img', { name: 'Photo attached to this payment' });
    await image.waitFor();
    await page.waitForFunction(() => {
      const img = document.querySelector<HTMLImageElement>('.payment-photo img');
      return !!img?.complete && img.naturalWidth === 8;
    });
    const width = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      view: window.innerWidth,
    }));
    assert.ok(width.scroll <= width.view, JSON.stringify(width));
  } finally {
    await browser.close();
  }
});

test.skipIf(!testDatabaseUrl)(
  'the photo comes below the QR and the tags, above the actors',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const s3 = await fakeS3(t);
    const app = await httpApp(t, repo, undefined, true, s3.storage);
    const founder = await app.signIn('founder');
    await app.post('/shops/new', store, founder);
    const account = await repo.account('https://identity.example', 'founder');
    const shop = (await repo.shops(account))[0]!;
    await setFeature(pool, shop.id);
    const fields = { shop: shop.id };
    const order = (html: string) => {
      const at = (needle: string) => {
        const index = html.indexOf(needle);
        assert.ok(index >= 0, needle);
        return index;
      };
      return {
        qr: html.includes('class="payment-qr"') ? at('class="payment-qr"') : -1,
        description: at('class="description"'),
        tag: at('class="payment-tag">Gift'),
        photo: at('<figure class="payment-photo">'),
        actors: at('<dl class="actors">'),
        edit: at('class="payment-edit"'),
      };
    };
    const make = async (amount: string) => {
      const sale = await app.post(
        '/payments',
        { ...fields, submission: randomUUID(), amount, description: 'Gift box', tags: 'Gift' },
        founder
      );
      const path = sale.headers.get('location')!;
      await app.upload(
        `${path}/photo`,
        fields,
        { bytes: png(), name: 'a.png', type: 'image/png' },
        founder
      );
      return path;
    };
    const revision = async (path: string) =>
      String((await repo.payment({ account, shopId: shop.id }, path.split('/').at(-1)!))!.revision);

    const pending = await make('5.00');
    const first = order(await (await app.get(pending, founder)).text());
    assert.ok(first.description < first.qr && first.qr < first.tag);
    assert.ok(first.tag < first.photo && first.photo < first.actors && first.actors < first.edit);

    const received = await make('6.00');
    await app.post(
      `${received}/receive`,
      { ...fields, revision: await revision(received) },
      founder
    );
    const second = order(await (await app.get(received, founder)).text());
    assert.ok(second.description < second.tag && second.tag < second.photo);
    assert.ok(second.photo < second.actors && second.actors < second.edit);

    const voided = await make('7.00');
    await app.post(`${voided}/void`, { ...fields, revision: await revision(voided) }, founder);
    const html = await (await app.get(voided, founder)).text();
    assert.ok(
      html.indexOf('class="payment-tag">Gift') < html.indexOf('<figure class="payment-photo">')
    );
    assert.ok(html.indexOf('<figure class="payment-photo">') < html.indexOf('<dl class="actors">'));
  }
);

async function shopWithPayment(
  subject: string,
  app: Awaited<ReturnType<typeof httpApp>>,
  repo: PosRepository
) {
  const session = await app.signIn(subject);
  await app.post('/shops/new', store, session);
  const shop = (await repo.shops(await repo.account('https://identity.example', subject)))[0]!;
  const sale = await app.post(
    '/payments',
    { shop: shop.id, submission: randomUUID(), amount: '5.00' },
    session
  );
  return { session, shop, path: sale.headers.get('location')!, fields: { shop: shop.id } };
}
const jpeg = {
  bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1]),
  name: 'a.jpg',
  type: 'image/jpeg',
};

test.skipIf(!testDatabaseUrl)('photos are off for a shop with no row or a false row', async (t) => {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const s3 = await fakeS3(t);
  const app = await httpApp(t, repo, undefined, true, s3.storage);
  const one = await shopWithPayment('founder', app, repo);
  for (const label of ['no row', 'false row']) {
    if (label === 'false row') await setFeature(pool, one.shop.id, false);
    const page = await (await app.get(one.path, one.session)).text();
    assert.doesNotMatch(page, /photo/i, label);
    assert.equal((await app.get(`${one.path}/photo`, one.session)).status, 404, label);
    assert.equal(
      (await app.upload(`${one.path}/photo`, one.fields, jpeg, one.session)).status,
      404,
      label
    );
    assert.equal((await app.post(`${one.path}/photo/remove`, one.fields, one.session)).status, 404);
  }
  assert.equal(s3.objects.size, 0);
  // A feature with another name does not switch photos on.
  await setFeature(pool, one.shop.id, true, 'something_else');
  assert.equal((await app.get(`${one.path}/photo`, one.session)).status, 404);
});

test.skipIf(!testDatabaseUrl)(
  'the switch is per shop and takes effect without a restart',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const s3 = await fakeS3(t);
    const app = await httpApp(t, repo, undefined, true, s3.storage);
    const on = await shopWithPayment('founder', app, repo);
    const off = await shopWithPayment('neighbour', app, repo);
    await setFeature(pool, on.shop.id);
    assert.equal((await app.upload(`${on.path}/photo`, on.fields, jpeg, on.session)).status, 303);
    assert.equal(
      (await app.upload(`${off.path}/photo`, off.fields, jpeg, off.session)).status,
      404
    );
    assert.equal(s3.objects.size, 1);

    // Switching off hides the photo without deleting it; switching back on restores it.
    await setFeature(pool, on.shop.id, false);
    assert.equal((await app.get(`${on.path}/photo`, on.session)).status, 404);
    assert.doesNotMatch(await (await app.get(on.path, on.session)).text(), /payment-photo/);
    assert.equal(s3.objects.size, 1);
    assert.equal((await pool.query('SELECT 1 FROM payment_photos')).rowCount, 1);
    await setFeature(pool, on.shop.id, true);
    assert.equal((await app.get(`${on.path}/photo`, on.session)).status, 200);
    assert.match(await (await app.get(on.path, on.session)).text(), /payment-photo/);
  }
);

test.skipIf(!testDatabaseUrl)(
  'resetting sales deletes photos even when the feature is off',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const s3 = await fakeS3(t);
    const app = await httpApp(t, repo, undefined, true, s3.storage);
    const one = await shopWithPayment('founder', app, repo);
    await setFeature(pool, one.shop.id);
    await app.upload(`${one.path}/photo`, one.fields, jpeg, one.session);
    assert.equal(s3.objects.size, 1);
    await setFeature(pool, one.shop.id, false);
    assert.equal(
      (await app.post('/store/reset', { shop: one.shop.id, confirm: store.name }, one.session))
        .status,
      303
    );
    assert.equal(s3.objects.size, 0);
  }
);

test.skipIf(!testDatabaseUrl)(
  'featureEnabled reads the owner shop in single-shop mode',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const owner = await repo.account('https://identity.example', 'solo');
    await repo.saveStore(owner, {
      display_name: 'Solo',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
      recipient_name: 'Recipient',
    });
    const { rows } = await pool.query('SELECT id FROM stores WHERE owner_id = $1', [owner]);
    assert.equal(await repo.featureEnabled(owner, 'photo_upload'), false);
    await setFeature(pool, rows[0].id);
    assert.equal(await repo.featureEnabled(owner, 'photo_upload'), true);
    assert.equal(await repo.featureEnabled(owner, 'other'), false);
  }
);
