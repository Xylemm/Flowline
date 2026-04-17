export type AnimationEventKind =
  | "particle_depart"
  | "particle_arrive"
  | "particle_complete"
  | "particle_lost";

export interface AnimationEvent {
  id: string;
  kind: AnimationEventKind;
  particleId: string;
  particleType: string;
  nodeId: string;
  edgeId?: string;
  targetNodeId?: string;
  scheduledAt: number;  // ms offset from tick start
  durationMs: number;
}

export interface LiveParticle {
  id: string;
  type: string;
  edgeId: string;
  sourceNodeId: string;
  targetNodeId: string;
  startTime: number;    // performance.now() when travel started
  durationMs: number;
}

export interface NodeVisualState {
  nodeId: string;
  queueSize: number;
  maxQueueSize: number;
  utilization: number;  // 0–1
  weeklyThroughput: number;
  isActive: boolean;
}

export interface TickSnapshot {
  week: number;
  nodeQueues: Record<string, number>;
  nodeUtilization: Record<string, number>;
  weeklyProcessed: Record<string, number>;
  departures: DepartureEvent[];
}

export interface DepartureEvent {
  particleId: string;
  particleType: string;
  fromNodeId: string;
  toNodeId: string;
  edgeId: string;
}

export type PanelSection =
  | "overview"
  | "generation"
  | "capacity"
  | "queue"
  | "transformations"
  | "routing"
  | "validation";
