import { describe, expect, it } from "vitest";
import { advanceSimulationOneWeek, createInitialRuntimeState } from "../src/core/engine";
import type { Particle, Scenario } from "../src/core/types";

function particle(id: string, type: string, capacityCost: number, valueUnits?: number): Particle {
  const p: Particle = { id, type, capacityCost };
  if (valueUnits !== undefined) {
    p.valueUnits = valueUnits;
  }
  return p;
}

describe("engine", () => {
  it("routes evenly with deterministic round-robin", () => {
    const scenario: Scenario = {
      nodes: [
        {
          id: "A",
          name: "A",
          position: { x: 0, y: 0 },
          queue: { maxSize: 100 },
          costPerCapacityUnit: 0,
          handlingRules: {
            lead: { action: "route_unchanged" }
          },
          routing: { mode: "even" }
        },
        {
          id: "B",
          name: "B",
          position: { x: 1, y: 0 },
          queue: { maxSize: 100 },
          costPerCapacityUnit: 0,
          handlingRules: {
            lead: { action: "complete" }
          },
          routing: { mode: "even" }
        },
        {
          id: "C",
          name: "C",
          position: { x: 2, y: 0 },
          queue: { maxSize: 100 },
          costPerCapacityUnit: 0,
          handlingRules: {
            lead: { action: "complete" }
          },
          routing: { mode: "even" }
        }
      ],
      edges: [
        { id: "e1", sourceNodeId: "A", targetNodeId: "B", weight: 1 },
        { id: "e2", sourceNodeId: "A", targetNodeId: "C", weight: 1 }
      ],
      config: { name: "round-robin" }
    };

    const runtime = createInitialRuntimeState(scenario, 42);
    runtime.runState = "running";
    runtime.nodeQueues.get("A")?.push(
      particle("p1", "lead", 1),
      particle("p2", "lead", 1),
      particle("p3", "lead", 1),
      particle("p4", "lead", 1)
    );

    const next = advanceSimulationOneWeek(scenario, runtime);

    expect(next.metrics.weekly.processed).toBe(8);
    expect(next.metrics.weekly.completed).toBe(4);
    expect(next.metrics.weekly.lost).toBe(0);
    expect(next.nodeQueues.get("A")).toEqual([]);
    expect(next.nodeQueues.get("B")).toEqual([]);
    expect(next.nodeQueues.get("C")).toEqual([]);
    expect(next.roundRobinCursorByNode.get("A")).toBe(4);
  });

  it("stops processing when next particle exceeds remaining capacity", () => {
    const scenario: Scenario = {
      nodes: [
        {
          id: "N1",
          name: "Cap Node",
          position: { x: 0, y: 0 },
          queue: { maxSize: 10 },
          capacity: { maxPerWeek: 5 },
          costPerCapacityUnit: 2,
          handlingRules: {
            job: { action: "complete" }
          },
          routing: { mode: "even" }
        }
      ],
      edges: [],
      config: { name: "capacity" }
    };

    const runtime = createInitialRuntimeState(scenario, 1);
    runtime.runState = "running";
    runtime.nodeQueues.get("N1")?.push(
      particle("a", "job", 3),
      particle("b", "job", 3)
    );

    const next = advanceSimulationOneWeek(scenario, runtime);

    expect(next.metrics.weekly.processed).toBe(1);
    expect(next.metrics.weekly.completed).toBe(1);
    expect(next.metrics.weekly.cost).toBe(6);
    expect(next.nodeQueues.get("N1")?.length).toBe(1);
    const utilization = next.metrics.weekly.utilizationByNode.N1;
    expect(utilization?.utilization).toBeCloseTo(3 / 5);
  });

  it("trims queue overflow immediately and marks lost", () => {
    const scenario: Scenario = {
      nodes: [
        {
          id: "S",
          name: "Source",
          position: { x: 0, y: 0 },
          queue: { maxSize: 10 },
          costPerCapacityUnit: 0,
          handlingRules: {
            lead: { action: "route_unchanged" }
          },
          routing: { mode: "even" }
        },
        {
          id: "T",
          name: "Target",
          position: { x: 1, y: 0 },
          queue: { maxSize: 1 },
          capacity: { maxPerWeek: 0 },
          costPerCapacityUnit: 0,
          handlingRules: {
            lead: { action: "complete" }
          },
          routing: { mode: "even" }
        }
      ],
      edges: [{ id: "e1", sourceNodeId: "S", targetNodeId: "T", weight: 1 }],
      config: { name: "overflow" }
    };

    const runtime = createInitialRuntimeState(scenario, 1);
    runtime.runState = "running";
    runtime.nodeQueues.get("S")?.push(
      particle("l1", "lead", 1),
      particle("l2", "lead", 1)
    );

    const next = advanceSimulationOneWeek(scenario, runtime);
    expect(next.metrics.weekly.lost).toBe(1);
    expect(next.nodeQueues.get("T")?.length).toBe(1);
  });

  it("is deterministic for weighted routing given the same seed", () => {
    const scenario: Scenario = {
      nodes: [
        {
          id: "G",
          name: "Generator",
          position: { x: 0, y: 0 },
          generator: {
            outputs: [{ type: "lead", count: 12, capacityCost: 1, valueUnits: 2 }]
          },
          queue: { maxSize: 10 },
          costPerCapacityUnit: 0,
          handlingRules: {},
          routing: { mode: "weighted" }
        },
        {
          id: "X",
          name: "X",
          position: { x: 1, y: 0 },
          queue: { maxSize: 100 },
          costPerCapacityUnit: 0,
          handlingRules: {
            lead: { action: "complete" }
          },
          routing: { mode: "even" }
        },
        {
          id: "Y",
          name: "Y",
          position: { x: 2, y: 0 },
          queue: { maxSize: 100 },
          costPerCapacityUnit: 0,
          handlingRules: {
            lead: { action: "complete" }
          },
          routing: { mode: "even" }
        }
      ],
      edges: [
        { id: "e1", sourceNodeId: "G", targetNodeId: "X", weight: 1 },
        { id: "e2", sourceNodeId: "G", targetNodeId: "Y", weight: 3 }
      ],
      config: { name: "weighted" }
    };

    const runOnce = () => {
      const runtime = createInitialRuntimeState(scenario, 1234);
      runtime.runState = "running";
      return advanceSimulationOneWeek(scenario, runtime);
    };

    const a = runOnce();
    const b = runOnce();

    expect(a.metrics.weekly).toEqual(b.metrics.weekly);
    expect(a.rngState).toBe(b.rngState);
  });
});
