import { describe, expect, it } from "vitest";
import { shortenPath } from "../app/format";
import { day, fixture } from "../data/fixture";
import { History } from "../data/history";
import { LineHistory } from "../data/lines";
import { lineClipDetails, lineClips } from "../views/LinesView";
import { clipAt, clipDates, clipTexts, fileClipDetails, spanText } from "./notes";
import { folderSize, rowHeights, shareAt } from "../views/OverviewView";
import { rulerSegments, timeToX, xToTime, yearSegments } from "./scale";
import { releases, versionOf } from "./tags";
import { currentRelease, silhouetteBars } from "./renderer";

describe("scale", () => {
  const s = { start: Date.UTC(2020, 0, 1) / 1000, end: Date.UTC(2022, 6, 1) / 1000, width: 1000 };

  it("maps time to x and back", () => {
    expect(timeToX(s, s.start)).toBe(0);
    expect(timeToX(s, s.end)).toBe(1000);
    expect(xToTime(s, timeToX(s, day(300)))).toBeCloseTo(day(300));
    expect(xToTime(s, -50)).toBe(s.start);
    expect(xToTime(s, 5000)).toBe(s.end);
  });

  it("splits the ruler into years, the last one partial", () => {
    const years = yearSegments(s);
    expect(years.map((y) => y.year)).toEqual([2020, 2021, 2022]);
    expect(years.every((y) => y.tick)).toBe(true);
    expect(years[2]!.width).toBeLessThan(years[0]!.width / 1.9);
    const mid = yearSegments({ ...s, start: Date.UTC(2020, 5, 1) / 1000 });
    expect(mid[0]!.tick).toBe(false);
  });

  it("shows months when a short timeline has room for them", () => {
    const t = (y: number, m: number, d: number) => Date.UTC(y, m, d) / 1000;
    const window = { start: t(2026, 8, 3), end: t(2027, 0, 20), width: 1600 };
    const months = rulerSegments(window);
    expect(months.map((g) => g.label)).toEqual(["Sep 2026", "Oct", "Nov", "Dec", "Jan 2027"]);
    expect(months[0]!.tick).toBe(false);
    expect(months[1]!.tick).toBe(true);
    // On a phone the same window has no room for months: years, as before.
    expect(rulerSegments({ ...window, width: 200 }).map((g) => g.label)).toEqual(["2026", "2027"]);
    // Nor does a long history.
    expect(rulerSegments(s).map((g) => g.label)).toEqual(["2020", "2021", "2022"]);
    // A phone keeps the years, however much room there is.
    expect(rulerSegments(window, true).map((g) => g.label)).toEqual(["2026", "2027"]);
  });

  it("puts the year on the first month with room for it", () => {
    const t = (y: number, m: number, d: number) => Date.UTC(y, m, d) / 1000;
    // Two days of September, then whole months: the year goes on October.
    const months = rulerSegments({ start: t(2026, 8, 29), end: t(2026, 11, 20), width: 1000 });
    expect(months.map((g) => g.label)).toEqual(["Sep", "Oct 2026", "Nov", "Dec"]);
  });

  it("shows years when months are too narrow for a year label", () => {
    // The last two years on a 1200px timeline: 50px a month.
    const t = (y: number, m: number, d: number) => Date.UTC(y, m, d) / 1000;
    const segments = rulerSegments({ start: t(2024, 11, 4), end: t(2026, 11, 4), width: 1200 });
    expect(segments.map((g) => g.label)).toEqual(["2024", "2025", "2026"]);
  });
});

