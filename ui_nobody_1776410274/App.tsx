import React, { useState, useCallback } from "react";
import type { NodeTerminal, Scenario } from "../src/core/types";
import { FlowCanvas } from "./components/canvas/FlowCanvas";
import { ControlBar } from "./components/controls/ControlBar";
import { MetricsDashboard } from "./components/controls/MetricsDashboard";
import { InspectorPanel } from "./components/inspector/InspectorPanel";
import { useSimulation } from "./hooks/useSimulation";
import { useAnimationLoop } from "./hooks/useAnimationLoop";

// Demo scenario loaded on startup so the canvas is never blank
const DEMO_SCENARIO: Scenario = {
  config: { id: "demo", name: "Demo Flow", processingOrder: "declared" },
  nodes: [
    {
      id: "gen",
      name: "Source",
      position: { x: 60, y: 160 },
      generator: { outputs: [{ type: "order", count: 10, capacityCost: 1, valueUnits: 5 }] },
      queue: { maxSize: 50 },
      capacity: { maxPerWeek: 20 },
      costPerCapacityUnit: 2,
      handlingRules: { order: { action: "route_unchanged" } },
      routing: { mode: "even" },
    },
    {
      id: "proc",
      name: "Process",
      position: { x: 300, y: 80 },
      queue: { maxSize: 30 },
      capacity: { maxPerWeek: 15 },
      costPerCapacityUnit: 5,
      handlingRules: { order: { action: "route_unchanged" } },
      routing: { mode: "even" },
    },
    {
      id: "review",
      name: "Review",
      position: { x: 300, y: 260 },
      queue: { maxSize: 20 },
      capacity: { maxPerWeek: 8 },
      costPerCapacityUnit: 8,
      handlingRules: { order: { action: "route_unchanged" } },
      routing: { mode: "even" },
    },
    {
      id: "done",
      name: "Done",
      position: { x: 540, y: 160 },
      queue: { maxSize: 100 },
      costPerCapacityUnit: 0,
      handlingRules: { order: { action: "complete" } },
      routing: { mode: "even" },
    },
  ],
  edges: [
    { id: "e1", sourceNodeId: "gen",  targetNodeId: "proc",   weight: 1 },
    { id: "e2", sourceNodeId: "gen",  targetNodeId: "review", weight: 1 },
    { id: "e3", sourceNodeId: "proc", targetNodeId: "done",   weight: 1 },
    { id: "e4", sourceNodeId: "review", targetNodeId: "done", weight: 1 },
  ],
};

export function App() {
  const sim = useSimulation();
  const liveParticles = useAnimationLoop(sim.lastSnapshot);
  const [selectedNode, setSelectedNode] = useState<NodeTerminal | null>(null);

  // Load demo on first render
  const [loaded, setLoaded] = useState(false);
  if (!loaded) {
    sim.load(DEMO_SCENARIO, "flowline-demo");
    setLoaded(true);
  }

  const handleNodeSelect = useCallback((n: NodeTerminal | null) => {
    setSelectedNode(n);
  }, []);

  const validationErrors = sim.scenario
    ? (sim as any).store?.scenarioState?.validationErrors ?? []
    : [];

  return (
    <div style={{ width: "100vw", height: "100vh", display: "flex", flexDirection: "column", background: "#030712", overflow: "hidden" }}>
      {/* Top bar */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "8px 16px",
        borderBottom: "1px solid rgba(71,85,105,0.2)",
        background: "rgba(2,6,23,0.95)",
        zIndex: 30,
        gap: 12,
      }}>
        {/* Logo */}
        <div style={{ fontSize: 14, fontWeight: 800, color: "#22d3ee", letterSpacing: "-0.02em", flexShrink: 0 }}>
          FLOWLINE
        </div>

        {/* Controls */}
        <ControlBar
          week={sim.week}
          isRunning={sim.runState === "running"}
          hasScenario={!!sim.scenario}
          onPlay={sim.play}
          onPause={sim.pause}
          onStep={sim.advance}
          onReset={sim.reset}
        />

        {/* Metrics */}
        <MetricsDashboard metrics={sim.metrics} />
      </div>

      {/* Main canvas area */}
      <div style={{ flex: 1, position: "relative" }}>
        <FlowCanvas
          scenario={sim.scenario}
          snapshot={sim.lastSnapshot}
          liveParticles={liveParticles}
          isRunning={sim.runState === "running"}
          onNodeSelect={handleNodeSelect}
        />

        {/* Inspector */}
        <InspectorPanel
          node={selectedNode}
          snapshot={sim.lastSnapshot}
          validationErrors={validationErrors}
          isRunning={sim.runState === "running"}
        />
      </div>
    </div>
  );
}
