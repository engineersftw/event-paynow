import { createHash } from 'node:crypto';
import { Pool } from 'pg';
import { chromium } from 'playwright';
import { expect, test } from 'vitest';
import { posIcon, posLogo, posPreview } from '../src/brand';
import { PosRepository } from '../src/repository';
import { httpApp } from './http';

test('serves the versioned POS brand assets before sign-in', async (t) => {
  const pool = new Pool();
  t.onTestFinished(() => pool.end());
  const { get } = await httpApp(t, new PosRepository(pool));
  const home = await (await get('/')).text();
  expect(home).toContain(`href="${posIcon.path}"`);
  expect(home).toContain(`<a class="brand" href="/"><img src="${posLogo.path}"`);
  expect(home).toContain('alt="PayNow POS"');
  for (const asset of [posLogo, posIcon, posPreview]) {
    const response = await get(asset.path);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe(asset.type);
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(response.headers.has('set-cookie')).toBe(false);
    const content = Buffer.from(await response.arrayBuffer());
    expect(content.equals(asset.content)).toBe(true);
    const version = createHash('sha256').update(content).digest('hex').slice(0, 16);
    expect(asset.path).toContain(`.${version}.`);
  }
});

test('versions the public stylesheet and reuses it across navigations', async (t) => {
  const pool = new Pool();
  t.onTestFinished(() => pool.end());
  const { get, origin } = await httpApp(t, new PosRepository(pool), undefined, true);
  const signIn = await get('/');
  expect(signIn.headers.get('cache-control')).toBe('no-store');
  const path = (await signIn.text()).match(/href="(\/style\.[a-f0-9]{16}\.css)"/)?.[1];
  expect(path).toBeDefined();
  const response = await get(path!);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toMatch(/^text\/css/);
  expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  expect(response.headers.has('set-cookie')).toBe(false);
  const version = createHash('sha256')
    .update(await response.text())
    .digest('hex')
    .slice(0, 16);
  expect(path).toBe(`/style.${version}.css`);
  expect((await get('/style.css')).headers.get('cache-control')).toBe('no-store');

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(origin);
    const stylesheetUrl = new URL(path!, origin).href;
    const stylesheetBytes = () =>
      page.evaluate(
        (url) => (performance.getEntriesByName(url)[0] as PerformanceResourceTiming)?.transferSize,
        stylesheetUrl
      );
    expect(await stylesheetBytes()).toBeGreaterThan(0);
    await page.goto(`${origin}/invite/open`);
    expect(await stylesheetBytes()).toBe(0);
  } finally {
    await browser.close();
  }
});
