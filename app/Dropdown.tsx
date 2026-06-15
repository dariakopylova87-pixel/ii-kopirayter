"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  placeholder?: string;
};

export default function Dropdown({
  options,
  selected,
  onChange,
  multiple = false,
  placeholder = "Выбрать",
}: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (opt: string) => {
    if (multiple) {
      onChange(
        selected.includes(opt)
          ? selected.filter((s) => s !== opt)
          : [...selected, opt]
      );
    } else {
      onChange([opt]);
      setOpen(false);
    }
  };

  const label = selected.length ? selected.join(", ") : placeholder;

  return (
    <div className="dd" ref={ref} data-open={open}>
      <button
        type="button"
        className="dd-trigger"
        onClick={() => setOpen((o) => !o)}
      >
        <span
          className={`dd-trigger-text${selected.length ? "" : " placeholder"}`}
        >
          {label}
        </span>
        <svg
          className="dd-chev"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="dd-menu" role="listbox">
          {options.map((opt) => {
            const on = selected.includes(opt);
            return (
              <button
                type="button"
                key={opt}
                className="dd-item"
                role="option"
                aria-selected={on}
                onClick={() => pick(opt)}
              >
                <span className="dd-check">
                  {on && (
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </span>
                <span>{opt}</span>
              </button>
            );
          })}
          {multiple && (
            <div
              className="px-2 pt-2 pb-1 text-[12px]"
              style={{
                color: "var(--text-3)",
                borderTop: "1px solid var(--separator)",
                marginTop: 4,
              }}
            >
              Можно выбрать несколько
            </div>
          )}
        </div>
      )}
    </div>
  );
}
