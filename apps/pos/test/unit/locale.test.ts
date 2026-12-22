import assert from 'node:assert/strict';
import { test } from 'vitest';
import { languageNames, localeFromPreference, messages } from '../../src/locale';
import { landingPage } from '../../src/view';

function catalogShape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(catalogShape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, catalogShape(entry)])
    );
  }
  if (typeof value === 'string') assert.ok(value.trim());
  return typeof value;
}

test('English is the fallback and each supported language has a complete message catalog', () => {
  assert.equal(localeFromPreference(), 'en-SG');
  assert.equal(localeFromPreference('zh-Hant'), 'en-SG');
  assert.equal(localeFromPreference('__proto__'), 'en-SG');
  assert.deepEqual(Object.keys(messages).sort(), Object.keys(languageNames).sort());
  for (const [locale, catalog] of Object.entries(messages)) {
    assert.equal(localeFromPreference(locale), locale);
    assert.deepEqual(catalogShape(catalog), catalogShape(messages['en-SG']));
    assert.ok(catalog.scanQr('12.34').includes('SGD 12.34'));
    assert.ok(catalog.resetWarning('Test Shop').includes('Test Shop'));
  }
});

test.each([
  ['en-SG', 'en_SG'],
  ['zh-Hans-SG', 'zh_SG'],
  ['ms-SG', 'ms_SG'],
  ['ta-SG', 'ta_SG'],
] as const)('landing in %s has localized metadata and sign-in', (locale, openGraphLocale) => {
  const html = landingPage(locale, 'https://pos.example.test', true);
  const copy = messages[locale];
  assert.ok(html.includes(`<html lang="${locale}"`));
  assert.ok(html.includes(`property="og:locale" content="${openGraphLocale}"`));
  assert.ok(html.includes(`property="og:title" content="${copy.landing.title}`));
  assert.ok(html.includes(`property="og:description" content="${copy.landing.description}`));
  assert.ok(html.includes(`property="og:image:alt" content="${copy.landing.previewAlt}`));
  assert.ok(html.includes(`href="/auth/google">${copy.googleSignIn}</a>`));
});
