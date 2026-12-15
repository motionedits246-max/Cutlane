import { useCallback, useEffect, useRef, useState } from "react";
import {
  getCachedPerformanceProfile,
  resolveEffectiveMotionMode,
  sampleSystemPerformance,
  type AnimationSetting,
  type SystemPerformanceProfile,
} from "./system-performance";
import "./app-motion.css";

export type MotionLevel = "auto" | "full" | "subtle" | "off";
export type TransitionStyle = "water" | "ripple" | "slide" | "fade";

export interface MotionSettings {
  level: MotionLevel;
  transitionStyle: TransitionStyle;
}

const STORAGE_KEY = "cutlane-motion-settings-v1";
const LAUNCH_PLAYED_KEY = "cutlane-launch-played";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function toAnimationSetting(level: MotionLevel): AnimationSetting {
  if (level === "off") return "disable";
  if (level === "full" || level === "subtle") return "enable";
  return "auto";
}

export function loadMotionSettings(): MotionSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { level: prefersReducedMotion() ? "off" : "auto", transitionStyle: "water" };
    }
    const parsed = JSON.parse(raw) as Partial<MotionSettings>;
    const level: MotionLevel =
      parsed.level === "auto" || parsed.level === "full" || parsed.level === "subtle" || parsed.level === "off"
        ? parsed.level
        : "auto";
    const transitionStyle: TransitionStyle =
      parsed.transitionStyle === "water" || parsed.transitionStyle === "ripple" || parsed.transitionStyle === "slide" || parsed.transitionStyle === "fade"
        ? parsed.transitionStyle
        : "water";
    return { level, transitionStyle };
  } catch {
    return { level: "auto", transitionStyle: "water" };
  }
}

export function saveMotionSettings(settings: MotionSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage restrictions
  }
}

export function applyMotionSettings(
  settings: MotionSettings,
  profile?: SystemPerformanceProfile,
): "full" | "subtle" | "off" {
  const perf = profile ?? getCachedPerformanceProfile();
  const effective: "full" | "subtle" | "off" =
    settings.level === "subtle"
      ? (prefersReducedMotion() ? "off" : "subtle")
      : resolveEffectiveMotionMode(toAnimationSetting(settings.level), perf);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.motion = effective;
    document.documentElement.dataset.motionSetting = settings.level;
    document.documentElement.dataset.perfTier = perf.tier;
    document.documentElement.dataset.transitionStyle = settings.transitionStyle;
  }
  return effective;
}

export function usePerformanceProfile(): SystemPerformanceProfile {
  const [profile, setProfile] = useState<SystemPerformanceProfile>(() => getCachedPerformanceProfile());
  useEffect(() => {
    let active = true;
    void sampleSystemPerformance().then((measured) => {
      if (active) setProfile(measured);
    });
    return () => { active = false; };
  }, []);
  return profile;
}

export interface ActiveTransition {
  id: number;
  style: TransitionStyle;
  direction: "forward" | "back";
  accent: string;
  lightweight: boolean;
}

const ACCENTS: Record<string, string> = {
  home: "#4f8cff",
  photo: "#38bdf8",
  video: "#a855f7",
};

export function useScreenTransition(settings: MotionSettings) {
  const [active, setActive] = useState<ActiveTransition | null>(null);
  const timersRef = useRef<number[]>([]);
  const seqRef = useRef(0);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const runTransition = useCallback(
    (
      commit: () => void,
      target: "home" | "photo" | "video" = "video",
      direction: "forward" | "back" = "forward",
    ) => {
      clearTimers();
      const effective = applyMotionSettings(settings);
      // Keep the selected water transition under Auto even if the hardware
      // profile quiets ambient motion. Only the sheet moves on those systems.
      // An explicit Off or the OS reduced-motion setting still wins.
      const autoReduced = settings.level === "auto" && prefersReducedMotion();
      const lightweight = settings.level === "auto"
        && settings.transitionStyle === "water"
        && !autoReduced
        && effective !== "full";
      if (autoReduced || (effective === "off" && !lightweight)) {
        setActive(null);
        commit();
        return;
      }
      const style: TransitionStyle = effective === "subtle" && !lightweight ? "fade" : settings.transitionStyle;
      const duration = style === "water" ? (lightweight ? 420 : 640) : style === "ripple" ? 500 : style === "slide" ? 380 : 280;
      const mid = Math.round(duration * 0.44);
      const id = ++seqRef.current;

      setActive({
        id,
        style,
        direction,
        accent: ACCENTS[target] ?? "#4f8cff",
        lightweight,
      });

      const t1 = window.setTimeout(() => {
        commit();
      }, mid);

      const t2 = window.setTimeout(() => {
        setActive((curr) => (curr && curr.id === id ? null : curr));
      }, duration);

      timersRef.current.push(t1, t2);
    },
    [clearTimers, settings],
  );

  return { transition: active, runTransition, active, trigger: runTransition };
}

export function useLaunchAnimation(motionLevel: MotionLevel): boolean {
  const [launching, setLaunching] = useState<boolean>(() => {
    const effective = applyMotionSettings({ level: motionLevel, transitionStyle: "water" });
    if (effective === "off") return false;
    try {
      if (sessionStorage.getItem(LAUNCH_PLAYED_KEY) === "1") return false;
      sessionStorage.setItem(LAUNCH_PLAYED_KEY, "1");
      return true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!launching) return;
    const stop = () => setLaunching(false);
    const timer = window.setTimeout(stop, 1180);
    window.addEventListener("pointerdown", stop, { once: true });
    window.addEventListener("keydown", stop, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [launching]);

  return launching;
}

export function usePauseAmbientMotion(paused: boolean): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => {
      document.documentElement.dataset.ambientPaused =
        paused || document.hidden ? "true" : "false";
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [paused]);
}

export function ScreenTransitionOverlay({ transition }: { transition: ActiveTransition | null }) {
  if (!transition) return null;
  const { style, direction, accent, lightweight } = transition;
  return (
    <div
      key={transition.id}
      className={`cutlane-transition style-${style} dir-${direction}${lightweight ? " is-lightweight" : ""}`}
      style={{ ["--ct-accent" as string]: accent }}
      aria-hidden="true"
    >
      {style === "water" && (
        <div className="ct-water-sheet">
          <svg className="ct-wave ct-wave-back" viewBox="0 0 1440 320" preserveAspectRatio="none">
            <path d="M0,192 C240,96 480,288 720,176 C960,64 1200,240 1440,144 L1440,320 L0,320 Z" />
          </svg>
          <svg className="ct-wave ct-wave-mid" viewBox="0 0 1440 320" preserveAspectRatio="none">
            <path d="M0,160 C280,270 520,70 840,180 C1100,260 1280,110 1440,170 L1440,320 L0,320 Z" />
          </svg>
          <svg className="ct-wave ct-wave-front" viewBox="0 0 1440 320" preserveAspectRatio="none">
            <path d="M0,210 C320,120 620,275 960,150 C1180,85 1330,190 1440,130 L1440,320 L0,320 Z" />
          </svg>
          <div className="ct-water-fill" />
        </div>
      )}
      {style === "ripple" && <div className="ct-ripple-ring" />}
      {style === "slide" && <div className="ct-slide-veil" />}
      {style === "fade" && <div className="ct-fade-veil" />}
    </div>
  );
}
