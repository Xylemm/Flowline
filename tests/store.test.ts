import { beforeEach, describe, expect, it } from "vitest";
import type { Scenario } from "../src/core/types";
import { flowlineStore } from "../src/state/store";

const scenario: Scenario = {
  nodes: [
    {
      id: "S",
      name: "Source",
      position: { x: 0, y: 0 },
      generator: {
        outputs: [{ type: "lead", count: 2, capacityCost: 1, valueUnits: 3 }]
      },
      queue: { maxSize: 10 },
      costPerCapacityUnit: 0,
      handlingRules: {},
      routing: { mode: "even" }
    },
    {
      id: "T",
      name: "Target",
      position: { x: 1, y: 0 },
      queue: { maxSize: 10 },
      costPerCapacityUnit: 0,
      handlingRules: {
        lead: { action: "complete" }
      },
      routing: { mode: "even" }
    }
  ],
  edges: [{ id: "e1", sourceNodeId: "S", targetNodeId: "T", weight: 1 }],
  config: { id: "test" }
};

describe("store", () => {
  beforeEach(() => {
    flowlineStore.setState({
      scenarioState: { scenario: null, initialScenario: null, validationErrors: [] },
      runtimeState: { runtime: null },
      metricsState: { metrics: null },
      actions: flowlineStore.getState().actions
    });
  });

  it("loads, advances, and resets to initial state", () => {
    const store = flowlineStore.getState();
    const loaded = store.actions.loadScenario(scenario, 99);
    expect(loaded.ok).toBe(true);

    flowlineStore.getState().actions.setRunState("running");
    flowlineStore.getState().actions.advanceOneWeek();

    const afterStep = flowlineStore.getState();
    expect(afterStep.runtimeState.runtime?.currentWeek).toBe(1);
    expect(afterStep.metricsState.metrics?.weekly.completed).toBe(2);

    flowlineStore.getState().actions.reset();
    const afterReset = flowlineStore.getState();
    expect(afterReset.runtimeState.runtime?.currentWeek).toBe(0);
    expect(afterReset.metricsState.metrics?.cumulative.completed).toBe(0);
    expect(afterReset.scenarioState.validationErrors).toEqual([]);
  });
});
