export interface Particle {
  id: string;
  type: string;
  capacityCost: number;
  valueUnits?: number;
  tags?: string[];
}

export interface NodePosition {
  x: number;
  y: number;
}

export interface OutputParticleSpec {
  type: string;
  count?: number;
  capacityCost?: number;
  valueUnits?: number | null;
  inheritTags?: boolean;
  tags?: string[];
  removeTags?: string[];
}

export interface TransformOutcome {
  probability: number;
  outputs: OutputParticleSpec[];
}

export interface TransformRule {
  outcomes: TransformOutcome[];
}

export type HandlingAction =
  | "transform"
  | "route_unchanged"
  | "transform_and_route"
  | "complete";

export interface HandlingRule {
  action: HandlingAction;
  transform?: TransformRule;
}

export interface GeneratorOutputSpec {
  type: string;
  count: number;
  capacityCost: number;
  valueUnits?: number;
  tags?: string[];
}

export interface NodeGeneratorConfig {
  outputs: GeneratorOutputSpec[];
}

export interface NodeQueueConfig {
  maxSize: number;
}

export interface NodeCapacityConfig {
  maxPerWeek: number;
}

export interface NodeRoutingConfig {
  mode: "even" | "weighted";
}

export interface NodeTerminal {
  id: string;
  name: string;
  position: NodePosition;
  generator?: NodeGeneratorConfig;
  queue: NodeQueueConfig;
  capacity?: NodeCapacityConfig;
  costPerCapacityUnit: number;
  handlingRules: Record<string, HandlingRule>;
  routing: NodeRoutingConfig;
}

export interface EdgeFlow {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  weight: number;
  styleType?: string;
}

export interface ScenarioMetadata {
  id?: string;
  name?: string;
  description?: string;
  processingOrder?: "declared" | "id";
}

export interface Scenario {
  nodes: NodeTerminal[];
  edges: EdgeFlow[];
  config: ScenarioMetadata;
}

export interface AggregateMetrics {
  processed: number;
  completed: number;
  lost: number;
  revenue: number;
  cost: number;
}

export interface NodeUtilizationMetrics {
  consumedCapacity: number;
  totalCapacity: number;
  utilization: number;
}

export interface MetricsSnapshot extends AggregateMetrics {
  utilizationByNode: Record<string, NodeUtilizationMetrics>;
}

export interface MetricsState {
  weekly: MetricsSnapshot;
  cumulative: MetricsSnapshot;
}

export type RunState = "running" | "paused";

export interface RuntimeState {
  currentWeek: number;
  nodeQueues: Map<string, Particle[]>;
  metrics: MetricsState;
  runState: RunState;
  randomSeed: number;
  rngState: number;
  nextParticleSequence: number;
  roundRobinCursorByNode: Map<string, number>;
}

export interface ValidationError {
  code: string;
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}
