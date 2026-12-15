export type PerformanceTier = "high" | "balanced" | "low";
export type AnimationSetting = "auto" | "enable" | "disable";

export interface SystemPerformanceProfile {
  tier: PerformanceTier;
  cores: number;
  memoryGb: number | null;
  reducedMotion: boolean;
  fpsEstimate: number;
  reason: string;
}

const PERF_CACHE_KEY = "cutlane-perf-profile-v1";

export function detectHardwareProfile(): SystemPerformanceProfile {
  const reducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const cores =
    typeof navigator !== "undefined" && typeof navigator.hardwareConcurrency === "number"
      ? navigator.hardwareConcurrency
      : 4;

  const navAny = typeof navigator !== "undefined" ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const memoryGb = typeof navAny?.deviceMemory === "number" ? navAny.deviceMemory : null;

  let tier: PerformanceTier = "high";
  let reason = `${cores} CPU threads${memoryGb ? `, ${memoryGb} GB RAM` : ""}`;

  if (reducedMotion) {
    tier = "low";
    reason = "System prefers reduced motion";
  } else if (cores <= 2 || (memoryGb !== null && memoryGb <= 4)) {
    tier = "low";
    reason = `Low-power hardware (${cores} threads${memoryGb ? `, ${memoryGb} GB RAM` : ""})`;
  } else if (cores <= 4 || (memoryGb !== null && memoryGb <= 8)) {
    tier = "balanced";
    reason = `Balanced hardware (${cores} threads${memoryGb ? `, ${memoryGb} GB RAM` : ""})`;
  }

  return {
    tier,
    cores,
    memoryGb,
    reducedMotion,
    fpsEstimate: tier === "high" ? 60 : tier === "balanced" ? 45 : 24,
    reason,
  };
}

/**
 * Samples ~14 animation frames to refine the hardware performance estimate.
 * Falls back gracefully in headless/SSR environments.
 */
export function sampleSystemPerformance(): Promise<SystemPerformanceProfile> {
  const base = detectHardwareProfile();
  if (
    typeof window === "undefined" ||
    typeof window.requestAnimationFrame !== "function" ||
    typeof performance === "undefined" ||
    base.reducedMotion
  ) {
    return Promise.resolve(base);
  }

  return new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const targetFrames = 14;

    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - start;
      if (frames >= targetFrames || elapsed >= 450) {
        const fps = elapsed > 0 ? Math.round((frames / elapsed) * 1000) : 60;
        let tier = base.tier;
        let reason = base.reason;
        if (fps < 32) {
          tier = "low";
          reason = `Measured ~${fps} FPS (${base.cores} threads)`;
        } else if (fps < 50 && tier === "high") {
          tier = "balanced";
          reason = `Measured ~${fps} FPS (${base.cores} threads)`;
        }
        const profile: SystemPerformanceProfile = {
          ...base,
          tier,
          fpsEstimate: Math.min(120, Math.max(10, fps)),
          reason,
        };
        try {
          sessionStorage.setItem(PERF_CACHE_KEY, JSON.stringify(profile));
        } catch {
          // Ignore storage restrictions
        }
        resolve(profile);
        return;
      }
      window.requestAnimationFrame(tick);
    };

    window.requestAnimationFrame(tick);
  });
}

export function getCachedPerformanceProfile(): SystemPerformanceProfile {
  try {
    const raw = sessionStorage.getItem(PERF_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SystemPerformanceProfile;
      if (parsed && (parsed.tier === "high" || parsed.tier === "balanced" || parsed.tier === "low")) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage restrictions
  }
  return detectHardwareProfile();
}

export function resolveEffectiveMotionMode(
  setting: AnimationSetting,
  profile: SystemPerformanceProfile,
): "full" | "subtle" | "off" {
  if (setting === "disable") return "off";
  if (setting === "enable") return "full";
  // Auto mode adapts to system power
  if (profile.reducedMotion || profile.tier === "low") return "off";
  if (profile.tier === "balanced") return "subtle";
  return "full";
}
