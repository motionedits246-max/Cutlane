import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useEffect } from "react";

export type AlertTone = "info" | "success" | "warning" | "error";

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

export function CustomConfirmModal({
  dialog,
  onClose,
}: {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dialog.onCancel?.();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, onClose]);

  if (!dialog) return null;

  return (
    <div
      className="cutlane-modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-label={dialog.title}
      onClick={() => {
        dialog.onCancel?.();
        onClose();
      }}
    >
      <div className="cutlane-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="cutlane-modal-head">
          <span className={`cutlane-modal-icon${dialog.danger ? " danger" : ""}`}>
            <AlertTriangle size={16} />
          </span>
          <h3>{dialog.title}</h3>
          <button
            type="button"
            className="icon-button"
            aria-label="Close"
            onClick={() => {
              dialog.onCancel?.();
              onClose();
            }}
          >
            <X size={15} />
          </button>
        </div>
        <p className="cutlane-modal-body">{dialog.message}</p>
        <div className="cutlane-modal-actions">
          <button
            type="button"
            className="subtle"
            onClick={() => {
              dialog.onCancel?.();
              onClose();
            }}
          >
            {dialog.cancelLabel ?? "Cancel"}
          </button>
          <button
            type="button"
            className={dialog.danger ? "cutlane-btn-danger" : "primary"}
            onClick={() => {
              const fn = dialog.onConfirm;
              onClose();
              fn();
            }}
          >
            {dialog.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function CustomAlertBar({
  message,
  tone = "info",
  actionLabel,
  onAction,
  onDismiss,
}: {
  message: string;
  tone?: AlertTone;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  const Icon =
    tone === "success" ? CheckCircle2 : tone === "warning" || tone === "error" ? AlertTriangle : Info;
  return (
    <div className={`cutlane-alert-bar tone-${tone}`} role="status" aria-live="polite">
      <Icon size={15} />
      <span className="cutlane-alert-text">{message}</span>
      {actionLabel && onAction && (
        <button type="button" className="primary cutlane-alert-btn" onClick={onAction}>
          {actionLabel}
        </button>
      )}
      {onDismiss && (
        <button type="button" className="icon-button" aria-label="Dismiss alert" onClick={onDismiss}>
          <X size={14} />
        </button>
      )}
    </div>
  );
}
