import React from "react";
import { motion } from "framer-motion";
import type { MetricsState } from "../../../src/core/types";

interface Props {
  metrics: MetricsState | null;
}

export function MetricsDashboard({ metrics }: Props) {
  if (!metrics) return null;
  const { weekly, cumulative } = metrics;

  return (
    <div style={{
      display: "flex", gap: 6,
      background: "rgba(15,23,42,0.92)",
      border: "1px solid rgba(71,85,105,0.3)",
      borderRadius: 10, padding: "8px 12px",
      backdropFilter: "blur(12px)",
    }}>
      <Metric label="Processed" weekly={weekly.processed} total={cumulative.processed} color="#22d3ee" />
      <Divider />
      <Metric label="Completed" weekly={weekly.completed} total={cumulative.completed} color="#34d399" />
      <Divider />
      <Metric label="Lost" weekly={weekly.lost} total={cumulative.lost} color="#f87171" />
      <Divider />
      <Metric
        label="Revenue"
        weekly={weekly.revenue}
        total={cumulative.revenue}
        color="#a78bfa"
        prefix="$"
      />
      <Divider />
      <Metric
        label="Cost"
        weekly={weekly.cost}
        total={cumulative.cost}
        color="#fb923c"
        prefix="$"
      />
    </div>
  );
}

function Metric({
  label, weekly, total, color, prefix = "",
}: {
  label: string;
  weekly: number;
  total: number;
  color: string;
  prefix?: string;
}) {
  return (
    <div style={{ textAlign: "center", minWidth: 60 }}>
      <div style={{ fontSize: 9, color: "#64748b", marginBottom: 2, letterSpacing: "0.06em" }}>
        {label.toUpperCase()}
      </div>
      <motion.div
        key={total}
        initial={{ scale: 0.9, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        style={{ fontSize: 15, fontWeight: 700, color, fontVariantNumeric: "tabular-nums" }}
      >
        {prefix}{total.toLocaleString()}
      </motion.div>
      <div style={{ fontSize: 9, color: "#475569", fontVariantNumeric: "tabular-nums" }}>
        +{prefix}{weekly} /wk
      </div>
    </div>
  );
}

function Divider() {
  return <div style={{ width: 1, alignSelf: "stretch", background: "rgba(71,85,105,0.3)" }} />;
}
