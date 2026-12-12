import { Clapperboard, Copy, Minus, Square, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState, type ReactNode } from "react";
import { desktop } from "./desktop";

export function WindowCaptionControls({
  onClose,
}: {
  onClose?: () => void;
}) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!desktop) {
      const syncFullscreen = () => setMaximized(Boolean(document.fullscreenElement));
      document.addEventListener("fullscreenchange", syncFullscreen);
      return () => document.removeEventListener("fullscreenchange", syncFullscreen);
    }
    let mounted = true;
    const win = getCurrentWindow();
    void win.isMaximized().then((value) => {
      if (mounted) setMaximized(value);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  async function handleMinimize() {
    if (desktop) {
      await getCurrentWindow().minimize().catch(() => {});
      return;
    }
    document.body.classList.toggle("window-minimized-preview");
  }

  async function handleToggleMaximize() {
    if (desktop) {
      const win = getCurrentWindow();
      await win.toggleMaximize().catch(() => {});
      const state = await win.isMaximized().catch(() => !maximized);
      setMaximized(state);
      return;
    }
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => setMaximized(false));
      setMaximized(false);
    } else {
      await document.documentElement.requestFullscreen?.().then(
        () => setMaximized(true),
        () => setMaximized((v) => !v),
      );
    }
  }

  async function handleClose() {
    if (desktop) {
      await getCurrentWindow().close().catch(() => {});
      return;
    }
    onClose?.();
  }

  return (
    <div className="window-caption-controls" role="group" aria-label="Window controls">
      <button
        type="button"
        className="window-caption-btn"
        aria-label="Minimize window"
        title="Minimize"
        onClick={() => void handleMinimize()}
      >
        <Minus size={13} />
      </button>
      <button
        type="button"
        className="window-caption-btn"
        aria-label={maximized ? "Restore window" : "Maximize window"}
        title={maximized ? "Restore" : "Maximize"}
        onClick={() => void handleToggleMaximize()}
      >
        {maximized ? <Copy size={11} /> : <Square size={11} />}
      </button>
      <button
        type="button"
        className="window-caption-btn is-close"
        aria-label="Close window"
        title="Close"
        onClick={() => void handleClose()}
      >
        <X size={13} />
      </button>
    </div>
  );
}

/** Windowed CapCut-style custom titlebar with Minimize, Maximize/Restore, and Close controls. */
export function WindowTitlebar({
  title = "Cutlane",
  subtitle,
  onClose,
  left,
  center,
  right,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  onClose?: () => void;
  left?: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  const [minimizedBanner, setMinimizedBanner] = useState(false);

  async function handleToggleMaximize() {
    if (desktop) {
      const win = getCurrentWindow();
      await win.toggleMaximize().catch(() => {});
      return;
    }
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else {
      await document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }

  return (
    <header className={`window-titlebar${className ? ` ${className}` : ""}`} data-minimized={minimizedBanner || undefined}>
      <div className="window-titlebar-left">
        <span className="window-brand-mark" aria-hidden="true">
          <Clapperboard size={14} />
        </span>
        <span className="window-brand-title" data-tauri-drag-region>{title}</span>
        {subtitle && <span className="window-brand-sub" data-tauri-drag-region>{subtitle}</span>}
        {left}
      </div>
      <div
        className="window-titlebar-drag"
        data-tauri-drag-region
        onDoubleClick={() => void handleToggleMaximize()}
      >
        {center}
      </div>
      <div className="window-titlebar-right">
        {right}
        <WindowCaptionControls onClose={onClose ?? (() => setMinimizedBanner(false))} />
      </div>
    </header>
  );
}
