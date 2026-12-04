// Mapping between time and horizontal position, and the years or months on
// the ruler.

export interface Scale {
  start: number;
  end: number;
  /** Pixel width of the timeline. */
  width: number;
}

export function timeToX(s: Scale, t: number): number {
  if (s.end <= s.start) return 0;
  return ((t - s.start) / (s.end - s.start)) * s.width;
}

export function xToTime(s: Scale, x: number): number {
  const f = Math.min(1, Math.max(0, x / Math.max(1, s.width)));
  return s.start + f * (s.end - s.start);
}

export interface YearSegment {
  year: number;
  /** Left edge and width in pixels. */
  x: number;
  width: number;
  /** True when the segment starts on 1 January (it gets a tick). */
  tick: boolean;
}

const yearStart = (y: number) => Date.UTC(y, 0, 1) / 1000;

/** One segment per calendar year (UTC) the timeline covers, clipped to it. */
export function yearSegments(s: Scale): YearSegment[] {
  const first = new Date(s.start * 1000).getUTCFullYear();
  const last = new Date(s.end * 1000).getUTCFullYear();
  const out: YearSegment[] = [];
  for (let y = first; y <= last; y++) {
    const from = Math.max(s.start, yearStart(y));
    const to = Math.min(s.end, yearStart(y + 1));
    if (to <= from) continue;
    const x = timeToX(s, from);
    out.push({ year: y, x, width: timeToX(s, to) - x, tick: from === yearStart(y) });
  }
  return out;
}

export interface RulerSegment {
  key: string;
  /** "2026"; for months "Sep", with the year on the first and on January. */
  label: string;
  /** For a narrow segment: "26", or "Sep". */
  short: string;
  x: number;
  width: number;
  /** True when the segment starts at the start of its year or month. */
  tick: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Whether a ruler label fits a segment `width` pixels wide. */
export function labelFits(text: string, width: number): boolean {
  return width >= text.length * 8 + 6;
}

/** The narrowest a month may be for the ruler to show months: room for "Sep 2026". */
const MONTH_MIN_PX = 72;

/**
 * The ruler's segments: months when the timeline is short enough for each to
 * have room for a label with its year (a young repository, or a window of a
 * big one), else years. `short` (a phone) always keeps years.
 */
export function rulerSegments(s: Scale, short = false): RulerSegment[] {
  const first = new Date(s.start * 1000);
  const last = new Date(s.end * 1000);
  const months = (last.getUTCFullYear() - first.getUTCFullYear()) * 12 + last.getUTCMonth() - first.getUTCMonth() + 1;
  const monthPx = (s.width * 30.44 * 86_400) / Math.max(1, s.end - s.start);
  if (short || monthPx < MONTH_MIN_PX || months > 36) {
    return yearSegments(s).map((y) => ({
      key: String(y.year),
      label: String(y.year),
      short: String(y.year).slice(2),
      x: y.x,
      width: y.width,
      tick: y.tick,
    }));
  }
  const out: RulerSegment[] = [];
  for (let k = 0; k < months; k++) {
    const y = first.getUTCFullYear() + Math.floor((first.getUTCMonth() + k) / 12);
    const m = (first.getUTCMonth() + k) % 12;
    const start = Date.UTC(y, m, 1) / 1000;
    const from = Math.max(s.start, start);
    const to = Math.min(s.end, Date.UTC(y, m + 1, 1) / 1000);
    if (to <= from) continue;
    const x = timeToX(s, from);
    const name = MONTHS[m]!;
    const width = timeToX(s, to) - x;
    // The year on January, and on the first month with room to show it (the
    // first may be a sliver of a month).
    const withYear = `${name} ${y}`;
    const yearShown = out.some((g) => g.label !== g.short);
    out.push({
      key: `${y}-${m}`,
      label: m === 0 || (!yearShown && labelFits(withYear, width)) ? withYear : name,
      short: name,
      x,
      width,
      tick: from === start,
    });
  }
  return out;
}
