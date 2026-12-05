"use client";

import { useEffect, useRef } from "react";

/** A bottom sheet on phones and a centred dialog on desktop. Closes on Escape or a tap outside. */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  headerAction,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  headerAction?: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <button aria-label="Close" className="anim-fade absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="anim-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-[22px] bg-surface shadow-[0_-8px_30px_rgba(0,0,0,0.5)] outline-none md:max-w-[480px] md:rounded-[22px]"
      >
        <div className="mx-auto mt-2.5 h-[5px] w-9 rounded-full bg-[#3a3a3a] md:hidden" />
        <div className="flex h-14 shrink-0 items-center justify-between px-5">
          <h2 className="text-xl font-bold">{title}</h2>
          {headerAction ?? (
            <button onClick={onClose} className="h-11 px-1 text-[15px] font-medium text-muted hover:text-ink">
              Cancel
            </button>
          )}
        </div>
        <div className="overflow-y-auto px-5 pb-2">{children}</div>
        {footer && <div className="pb-safe shrink-0 px-5 pt-3">{footer}</div>}
      </div>
    </div>
  );
}

export function SectionLabel({ children, extra }: { children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="mt-5 mb-2 flex items-center gap-2">
      <h3 className="text-[13px] font-semibold tracking-wider text-muted uppercase">{children}</h3>
      {extra}
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
  count,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-[34px] shrink-0 rounded-full px-3.5 text-sm transition-colors ${
        active ? "bg-ink font-semibold text-black" : "border border-line-strong font-medium text-soft hover:border-faint"
      }`}
    >
      {children}
      {count !== undefined && <span className="ml-1 opacity-60">{count}</span>}
    </button>
  );
}

export function PrimaryButton({
  children,
  disabled,
  onClick,
  type = "button",
}: {
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-accent text-base font-semibold text-black transition-opacity disabled:bg-chip disabled:text-faint"
    >
      {children}
    </button>
  );
}
