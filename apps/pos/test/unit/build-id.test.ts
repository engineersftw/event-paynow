import { describe, expect, it } from 'vitest';
import { buildId } from '../../deploy/build-id.mjs';

describe('release build id', () => {
  const sha = 'a'.repeat(40);
  it('uses a full commit SHA', () => expect(buildId(sha)).toBe(sha));
  it('falls back to dev for anything else', () => {
    for (const value of [undefined, '', 'abc', 'A'.repeat(40), `${sha}0`, 'main']) {
      expect(buildId(value)).toBe('dev');
    }
  });
});
