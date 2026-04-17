import { nextRandom, normalizeSeed } from "./prng";
import type {
  AggregateMetrics,
  EdgeFlow,
  GeneratorOutputSpec,
  MetricsSnapshot,
  MetricsState,
  NodeTerminal,
  OutputParticleSpec,
  Particle,
  RuntimeState,
  Scenario,
  TransformOutcome
} from "./types";

const VALUE_UNIT_DOLLARS = 10;

function cloneAggregateMetrics(source: AggregateMetrics): AggregateMetrics {
  return {
    processed: source.processed,
    completed: source.completed,
    lost: source.lost,
    revenue: source.revenue,
    cost: source.cost
  };
}

function emptyAggregateMetrics(): AggregateMetrics {
  return {
    processed: 0,
    completed: 0,
    lost: 0,
    revenue: 0,
    cost: 0
  };
}

function createWeeklyMetricsSnapshot(nodes: NodeTerminal[]): MetricsSnapshot {
  const utilizationByNode: MetricsSnapshot["utilizationByNode"] = {};
  for (const node of nodes) {
    if (!node.capacity) {
      continue;
    }
    utilizationByNode[node.id] = {
      consumedCapacity: 0,
      totalCapacity: node.capacity.maxPerWeek,
      utilization: 0
    };
  }

  return {
    ...emptyAggregateMetrics(),
    utilizationByNode
  };
}

function createEmptyMetricsState(nodes: NodeTerminal[]): MetricsState {
  const cumulative = createWeeklyMetricsSnapshot(nodes);
  for (const utilization of Object.values(cumulative.utilizationByNode)) {
    utilization.totalCapacity = 0;
  }

  return {
    weekly: createWeeklyMetricsSnapshot(nodes),
    cumulative
  };
}

function cloneMetricsState(metrics: MetricsState): MetricsState {
  const cloneSnapshot = (snapshot: MetricsSnapshot): MetricsSnapshot => ({
    ...cloneAggregateMetrics(snapshot),
    utilizationByNode: Object.fromEntries(
      Object.entries(snapshot.utilizationByNode).map(([nodeId, utilization]) => [
        nodeId,
        { ...utilization }
      ])
    )
  });

  return {
    weekly: cloneSnapshot(metrics.weekly),
    cumulative: cloneSnapshot(metrics.cumulative)
  };
}

function cloneQueues(source: Map<string, Particle[]>): Map<string, Particle[]> {
  const clone = new Map<string, Particle[]>();
  for (const [nodeId, queue] of source.entries()) {
    clone.set(nodeId, [...queue]);
  }
  return clone;
}

function cloneRoundRobinMap(source: Map<string, number>): Map<string, number> {
  return new Map<string, number>(source.entries());
}

function getNodeOrder(scenario: Scenario): NodeTerminal[] {
  if (scenario.config.processingOrder === "id") {
    return [...scenario.nodes].sort((a, b) => a.id.localeCompare(b.id));
  }
  return [...scenario.nodes];
}

function groupEdgesBySource(edges: EdgeFlow[]): Map<string, EdgeFlow[]> {
  const grouped = new Map<string, EdgeFlow[]>();
  for (const edge of edges) {
    const list = grouped.get(edge.sourceNodeId);
    if (list) {
      list.push(edge);
    } else {
      grouped.set(edge.sourceNodeId, [edge]);
    }
  }
  return grouped;
}

function materializeTags(inputTags: string[] | undefined, spec: OutputParticleSpec): string[] | undefined {
  const inheritTags = spec.inheritTags ?? true;
  let tags = inheritTags ? [...(inputTags ?? [])] : [];

  if (spec.tags) {
    if (inheritTags) {
      const existing = new Set(tags);
      for (const tag of spec.tags) {
        if (!existing.has(tag)) {
          existing.add(tag);
          tags.push(tag);
        }
      }
    } else {
      tags = [...spec.tags];
    }
  }

  if (spec.removeTags && spec.removeTags.length > 0 && tags.length > 0) {
    const remove = new Set(spec.removeTags);
    tags = tags.filter((tag) => !remove.has(tag));
  }

  return tags.length > 0 ? tags : undefined;
}

