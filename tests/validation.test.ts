import { describe, expect, it } from "vitest";
import type { Scenario } from "../src/core/types";
import { validateScenario } from "../src/core/validation";

describe("validation", () => {
  it("fails when a reachable particle type has no handling rule", () => {
    const scenario: Scenario = {
      nodes: [
        {
          id: "A",
          name: "Generator",
          position: { x: 0, y: 0 },
          generator: {
            outputs: [{ type: "lead", count: 1, capacityCost: 1 }]
          },
          queue: { maxSize: 10 },
          costPerCapacityUnit: 0,
          handlingRules: {},
          routing: { mode: "even" }
        },
        {
          id: "B",
          name: "Sink",
          position: { x: 1, y: 0 },
          queue: { maxSize: 10 },
          costPerCapacityUnit: 0,
          handlingRules: {},
          routing: { mode: "even" }
        }
      ],
      edges: [{ id: "e1", sourceNodeId: "A", targetNodeId: "B", weight: 1 }],
      config: {}
    };

    const result = validateScenario(scenario);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.code === "MISSING_HANDLING_RULE")).toBe(true);
  });

  it("fails when transform probabilities do not sum to 1.0", () => {
    const scenario: Scenario = {
      nodes: [
        {
          id: "A",
          name: "Transform",
          position: { x: 0, y: 0 },
          queue: { maxSize: 10 },
          costPerCapacityUnit: 0,
          handlingRules: {
            lead: {
              action: "transform",
              transform: {
                outcomes: [
                  { probability: 0.4, outputs: [{ type: "job" }] },
                  { probability: 0.5, outputs: [{ type: "job" }] }
                ]
              }
            }
          },
          routing: { mode: "even" }
        }
      ],
      edges: [],
      config: {}
    };

    const result = validateScenario(scenario);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.code === "INVALID_PROBABILITIES")).toBe(true);
  });

  it("fails when edge weights are invalid", () => {
    const scenario: Scenario = {
      nodes: [
        {
          id: "A",
          name: "A",
          position: { x: 0, y: 0 },
          queue: { maxSize: 10 },
          costPerCapacityUnit: 0,
          handlingRules: {},
          routing: { mode: "weighted" }
        },
        {
          id: "B",
          name: "B",
          position: { x: 1, y: 0 },
          queue: { maxSize: 10 },
          costPerCapacityUnit: 0,
          handlingRules: {},
          routing: { mode: "even" }
        }
      ],
      edges: [{ id: "e1", sourceNodeId: "A", targetNodeId: "B", weight: 0 }],
      config: {}
    };

    const result = validateScenario(scenario);
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.code === "INVALID_WEIGHT")).toBe(true);
  });
});
