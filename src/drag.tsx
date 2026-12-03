import { useEffect, useRef, useState, type PointerEvent } from "react";

import type { EditRange } from "./model";

export type Payload =
  | { kind: "media"; id: string; label: string; range?: EditRange }
  | { kind: "effect"; id: string; label: string; look: boolean }
  | { kind: "text"; id: string; label: string }
  | { kind: "transition"; id: string; cut: boolean; label: string };

export type DropTarget = {
  x: number;
  y: number;
  alt?: boolean;
  track?: string;
  before?: string;
  clip?: string;
};

export function useLibraryDrag(
  onDrop: (payload: Payload, target: DropTarget) => void,
) {
  const callback = useRef(onDrop);
  callback.current = onDrop;
  const pending = useRef<{
    x: number;
    y: number;
    pointer: number;
    item: Payload;
  } | null>(null);
  const dragged = useRef(false);
  const activeTarget = useRef<HTMLElement | null>(null);
  const [preview, setPreview] = useState<{
    item: Payload;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    function updateTarget(element: HTMLElement | null) {
      if (element === activeTarget.current) return;
      activeTarget.current?.classList.remove("drop-target");
      activeTarget.current = element;
      element?.classList.add("drop-target");
    }
    function hit(x: number, y: number, item: Payload, alt: boolean) {
      const under = document.elementFromPoint(x, y);
      if (!under?.closest(".timeline-scroll")) return null;
      if (item.kind === "effect" && item.look)
        return under.closest<HTMLElement>("[data-visual-clip]");
      if (item.kind === "transition") {
        if (!item.cut)
          return under.closest<HTMLElement>("[data-visual-clip]");
        const direct = under.closest<HTMLElement>("[data-join]");
        if (direct) return direct;
        const lane = under.closest("[data-lane]");
        let nearest: HTMLElement | null = null;
        let distance = 26;
        lane?.querySelectorAll<HTMLElement>("[data-join]").forEach((join) => {
          const rect = join.getBoundingClientRect();
          const gap = Math.abs(rect.left + rect.width / 2 - x);
          if (gap < distance) {
            distance = gap;
            nearest = join;
          }
        });
        return nearest;
      }
      if (item.kind === "media" && alt) {
        const target = under.closest<HTMLElement>("[data-media-clip]");
        if (target) return target;
      }
      return under.closest<HTMLElement>("[data-insert-track], [data-lane]");
    }
    function move(event: globalThis.PointerEvent) {
      const start = pending.current;
      if (!start || event.pointerId !== start.pointer) return;
      if (
        !dragged.current &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5
      )
        return;
      dragged.current = true;
      updateTarget(hit(event.clientX, event.clientY, start.item, event.altKey));
      setPreview({ item: start.item, x: event.clientX, y: event.clientY });
    }
    function cancel() {
      pending.current = null;
      setPreview(null);
      updateTarget(null);
    }
    function end(event: globalThis.PointerEvent) {
      const start = pending.current;
      if (!start || event.pointerId !== start.pointer) return;
      const target = dragged.current
        ? hit(event.clientX, event.clientY, start.item, event.altKey)
        : null;
      if (target)
        callback.current(start.item, {
          x: event.clientX,
          y: event.clientY,
          alt: event.altKey,
          track: target.dataset.lane,
          before: target.dataset.insertTrack,
          clip: target.dataset.mediaClip ?? target.dataset.visualClip ?? target.dataset.join,
        });
      cancel();
    }
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && pending.current) cancel();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", keydown);
    };
  }, []);

  function begin(event: PointerEvent<HTMLElement>, item: Payload) {
    if (event.button !== 0 || !event.isPrimary) return;
    dragged.current = false;
    pending.current = {
      item,
      x: event.clientX,
      y: event.clientY,
      pointer: event.pointerId,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  return {
    begin,
    preview,
    preventDragClick: () => {
      const wasDragging = dragged.current;
      dragged.current = false;
      return wasDragging;
    },
  };
}
