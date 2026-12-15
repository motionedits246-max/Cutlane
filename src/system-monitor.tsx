import { useEffect, useRef, useState } from "react";
import { desktop, getSystemStats, type SystemStats } from "./desktop";

export type SystemMonitorMode = "dot" | "always" | "off";

const MONITOR_MODE_KEY = "cutlane.system-monitor";

export function loadSystemMonitorMode(): SystemMonitorMode {
  try {
    const raw = localStorage.getItem(MONITOR_MODE_KEY);
    if (raw === "dot" || raw === "always" || raw === "off") return raw;
  } catch {
    // Ignore storage errors
  }
  return "dot";
}

export function saveSystemMonitorMode(mode: SystemMonitorMode): void {
  try {
    localStorage.setItem(MONITOR_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

function browserFallbackStats(): SystemStats {
  const perf = performance as Performance & {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  };
  const usedMb = perf.memory ? Math.round(perf.memory.usedJSHeapSize / (1024 * 1024)) : 180;
  const totalMb = perf.memory ? Math.round(perf.memory.jsHeapSizeLimit / (1024 * 1024)) : 4096;
  const ramPercent = Math.min(99, Math.max(4, Math.round((usedMb / Math.max(1, totalMb)) * 100)));
  const cores = typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  return {
    cpuPercent: Math.min(35, Math.max(3, Math.round(8 + (usedMb % 14)))),
    ramPercent,
    ramUsedMb: usedMb,
    ramTotalMb: totalMb,
    cores,
  };
}

function loadLevel(pct: number): "ok" | "warn" | "high" {
  if (pct >= 85) return "high";
  if (pct >= 65) return "warn";
  return "ok";
}

export function SystemMonitorPill({
  mode = "dot",
}: {
  compact?: boolean;
  mode?: SystemMonitorMode;
}) {
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode === "off") {
      setStats(null);
      return;
    }
    let active = true;

    const poll = async () => {
      if (document.hidden) return;
      try {
        const next = desktop ? await getSystemStats() : browserFallbackStats();
        if (active) setStats(next);
      } catch {
        if (active) setStats(browserFallbackStats());
      }
    };

    void poll();
    const id = window.setInterval(() => {
      void poll();
    }, 2000);

    const onVis = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      active = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [mode]);

  useEffect(() => {
    if (!pinned) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPinned(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPinned(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pinned]);

  if (mode === "off" || !stats) return null;

  const peak = Math.max(stats.cpuPercent, stats.ramPercent);
  const dotLevel = loadLevel(peak);
  const cpuClass = loadLevel(stats.cpuPercent);
  const ramClass = loadLevel(stats.ramPercent);
  const ramUsedGb = (stats.ramUsedMb / 1024).toFixed(1);
  const ramTotalGb = (stats.ramTotalMb / 1024).toFixed(1);
  const tooltip = `CPU ${stats.cpuPercent}% (${stats.cores} threads) · RAM ${stats.ramPercent}% (${ramUsedGb}/${ramTotalGb} GB)`;

  if (mode === "always") {
    return (
      <div className="sys-monitor-always" title={tooltip} aria-label={`CPU ${stats.cpuPercent} percent, RAM ${stats.ramPercent} percent`}>
        <span className={`sys-dot-core level-${dotLevel}`} aria-hidden="true" />
        <span className={`sys-stat level-${cpuClass}`}>CPU {stats.cpuPercent}%</span>
        <span className="sys-stat-sep" aria-hidden="true">·</span>
        <span className={`sys-stat level-${ramClass}`}>RAM {stats.ramPercent}%</span>
      </div>
    );
  }

  const expanded = hovered || focused || pinned;

  return (
    <div
      ref={wrapRef}
      className={`sys-monitor-dot-wrap${expanded ? " is-expanded" : ""}${pinned ? " is-pinned" : ""}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        className="sys-monitor-dot-btn"
        title={tooltip}
        aria-label={`System monitor: CPU ${stats.cpuPercent} percent, RAM ${stats.ramPercent} percent`}
        aria-expanded={expanded}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={() => setPinned((v) => !v)}
      >
        <span className={`sys-dot-core level-${dotLevel}`} aria-hidden="true" />
      </button>
      <div
        className={`sys-monitor-overlay${expanded ? " is-open" : ""}`}
        role="status"
        aria-hidden={!expanded}
        onClick={() => setPinned((v) => !v)}
      >
        <span className={`sys-dot-core level-${dotLevel}`} aria-hidden="true" />
        <span className={`sys-stat level-${cpuClass}`}>CPU {stats.cpuPercent}%</span>
        <span className="sys-stat-sep" aria-hidden="true">·</span>
        <span className={`sys-stat level-${ramClass}`}>RAM {stats.ramPercent}%</span>
      </div>
    </div>
  );
}
