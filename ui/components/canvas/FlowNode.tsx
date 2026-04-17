import React, { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { motion, AnimatePresence } from "framer-motion";

export interface FlowNodeData {
  label: string;
  queueSize: number;
  maxQueueSize: number;
  utilization: number;   // 0–1
  throughput: number;
  isGenerator: boolean;
  isActive: boolean;
  hasErrors: boolean;
  [key: string]: unknown;
}

function utilizationColor(u: number): string {
  if (u < 0.5) return `rgba(34,211,238,${0.15 + u * 0.5})`;  // cyan tint
  if (u < 0.8) return `rgba(251,146,60,${0.2 + (u - 0.5) * 0.8})`; // orange
  return `rgba(248,113,113,${0.3 + (u - 0.8) * 1.5})`;  // red
}

function queuePressure(size: number, max: number) {
  if (max === 0) return 0;
  return Math.min(size / max, 1);
}

export const FlowNode = memo(function FlowNode({ data, selected }: NodeProps) {
  const d = data as FlowNodeData;
  const pressure = queuePressure(d.queueSize, d.maxQueueSize);
  const bgColor = utilizationColor(d.utilization);
  const glowColor = d.isActive
    ? "0 0 16px 3px rgba(34,211,238,0.5)"
    : d.hasErrors
    ? "0 0 10px 2px rgba(248,113,113,0.5)"
    : pressure > 0.8
    ? "0 0 10px 2px rgba(251,146,60,0.4)"
    : "none";

  const borderColor = selected
    ? "#22d3ee"
    : d.hasErrors
    ? "#f87171"
    : pressure > 0.8
    ? "#fb923c"
    : "rgba(148,163,184,0.25)";

  return (
    <motion.div
      className="flow-node"
      animate={{ boxShadow: glowColor }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      style={{
        background: `linear-gradient(135deg, #0f172a 0%, ${bgColor} 100%)`,
        border: `1.5px solid ${borderColor}`,
        borderRadius: 10,
        minWidth: 140,
        padding: "10px 14px",
        color: "#f1f5f9",
        position: "relative",
        cursor: "grab",
        userSelect: "none",
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: "#475569", border: "none", width: 8, height: 8 }}
      />

      {/* Generator badge */}
      {d.isGenerator && (
        <div style={{
          position: "absolute", top: -8, right: 8,
          background: "#7c3aed", color: "#ede9fe",
          fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 4,
          letterSpacing: "0.05em"
        }}>
          GEN
        </div>
      )}

      {/* Error badge */}
      {d.hasErrors && (
        <div style={{
          position: "absolute", top: -8, left: 8,
          background: "#dc2626", color: "#fee2e2",
          fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 4,
        }}>
          !
        </div>
      )}

      {/* Node name */}
      <div style={{ fontSize: 11, fontWeight: 700, color: "#e2e8f0", marginBottom: 6, lineHeight: 1.2 }}>
        {d.label}
      </div>

      {/* Queue bar */}
      <QueueBar size={d.queueSize} max={d.maxQueueSize} pressure={pressure} />

      {/* Stats row */}
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        <Stat label="Q" value={d.queueSize} />
        {d.utilization > 0 && (
          <Stat label="U" value={`${Math.round(d.utilization * 100)}%`} />
        )}
        {d.throughput > 0 && (
          <Stat label="↑" value={d.throughput} />
        )}
      </div>

      {/* Activity pulse ring */}
      <AnimatePresence>
        {d.isActive && (
          <motion.div
            initial={{ opacity: 0.6, scale: 1 }}
            animate={{ opacity: 0, scale: 1.6 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            style={{
              position: "absolute", inset: -4, borderRadius: 14,
              border: "1.5px solid #22d3ee", pointerEvents: "none",
            }}
          />
        )}
      </AnimatePresence>

      <Handle
        type="source"
        position={Position.Right}
        style={{ background: "#475569", border: "none", width: 8, height: 8 }}
      />
    </motion.div>
  );
});

function QueueBar({ size, max, pressure }: { size: number; max: number; pressure: number }) {
  if (max === 0) return null;
  const color = pressure > 0.8 ? "#f87171" : pressure > 0.5 ? "#fb923c" : "#22d3ee";
  return (
    <div style={{ background: "rgba(15,23,42,0.6)", borderRadius: 3, height: 4, overflow: "hidden" }}>
      <motion.div
        animate={{ width: `${pressure * 100}%` }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        style={{ height: "100%", background: color, borderRadius: 3 }}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ fontSize: 9, color: "#94a3b8", lineHeight: 1 }}>
      <span style={{ color: "#64748b", marginRight: 2 }}>{label}</span>
      <span style={{ color: "#cbd5e1", fontVariantNumeric: "tabular-nums" }}>{value}</span>
    </div>
  );
}
