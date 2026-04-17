import { useEffect, useRef, useState, useCallback } from "react";
import { flowlineStore } from "../../src/state/store";
import type { Scenario, RuntimeState, MetricsState } from "../../src/core/types";
import type { TickSnapshot, DepartureEvent } from "../types/ui";

// How often to auto-advance when running (ms between sim ticks)
const AUTO_ADVANCE_INTERVAL_MS = 2200;

export function useSimulation() {
  const [week, setWeek] = useState(0);
  const [runState, setRunState] = useState<"running" | "paused">("paused");
  const [metrics, setMetrics] = useState<MetricsState | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [runtime, setRuntime] = useState<RuntimeState | null>(null);
  const [lastSnapshot, setLastSnapshot] = useState<TickSnapshot | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const syncFromStore = useCallback(() => {
    const s = flowlineStore.getState();
    setScenario(s.scenarioState.scenario);
    setRuntime(s.runtimeState.runtime);
    setMetrics(s.metricsState.metrics);
    if (s.runtimeState.runtime) {
      setWeek(s.runtimeState.runtime.currentWeek);
      setRunState(s.runtimeState.runtime.runState);
    }
  }, []);

  useEffect(() => {
    syncFromStore();
    return flowlineStore.subscribe(syncFromStore);
  }, [syncFromStore]);

  const advance = useCallback(() => {
    const before = flowlineStore.getState().runtimeState.runtime;
    flowlineStore.getState().actions.advanceOneWeek();
    const after = flowlineStore.getState().runtimeState.runtime;

    if (!before || !after || !scenario) return;

    // Build snapshot with departure events for animation
    const departures: DepartureEvent[] = [];
    const weeklyProcessed: Record<string, number> = {};
    for (const node of scenario.nodes) {
      const util = after.metrics.weekly.utilizationByNode[node.id];
      weeklyProcessed[node.id] = util?.consumedCapacity ?? 0;
      // Approximate: generate synthetic departures proportional to processed count
      const count = util?.consumedCapacity ?? 0;
      const outEdges = scenario.edges.filter((e) => e.sourceNodeId === node.id);
      if (outEdges.length > 0 && count > 0) {
        const perEdge = Math.ceil(count / outEdges.length);
        for (let i = 0; i < Math.min(perEdge, 30); i++) {
          const edge = outEdges[i % outEdges.length]!;
          departures.push({
            particleId: `p-${node.id}-${after.currentWeek}-${i}`,
            particleType: Object.keys(node.handlingRules)[0] ?? "item",
            fromNodeId: node.id,
            toNodeId: edge.targetNodeId,
            edgeId: edge.id,
          });
        }
      }
    }

    const nodeQueues: Record<string, number> = {};
    const nodeUtilization: Record<string, number> = {};
    for (const node of scenario.nodes) {
      nodeQueues[node.id] = after.nodeQueues.get(node.id)?.length ?? 0;
      nodeUtilization[node.id] =
        after.metrics.weekly.utilizationByNode[node.id]?.utilization ?? 0;
    }

    setLastSnapshot({
      week: after.currentWeek,
      nodeQueues,
      nodeUtilization,
      weeklyProcessed,
      departures,
    });
    syncFromStore();
  }, [scenario, syncFromStore]);

  const play = useCallback(() => {
    flowlineStore.getState().actions.setRunState("running");
    syncFromStore();
  }, [syncFromStore]);

  const pause = useCallback(() => {
    flowlineStore.getState().actions.setRunState("paused");
    syncFromStore();
  }, [syncFromStore]);

  const reset = useCallback(() => {
    flowlineStore.getState().actions.reset();
    setLastSnapshot(null);
    syncFromStore();
  }, [syncFromStore]);

  const load = useCallback(
    (s: Scenario, seed?: number | string) => {
      const result = flowlineStore.getState().actions.loadScenario(s, seed);
      syncFromStore();
      return result;
    },
    [syncFromStore]
  );

  // Auto-advance loop
  useEffect(() => {
    if (runState === "running") {
      intervalRef.current = setInterval(advance, AUTO_ADVANCE_INTERVAL_MS);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [runState, advance]);

  return { week, runState, metrics, scenario, runtime, lastSnapshot, play, pause, advance, reset, load };
}
