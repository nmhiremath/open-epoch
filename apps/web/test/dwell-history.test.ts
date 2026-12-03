import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ViewLink } from "../lib/deep-link";
import { DWELL_MS, createDwellHistory, type DwellScheduler } from "../lib/dwell-history";

function view(start: number, extra: Partial<ViewLink> = {}): ViewLink {
  return {
    start,
    end: 0,
    scale: "log",
    packs: [],
    item: null,
    compare: null,
    ...extra,
  };
}

function manualClock() {
  let nextId = 1;
  const tasks = new Map<number, { run: () => void; ms: number }>();
  const scheduler: DwellScheduler = {
    schedule(run, ms) {
      const id = nextId;
      nextId += 1;
      tasks.set(id, { run, ms });
      return id;
    },
    cancel(handle) {
      tasks.delete(handle as number);
    },
  };
  return {
    scheduler,
    pending: () => tasks.size,
    lastMs: () => [...tasks.values()].at(-1)?.ms,
    flush() {
      const runs = [...tasks.values()];
      tasks.clear();
      for (const task of runs) task.run();
    },
  };
}

describe("dwell history", () => {
  it("pushes once per gesture and replaces until the view has dwelled", () => {
    assert.equal(DWELL_MS, 1_500);
    const clock = manualClock();
    const history = createDwellHistory({ scheduler: clock.scheduler });
    history.seed(view(100));

    const first = history.observe(view(90), "gesture");
    const second = history.observe(view(80), "gesture");
    const third = history.observe(view(70), "gesture");
    assert.deepEqual(first.map((op) => op.type), ["push"]);
    assert.deepEqual(second.map((op) => op.type), ["replace"]);
    assert.deepEqual(third.map((op) => op.type), ["replace"]);
    assert.equal(clock.pending(), 1);
    assert.equal(clock.lastMs(), 1_500);
    assert.equal(third[0]?.view.start, 70);

    clock.flush();
    assert.equal(clock.pending(), 0);
    const afterDwell = history.observe(view(60), "gesture");
    assert.deepEqual(afterDwell.map((op) => op.type), ["push"]);
  });

  it("pushes an explicit choice immediately and does not push the same view twice", () => {
    const clock = manualClock();
    const history = createDwellHistory({ scheduler: clock.scheduler });
    history.seed(view(100));

    history.observe(view(90), "gesture");
    assert.equal(clock.pending(), 1);
    const chosen = history.observe(view(40, { compare: "holocene-worlds" }), "explicit");
    assert.deepEqual(chosen.map((op) => op.type), ["replace"]);
    assert.equal(clock.pending(), 0);

    const again = history.observe(view(40, { compare: "holocene-worlds" }), "explicit");
    assert.deepEqual(again.map((op) => op.type), ["replace"]);

    const scale = history.observe(view(40, { compare: "holocene-worlds", scale: "linear" }), "explicit");
    assert.deepEqual(scale.map((op) => op.type), ["push"]);
    assert.equal(scale[0]?.view.scale, "linear");
  });

  it("adopts a popstate without writing history", () => {
    const clock = manualClock();
    const history = createDwellHistory({ scheduler: clock.scheduler });
    history.seed(view(100));
    history.observe(view(80), "gesture");
    assert.deepEqual(history.observe(view(100), "pop"), []);
    assert.equal(clock.pending(), 0);
    assert.deepEqual(history.observe(view(100), "gesture"), []);
    assert.deepEqual(history.observe(view(50), "gesture").map((op) => op.type), ["push"]);
  });
});
