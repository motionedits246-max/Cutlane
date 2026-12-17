import "./compact-actions.css";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type CompactAction = {
  label: string;
  icon: ReactNode;
  run: () => void;
  disabled?: boolean;
};

export function CompactActions({ label, icon, actions, primary }: {
  label: string;
  icon: ReactNode;
  actions: CompactAction[];
  primary?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<{ left: number; top?: number; bottom?: number }>();
  useEffect(() => {
    if (!anchor) return;
    popup.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !trigger.current?.contains(target) && !popup.current?.contains(target)) setAnchor(undefined);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setAnchor(undefined);
        trigger.current?.focus();
      }
    };
    const resize = () => setAnchor(undefined);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", resize);
    };
  }, [anchor]);
  function toggle() {
    const box = trigger.current?.getBoundingClientRect();
    if (!box || anchor) { setAnchor(undefined); return; }
    const left = Math.max(8, Math.min(window.innerWidth - 228, box.right - 220));
    setAnchor(window.innerHeight - box.bottom < actions.length * 34 + 16
      ? { left, bottom: window.innerHeight - box.top + 5 } : { left, top: box.bottom + 5 });
  }
  if (!actions.length) return null;
  return <>
    <button type="button" ref={trigger} className={`compact-action-trigger ${primary ? "primary" : "subtle"}`}
      aria-label={label} title={label} aria-expanded={!!anchor} aria-controls={anchor ? id : undefined} onClick={toggle}>
      {icon}
    </button>
    {anchor && createPortal(<div id={id} ref={popup} className="compact-action-popover" style={anchor} role="group" aria-label={label}>
      {actions.map(({ label: actionLabel, icon: itemIcon, run, disabled }) => <button type="button" key={actionLabel} disabled={disabled}
        onClick={() => { setAnchor(undefined); trigger.current?.focus(); run(); }}>{itemIcon}{actionLabel}</button>)}
    </div>, document.body)}
  </>;
}
