// What OverviewView hands its timeline.

import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { fixture } from "../data/fixture";
import { History } from "../data/history";
import type { Marker } from "../timeline/renderer";
import type { TimelineProps } from "../timeline/Timeline";
import { Playback } from "../store/playback";
import { OverviewView } from "./OverviewView";

// The markers are drawn on a canvas; capture them from the Timeline's props.
const seen: { markers?: Marker[] } = {};
vi.mock("../timeline/Timeline", () => ({
  Timeline: (props: TimelineProps) => {
    seen.markers = props.markers;
    return null;
  },
}));

function markersFor(moments: History["data"]["overview"]["moments"]): string[] {
  const data = fixture();
  data.overview.moments = moments;
  const history = new History(data);
  const playback = new Playback(history, { view: "overview" });
  const session = {
    playback,
    history,
    phone: false,
    lines: { load: async () => null, peek: () => null },
  };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<OverviewView session={session} />));
  act(() => root.unmount());
  return (seen.markers ?? []).map((m) => m.text);
}

describe("Overview move markers", () => {
  it("name the top of the repository when files move there", () => {
    // The core records a move into the repository's root with `folder: ""`.
    const texts = markersFor([{ commit: 2, kind: "move", folder: "", from: "src", files: 3, example: "main.rs" }]);
    expect(texts).toHaveLength(1);
    expect(texts[0]).toBe("files move from src/ to the top");
  });
});
