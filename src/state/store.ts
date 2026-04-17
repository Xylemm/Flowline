import { createStore } from "zustand/vanilla";
import { advanceSimulationOneWeek, createInitialRuntimeState, enqueueParticleAtNode } from "../core/engine";
import { normalizeSeed } from "../core/prng";
import type { Particle, RuntimeState, Scenario, ValidationError } from "../core/types";
import { validateScenario } from "../core/validation";

interface ScenarioStateSlice {
  scenario: Scenario | null;
  initialScenario: Scenario | null;
  validationErrors: ValidationError[];
}

interface RuntimeStateSlice {
  runtime: RuntimeState | null;
}

interface MetricsStateSlice {
  metrics: RuntimeState["metrics"] | null;
}

interface FlowlineActions {
  loadScenario: (scenario: Scenario, seed?: number | string) => { ok: boolean; errors: ValidationError[] };
  setRunState: (runState: RuntimeState["runState"]) => void;
  advanceOneWeek: () => void;
  enqueueParticle: (nodeId: string, particle: Particle) => void;
  reset: () => void;
}

export interface FlowlineStore {
  scenarioState: ScenarioStateSlice;
  runtimeState: RuntimeStateSlice;
  metricsState: MetricsStateSlice;
  actions: FlowlineActions;
}

function cloneScenario(scenario: Scenario): Scenario {
  return structuredClone(scenario);
}

function buildInitialState(): Omit<FlowlineStore, "actions"> {
  return {
    scenarioState: {
      scenario: null,
      initialScenario: null,
      validationErrors: []
    },
    runtimeState: {
      runtime: null
    },
    metricsState: {
      metrics: null
    }
  };
}

export function createFlowlineStore() {
  return createStore<FlowlineStore>((set, get) => ({
    ...buildInitialState(),
    actions: {
      loadScenario: (scenario, seed = 1) => {
        const validation = validateScenario(scenario);
        if (!validation.valid) {
          set((state) => ({
            ...state,
            scenarioState: {
              ...state.scenarioState,
              validationErrors: validation.errors
            }
          }));
          return { ok: false, errors: validation.errors };
        }

        const normalizedSeed = normalizeSeed(seed);
        const scenarioClone = cloneScenario(scenario);
        const runtime = createInitialRuntimeState(scenarioClone, normalizedSeed);
        set({
          ...buildInitialState(),
          scenarioState: {
            scenario: cloneScenario(scenarioClone),
            initialScenario: cloneScenario(scenarioClone),
            validationErrors: []
          },
          runtimeState: {
            runtime
          },
          metricsState: {
            metrics: runtime.metrics
          },
          actions: get().actions
        });
        return { ok: true, errors: [] };
      },
      setRunState: (runState) => {
        set((state) => {
          const runtime = state.runtimeState.runtime;
          if (!runtime) {
            return state;
          }
          const nextRuntime: RuntimeState = {
            ...runtime,
            runState
          };
          return {
            ...state,
            runtimeState: {
              runtime: nextRuntime
            },
            metricsState: {
              metrics: nextRuntime.metrics
            }
          };
        });
      },
      advanceOneWeek: () => {
        set((state) => {
          const scenario = state.scenarioState.scenario;
          const runtime = state.runtimeState.runtime;
          if (!scenario || !runtime) {
            return state;
          }

          const nextRuntime = advanceSimulationOneWeek(scenario, runtime);
          return {
            ...state,
            runtimeState: {
              runtime: nextRuntime
            },
            metricsState: {
              metrics: nextRuntime.metrics
            }
          };
        });
      },
      enqueueParticle: (nodeId, particle) => {
        set((state) => {
          const scenario = state.scenarioState.scenario;
          const runtime = state.runtimeState.runtime;
          if (!scenario || !runtime) {
            return state;
          }

          const nextRuntime = enqueueParticleAtNode(scenario, runtime, nodeId, particle);
          return {
            ...state,
            runtimeState: {
              runtime: nextRuntime
            },
            metricsState: {
              metrics: nextRuntime.metrics
            }
          };
        });
      },
      reset: () => {
        set((state) => {
          const initialScenario = state.scenarioState.initialScenario;
          const runtime = state.runtimeState.runtime;

          if (!initialScenario || !runtime) {
            return {
              ...state,
              scenarioState: {
                ...state.scenarioState,
                scenario: initialScenario ? cloneScenario(initialScenario) : null,
                validationErrors: []
              },
              runtimeState: {
                runtime: null
              },
              metricsState: {
                metrics: null
              }
            };
          }

          const restoredScenario = cloneScenario(initialScenario);
          const restoredRuntime = createInitialRuntimeState(
            restoredScenario,
            runtime.randomSeed
          );

          return {
            ...state,
            scenarioState: {
              scenario: restoredScenario,
              initialScenario: cloneScenario(initialScenario),
              validationErrors: []
            },
            runtimeState: {
              runtime: restoredRuntime
            },
            metricsState: {
              metrics: restoredRuntime.metrics
            }
          };
        });
      }
    }
  }));
}

export const flowlineStore = createFlowlineStore();
