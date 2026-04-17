import React from "react";
import { motion } from "framer-motion";

interface Props {
  week: number;
  isRunning: boolean;
  hasScenario: boolean;
  onPlay: () => void;
  onPause: () => void;
  onStep: () => void;
  onReset: () => void;
}

export function ControlBar({ week, isRunning, hasScenario, onPlay, onPause, onStep, onReset }: Props) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 8,
      background: "rgba(15,23,42,0.95)",
      border: "1px solid rgba(71,85,105,0.35)",
      borderRadius: 10,
      padding: "8px 14px",
      backdropFilter: "blur(12px)",
      boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
    }}>
      {/* Week counter */}
      <div style={{ marginRight: 8 }}>
        <span style={{ fontSize: 10, color: "#64748b", marginRight: 4 }}>WEEK</span>
        <motion.span
          key={week}
          initial={{ opacity: 0.4, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ fontSize: 18, fontWeight: 700, color: "#22d3ee", fontVariantNumeric: "tabular-nums" }}
        >
          {week}
        </motion.span>
      </div>

      <div style={{ width: 1, height: 24, background: "rgba(71,85,105,0.4)" }} />

      {/* Play / Pause */}
      <CtrlBtn
        onClick={isRunning ? onPause : onPlay}
        disabled={!hasScenario}
        active={isRunning}
        title={isRunning ? "Pause" : "Run"}
      >
        {isRunning ? (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <rect x="1" y="1" width="4" height="10" rx="1" />
            <rect x="7" y="1" width="4" height="10" rx="1" />
          </svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <path d="M2 1 L11 6 L2 11 Z" />
          </svg>
        )}
      </CtrlBtn>

      {/* Step */}
      <CtrlBtn onClick={onStep} disabled={!hasScenario || isRunning} title="Step one week">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
          <path d="M1 1 L7 6 L1 11 Z" />
          <rect x="9" y="1" width="2" height="10" rx="1" />
        </svg>
      </CtrlBtn>

      {/* Reset */}
      <CtrlBtn onClick={onReset} disabled={!hasScenario} title="Reset">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M9.5 6A3.5 3.5 0 1 1 6 2.5h2M8 1v2.5h2.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </CtrlBtn>

      {/* Running indicator */}
      {isRunning && (
        <motion.div
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          style={{
            width: 6, height: 6, borderRadius: "50%",
            background: "#22d3ee",
            marginLeft: 4,
          }}
        />
      )}
    </div>
  );
}

function CtrlBtn({
  children, onClick, disabled, title, active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        background: active ? "rgba(34,211,238,0.15)" : "rgba(71,85,105,0.2)",
        border: `1px solid ${active ? "rgba(34,211,238,0.4)" : "rgba(71,85,105,0.35)"}`,
        borderRadius: 6,
        color: disabled ? "#334155" : active ? "#22d3ee" : "#94a3b8",
        cursor: disabled ? "not-allowed" : "pointer",
        padding: "6px 10px",
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "all 0.15s",
      }}
    >
      {children}
    </button>
  );
}
