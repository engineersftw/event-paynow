import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

const version = readFileSync('.dafny-version', 'utf8').trim();
const installed = execFileSync('dafny', ['--version'], { encoding: 'utf8' }).trim();
if (installed.split('+', 1)[0] !== version) {
  throw new Error(`Expected Dafny ${version} on PATH, found ${installed}`);
}

const sources = readFileSync('LemmaScript-files.txt', 'utf8').trim().split(/\r?\n/);
if (sources.some((source) => !source.endsWith('.ts'))) {
  throw new Error('Expected one TypeScript source path per line in LemmaScript-files.txt');
}

const artifacts = sources.flatMap((source) => {
  const stem = source.slice(0, -3);
  return ['.dfy', '.dfy.gen', '.dfy.base'].map((suffix) => {
    const path = stem + suffix;
    return [path, suffix === '.dfy.base' && !existsSync(path) ? null : readFileSync(path)];
  });
});

try {
  const result = spawnSync('lsc', ['check', '--backend=dafny'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  // lsc rewrites its generated companion even when the proof fails.
  for (const [path, before] of artifacts) {
    const after = existsSync(path) ? readFileSync(path) : null;
    if (before === after || (before && after?.equals(before))) continue;
    if (!path.endsWith('.dfy.base')) {
      console.error(`Stale proof artifact: ${path}. Regenerate with lsc regen or lsc gen.`);
      process.exitCode = 1;
    }
    if (before) writeFileSync(path, before);
    else unlinkSync(path);
  }
}