function createGeneratedParticle(spec: GeneratorOutputSpec, sequence: number): Particle {
  const particle: Particle = {
    id: `particle-${sequence}`,
    type: spec.type,
    capacityCost: spec.capacityCost
  };
  if (spec.valueUnits !== undefined) {
    particle.valueUnits = spec.valueUnits;
  }
  if (spec.tags && spec.tags.length > 0) {
    particle.tags = [...spec.tags];
  }
  return particle;
}

function createTransformedParticles(
  input: Particle,
  specs: OutputParticleSpec[],
  startSequence: number
): { particles: Particle[]; nextSequence: number } {
  const output: Particle[] = [];
  let sequence = startSequence;

  for (const spec of specs) {
    const count = spec.count ?? 1;
    for (let i = 0; i < count; i += 1) {
      const particle: Particle = {
        id: `particle-${sequence}`,
        type: spec.type,
        capacityCost: spec.capacityCost ?? input.capacityCost
      };
      sequence += 1;

      const resolvedValueUnits =
        spec.valueUnits === null ? undefined : (spec.valueUnits ?? input.valueUnits);
      if (resolvedValueUnits !== undefined) {
        particle.valueUnits = resolvedValueUnits;
      }

      const resolvedTags = materializeTags(input.tags, spec);
      if (resolvedTags) {
        particle.tags = resolvedTags;
      }

      output.push(particle);
    }
  }

  return { particles: output, nextSequence: sequence };
}

function sampleTransformOutcome(
  outcomes: TransformOutcome[],
  rngState: number
): { outcome: TransformOutcome; rngState: number } {
  if (outcomes.length === 0) {
    throw new Error("Transform rule must define at least one outcome.");
  }

  const { value, state } = nextRandom({ seed: rngState });
  let running = 0;

  for (const outcome of outcomes) {
    running += outcome.probability;
    if (value <= running) {
      return { outcome, rngState: state.seed };
    }
  }

  const fallback = outcomes[outcomes.length - 1];
  if (!fallback) {
    throw new Error("Transform rule must define at least one outcome.");
  }
  return { outcome: fallback, rngState: state.seed };
}

function addRevenueForCompletion(metrics: MetricsState, particle: Particle): void {
  const valueUnits = particle.valueUnits ?? 0;
  if (valueUnits === 0) {
    return;
  }
  const revenue = valueUnits * VALUE_UNIT_DOLLARS;
  metrics.weekly.revenue += revenue;
  metrics.cumulative.revenue += revenue;
}

function incrementMetric(metrics: MetricsState, field: keyof AggregateMetrics, amount = 1): void {
  metrics.weekly[field] += amount;
  metrics.cumulative[field] += amount;
}

function ensureQueue(map: Map<string, Particle[]>, nodeId: string): Particle[] {
  const existing = map.get(nodeId);
  if (existing) {
    return existing;
  }
  const created: Particle[] = [];
  map.set(nodeId, created);
  return created;
}

function initializeUtilizationEntries(metrics: MetricsState, nodes: NodeTerminal[]): void {
  for (const node of nodes) {
    if (!node.capacity) {
      continue;
    }
    if (!metrics.weekly.utilizationByNode[node.id]) {
      metrics.weekly.utilizationByNode[node.id] = {
        consumedCapacity: 0,
        totalCapacity: node.capacity.maxPerWeek,
        utilization: 0
      };
    }
    if (!metrics.cumulative.utilizationByNode[node.id]) {
      metrics.cumulative.utilizationByNode[node.id] = {
        consumedCapacity: 0,
        totalCapacity: 0,
        utilization: 0
      };
    }
  }
}

function resetWeeklyMetrics(metrics: MetricsState, nodes: NodeTerminal[]): void {
  metrics.weekly.processed = 0;
  metrics.weekly.completed = 0;
  metrics.weekly.lost = 0;
  metrics.weekly.revenue = 0;
  metrics.weekly.cost = 0;

  metrics.weekly.utilizationByNode = {};
  for (const node of nodes) {
    if (!node.capacity) {
      continue;
    }
    metrics.weekly.utilizationByNode[node.id] = {
      consumedCapacity: 0,
      totalCapacity: node.capacity.maxPerWeek,
      utilization: 0
    };
  }
}

function buildOutgoingEdgesByNode(scenario: Scenario): Map<string, EdgeFlow[]> {
  const grouped = groupEdgesBySource(scenario.edges);
  for (const node of scenario.nodes) {
    const existing = grouped.get(node.id);
    if (!existing) {
      grouped.set(node.id, []);
    }
  }
  return grouped;
}

