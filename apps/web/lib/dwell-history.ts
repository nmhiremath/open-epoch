import { viewKey, type ViewLink } from "./deep-link";

/** How long a viewport must sit still before it becomes a Back target. */
export const DWELL_MS = 1_500;

export interface HistoryOp {
  type: "push" | "replace";
  view: ViewLink;
}

export interface DwellScheduler {
  schedule(run: () => void, ms: number): unknown;
  cancel(handle: unknown): void;
}

export interface DwellHistory {
  seed(view: ViewLink): void;
  observe(view: ViewLink, reason: "gesture" | "explicit" | "pop"): HistoryOp[];
  dispose(): void;
}

/**
 * One history entry per settled view.
 *
 * A continuous pan or zoom pushes on the first change, then replaceState
 * for the rest of the gesture, so the address bar tracks the pointer and
 * Back is not a trail of frames. The next push is allowed only after the
 * view has dwelled for `dwellMs`, or immediately when the reader picks a
 * preset, comparison, scale, or item. popstate adopts the browser entry
 * and writes nothing.
 */
export function createDwellHistory(options: {
  dwellMs?: number;
  scheduler: DwellScheduler;
}): DwellHistory {
  const dwellMs = options.dwellMs ?? DWELL_MS;
  let committedKey = "";
  let live: ViewLink | null = null;
  let draft = false;
  let timer: unknown = null;
  let seeded = false;

  function clearTimer() {
    if (timer !== null) options.scheduler.cancel(timer);
    timer = null;
  }

  function arm() {
    clearTimer();
    timer = options.scheduler.schedule(() => {
      timer = null;
      if (!draft || !live) return;
      draft = false;
      committedKey = viewKey(live);
    }, dwellMs);
  }

  return {
    seed(view) {
      clearTimer();
      seeded = true;
      live = view;
      draft = false;
      committedKey = viewKey(view);
    },
    observe(view, reason) {
      if (!seeded) {
        this.seed(view);
        return [];
      }
      if (reason === "pop") {
        clearTimer();
        live = view;
        draft = false;
        committedKey = viewKey(view);
        return [];
      }
      if (reason === "explicit") {
        clearTimer();
        const key = viewKey(view);
        live = view;
        if (draft) {
          draft = false;
          committedKey = key;
          return [{ type: "replace", view }];
        }
        if (key === committedKey) return [{ type: "replace", view }];
        committedKey = key;
        return [{ type: "push", view }];
      }

      const key = viewKey(view);
      live = view;
      if (!draft) {
        if (key === committedKey) return [];
        draft = true;
        arm();
        return [{ type: "push", view }];
      }
      arm();
      return [{ type: "replace", view }];
    },
    dispose() {
      clearTimer();
    },
  };
}

export const timeoutScheduler: DwellScheduler = {
  schedule(run, ms) {
    return setTimeout(run, ms);
  },
  cancel(handle) {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};
