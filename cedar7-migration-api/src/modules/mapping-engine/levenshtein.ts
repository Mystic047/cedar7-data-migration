/**
 * Classic Levenshtein distance. Used for name-similarity auto-suggest.
 * O(m*n) but the column names here are short, so this is fine.
 */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

/** Normalized similarity in [0,1]. 1 = identical. */
export function similarity(a: string, b: string): number {
  const A = a.toLowerCase();
  const B = b.toLowerCase();
  if (A === B) return 1;
  const max = Math.max(A.length, B.length);
  if (max === 0) return 1;
  // Boost common CMMS conventions (WO_ID <-> id, CREATED_DATE <-> created_at).
  const aCompact = A.replace(/[_-]/g, '');
  const bCompact = B.replace(/[_-]/g, '');
  const direct = 1 - levenshtein(A, B) / max;
  const compact = 1 - levenshtein(aCompact, bCompact) / Math.max(aCompact.length, bCompact.length, 1);
  return Math.max(direct, compact);
}