function chooseOutgoingEdge(
  node: NodeTerminal,
  outgoing: EdgeFlow[],
  roundRobinCursorByNode: Map<string, number>,
  rngState: number
): { edge: EdgeFlow; rngState: number } {
  if (outgoing.length === 0) {
    throw new Error(`Node "${node.id}" has no outgoing edges.`);
  }

  if (node.routing.mode === "even") {
    const cursor = roundRobinCursorByNode.get(node.id) ?? 0;
    const edge = outgoing[cursor % outgoing.length];
    if (!edge) {
      throw new Error(`Failed to select round-robin edge for node "${node.id}".`);
    }
    roundRobinCursorByNode.set(node.id, cursor + 1);
    return { edge, rngState };
  }

  const totalWeight = outgoing.reduce((sum, edge) => sum + edge.weight, 0);
  const { value, state } = nextRandom({ seed: rngState });
  const target = value * totalWeight;
  let running = 0;

  for (const edge of outgoing) {
    running += edge.weight;
    if (target <= running) {
      return { edge, rngState: state.seed };
    }
  }

  const fallback = outgoing[outgoing.length - 1];
  if (!fallback) {
    throw new Error(`Failed to select weighted edge for node "${node.id}".`);
  }
  return { edge: fallback, rngState: state.seed };
}

export function createInitialRuntimeState(scenario: Scenario, seed: number | string): RuntimeState {
  const normalizedSeed = normalizeSeed(seed);

  const nodeQueues = new Map<string, Particle[]>();
  const roundRobinCursorByNode = new Map<string, number>();
  for (const node of scenario.nodes) {
    nodeQueues.set(node.id, []);
    roundRobinCursorByNode.set(node.id, 0);
  }

  return {
    currentWeek: 0,
    nodeQueues,
    metrics: createEmptyMetricsState(scenario.nodes),
    runState: "paused",
    randomSeed: normalizedSeed,
    rngState: normalizedSeed,
    nextParticleSequence: 1,
    roundRobinCursorByNode
  };
}

export function enqueueParticleAtNode(
  scenario: Scenario,
  runtime: RuntimeState,
  nodeId: string,
  particle: Particle
): RuntimeState {
  const node = scenario.nodes.find((candidate) => candidate.id === nodeId);
  if (!node) {
    throw new Error(`Cannot enqueue particle at unknown node "${nodeId}".`);
  }

  const nextState: RuntimeState = {
    ...runtime,
    nodeQueues: cloneQueues(runtime.nodeQueues),
    metrics: cloneMetricsState(runtime.metrics)
  };
  initializeUtilizationEntries(nextState.metrics, scenario.nodes);

  const queue = ensureQueue(nextState.nodeQueues, nodeId);
  queue.push(particle);
  const overflow = queue.length - node.queue.maxSize;
  if (overflow > 0) {
    queue.splice(queue.length - overflow, overflow);
    incrementMetric(nextState.metrics, "lost", overflow);
  }

  return nextState;
}

