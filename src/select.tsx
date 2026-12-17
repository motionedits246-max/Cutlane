import { Check, ChevronDown } from "lucide-react";
import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type Choice = {
  value?: string | number;
  children: ReactNode;
  disabled?: boolean;
};

export function Select({
  value: controlledValue,
  defaultValue,
  name,
  required,
  onChange,
  children,
  menuMinWidth = 132,
  disabled,
  onOptionContext,
  id: buttonId,
  className,
  compactLabel,
  title: buttonTitle,
  "aria-label": label,
}: {
  value?: string | number;
  defaultValue?: string | number;
  name?: string;
  required?: boolean;
  onChange?: (value: string) => void;
  children: ReactNode;
  menuMinWidth?: number;
  disabled?: boolean;
  onOptionContext?: (value: string) => void;
  id?: string;
  className?: string;
  compactLabel?: ReactNode;
  title?: string;
  "aria-label"?: string;
}) {
  const options = Children.toArray(children)
    .filter((child) => isValidElement<Choice>(child))
    .map((element) => ({
      ...element.props,
      value: String(element.props.value ?? element.props.children),
    }));
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const value = controlledValue ?? uncontrolledValue ?? options.find((option) => !option.disabled)?.value;
  const [invalid, setInvalid] = useState(false);
  const selected = options.findIndex(
    (option) => option.value === String(value),
  );
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState<ReturnType<typeof position>>();
  const [active, setActive] = useState(selected);

  useEffect(() => {
    if (!name && !required) return;
    const form = trigger.current?.form;
    function reset() {
      setUncontrolledValue(defaultValue);
      setInvalid(false);
      setOpen(undefined);
    }
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue, name, required]);

  useEffect(() => {
    if (!open) return;
    function close() {
      setOpen(undefined);
    }
    function outside(event: PointerEvent) {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !list.current?.contains(event.target as Node)
      )
        close();
    }
    function scroll(event: Event) {
      const button = trigger.current;
      const target = event.target;
      if (!button || !(target instanceof Node) || !target.contains(button)) return;
      if (target instanceof Element) {
        const clip = target.getBoundingClientRect();
        const rect = button.getBoundingClientRect();
        if (rect.bottom <= clip.top || rect.top >= clip.bottom) {
          close();
          return;
        }
      }
      setOpen(position());
    }
    window.addEventListener("pointerdown", outside);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", scroll, true);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [!!open, menuMinWidth]);
  useEffect(() => {
    const popup = list.current;
    const option = popup?.children[active];
    if (!open || !popup || !option) return;
    const bounds = popup.getBoundingClientRect();
    const item = option.getBoundingClientRect();
    if (item.top < bounds.top) popup.scrollTop -= bounds.top - item.top;
    else if (item.bottom > bounds.bottom) popup.scrollTop += item.bottom - bounds.bottom;
  }, [active, open]);

  function position() {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom - 8;
    const above = rect.top - 8;
    const up = below < 220 && above > below;
    const width = Math.min(window.innerWidth - 16, Math.max(rect.width, menuMinWidth));
    return {
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      width,
      ...(up
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
      maxHeight: Math.min(280, Math.max(32, up ? above : below)),
    };
  }

  function show() {
    setOpen(position());
    setActive(
      selected >= 0 && !options[selected]?.disabled
        ? selected
        : options.findIndex((option) => !option.disabled),
    );
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    setOpen(undefined);
    if (controlledValue === undefined) setUncontrolledValue(option.value);
    if (option.value !== "") setInvalid(false);
    onChange?.(option.value);
    trigger.current?.focus();
  }

  function keydown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (key === "Tab") {
      setOpen(undefined);
      return;
    }
    const keys = [
      "ArrowUp",
      "ArrowDown",
      "Home",
      "End",
      "Enter",
      " ",
      "Escape",
    ];
    if (!keys.includes(key) && !open) return;
    if (key === "Escape" && !open) return;
    event.stopPropagation();
    if (keys.includes(key)) event.preventDefault();
    if (key === "Escape") setOpen(undefined);
    else if (!open) show();
    else if (key === "Enter" || key === " ") choose(active);
    else if (key === "Home" || key === "End") {
      setActive(
        key === "Home"
          ? options.findIndex((option) => !option.disabled)
          : options.map((option) => !option.disabled).lastIndexOf(true),
      );
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      const direction = key === "ArrowDown" ? 1 : -1;
      for (
        let i = active + direction;
        i >= 0 && i < options.length;
        i += direction
      ) {
        if (!options[i].disabled) {
          setActive(i);
          break;
        }
      }
    } else if (key.length === 1) {
      const find = options.findIndex(
        (option) =>
          !option.disabled &&
          String(option.children).toLowerCase().startsWith(key.toLowerCase()),
      );
      if (find >= 0) setActive(find);
    }
  }

  return (
    <>
      <button
        id={buttonId}
        type="button"
        className={`select-trigger${compactLabel ? " is-compact" : ""}${className ? ` ${className}` : ""}`}
        ref={trigger}
        role="combobox"
        disabled={disabled}
        title={buttonTitle}
        aria-label={label}
        aria-expanded={!!open}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        aria-controls={open ? id : undefined}
        aria-activedescendant={
          open && active >= 0 ? `${id}-${active}` : undefined
        }
        onClick={() => (open ? setOpen(undefined) : show())}
        onKeyDown={keydown}
        onBlur={() => setOpen(undefined)}
      >
        <span className={compactLabel ? "select-compact-icon" : undefined}>
          {compactLabel ?? options[selected]?.children}
        </span>
        <ChevronDown size={13} />
      </button>
      {(name || required) && <input
        type={required ? "text" : "hidden"}
        className={required ? "select-form-value" : undefined}
        name={name}
        value={value ?? ""}
        disabled={disabled}
        required={required}
        tabIndex={-1}
        aria-hidden="true"
        onChange={() => {}}
        onInvalid={(event) => {
          event.preventDefault();
          setInvalid(true);
          trigger.current?.focus();
        }}
      />}
      {invalid && <span id={`${id}-error`} className="select-field-error" role="alert">Choose an option.</span>}
      {open &&
        createPortal(
          <div
            className="select-options"
            role="listbox"
            aria-label={label ?? buttonTitle ?? "Options"}
            ref={list}
            id={id}
            style={open}
          >
            {options.map((option, index) => (
              <div
                id={`${id}-${index}`}
                className={index === active ? "active" : undefined}
                key={option.value}
                role="option"
                aria-selected={selected === index}
                aria-disabled={option.disabled || undefined}
                onPointerMove={() => !option.disabled && setActive(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
                onContextMenu={onOptionContext && !option.disabled ? (event) => {
                  event.preventDefault();
                  setOpen(undefined);
                  onOptionContext(option.value);
                } : undefined}
              >
                <span>{option.children}</span>
                {selected === index && <Check size={13} />}
              </div>
            ))}
          </div>,
          trigger.current?.closest('[role="dialog"][aria-modal="true"]') ?? document.body,
        )}
    </>
  );
}
