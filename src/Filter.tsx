import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { norm } from "./data";
import "./filter.css";

type Option = { value: string; label: string };
type Props = {
  label: string;
  all: string;
  value: string;
  options: (string | Option)[];
  change: (value: string) => void;
};

export function Filter({ label, all, value, options, change }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const list = [
    { value: "", label: all },
    ...options.map((o) => (typeof o === "string" ? { value: o, label: o } : o)),
  ];
  const selected = Math.max(
    0,
    list.findIndex((o) => o.value === value),
  );
  const [cursor, move] = useState<number | null>(null);
  const open = cursor !== null;
  const buffer = useRef({ text: "", at: 0 });
  function commit(i: number) {
    move(null);
    trigger.current?.focus({ preventScroll: true });
    change(list[i].value);
  }
  useLayoutEffect(() => {
    if (!open) {
      buffer.current.text = "";
      return;
    }
    const btn = trigger.current!,
      popup = menu.current!;
    const place = () => {
      const box = btn.getBoundingClientRect();
      const w = Math.min(
        innerWidth - 20,
        Math.max(box.width, innerWidth < 500 ? innerWidth - 24 : 286),
      );
      const below = innerHeight - box.bottom - 14,
        above = box.top - 14;
      const up = below < Math.min(popup.scrollHeight + 2, 320) && above > below;
      Object.assign(popup.style, {
        left: Math.max(10, Math.min(innerWidth - w - 10, box.left)) + "px",
        width: w + "px",
        maxHeight: Math.min(394, Math.max(0, up ? above : below)) + "px",
        top: up ? "auto" : box.bottom + 5 + "px",
        bottom: up ? innerHeight - box.top + 5 + "px" : "auto",
      });
    };
    const outside = (e: Event) => {
      if (!popup.contains(e.target as Node) && !btn.contains(e.target as Node))
        move(null);
    };
    place();
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("scroll", place, true);
    };
  }, [open]);
  useLayoutEffect(() => {
    if (cursor !== null)
      menu.current?.children[cursor]?.scrollIntoView({ block: "nearest" });
  }, [cursor]);
  return (
    <>
      <button
        className="atlas-filter"
        type="button"
        ref={trigger}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        aria-activedescendant={open ? id + "-" + cursor : undefined}
        title={list[selected].label}
        data-applied={!!value}
        onClick={() => move(open ? null : selected)}
        onKeyDown={(e) => {
          const key = e.key;
          if (key === "Tab") {
            move(null);
            return;
          }
          if (key === "Escape" && !open) return;
          const i = cursor ?? selected;
          if (key === "Escape") move(null);
          else if (key === "Enter" || key === " ") {
            if (open) commit(i);
            else move(selected);
          } else if (key === "ArrowDown" || key === "ArrowUp")
            move(
              Math.max(
                0,
                Math.min(list.length - 1, i + (key === "ArrowDown" ? 1 : -1)),
              ),
            );
          else if (key === "Home" || key === "End")
            move(key === "Home" ? 0 : list.length - 1);
          else if (
            key.length === 1 &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey &&
            norm(key)
          ) {
            const at = performance.now();
            const text =
              (at - buffer.current.at < 750 ? buffer.current.text : "") +
              norm(key);
            buffer.current = { text, at };
            const match = list.findIndex((o) => norm(o.label).startsWith(text));
            if (match >= 0) move(match);
          } else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <span>{list[selected].label}</span>
        <ChevronDown size={14} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            className="atlas-options"
            id={id}
            role="listbox"
            aria-label={label}
          >
            {list.map((o, i) => (
              <div
                id={id + "-" + i}
                key={o.value}
                role="option"
                aria-selected={i === selected}
                data-highlight={cursor === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commit(i)}
              >
                {o.label}
                {selected === i && <Check size={16} aria-hidden />}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