export function advanceSimulationOneWeek(
  scenario: Scenario,
  runtime: RuntimeState
): RuntimeState {
  if (runtime.runState === "paused") {
    return runtime;
  }

  const nodeOrder = getNodeOrder(scenario);
  const nodeById = new Map(nodeOrder.map((node) => [node.id, node]));
  const outgoingByNode = buildOutgoingEdgesByNode(scenario);

  const nodeQueues = cloneQueues(runtime.nodeQueues);
  const roundRobinCursorByNode = cloneRoundRobinMap(runtime.roundRobinCursorByNode);
  const metrics = cloneMetricsState(runtime.metrics);
  initializeUtilizationEntries(metrics, scenario.nodes);
  resetWeeklyMetrics(metrics, scenario.nodes);

  let rngState = runtime.rngState;
  let nextParticleSequence = runtime.nextParticleSequence;

  const loseParticle = (): void => {
    incrementMetric(metrics, "lost", 1);
  };

  const enqueueAtNode = (targetNodeId: string, particle: Particle): void => {
    const targetNode = nodeById.get(targetNodeId);
    if (!targetNode) {
      loseParticle();
      return;
    }

    const queue = ensureQueue(nodeQueues, targetNodeId);
    queue.push(particle);
    const overflow = queue.length - targetNode.queue.maxSize;
    if (overflow > 0) {
      queue.splice(queue.length - overflow, overflow);
      incrementMetric(metrics, "lost", overflow);
    }
  };

  const routeParticle = (sourceNode: NodeTerminal, particle: Particle): void => {
    const outgoing = outgoingByNode.get(sourceNode.id) ?? [];
    if (outgoing.length === 0) {
      loseParticle();
      return;
    }

    const selected = chooseOutgoingEdge(
      sourceNode,
      outgoing,
      roundRobinCursorByNode,
      rngState
    );
    rngState = selected.rngState;
    enqueueAtNode(selected.edge.targetNodeId, particle);
  };

  for (const node of nodeOrder) {
    if (!node.generator) {
      continue;
    }

    for (const output of node.generator.outputs) {
      for (let i = 0; i < output.count; i += 1) {
        const particle = createGeneratedParticle(output, nextParticleSequence);
        nextParticleSequence += 1;
        routeParticle(node, particle);
      }
    }
  }

  for (const node of nodeOrder) {
    const queue = ensureQueue(nodeQueues, node.id);
    const maxCapacity = node.capacity?.maxPerWeek;
    let remainingCapacity = maxCapacity;
    let consumedCapacity = 0;

    while (queue.length > 0) {
      const nextParticle = queue[0];
      if (!nextParticle) {
        break;
      }
      if (remainingCapacity !== undefined && nextParticle.capacityCost > remainingCapacity) {
        break;
      }

      queue.shift();
      incrementMetric(metrics, "processed", 1);

      metrics.weekly.cost += nextParticle.capacityCost * node.costPerCapacityUnit;
      metrics.cumulative.cost += nextParticle.capacityCost * node.costPerCapacityUnit;

      if (remainingCapacity !== undefined) {
        consumedCapacity += nextParticle.capacityCost;
        remainingCapacity -= nextParticle.capacityCost;
      }

      const handlingRule = node.handlingRules[nextParticle.type];
      if (!handlingRule) {
        throw new Error(
          `Missing handling rule for particle type "${nextParticle.type}" at node "${node.id}".`
        );
      }

      if (handlingRule.action === "complete") {
        incrementMetric(metrics, "completed", 1);
        addRevenueForCompletion(metrics, nextParticle);
        continue;
      }

      if (handlingRule.action === "route_unchanged") {
        routeParticle(node, nextParticle);
        continue;
      }

      if (!handlingRule.transform) {
        throw new Error(
          `Handling rule "${handlingRule.action}" at node "${node.id}" requires a transform definition.`
        );
      }

      const sampled = sampleTransformOutcome(handlingRule.transform.outcomes, rngState);
      rngState = sampled.rngState;

      const transformed = createTransformedParticles(
        nextParticle,
        sampled.outcome.outputs,
        nextParticleSequence
      );
      nextParticleSequence = transformed.nextSequence;

      if (handlingRule.action === "transform_and_route") {
        for (const particle of transformed.particles) {
          routeParticle(node, particle);
        }
      } else {
        for (const particle of transformed.particles) {
          incrementMetric(metrics, "completed", 1);
          addRevenueForCompletion(metrics, particle);
        }
      }
    }

    if (node.capacity) {
      const weeklyUtilization = metrics.weekly.utilizationByNode[node.id];
      const cumulativeUtilization = metrics.cumulative.utilizationByNode[node.id];
      if (weeklyUtilization && cumulativeUtilization) {
        weeklyUtilization.consumedCapacity = consumedCapacity;
        weeklyUtilization.utilization =
          weeklyUtilization.totalCapacity === 0
            ? 0
            : consumedCapacity / weeklyUtilization.totalCapacity;

        cumulativeUtilization.consumedCapacity += consumedCapacity;
        cumulativeUtilization.totalCapacity += node.capacity.maxPerWeek;
        cumulativeUtilization.utilization =
          cumulativeUtilization.totalCapacity === 0
            ? 0
            : cumulativeUtilization.consumedCapacity / cumulativeUtilization.totalCapacity;
      }
    }
  }

  return {
    ...runtime,
    currentWeek: runtime.currentWeek + 1,
    nodeQueues,
    metrics,
    rngState,
    nextParticleSequence,
    roundRobinCursorByNode
  };
}
