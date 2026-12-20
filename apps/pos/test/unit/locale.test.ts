import assert from 'node:assert/strict';
import { test } from 'vitest';
import { languageNames, localeFromPreference, messages } from '../../src/locale';

test('English is the fallback and each supported language has a complete message catalog', () => {
  assert.equal(localeFromPreference(), 'en-SG');
  assert.equal(localeFromPreference('zh-Hant'), 'en-SG');
  assert.equal(localeFromPreference('__proto__'), 'en-SG');
  assert.equal(localeFromPreference('zh-Hans-SG'), 'zh-Hans-SG');
  assert.deepEqual(Object.keys(messages).sort(), Object.keys(languageNames).sort());
  assert.deepEqual(
    Object.keys(messages['zh-Hans-SG']).sort(),
    Object.keys(messages['en-SG']).sort()
  );
});
