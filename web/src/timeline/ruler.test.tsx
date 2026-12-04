// The ruler as the Timeline renders it.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixture } from "../data/fixture";
import { History } from "../data/history";
import { Playback } from "../store/playback";
import { Timeline } from "./Timeline";

/** A history spanning `start` to `end` (seconds), with one commit at each end. */
function historyBetween(start: number, end: number): History {
  const data = fixture();
  data.repo.start = start;
  data.repo.end = end;
  data.repo.commitCount = 2;
  data.commits = {
    time: [start, end],
    author: [0, 0],
    hash: ["aaaaaaa", "bbbbbbb"],
    subject: ["Start", "End"],
    why: ["", ""],
  };
  data.files = { born: [], died: [], commits: [], lines: [], vendored: [], hasLines: [], pathStart: [0], pathCommit: [], path: [] };
  data.changes = { start: [0, 0, 0], file: [], kind: [], added: [], deleted: [] };
  data.clips = { start: [0], from: [], to: [], author: [] };
  data.tags = undefined;
  return new History(data);
}

/** Renders a Timeline `width` px wide and returns the ruler's labels. */
function rulerLabels(h: History, width: number, shortYears = false): string[] {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  const playback = new Playback(h);
  act(() => {
    root.render(
      <Timeline
        playback={playback}
        heights={[30]}
        gap={4}
        gutter={0}
        label={() => null}
        content={() => ({ style: "plain", clips: [] })}
        shortYears={shortYears}
        name="Test timeline"
      />,
    );
  });
  return [...container.querySelectorAll(".ruler .year")].map((e) => e.textContent ?? "");
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no layout: report sizes at once, and no canvas.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private cb: () => void) {}
      observe() {
        this.cb();
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const utc = (y: number, m: number, d: number) => Date.UTC(y, m, d) / 1000;

describe("ruler labels", () => {
  it("still say the year when a 2-year window shows months", () => {
    // "The last 2 years" (the main window offered for a big repository) on a
    // 1200px timeline: months are 50px wide, enough for months (44px) but not
    // for "Dec 2024" (70px by rulerLabel's rule). Every label falls back to
    // its short form, "Dec", "Jan", ..., and no year is shown anywhere. With
    // years, the same ruler read "2024 2025 2026".
    const h = historyBetween(utc(2024, 11, 4), utc(2026, 11, 4));
    const labels = rulerLabels(h, 1200);
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.join(" ")).toMatch(/\d{2}/);
  });

  it("still say the year when the first month is only a sliver", () => {
    // A young repository whose first commit is on 29 September: the first
    // segment (2 days, about 23px) is too narrow for "Sep 2026" or even "Sep",
    // and later segments only carry a year in January, so the ruler reads
    // "(blank) Oct Nov Dec" with no year at all.
    const h = historyBetween(utc(2026, 8, 29), utc(2026, 11, 20));
    const labels = rulerLabels(h, 1000);
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.join(" ")).toMatch(/\d{2}/);
  });

  it("still say the year on a phone", () => {
    // "The last 3 months" on a phone (340px track, shortYears): months are
    // about 115px wide, so the ruler shows months, and shortYears picks each
    // segment's short form, "Sep", "Oct", ...: no year. The commit that added
    // months says "a phone or a long history keeps the years".
    const h = historyBetween(utc(2026, 8, 4), utc(2026, 11, 4));
    const labels = rulerLabels(h, 340, true);
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.join(" ")).toMatch(/\d{2}/);
  });
});
