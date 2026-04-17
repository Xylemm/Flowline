import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { NodeTerminal, ValidationError } from "../../../src/core/types";
import type { TickSnapshot, PanelSection } from "../../types/ui";

interface Props {
  node: NodeTerminal | null;
  snapshot: TickSnapshot | null;
  validationErrors: ValidationError[];
  isRunning: boolean;
}

const SECTIONS: { id: PanelSection; label: string }[] = [
  { id: "overview",        label: "Overview" },
  { id: "generation",      label: "Generation" },
  { id: "capacity",        label: "Capacity" },
  { id: "queue",           label: "Queue" },
  { id: "transformations", label: "Transforms" },
  { id: "routing",         label: "Routing" },
  { id: "validation",      label: "Validation" },
];

export function InspectorPanel({ node, snapshot, validationErrors, isRunning }: Props) {
  const [activeSection, setActiveSection] = useState<PanelSection>("overview");

  const nodeErrors = validationErrors.filter((e) =>
    node ? e.path.includes(node.id) : false
  );

  return (
    <AnimatePresence>
      {node && (
        <motion.div
          initial={{ x: 320, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 320, opacity: 0 }}
          transition={{ type: "spring", damping: 28, stiffness: 280 }}
          style={{
            position: "absolute", right: 0, top: 0, bottom: 0,
            width: 300,
            background: "rgba(2,6,23,0.97)",
            borderLeft: "1px solid rgba(71,85,105,0.3)",
            display: "flex", flexDirection: "column",
            zIndex: 20,
            backdropFilter: "blur(16px)",
          }}
        >
          {/* Header */}
          <div style={{
            padding: "14px 16px 10px",
            borderBottom: "1px solid rgba(71,85,105,0.25)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#e2e8f0" }}>{node.name}</div>
                <div style={{ fontSize: 10, color: "#475569", marginTop: 2 }}>{node.id}</div>
              </div>
              {nodeErrors.length > 0 && (
                <div style={{
                  background: "rgba(220,38,38,0.15)", border: "1px solid rgba(248,113,113,0.3)",
                  borderRadius: 5, padding: "2px 7px", fontSize: 10, color: "#f87171"
                }}>
                  {nodeErrors.length} error{nodeErrors.length > 1 ? "s" : ""}
                </div>
              )}
            </div>
            {isRunning && (
              <div style={{ marginTop: 6, fontSize: 9, color: "#fb923c" }}>
                Parameter changes apply next week
              </div>
            )}
          </div>

          {/* Section tabs */}
          <div style={{
            display: "flex", gap: 2, padding: "8px 10px",
            borderBottom: "1px solid rgba(71,85,105,0.2)",
            flexWrap: "wrap",
          }}>
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                style={{
                  fontSize: 9, fontWeight: 600, padding: "3px 7px",
                  borderRadius: 4, border: "none", cursor: "pointer",
                  background: activeSection === s.id
                    ? "rgba(34,211,238,0.15)"
                    : "transparent",
                  color: activeSection === s.id ? "#22d3ee" : "#64748b",
                  transition: "all 0.15s",
                }}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Section content */}
          <div style={{ flex: 1, overflow: "auto", padding: "12px 16px" }}>
            <SectionContent
              section={activeSection}
              node={node}
              snapshot={snapshot}
              errors={nodeErrors}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function SectionContent({
  section, node, snapshot, errors,
}: {
  section: PanelSection;
  node: NodeTerminal;
  snapshot: TickSnapshot | null;
  errors: ValidationError[];
}) {
  switch (section) {
    case "overview":
      return <OverviewSection node={node} snapshot={snapshot} />;
    case "generation":
      return <GenerationSection node={node} />;
    case "capacity":
      return <CapacitySection node={node} snapshot={snapshot} />;
    case "queue":
      return <QueueSection node={node} snapshot={snapshot} />;
    case "transformations":
      return <TransformSection node={node} />;
    case "routing":
      return <RoutingSection node={node} />;
    case "validation":
      return <ValidationSection errors={errors} />;
  }
}

function OverviewSection({ node, snapshot }: { node: NodeTerminal; snapshot: TickSnapshot | null }) {
  const q = snapshot?.nodeQueues[node.id] ?? 0;
  const u = snapshot?.nodeUtilization[node.id] ?? 0;
  const t = snapshot?.weeklyProcessed[node.id] ?? 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <StatRow label="Queue" value={`${q} / ${node.queue.maxSize}`} />
      <StatRow label="Utilization" value={`${Math.round(u * 100)}%`}>
        <ProgressBar value={u} color={u > 0.8 ? "#f87171" : u > 0.5 ? "#fb923c" : "#22d3ee"} />
      </StatRow>
      <StatRow label="Throughput (wk)" value={t} />
      <StatRow label="Cost/unit" value={`$${node.costPerCapacityUnit}`} />
      <StatRow label="Is generator" value={node.generator ? "Yes" : "No"} />
      <StatRow label="Routing mode" value={node.routing.mode} />
    </div>
  );
}

function GenerationSection({ node }: { node: NodeTerminal }) {
  if (!node.generator) {
    return <Empty>No generator configured.</Empty>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {node.generator.outputs.map((out, i) => (
        <Card key={i}>
          <Row label="Type" value={out.type} />
          <Row label="Count/wk" value={out.count} />
          <Row label="Capacity cost" value={out.capacityCost} />
          {out.valueUnits !== undefined && <Row label="Value units" value={out.valueUnits} />}
        </Card>
      ))}
    </div>
  );
}

function CapacitySection({ node, snapshot }: { node: NodeTerminal; snapshot: TickSnapshot | null }) {
  const cap = node.capacity;
  const u = snapshot?.nodeUtilization[node.id] ?? 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {cap ? (
        <>
          <StatRow label="Max per week" value={cap.maxPerWeek} />
          <StatRow label="Utilization" value={`${Math.round(u * 100)}%`}>
            <ProgressBar value={u} color={u > 0.8 ? "#f87171" : "#22d3ee"} />
          </StatRow>
        </>
      ) : (
        <Empty>Unlimited capacity.</Empty>
      )}
    </div>
  );
}

function QueueSection({ node, snapshot }: { node: NodeTerminal; snapshot: TickSnapshot | null }) {
  const q = snapshot?.nodeQueues[node.id] ?? 0;
  const max = node.queue.maxSize;
  const pressure = max > 0 ? q / max : 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <StatRow label="Current" value={q} />
      <StatRow label="Max size" value={max} />
      <StatRow label="Pressure" value={`${Math.round(pressure * 100)}%`}>
        <ProgressBar value={pressure} color={pressure > 0.8 ? "#f87171" : pressure > 0.5 ? "#fb923c" : "#34d399"} />
      </StatRow>
      <QueueDots count={q} max={Math.min(max, 40)} />
    </div>
  );
}

