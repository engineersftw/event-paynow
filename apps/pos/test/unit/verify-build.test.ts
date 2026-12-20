import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const script = new URL('../../deploy/verify-build.sh', import.meta.url).pathname;
const sha = 'a'.repeat(40);

// The stub answers with the next header line from its list, repeating the last one.
function run(responses: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'verify-build-'));
  const stub = join(dir, 'curl');
  writeFileSync(join(dir, 'count'), '0');
  writeFileSync(
    stub,
    `#!/usr/bin/env bash
n=$(<"${dir}/count"); echo $((n + 1)) > "${dir}/count"
responses=(${responses.map((line) => `'${line}'`).join(' ')})
i=$n; ((i >= \${#responses[@]})) && i=$((\${#responses[@]} - 1))
printf 'HTTP/2 200\\r\\n%b\\r\\n' "\${responses[$i]}"
`
  );
  chmodSync(stub, 0o755);
  return spawnSync('bash', [script, 'https://pos.example.test', '/healthz', sha], {
    encoding: 'utf8',
    env: { ...process.env, VERIFY_CURL: stub, VERIFY_TRIES: '3', VERIFY_INTERVAL: '0' },
  });
}

describe('verify-build.sh', () => {
  it('passes when the live build matches', () => {
    expect(run([`X-POS-Build: ${sha}`]).status).toBe(0);
  });

  it('passes when the new build appears after a delay', () => {
    expect(run(['X-POS-Build: old', `X-POS-Build: ${sha}`]).status).toBe(0);
  });

  it('fails and names both builds when an older build keeps serving', () => {
    const result = run(['X-POS-Build: old']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`is old; deployed ${sha}`);
  });

  it('reports none when the header is missing', () => {
    const result = run(['Content-Type: text/plain']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('is none');
  });
});