describe("overview rows", () => {
  it("are proportional to size, never under 44px", () => {
    const h = rowHeights([800, 150, 50, 0], 600);
    expect(h.every((x) => x >= 44)).toBe(true);
    expect(h[0]).toBeGreaterThan(h[1]!);
    expect(h[3]).toBe(44);
    expect(h.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(600);
  });

  it("name a folder's size, or the year it went", () => {
    expect(folderSize(17_400, null)).toBe("17k lines");
    expect(folderSize(1, null)).toBe("1 line");
    expect(folderSize(0, Date.UTC(2019, 3, 28) / 1000)).toBe("gone 2019");
  });

  it("can be thinner on a phone", () => {
    const h = rowHeights([800, 150, 50, 0], 200, 14, 4);
    expect(h.every((x) => x >= 14)).toBe(true);
    expect(h.reduce((a, b) => a + b, 0) + 3 * 4).toBeLessThanOrEqual(200);
  });

  it("splits who wrote the code alive in a month, Others last", () => {
    const data = fixture();
    data.authors.rank = [1, 0];
    data.overview.share = { start: [0, 2], author: [1, 0], lines: [25, 75] };
    expect(shareAt(new History(data), 0)).toEqual([
      { author: 0, rank: 1, share: 0.75 },
      { author: null, rank: 0, share: 0.25 },
    ]);
  });
});

describe("clip notes", () => {
  const h = new History(fixture());

  it("notes a move once, on the clip where it happened", () => {
    const [clip] = h.clipsOf(1);
    expect(clipTexts(h, 1, clip!)).toEqual(["moved to src/parser/ · BK", "BK", ""]);
  });

  it("says how long a file was untouched before it was deleted", () => {
    const untouched = h.clipsOf(0)[1]!;
    expect(clipTexts(h, 0, untouched)[0]).toBe("untouched for 2 years, then deleted");
  });

  it("writes spans in years or months", () => {
    expect(spanText(400 * 86_400)).toBe("1 year");
    expect(spanText(100 * 86_400)).toBe("3 months");
  });

  it("shortens paths from the left", () => {
    expect(shortenPath("a/b.rs", 20)).toBe("a/b.rs");
    expect(shortenPath("alacritty_terminal/src/term/mod.rs", 21)).toBe("…/src/term/mod.rs");
  });
});

describe("hover cards", () => {
  const h = new History(fixture());

  it("find the clip under the pointer", () => {
    const clips = h.clipsOf(0);
    expect(clipAt(clips, day(10))).toBe(clips[0]);
    expect(clipAt(clips, day(31))).toBe(clips[1]);
    expect(clipAt(clips, day(800))).toBe(clips[1]);
    expect(clipAt(clips, day(900))).toBeUndefined();
  });

  it("give a clip's months", () => {
    expect(clipDates(h.clipsOf(0)[0]!)).toBe("Jan 2020");
    expect(clipDates(h.clipsOf(1)[0]!)).toBe("Jan 2020 – Mar 2022");
  });

  it("count a file's commits in the clip, and note a move", () => {
    expect(fileClipDetails(h, 1, h.clipsOf(1)[0]!)).toEqual(["2 commits, 1 by Bo", "Moved to src/parser/"]);
    expect(fileClipDetails(h, 0, h.clipsOf(0)[0]!)).toEqual(["1 commit"]);
    expect(fileClipDetails(h, 0, h.clipsOf(0)[1]!)).toEqual(["No commits for 2 years, then deleted"]);
  });

  it("say who wrote or rewrote a line, and why", () => {
    const lines = new LineHistory({
      format: "palimpsest-lines",
      version: 1,
      file: 1,
      commits: [0, 2, 3],
      opsStart: [0, 2, 10, 14],
      ops: [2, 3, 0, 1, 3, 1, 1, 1, 2, 1, 1, 1, 0, 2],
      texts: ["a", "b", "c", "b2", "d"],
    });
    const [written, rewritten] = lineClips(h, lines, 1);
    expect(lineClipDetails(h, lines, 1, written!)).toEqual(["Wrote the line", "“Start”"]);
    expect(lineClipDetails(h, lines, 1, rewritten!)).toEqual(["Rewrote the line", "“Move lexer”"]);
  });
});

describe("overview silhouettes", () => {
  it("draw every clip in a month, not only the one in its middle", () => {
    // Monthly sizes under weekly clips: September holds three of them.
    const months = [0, 30, 61];
    const sizes = [10, 20];
    const clips = [
      { from: 3, to: 14, who: "a" },
      { from: 14, to: 21, who: "b" },
      { from: 21, to: 45, who: "c" },
      { from: 45, to: 58, who: "a" },
    ];
    const bars = silhouetteBars(months, sizes, clips);
    expect(bars.map((b) => [b.from, b.to, b.size, b.clip.who])).toEqual([
      [3, 14, 10, "a"],
      [14, 21, 10, "b"],
      [21, 30, 10, "c"],
      [30, 45, 20, "c"],
      [45, 58, 20, "a"],
    ]);
  });
});

describe("release tags", () => {
  it("rank a patch release of an older line as a patch", () => {
    // Go patches two lines at once: each patch is a patch of its own line.
    const names = ["go1.24.0", "go1.24.1", "go1.25.0", "go1.24.2", "go1.25.1"];
    const r = releases({ name: names, time: names.map((_, i) => i) });
    expect(r.map((x) => x.level)).toEqual([0, 2, 1, 2, 2]);
  });

  it("does not rank an LTS patch as a major release", () => {
    const names = ["4.2.0", "5.0.0", "4.2.1", "5.0.1"];
    const r = releases({ name: names, time: names.map((_, i) => i) });
    expect(r.map((x) => x.level)).toEqual([0, 0, 2, 2]);
  });

  it("rank releases by the first number that changed", () => {
    const names = ["v0.1.0", "v0.1.1", "v0.2.0", "v1.0.0", "v1.1.0", "v1.1.1", "v2.0"];
    const r = releases({ name: names, time: names.map((_, i) => i) });
    expect(r.map((x) => x.level)).toEqual([0, 1, 0, 0, 1, 2, 0]);
    expect(versionOf("ignore-0.4.34")).toEqual([0, 4, 34]);
    expect(releases(undefined)).toEqual([]);
  });

  it("find the release current at the playhead", () => {
    const r = releases({ name: ["1.0", "2.0"], time: [10, 20] });
    expect(currentRelease(r, 5)).toBe(-1);
    expect(currentRelease(r, 10)).toBe(0);
    expect(currentRelease(r, 25)).toBe(1);
  });
});

describe("windows of history", () => {
  it("are named in plain words", async () => {
    const { windowName } = await import("../views/RemoteScreens");
    expect([24, 12, 6, 3, 1].map(windowName)).toEqual([
      "the last 2 years",
      "the last year",
      "the last 6 months",
      "the last 3 months",
      "the last month",
    ]);
  });
});
