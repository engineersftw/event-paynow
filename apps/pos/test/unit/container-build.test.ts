import { describe, expect, it, vi } from 'vitest';
import { isStale, replaceIfStale } from '../../deploy/container-build.mjs';

const expected = 'a'.repeat(40);

function fake(pollsUntilStopped = 0) {
  let polls = 0;
  const container = {
    running: true,
    destroy: vi.fn(async () => {
      polls = pollsUntilStopped;
      if (pollsUntilStopped === 0) container.running = false;
    }),
  };
  const wait = vi.fn(async () => {
    if (--polls <= 0) container.running = false;
  });
  const start = vi.fn(() => {
    container.running = true;
  });
  return { container, wait, start };
}

const run = (
  reported: string,
  next: string,
  options: { expected?: string | undefined; polls?: number } = {}
) => {
  const parts = fake(options.polls);
  const ready = vi.fn(async () => next);
  const log = vi.fn();
  const result = replaceIfStale({
    ...parts,
    expected: 'expected' in options ? options.expected : expected,
    reported,
    ready,
    log,
  });
  return { result, ready, log, ...parts };
};

describe('stale container replacement', () => {
  it('knows when a build is stale', () => {
    expect(isStale(expected, expected)).toBe(false);
    expect(isStale(expected, 'old')).toBe(true);
    expect(isStale(expected, '')).toBe(true);
    for (const none of [undefined, '', 'dev']) expect(isStale(none, 'old')).toBe(false);
  });

  it('leaves a container that reports the released build alone', async () => {
    const { result, container, start } = run(expected, 'unused');
    expect(await result).toBe(expected);
    expect(container.destroy).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });

  it('replaces a container that reports an older build', async () => {
    const { result, container, start, ready } = run('old', expected);
    expect(await result).toBe(expected);
    expect(container.destroy).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();
    expect(ready).toHaveBeenCalledOnce();
  });

  it('replaces a container that reports no build', async () => {
    const { result, container } = run('', expected);
    expect(await result).toBe(expected);
    expect(container.destroy).toHaveBeenCalledOnce();
  });

  it('never restarts without a release build', async () => {
    for (const none of [undefined, 'dev']) {
      const { result, container } = run('old', 'unused', { expected: none });
      expect(await result).toBe('old');
      expect(container.destroy).not.toHaveBeenCalled();
    }
  });

  it('waits for a slow destroy before starting', async () => {
    const { result, wait, start, container } = run('old', expected, { polls: 3 });
    expect(await result).toBe(expected);
    expect(wait).toHaveBeenCalledTimes(3);
    expect(start).toHaveBeenCalledOnce();
    expect(container.running).toBe(true);
  });

  it('serves a replacement that still reports the wrong build, once, and logs it', async () => {
    const { result, container, start, log } = run('old', 'still-old');
    expect(await result).toBe('still-old');
    expect(container.destroy).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith(`POS container reports build still-old, expected ${expected}`);
  });
});
