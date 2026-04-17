import type {
  EdgeFlow,
  HandlingAction,
  NodeTerminal,
  Scenario,
  ValidationError,
  ValidationResult
} from "./types";

const EPSILON = 1e-9;

function pushError(errors: ValidationError[], code: string, path: string, message: string): void {
  errors.push({ code, path, message });
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validateFiniteNumber(
  errors: ValidationError[],
  path: string,
  value: number,
  { min = -Infinity, integer = false }: { min?: number; integer?: boolean } = {}
): void {
  if (!Number.isFinite(value)) {
    pushError(errors, "INVALID_NUMBER", path, `Expected finite number at "${path}".`);
    return;
  }
  if (value < min) {
    pushError(
      errors,
      "INVALID_NUMBER",
      path,
      `Expected number at "${path}" to be >= ${min}, received ${value}.`
    );
  }
  if (integer && !Number.isInteger(value)) {
    pushError(
      errors,
      "INVALID_NUMBER",
      path,
      `Expected integer number at "${path}", received ${value}.`
    );
  }
}

function validateTags(
  errors: ValidationError[],
  path: string,
  tags: string[] | undefined
): void {
  if (!tags) {
    return;
  }
  if (!Array.isArray(tags)) {
    pushError(errors, "MALFORMED_CONFIG", path, `Expected "${path}" to be an array of strings.`);
    return;
  }
  for (let i = 0; i < tags.length; i += 1) {
    if (!isNonEmptyString(tags[i])) {
      pushError(
        errors,
        "MALFORMED_CONFIG",
        `${path}[${i}]`,
        `Tag values must be non-empty strings at "${path}[${i}]".`
      );
    }
  }
}

function validateHandlingAction(
  action: string,
  errors: ValidationError[],
  path: string
): action is HandlingAction {
  const validActions: HandlingAction[] = [
    "transform",
    "route_unchanged",
    "transform_and_route",
    "complete"
  ];
  if (!validActions.includes(action as HandlingAction)) {
    pushError(
      errors,
      "MALFORMED_CONFIG",
      path,
      `Invalid handling action "${action}" at "${path}".`
    );
    return false;
  }
  return true;
}

function validateNodeBasics(errors: ValidationError[], node: NodeTerminal, nodePath: string): void {
  if (!isNonEmptyString(node.id)) {
    pushError(errors, "MALFORMED_CONFIG", `${nodePath}.id`, "Node id must be a non-empty string.");
  }
  if (!isNonEmptyString(node.name)) {
    pushError(
      errors,
      "MALFORMED_CONFIG",
      `${nodePath}.name`,
      "Node name must be a non-empty string."
    );
  }

  validateFiniteNumber(errors, `${nodePath}.position.x`, node.position.x);
  validateFiniteNumber(errors, `${nodePath}.position.y`, node.position.y);
  validateFiniteNumber(errors, `${nodePath}.queue.maxSize`, node.queue.maxSize, {
    min: 0,
    integer: true
  });
  validateFiniteNumber(errors, `${nodePath}.costPerCapacityUnit`, node.costPerCapacityUnit, {
    min: 0
  });

  if (node.capacity) {
    validateFiniteNumber(errors, `${nodePath}.capacity.maxPerWeek`, node.capacity.maxPerWeek, {
      min: 0
    });
  }

  if (node.routing.mode !== "even" && node.routing.mode !== "weighted") {
    pushError(
      errors,
      "MALFORMED_CONFIG",
      `${nodePath}.routing.mode`,
      `Routing mode must be "even" or "weighted" at "${nodePath}.routing.mode".`
    );
  }
}

function validateGenerator(errors: ValidationError[], node: NodeTerminal, nodePath: string): void {
  if (!node.generator) {
    return;
  }

  if (!Array.isArray(node.generator.outputs) || node.generator.outputs.length === 0) {
    pushError(
      errors,
      "MALFORMED_CONFIG",
      `${nodePath}.generator.outputs`,
      "Generator outputs must be a non-empty array."
    );
    return;
  }

  for (const [i, output] of node.generator.outputs.entries()) {
    const outputPath = `${nodePath}.generator.outputs[${i}]`;
    if (!isNonEmptyString(output.type)) {
      pushError(
        errors,
        "MALFORMED_CONFIG",
        `${outputPath}.type`,
        "Generator output type must be a non-empty string."
      );
    }
    validateFiniteNumber(errors, `${outputPath}.count`, output.count, {
      min: 1,
      integer: true
    });
    validateFiniteNumber(errors, `${outputPath}.capacityCost`, output.capacityCost, { min: 0 });
    if (output.valueUnits !== undefined) {
      validateFiniteNumber(errors, `${outputPath}.valueUnits`, output.valueUnits, {
        integer: true
      });
    }
    validateTags(errors, `${outputPath}.tags`, output.tags);
  }
}

function validateHandlingRules(errors: ValidationError[], node: NodeTerminal, nodePath: string): void {
  if (!node.handlingRules || typeof node.handlingRules !== "object") {
    pushError(
      errors,
      "MALFORMED_CONFIG",
      `${nodePath}.handlingRules`,
      `Node "${node.id}" must define handling rules.`
    );
    return;
  }

  for (const [type, rule] of Object.entries(node.handlingRules)) {
    const rulePath = `${nodePath}.handlingRules["${type}"]`;
    if (!isNonEmptyString(type)) {
      pushError(
        errors,
        "MALFORMED_CONFIG",
        rulePath,
        `Handling rule keys must be non-empty particle types on node "${node.id}".`
      );
      continue;
    }

    if (!validateHandlingAction(rule.action, errors, `${rulePath}.action`)) {
      continue;
    }

    if (rule.action === "transform" || rule.action === "transform_and_route") {
      if (!rule.transform) {
        pushError(
          errors,
          "MALFORMED_CONFIG",
          `${rulePath}.transform`,
          `Handling action "${rule.action}" requires transform config.`
        );
        continue;
      }

      if (!Array.isArray(rule.transform.outcomes) || rule.transform.outcomes.length === 0) {
        pushError(
          errors,
          "MALFORMED_CONFIG",
          `${rulePath}.transform.outcomes`,
          "Transform outcomes must be a non-empty array."
        );
        continue;
      }

      let totalProbability = 0;
      for (const [i, outcome] of rule.transform.outcomes.entries()) {
        const outcomePath = `${rulePath}.transform.outcomes[${i}]`;
        validateFiniteNumber(errors, `${outcomePath}.probability`, outcome.probability, {
          min: 0
        });
        totalProbability += outcome.probability;

        if (!Array.isArray(outcome.outputs)) {
          pushError(
            errors,
            "MALFORMED_CONFIG",
            `${outcomePath}.outputs`,
            "Transform outcome outputs must be an array."
          );
          continue;
        }

        for (const [j, output] of outcome.outputs.entries()) {
          const outputPath = `${outcomePath}.outputs[${j}]`;
          if (!isNonEmptyString(output.type)) {
            pushError(
              errors,
              "MALFORMED_CONFIG",
              `${outputPath}.type`,
              "Output particle type must be a non-empty string."
            );
          }
          if (output.count !== undefined) {
            validateFiniteNumber(errors, `${outputPath}.count`, output.count, {
              min: 1,
              integer: true
            });
          }
          if (output.capacityCost !== undefined) {
            validateFiniteNumber(errors, `${outputPath}.capacityCost`, output.capacityCost, {
              min: 0
            });
          }
          if (output.valueUnits !== undefined && output.valueUnits !== null) {
            validateFiniteNumber(errors, `${outputPath}.valueUnits`, output.valueUnits, {
              integer: true
            });
          }
          validateTags(errors, `${outputPath}.tags`, output.tags);
          validateTags(errors, `${outputPath}.removeTags`, output.removeTags);
        }
      }

      if (Math.abs(totalProbability - 1) > EPSILON) {
        pushError(
          errors,
          "INVALID_PROBABILITIES",
          `${rulePath}.transform.outcomes`,
          `Probabilities for "${node.id}" and particle type "${type}" must sum to 1.0, received ${totalProbability}.`
        );
      }
    }
  }
}

function validateEdge(
  errors: ValidationError[],
  edge: EdgeFlow,
  edgePath: string,
  nodeIds: Set<string>
): void {
  if (!isNonEmptyString(edge.id)) {
    pushError(errors, "MALFORMED_CONFIG", `${edgePath}.id`, "Edge id must be a non-empty string.");
  }
  if (!nodeIds.has(edge.sourceNodeId)) {
    pushError(
      errors,
      "MALFORMED_CONFIG",
      `${edgePath}.sourceNodeId`,
      `Edge source node "${edge.sourceNodeId}" does not exist.`
    );
  }
  if (!nodeIds.has(edge.targetNodeId)) {
    pushError(
      errors,
      "MALFORMED_CONFIG",
      `${edgePath}.targetNodeId`,
      `Edge target node "${edge.targetNodeId}" does not exist.`
    );
  }
  validateFiniteNumber(errors, `${edgePath}.weight`, edge.weight, { min: 0 });
  if (edge.weight <= 0) {
    pushError(
      errors,
      "INVALID_WEIGHT",
      `${edgePath}.weight`,
      `Edge "${edge.id}" must have weight > 0, received ${edge.weight}.`
    );
  }
}

function inferIncomingTypesByNode(
  scenario: Scenario
): Map<string, Set<string>> {
  const incomingByNode = new Map<string, Set<string>>();
  const outgoingByNode = new Map<string, EdgeFlow[]>();

  for (const node of scenario.nodes) {
    incomingByNode.set(node.id, new Set<string>());
    outgoingByNode.set(node.id, []);
  }

  for (const edge of scenario.edges) {
    const outgoing = outgoingByNode.get(edge.sourceNodeId);
    if (outgoing) {
      outgoing.push(edge);
    }
  }

  const nodeById = new Map(scenario.nodes.map((node) => [node.id, node]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of scenario.nodes) {
      const routedTypes = new Set<string>();

      if (node.generator) {
        for (const output of node.generator.outputs) {
          routedTypes.add(output.type);
        }
      }

      const incomingTypes = incomingByNode.get(node.id) ?? new Set<string>();
      for (const [inputType, rule] of Object.entries(node.handlingRules)) {
        if (!incomingTypes.has(inputType)) {
          continue;
        }
        if (rule.action === "route_unchanged") {
          routedTypes.add(inputType);
          continue;
        }
        if (rule.action === "transform_and_route" && rule.transform) {
          for (const outcome of rule.transform.outcomes) {
            for (const output of outcome.outputs) {
              routedTypes.add(output.type);
            }
          }
        }
      }

      const outgoing = outgoingByNode.get(node.id) ?? [];
      for (const edge of outgoing) {
        const targetNode = nodeById.get(edge.targetNodeId);
        if (!targetNode) {
          continue;
        }
        const targetIncoming = incomingByNode.get(targetNode.id);
        if (!targetIncoming) {
          continue;
        }
        for (const routedType of routedTypes) {
          if (!targetIncoming.has(routedType)) {
            targetIncoming.add(routedType);
            changed = true;
          }
        }
      }
    }
  }

  return incomingByNode;
}

function validateReachableHandlingCoverage(errors: ValidationError[], scenario: Scenario): void {
  const incomingTypesByNode = inferIncomingTypesByNode(scenario);

  for (const node of scenario.nodes) {
    const incomingTypes = incomingTypesByNode.get(node.id);
    if (!incomingTypes || incomingTypes.size === 0) {
      continue;
    }
    for (const type of incomingTypes) {
      if (!node.handlingRules[type]) {
        pushError(
          errors,
          "MISSING_HANDLING_RULE",
          `nodes["${node.id}"].handlingRules["${type}"]`,
          `Node "${node.id}" may receive particle type "${type}" but has no handling rule.`
        );
      }
    }
  }
}

export function validateScenario(scenario: Scenario): ValidationResult {
  const errors: ValidationError[] = [];

  if (!scenario || typeof scenario !== "object") {
    return {
      valid: false,
      errors: [
        {
          code: "MALFORMED_CONFIG",
          path: "scenario",
          message: "Scenario configuration is missing or malformed."
        }
      ]
    };
  }

  if (!Array.isArray(scenario.nodes)) {
    pushError(errors, "MALFORMED_CONFIG", "nodes", "Scenario nodes must be an array.");
    return { valid: false, errors };
  }
  if (!Array.isArray(scenario.edges)) {
    pushError(errors, "MALFORMED_CONFIG", "edges", "Scenario edges must be an array.");
    return { valid: false, errors };
  }

  const nodeIdSet = new Set<string>();
  const edgeIdSet = new Set<string>();

  for (const [i, node] of scenario.nodes.entries()) {
    const nodePath = `nodes[${i}]`;
    validateNodeBasics(errors, node, nodePath);
    validateGenerator(errors, node, nodePath);
    validateHandlingRules(errors, node, nodePath);

    if (nodeIdSet.has(node.id)) {
      pushError(
        errors,
        "MALFORMED_CONFIG",
        `${nodePath}.id`,
        `Duplicate node id "${node.id}" detected.`
      );
    } else {
      nodeIdSet.add(node.id);
    }
  }

  for (const [i, edge] of scenario.edges.entries()) {
    const edgePath = `edges[${i}]`;
    validateEdge(errors, edge, edgePath, nodeIdSet);
    if (edgeIdSet.has(edge.id)) {
      pushError(
        errors,
        "MALFORMED_CONFIG",
        `${edgePath}.id`,
        `Duplicate edge id "${edge.id}" detected.`
      );
    } else {
      edgeIdSet.add(edge.id);
    }
  }

  validateReachableHandlingCoverage(errors, scenario);

  return {
    valid: errors.length === 0,
    errors
  };
}
