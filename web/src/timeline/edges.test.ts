// Span wording and clip notes at the edges.

import { describe, expect, it } from "vitest";
import { day, fixture } from "../data/fixture";
import { History } from "../data/history";
import { clipTexts, fileClipDetails, spanText } from "./notes";

describe("spanText", () => {
  const DAY = 86_400;

  it("says months, not '1 year', for a span of 7 to 11 months", () => {
    expect(spanText(243 * DAY)).toBe("8 months");
    expect(spanText(200 * DAY)).toBe("7 months");
    expect(spanText(335 * DAY)).toBe("11 months");
  });
});

describe("clip notes at the end of history", () => {
  // Ann writes src/core/lexer.rs on day 0; Bo moves it to src/parser/ in the
  // last commit (day 400). The file's one clip runs from day 0 to day 400.
  function movedAtTheEnd(): History {
    const data = fixture();
    data.repo = { ...data.repo, commitCount: 2, end: day(400) };
    data.commits = {
      time: [day(0), day(400)],
      author: [0, 1],
      hash: ["aaaaaaa", "bbbbbbb"],
      subject: ["Start", "Move lexer"],
      why: ["", ""],
    };
    data.paths = ["src/core/lexer.rs", "src/parser/lexer.rs"];
    data.files = {
      born: [0],
      died: [-1],
      commits: [2],
      lines: [20],
      vendored: [false],
      hasLines: [false],
      pathStart: [0, 2],
      pathCommit: [0, 1],
      path: [0, 1],
    };
    data.changes = { start: [0, 1, 2], file: [0, 0], kind: [0, 3], added: [20, 0], deleted: [0, 0] };
    data.clips = { start: [0, 1], from: [day(0)], to: [day(400)], author: [0] };
    return new History(data);
  }

  it("note a move made by the last commit", () => {
    const h = movedAtTheEnd();
    const [clip] = h.clipsOf(0);
    expect(fileClipDetails(h, 0, clip!)).toEqual(["2 commits, 1 by Ann", "Moved to src/parser/"]);
    expect(clipTexts(h, 0, clip!)[0]).toBe("moved to src/parser/ · AL");
  });
});
