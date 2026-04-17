import type { AnimationEvent, DepartureEvent, LiveParticle } from "../types/ui";

export const TICK_ANIM_MS = 2000; // visual duration per sim week

let eventCounter = 0;

/**
 * Converts a set of departure events from one sim tick into a spread
 * sequence of AnimationEvents distributed across TICK_ANIM_MS.
 *
 * Departures are staggered so particles trickle instead of bursting.
 */
export function buildAnimationEvents(
  departures: DepartureEvent[],
  travelMs = 700
): AnimationEvent[] {
  if (departures.length === 0) return [];

  const spread = Math.max(TICK_ANIM_MS - travelMs, 100);
  const step = departures.length > 1 ? spread / (departures.length - 1) : 0;

  return departures.map((dep, i): AnimationEvent => ({
    id: `anim-${++eventCounter}`,
    kind: "particle_depart",
    particleId: dep.particleId,
    particleType: dep.particleType,
    nodeId: dep.fromNodeId,
    edgeId: dep.edgeId,
    targetNodeId: dep.toNodeId,
    scheduledAt: i * step,
    durationMs: travelMs,
  }));
}

/**
 * Given a sorted list of AnimationEvents and the elapsed ms since tick start,
 * returns the subset that should now be active (started but not yet finished).
 */
export function getActiveParticles(
  events: AnimationEvent[],
  elapsedMs: number,
  tickStartTime: number
): LiveParticle[] {
  const live: LiveParticle[] = [];
  for (const ev of events) {
    if (ev.kind !== "particle_depart") continue;
    if (ev.scheduledAt > elapsedMs) continue;
    const travelElapsed = elapsedMs - ev.scheduledAt;
    if (travelElapsed >= ev.durationMs) continue;
    live.push({
      id: ev.id,
      type: ev.particleType,
      edgeId: ev.edgeId!,
      sourceNodeId: ev.nodeId,
      targetNodeId: ev.targetNodeId!,
      startTime: tickStartTime + ev.scheduledAt,
      durationMs: ev.durationMs,
    });
  }
  return live;
}
