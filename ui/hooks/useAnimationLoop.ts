import { useEffect, useRef, useState } from "react";
import type { TickSnapshot, LiveParticle } from "../types/ui";
import { buildAnimationEvents, getActiveParticles, TICK_ANIM_MS } from "../animation/AnimationScheduler";

export function useAnimationLoop(snapshot: TickSnapshot | null) {
  const [liveParticles, setLiveParticles] = useState<LiveParticle[]>([]);
  const rafRef = useRef<number | null>(null);
  const tickStartRef = useRef<number>(0);
  const eventsRef = useRef(buildAnimationEvents([]));

  useEffect(() => {
    if (!snapshot || snapshot.departures.length === 0) {
      setLiveParticles([]);
      return;
    }

    eventsRef.current = buildAnimationEvents(snapshot.departures);
    tickStartRef.current = performance.now();

    const loop = () => {
      const elapsed = performance.now() - tickStartRef.current;
      if (elapsed > TICK_ANIM_MS + 300) {
        setLiveParticles([]);
        return;
      }
      setLiveParticles(
        getActiveParticles(eventsRef.current, elapsed, tickStartRef.current)
      );
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [snapshot]);

  return liveParticles;
}
