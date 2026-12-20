/** The commit a release deploys: a full 40-character SHA, else "dev". */
export function buildId(sha) {
  return /^[0-9a-f]{40}$/.test(sha ?? '') ? sha : 'dev';
}
