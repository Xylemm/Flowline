import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
  type Node,
  type Edge,
  type OnConnect,
  type NodeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import type { Scenario, NodeTerminal } from "../../../src/core/types";
import type { TickSnapshot, LiveParticle } from "../../types/ui";
import { FlowNode, type FlowNodeData } from "./FlowNode";
import { FlowEdge } from "./FlowEdge";
import { ParticleOverlay } from "./ParticleOverlay";

const nodeTypes = { flowNode: FlowNode };
const edgeTypes = { flowEdge: FlowEdge };

function scenarioToNodes(scenario: Scenario, snapshot: TickSnapshot | null): Node[] {
  return scenario.nodes.map((n) => ({
    id: n.id,
    type: "flowNode",
    position: { x: n.position.x, y: n.position.y },
    data: {
      label: n.name,
      queueSize: snapshot?.nodeQueues[n.id] ?? 0,
      maxQueueSize: n.queue.maxSize,
      utilization: snapshot?.nodeUtilization[n.id] ?? 0,
      throughput: snapshot?.weeklyProcessed[n.id] ?? 0,
      isGenerator: !!n.generator,
      isActive: (snapshot?.weeklyProcessed[n.id] ?? 0) > 0,
      hasErrors: false,
    } satisfies FlowNodeData,
  }));
}

function scenarioToEdges(scenario: Scenario): Edge[] {
  return scenario.edges.map((e) => ({
    id: e.id,
    source: e.sourceNodeId,
    target: e.targetNodeId,
    type: "flowEdge",
    data: { weight: e.weight, styleType: e.styleType ?? "default" },
  }));
}

interface Props {
  scenario: Scenario | null;
  snapshot: TickSnapshot | null;
  liveParticles: LiveParticle[];
  isRunning: boolean;
  onNodeSelect: (node: NodeTerminal | null) => void;
  onScenarioChange?: (scenario: Scenario) => void;
}

export function FlowCanvas({
  scenario,
  snapshot,
  liveParticles,
  isRunning,
  onNodeSelect,
  onScenarioChange,
}: Props) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const edgePathMap = useRef<Map<string, SVGPathElement>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync scenario → nodes/edges
  useEffect(() => {
    if (!scenario) return;
    setNodes(scenarioToNodes(scenario, snapshot));
    setEdges(scenarioToEdges(scenario));
  }, [scenario, snapshot, setNodes, setEdges]);

  // Keep node visual states live during animation without full re-render
  useEffect(() => {
    if (!snapshot || !scenario) return;
    setNodes((prev) =>
      prev.map((n) => {
        const d = n.data as FlowNodeData;
        return {
          ...n,
          data: {
            ...d,
            queueSize: snapshot.nodeQueues[n.id] ?? d.queueSize,
            utilization: snapshot.nodeUtilization[n.id] ?? d.utilization,
            throughput: snapshot.weeklyProcessed[n.id] ?? d.throughput,
            isActive: (snapshot.weeklyProcessed[n.id] ?? 0) > 0,
          },
        };
      })
    );
  }, [snapshot, scenario, setNodes]);

  // Collect SVG path elements for particle overlay
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const paths = container.querySelectorAll<SVGPathElement>(".react-flow__edge-path");
    paths.forEach((path) => {
      const edgeId = path.closest(".react-flow__edge")?.getAttribute("data-id");
      if (edgeId) edgePathMap.current.set(edgeId, path);
    });
  });

  const onConnect: OnConnect = useCallback(
    (params) => {
      if (isRunning) return;
      setEdges((eds) => addEdge({ ...params, type: "flowEdge", data: { weight: 1 } }, eds));
    },
    [isRunning, setEdges]
  );

  const onNodeClick: NodeMouseHandler = useCallback(
    (_evt, node) => {
      const term = scenario?.nodes.find((n) => n.id === node.id) ?? null;
      onNodeSelect(term);
    },
    [scenario, onNodeSelect]
  );

  const onPaneClick = useCallback(() => onNodeSelect(null), [onNodeSelect]);

  return (
    <div ref={containerRef} style={{ width: "100%", height: "100%", position: "relative" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={isRunning ? undefined : onNodesChange}
        onEdgesChange={isRunning ? undefined : onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        style={{ background: "transparent" }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1}
          color="rgba(71,85,105,0.25)"
        />
        <Controls
          style={{
            background: "rgba(15,23,42,0.9)",
            border: "1px solid rgba(71,85,105,0.4)",
            borderRadius: 8,
          }}
        />
        <MiniMap
          style={{
            background: "rgba(2,6,23,0.9)",
            border: "1px solid rgba(71,85,105,0.4)",
          }}
          nodeColor={(n) => {
            const d = n.data as FlowNodeData;
            return d.utilization > 0.8 ? "#f87171" : d.utilization > 0.5 ? "#fb923c" : "#22d3ee";
          }}
          maskColor="rgba(2,6,23,0.6)"
        />
      </ReactFlow>

      <ParticleOverlay
        particles={liveParticles}
        edges={edges}
        edgePathMap={edgePathMap}
        canvasEl={containerRef}
      />
    </div>
  );
}