function TransformSection({ node }: { node: NodeTerminal }) {
  const rules = Object.entries(node.handlingRules);
  if (rules.length === 0) return <Empty>No handling rules.</Empty>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {rules.map(([type, rule]) => (
        <Card key={type}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", marginBottom: 4 }}>{type}</div>
          <Row label="Action" value={rule.action} />
          {rule.transform && rule.transform.outcomes.map((o, i) => (
            <div key={i} style={{ marginTop: 4, paddingLeft: 8, borderLeft: "1px solid rgba(71,85,105,0.3)" }}>
              <Row label={`P(${i + 1})`} value={`${Math.round(o.probability * 100)}%`} />
              {o.outputs.map((out, j) => (
                <Row key={j} label={`→ ${out.type}`} value={`×${out.count ?? 1}`} />
              ))}
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}

function RoutingSection({ node }: { node: NodeTerminal }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <StatRow label="Mode" value={node.routing.mode} />
    </div>
  );
}

function ValidationSection({ errors }: { errors: ValidationError[] }) {
  if (errors.length === 0) {
    return (
      <div style={{ color: "#34d399", fontSize: 11, display: "flex", gap: 6, alignItems: "center" }}>
        <span>✓</span> No errors
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {errors.map((e, i) => (
        <div key={i} style={{
          background: "rgba(220,38,38,0.1)", border: "1px solid rgba(248,113,113,0.25)",
          borderRadius: 6, padding: "8px 10px",
        }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#f87171", marginBottom: 2 }}>{e.code}</div>
          <div style={{ fontSize: 10, color: "#cbd5e1" }}>{e.message}</div>
          <div style={{ fontSize: 9, color: "#64748b", marginTop: 2 }}>{e.path}</div>
        </div>
      ))}
    </div>
  );
}

// ─── Primitives ────────────────────────────────────────────────────────────────

function StatRow({ label, value, children }: { label: string; value: string | number; children?: React.ReactNode }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: children ? 4 : 0 }}>
        <span style={{ fontSize: 10, color: "#64748b" }}>{label}</span>
        <span style={{ fontSize: 10, color: "#cbd5e1", fontVariantNumeric: "tabular-nums" }}>{value}</span>
      </div>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      <span style={{ fontSize: 10, color: "#64748b" }}>{label}</span>
      <span style={{ fontSize: 10, color: "#94a3b8" }}>{value}</span>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      background: "rgba(15,23,42,0.6)",
      border: "1px solid rgba(71,85,105,0.25)",
      borderRadius: 6, padding: "8px 10px",
    }}>
      {children}
    </div>
  );
}

function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <div style={{ background: "rgba(15,23,42,0.7)", borderRadius: 3, height: 3 }}>
      <motion.div
        animate={{ width: `${Math.min(value, 1) * 100}%` }}
        transition={{ duration: 0.3 }}
        style={{ height: "100%", background: color, borderRadius: 3 }}
      />
    </div>
  );
}

function QueueDots({ count, max }: { count: number; max: number }) {
  const dots = Array.from({ length: max }, (_, i) => i < count);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 3, marginTop: 4 }}>
      {dots.map((filled, i) => (
        <div
          key={i}
          style={{
            width: 6, height: 6, borderRadius: "50%",
            background: filled ? "#22d3ee" : "rgba(71,85,105,0.25)",
            transition: "background 0.2s",
          }}
        />
      ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 11, color: "#475569" }}>{children}</div>;
}
