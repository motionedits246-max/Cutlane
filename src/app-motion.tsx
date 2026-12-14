import { useCallback, useEffect, useRef, useState } from "react";

export type MotionLevel = "full" | "subtle" | "off";
export type TransitionStyle = "water" | "ripple" | "slide" | "fade";

export interface MotionSettings {
  level: MotionLevel;
  transitionStyle: TransitionStyle;
}

const MOTION_KEY = "cutlane.motion-level";
const STYLE_KEY = "cutlane.transition-style";

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function loadMotionSettings(): MotionSettings {
  try {
    const rawLevel = localStorage.getItem(MOTION_KEY);
    const rawStyle = localStorage.getItem(STYLE_KEY);
    const level: MotionLevel =
      rawLevel === "full" || rawLevel === "subtle" || rawLevel === "off"
        ? rawLevel
        : prefersReducedMotion()
          ? "off"
          : "full";
    const transitionStyle: TransitionStyle =
      rawStyle === "water" || rawStyle === "ripple" || rawStyle === "slide" || rawStyle === "fade"
        ? rawStyle
        : "water";
    return { level, transitionStyle };
  } catch {
    return { level: prefersReducedMotion() ? "off" : "full", transitionStyle: "water" };
  }
}

export function saveMotionSettings(settings: MotionSettings): void {
  try {
    localStorage.setItem(MOTION_KEY, settings.level);
    localStorage.setItem(STYLE_KEY, settings.transitionStyle);
  } catch {
    // Ignore storage errors.
  }
}

export function applyMotionSettings(settings: MotionSettings): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.motion = settings.level;
  document.documentElement.dataset.transitionStyle = settings.transitionStyle;
}

export interface ActiveTransition {
  id: number;
  style: TransitionStyle;
  phase: "cover" | "reveal";
  originX: number;
  originY: number;
}

/**
 * Manages screen transitions between Home, Photo, and Video.
 * Rapid repeated switches cancel previous timers cleanly so no overlay can ever stick.
 */
export function useScreenTransition(settings: MotionSettings) {
  const [transition, setTransition] = useState<ActiveTransition | null>(null);
  const seqRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const runTransition = useCallback(
    (swapScreen: () => void, origin?: { x: number; y: number }) => {
      clearTimers();
      if (settings.level === "off") {
        setTransition(null);
        swapScreen();
        return;
      }

      const id = ++seqRef.current;
      const effectiveStyle: TransitionStyle = settings.level === "subtle" ? "fade" : settings.transitionStyle;
      const coverMs = effectiveStyle === "water" ? 310 : effectiveStyle === "ripple" ? 260 : 170;
      const revealMs = effectiveStyle === "water" ? 340 : effectiveStyle === "ripple" ? 280 : 180;

      setTransition({
        id,
        style: effectiveStyle,
        phase: "cover",
        originX: origin?.x ?? (typeof window !== "undefined" ? window.innerWidth / 2 : 640),
        originY: origin?.y ?? (typeof window !== "undefined" ? window.innerHeight / 2 : 360),
      });

      const t1 = window.setTimeout(() => {
        if (seqRef.current !== id) return;
        swapScreen();
        setTransition((prev) => (prev && prev.id === id ? { ...prev, phase: "reveal" } : null));
        const t2 = window.setTimeout(() => {
          if (seqRef.current !== id) return;
          setTransition((prev) => (prev && prev.id === id ? null : prev));
        }, revealMs);
        timersRef.current.push(t2);
      }, coverMs);
      timersRef.current.push(t1);
    },
    [clearTimers, settings.level, settings.transitionStyle],
  );

  return { transition, runTransition };
}

/**
 * Runs a skippable piece-by-piece launch animation once on initial app mount (<= 1.2s).
 * Any pointer click or key press skips it immediately.
 */
export function useLaunchAnimation(motionLevel: MotionLevel): boolean {
  const [launching, setLaunching] = useState(() => motionLevel === "full");

  useEffect(() => {
    if (!launching) return;
    const finish = () => setLaunching(false);
    const timer = window.setTimeout(finish, 1150);
    window.addEventListener("pointerdown", finish, { once: true, capture: true });
    window.addEventListener("keydown", finish, { once: true, capture: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", finish, { capture: true });
      window.removeEventListener("keydown", finish, { capture: true });
    };
  }, [launching]);

  return launching && motionLevel === "full";
}

/**
 * Tracks page visibility so ambient looping animations pause when hidden or busy.
 */
export function usePauseAmbientMotion(paused: boolean): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => {
      document.documentElement.dataset.ambientPaused = document.hidden || paused ? "true" : "false";
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [paused]);
}

export function ScreenTransitionOverlay({ transition }: { transition: ActiveTransition | null }) {
  if (!transition) return null;

  if (transition.style === "water") {
    return (
      <div
        className={`cutlane-transition cutlane-transition-water phase-${transition.phase}`}
        aria-hidden="true"
      >
        <div className="cutlane-water-sheet">
          <svg className="cutlane-wave wave-back" viewBox="0 0 1440 160" preserveAspectRatio="none">
            <path d="M0,72 C240,140 480,10 720,76 C960,142 1200,24 1440,84 L1440,160 L0,160 Z" />
          </svg>
          <svg className="cutlane-wave wave-mid" viewBox="0 0 1440 160" preserveAspectRatio="none">
            <path d="M0,92 C260,28 520,142 780,82 C1040,22 1240,126 1440,68 L1440,160 L0,160 Z" />
          </svg>
          <svg className="cutlane-wave wave-front" viewBox="0 0 1440 160" preserveAspectRatio="none">
            <path d="M0,104 C280,54 560,148 840,94 C1120,40 1280,124 1440,86 L1440,160 L0,160 Z" />
          </svg>
          <div className="cutlane-water-fill" />
        </div>
      </div>
    );
  }

  if (transition.style === "ripple") {
    return (
      <div
        className={`cutlane-transition cutlane-transition-ripple phase-${transition.phase}`}
        style={{
          ["--ripple-x" as string]: `${transition.originX}px`,
          ["--ripple-y" as string]: `${transition.originY}px`,
        }}
        aria-hidden="true"
      >
        <span className="cutlane-ripple-circle" />
      </div>
    );
  }

  return (
    <div
      className={`cutlane-transition cutlane-transition-${transition.style} phase-${transition.phase}`}
      aria-hidden="true"
    />
  );
}
