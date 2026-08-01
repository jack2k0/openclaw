import { describe, expect, it } from "vitest";
import {
  activateCronRunState,
  clearOwnedCronRunState,
  clearCronRunState,
  readCronRunLifecycle,
  releaseQueuedCronRunState,
  reserveCronRunState,
} from "./run-lifecycle.js";

describe("cron run lifecycle", () => {
  it.each([
    [{}, { kind: "idle" }],
    [{ queuedAtMs: 10 }, { kind: "queued", reservedAtMs: 10 }],
    [{ runningAtMs: 20 }, { kind: "running", startedAtMs: 20 }],
    [
      { queuedAtMs: 10, runningAtMs: 20 },
      { kind: "invalid", reservedAtMs: 10, startedAtMs: 20 },
    ],
  ] as const)("reads %j as %j", (state, expected) => {
    expect(readCronRunLifecycle(state)).toEqual(expected);
  });

  it("reserves an idle run without changing unrelated state", () => {
    const state = { lastError: "previous" };

    expect(reserveCronRunState(state, 10)).toMatchObject({
      kind: "applied",
      previous: { kind: "idle" },
      current: { kind: "queued", reservedAtMs: 10 },
    });
    expect(state).toEqual({ lastError: "previous", queuedAtMs: 10 });
  });

  it.each([{ queuedAtMs: 10 }, { runningAtMs: 20 }, { queuedAtMs: 10, runningAtMs: 20 }])(
    "rejects reservation from an active or invalid projection: %j",
    (state) => {
      const before = structuredClone(state);

      expect(reserveCronRunState(state, 30).kind).toBe("rejected");
      expect(state).toEqual(before);
    },
  );

  it("activates only the exact queued reservation", () => {
    const state = { queuedAtMs: 10, lastError: "previous" };

    expect(activateCronRunState(state, 10, 20)).toMatchObject({
      kind: "applied",
      previous: { kind: "queued", reservedAtMs: 10 },
      current: { kind: "running", startedAtMs: 20 },
    });
    expect(state).toEqual({ runningAtMs: 20, lastError: "previous" });
  });

  it("rejects a stale activation without mutation", () => {
    const state = { queuedAtMs: 10 };

    expect(activateCronRunState(state, 9, 20)).toMatchObject({
      kind: "rejected",
      reason: "reservation-mismatch",
    });
    expect(state).toEqual({ queuedAtMs: 10 });
  });

  it("releases only the exact queued reservation", () => {
    const state = { queuedAtMs: 10, lastError: "previous" };

    expect(releaseQueuedCronRunState(state, 10).kind).toBe("applied");
    expect(state).toEqual({ lastError: "previous" });
    expect(releaseQueuedCronRunState(state, 10).kind).toBe("unchanged");
  });

  it("clears terminal and invalid markers explicitly and idempotently", () => {
    const state = { queuedAtMs: 10, runningAtMs: 20, lastError: "previous" };

    expect(clearCronRunState(state)).toMatchObject({
      kind: "applied",
      previous: { kind: "invalid", reservedAtMs: 10, startedAtMs: 20 },
      current: { kind: "idle" },
    });
    expect(state).toEqual({ lastError: "previous" });
    expect(clearCronRunState(state).kind).toBe("unchanged");
  });

  it("clears only markers owned by the exact process reservation", () => {
    const state = { queuedAtMs: 10, runningAtMs: 20, lastError: "previous" };

    expect(clearOwnedCronRunState(state, 10)).toMatchObject({
      kind: "applied",
      previous: { kind: "invalid" },
      current: { kind: "running", startedAtMs: 20 },
    });
    expect(clearOwnedCronRunState(state, 10)).toMatchObject({
      kind: "rejected",
      reason: "marker-mismatch",
    });
    expect(state).toEqual({ runningAtMs: 20, lastError: "previous" });
  });
});
