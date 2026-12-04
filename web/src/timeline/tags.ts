// Release tags on the ruler: which ones get a label when they do not all fit.

export interface Release {
  name: string;
  time: number;
  /** 0 for a major release, 1 minor, 2 patch: lower levels are labeled first. */
  level: number;
}

/** The numbers of a version tag: "v0.16.0" → [0, 16, 0]. */
export function versionOf(name: string): number[] {
  const m = /(\d+(?:\.\d+)*)$/.exec(name);
  return m ? m[1]!.split(".").map(Number) : [];
}

/** Compares versions number by number, a missing number counting as 0. */
function compare(a: number[], b: number[]): number {
  for (let k = 0; k < Math.max(a.length, b.length); k++) {
    const d = (a[k] ?? 0) - (b[k] ?? 0);
    if (d) return d;
  }
  return 0;
}

/**
 * How big each release is, from the first number that changed since the
 * release before it on its own line: the highest earlier version not above
 * it, so a patch to an older line (4.2.1 after 5.0.0) is still a patch. While
 * the major number is 0, a minor release counts as a major one (0.12 → 0.13
 * is a big step).
 */
export function releases(tags: { name: string[]; time: number[] } | undefined): Release[] {
  if (!tags) return [];
  const seen: number[][] = [];
  return tags.name.map((name, i) => {
    const v = versionOf(name);
    let prev: number[] = [];
    for (const s of seen) if (compare(s, v) <= 0 && compare(s, prev) > 0) prev = s;
    seen.push(v);
    let level = v.findIndex((n, k) => n !== (prev[k] ?? 0));
    if (level < 0) level = 2;
    if (v[0] === 0 && (prev[0] ?? 0) === 0) level = Math.max(0, level - 1);
    return { name, time: tags.time[i]!, level: Math.min(2, level) };
  });
}
