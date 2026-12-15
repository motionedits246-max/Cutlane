import { RotateCw, Square } from "lucide-react";
import { useEffect, useState } from "react";
import "./loading-bar.css";

export function useDelayedBusy(active: boolean, delayMs = 400): boolean {
  const [visible, setVisible] = useState(delayMs === 0 ? active : false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);

  return visible;
}

export function LoadingBar({
  active = true,
  progress,
  label,
  error,
  onRetry,
  onStop,
  delayMs = 0,
  compact = false,
  className = "",
}: {
  active?: boolean;
  /** Known percentage 0..100. Omit or pass null for an indeterminate moving bar (never fake a percent). */
  progress?: number | null;
  label?: string;
  error?: string | null;
  onRetry?: () => void;
  onStop?: () => void;
  delayMs?: number;
  compact?: boolean;
  className?: string;
}) {
  const delayedActive = useDelayedBusy(active && !error, delayMs);
  const show = Boolean(error) || delayedActive;

  if (!show) return null;

  const hasPercent = typeof progress === "number" && Number.isFinite(progress);
  const clamped = hasPercent ? Math.max(0, Math.min(100, Math.round(progress))) : null;

  return (
    <div
      className={`cutlane-loading-bar${error ? " is-error" : ""}${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`}
      role={error ? "alert" : "progressbar"}
      aria-valuemin={hasPercent ? 0 : undefined}
      aria-valuemax={hasPercent ? 100 : undefined}
      aria-valuenow={clamped ?? undefined}
      aria-label={error || label || "Loading"}
    >
      {(label || hasPercent || onStop || error) && (
        <div className="cutlane-loading-head">
          <span className="cutlane-loading-label">
            {error ? error : label || "Working…"}
          </span>
          <div className="cutlane-loading-actions">
            {!error && clamped !== null && (
              <span className="cutlane-loading-pct">{clamped}%</span>
            )}
            {error && onRetry && (
              <button type="button" className="cutlane-loading-btn" onClick={onRetry}>
                <RotateCw size={11} /> Retry
              </button>
            )}
            {!error && onStop && (
              <button type="button" className="cutlane-loading-btn is-stop" onClick={onStop}>
                <Square size={10} /> Stop
              </button>
            )}
          </div>
        </div>
      )}
      <div className="cutlane-loading-track">
        {error ? (
          <div className="cutlane-loading-fill is-error" style={{ width: "100%" }} />
        ) : clamped !== null ? (
          <div className="cutlane-loading-fill is-determinate" style={{ width: `${clamped}%` }} />
        ) : (
          <div className="cutlane-loading-fill is-indeterminate" />
        )}
      </div>
    </div>
  );
}
