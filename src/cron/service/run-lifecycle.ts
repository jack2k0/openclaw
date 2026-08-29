/** Pure compatibility model for the durable Cron run markers. */
export type CronRunMarkerState = {
  queuedAtMs?: number;
  runningAtMs?: number;
};

export type CronRunLifecycle =
  | { kind: "idle" }
  | { kind: "queued"; reservedAtMs: number }
  | { kind: "running"; startedAtMs: number }
  | { kind: "invalid"; reservedAtMs: number; startedAtMs: number };

type CronRunTransitionRejection =
  | "invalid-state"
  | "marker-mismatch"
  | "not-queued"
  | "reservation-mismatch"
  | "run-active";

export type CronRunTransitionResult =
  | { kind: "applied"; previous: CronRunLifecycle; current: CronRunLifecycle }
  | { kind: "unchanged"; current: CronRunLifecycle }
  | { kind: "rejected"; reason: CronRunTransitionRejection; current: CronRunLifecycle };

export function readCronRunLifecycle(state: CronRunMarkerState): CronRunLifecycle {
  const queuedAtMs = state.queuedAtMs;
  const runningAtMs = state.runningAtMs;
  if (typeof queuedAtMs === "number" && typeof runningAtMs === "number") {
    return { kind: "invalid", reservedAtMs: queuedAtMs, startedAtMs: runningAtMs };
  }
  if (typeof queuedAtMs === "number") {
    return { kind: "queued", reservedAtMs: queuedAtMs };
  }
  if (typeof runningAtMs === "number") {
    return { kind: "running", startedAtMs: runningAtMs };
  }
  return { kind: "idle" };
}

export function reserveCronRunState(
  state: CronRunMarkerState,
  reservedAtMs: number,
): CronRunTransitionResult {
  const current = readCronRunLifecycle(state);
  if (current.kind !== "idle") {
    return {
      kind: "rejected",
      reason: current.kind === "invalid" ? "invalid-state" : "run-active",
      current,
    };
  }
  state.queuedAtMs = reservedAtMs;
  return {
    kind: "applied",
    previous: current,
    current: { kind: "queued", reservedAtMs },
  };
}

export function activateCronRunState(
  state: CronRunMarkerState,
  expectedReservedAtMs: number,
  startedAtMs: number,
): CronRunTransitionResult {
  const current = readCronRunLifecycle(state);
  if (current.kind !== "queued") {
    return {
      kind: "rejected",
      reason:
        current.kind === "invalid"
          ? "invalid-state"
          : current.kind === "running"
            ? "run-active"
            : "not-queued",
      current,
    };
  }
  if (current.reservedAtMs !== expectedReservedAtMs) {
    return { kind: "rejected", reason: "reservation-mismatch", current };
  }
  delete state.queuedAtMs;
  state.runningAtMs = startedAtMs;
  return {
    kind: "applied",
    previous: current,
    current: { kind: "running", startedAtMs },
  };
}

export function releaseQueuedCronRunState(
  state: CronRunMarkerState,
  expectedReservedAtMs: number,
): CronRunTransitionResult {
  const current = readCronRunLifecycle(state);
  if (current.kind === "idle") {
    return { kind: "unchanged", current };
  }
  if (current.kind !== "queued") {
    return {
      kind: "rejected",
      reason: current.kind === "invalid" ? "invalid-state" : "run-active",
      current,
    };
  }
  if (current.reservedAtMs !== expectedReservedAtMs) {
    return { kind: "rejected", reason: "reservation-mismatch", current };
  }
  delete state.queuedAtMs;
  return { kind: "applied", previous: current, current: { kind: "idle" } };
}

/** Clears only the durable marker owned by an exact process-local reservation. */
export function clearOwnedCronRunState(
  state: CronRunMarkerState,
  expectedMarkerAtMs: number,
): CronRunTransitionResult {
  const previous = readCronRunLifecycle(state);
  const queuedMatches = state.queuedAtMs === expectedMarkerAtMs;
  const runningMatches = state.runningAtMs === expectedMarkerAtMs;
  if (!queuedMatches && !runningMatches) {
    return { kind: "rejected", reason: "marker-mismatch", current: previous };
  }
  if (queuedMatches) {
    delete state.queuedAtMs;
  }
  if (runningMatches) {
    delete state.runningAtMs;
  }
  return { kind: "applied", previous, current: readCronRunLifecycle(state) };
}

export function clearQueuedCronRunMarker(
  state: CronRunMarkerState,
  expectedReservedAtMs: number,
): CronRunTransitionResult {
  const previous = readCronRunLifecycle(state);
  if (state.queuedAtMs !== expectedReservedAtMs) {
    return { kind: "rejected", reason: "marker-mismatch", current: previous };
  }
  delete state.queuedAtMs;
  return { kind: "applied", previous, current: readCronRunLifecycle(state) };
}

export function clearRunningCronRunMarker(
  state: CronRunMarkerState,
  expectedStartedAtMs: number,
): CronRunTransitionResult {
  const previous = readCronRunLifecycle(state);
  if (state.runningAtMs !== expectedStartedAtMs) {
    return { kind: "rejected", reason: "marker-mismatch", current: previous };
  }
  delete state.runningAtMs;
  return { kind: "applied", previous, current: readCronRunLifecycle(state) };
}

/** Clears lifecycle markers when the caller owns terminal or recovery policy. */
export function clearCronRunState(state: CronRunMarkerState): CronRunTransitionResult {
  const current = readCronRunLifecycle(state);
  if (current.kind === "idle") {
    return { kind: "unchanged", current };
  }
  delete state.queuedAtMs;
  delete state.runningAtMs;
  return { kind: "applied", previous: current, current: { kind: "idle" } };
}
