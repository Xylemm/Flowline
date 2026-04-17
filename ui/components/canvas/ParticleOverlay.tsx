import React, { useEffect, useRef } from "react";
import type { Edge } from "@xyflow/react";
import type { LiveParticle } from "../../types/ui";
import { colorForType } from "../../animation/particleColors";

interface Props {
  particles: LiveParticle[];
  edges: Edge[];
  // Map from edge id → SVG path element (populated by FlowCanvas via ref)
  edgePathMap: React.MutableRefObject<Map<string, SVGPathElement>>;
  canvasEl: React.MutableRefObject<HTMLDivElement | null>;
}

export function ParticleOverlay({ particles, edgePathMap }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    // Clear existing dots
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    if (particles.length === 0) return;

    const now = performance.now();
    const svgRect = svg.getBoundingClientRect();

    // Group by edge for cluster rendering
    const byEdge = new Map<string, LiveParticle[]>();
    for (const p of particles) {
      const list = byEdge.get(p.edgeId) ?? [];
      list.push(p);
      byEdge.set(p.edgeId, list);
    }

    for (const [edgeId, group] of byEdge) {
      const pathEl = edgePathMap.current.get(edgeId);
      if (!pathEl) continue;
      const totalLen = pathEl.getTotalLength();
      const pathMatrix = pathEl.getScreenCTM();
      if (!pathMatrix) continue;

      const isCluster = group.length > 5;

      if (isCluster) {
        // Render a single cluster indicator at the average position
        const avgProgress = group.reduce((acc, p) => {
          const t = Math.min((now - p.startTime) / p.durationMs, 1);
          return acc + easeInOut(t);
        }, 0) / group.length;

        const pt = projectPoint(pathEl.getPointAtLength(avgProgress * totalLen), pathMatrix, svgRect);
        const color = colorForType(group[0]!.type);

        const outerCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        outerCircle.setAttribute("cx", String(pt.x));
        outerCircle.setAttribute("cy", String(pt.y));
        outerCircle.setAttribute("r", "7");
        outerCircle.setAttribute("fill", color.bg);
        outerCircle.setAttribute("fill-opacity", "0.25");
        svg.appendChild(outerCircle);

        const innerCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        innerCircle.setAttribute("cx", String(pt.x));
        innerCircle.setAttribute("cy", String(pt.y));
        innerCircle.setAttribute("r", "4");
        innerCircle.setAttribute("fill", color.bg);
        svg.appendChild(innerCircle);

        const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
        label.setAttribute("x", String(pt.x));
        label.setAttribute("y", String(pt.y + 3.5));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("font-size", "5");
        label.setAttribute("fill", color.text);
        label.setAttribute("font-weight", "bold");
        label.textContent = String(group.length);
        svg.appendChild(label);
      } else {
        for (const p of group) {
          const rawT = Math.min((now - p.startTime) / p.durationMs, 1);
          const t = easeInOut(rawT);
          const pt = projectPoint(pathEl.getPointAtLength(t * totalLen), pathMatrix, svgRect);
          const color = colorForType(p.type);

          const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
          circle.setAttribute("cx", String(pt.x));
          circle.setAttribute("cy", String(pt.y));
          circle.setAttribute("r", "4");
          circle.setAttribute("fill", color.bg);
          circle.setAttribute("filter", "url(#particle-glow)");
          svg.appendChild(circle);
        }
      }
    }
  });

  return (
    <svg
      ref={svgRef}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        overflow: "visible",
        zIndex: 10,
      }}
    >
      <defs>
        <filter id="particle-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <marker id="arrow-default" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="#475569" />
        </marker>
        <marker id="arrow-active" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8" />
        </marker>
      </defs>
    </svg>
  );
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

function projectPoint(
  point: DOMPoint | SVGPoint,
  matrix: DOMMatrix,
  svgRect: DOMRect
): { x: number; y: number } {
  const screenPoint = new DOMPoint(point.x, point.y).matrixTransform(matrix);
  return {
    x: screenPoint.x - svgRect.left,
    y: screenPoint.y - svgRect.top,
  };
}
