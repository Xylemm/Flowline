import React, { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";

export interface FlowEdgeData {
  weight: number;
  styleType?: string;
  label?: string;
  [key: string]: unknown;
}

const STYLE_MAP: Record<string, { stroke: string; opacity: number; dash?: string }> = {
  primary:   { stroke: "#22d3ee", opacity: 0.7 },
  secondary: { stroke: "#a78bfa", opacity: 0.5 },
  fallback:  { stroke: "#94a3b8", opacity: 0.35, dash: "4 4" },
  default:   { stroke: "#475569", opacity: 0.5 },
};

export const FlowEdge = memo(function FlowEdge({
  id, sourceX, sourceY, targetX, targetY,
  sourcePosition, targetPosition, selected, data,
}: EdgeProps) {
  const d = data as FlowEdgeData | undefined;
  const style = STYLE_MAP[d?.styleType ?? "default"] ?? STYLE_MAP["default"]!;

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
    borderRadius: 12,
  });

  const strokeColor = selected ? "#38bdf8" : style.stroke;
  const strokeWidth = selected ? 2.5 : 1.5;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth,
          strokeOpacity: style.opacity,
          strokeDasharray: style.dash,
          filter: selected ? `drop-shadow(0 0 4px ${strokeColor})` : undefined,
          transition: "stroke 0.2s, stroke-width 0.2s",
        }}
        markerEnd={`url(#arrow-${selected ? "active" : "default"})`}
      />
      {d?.weight !== undefined && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%,-50%) translate(${labelX}px,${labelY}px)`,
              background: "rgba(15,23,42,0.85)",
              border: "1px solid rgba(71,85,105,0.6)",
              borderRadius: 4,
              padding: "1px 5px",
              fontSize: 9,
              color: "#94a3b8",
              pointerEvents: "none",
              userSelect: "none",
            }}
          >
            {d.weight}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
