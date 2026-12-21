/** True when a release build is configured and the container reports a different one. */
export function isStale(expected, reported) {
  return !!expected && expected !== 'dev' && reported !== expected;
}

/**
 * If the running container reports another build than the released one, stops it and starts a
 * fresh one, once. Returns the build the serving container reports. A replacement that still
 * reports the wrong build is kept (and logged) so the release's own build check can fail.
 */
export async function replaceIfStale({
  container,
  expected,
  reported,
  start,
  ready,
  wait,
  log = console.warn,
}) {
  if (!isStale(expected, reported)) return reported;
  await container.destroy();
  // destroy() can return before the container has fully stopped.
  for (let attempt = 0; attempt < 10 && container.running; attempt++) await wait(500);
  start();
  const replacement = await ready();
  if (isStale(expected, replacement)) {
    log(`POS container reports build ${replacement || 'none'}, expected ${expected}`);
  }
  return replacement;
}
