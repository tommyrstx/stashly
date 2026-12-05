"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { createPin, resetPinWithCode, sendPinResetCode, unlockVault } from "@/app/actions";
import { DeleteIcon, LockIcon } from "./icons";
import { PrimaryButton } from "./Sheet";

const LENGTH = 6;

/** The Vault lock screen. `create` asks for a new PIN twice; `unlock` checks it on the server. */
export function PinPad({ mode, lockedOut }: { mode: "create" | "unlock"; lockedOut: boolean }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(lockedOut ? "Too many tries. Try again in a few minutes." : null);
  const [pending, start] = useTransition();
  const [reset, setReset] = useState<"off" | "sent">("off");
  const [code, setCode] = useState("");

  const submit = useCallback(
    (value: string) => {
      if (mode === "create" && first === null) {
        setFirst(value);
        setPin("");
        return;
      }
      if (mode === "create" && first !== value) {
        setFirst(null);
        setPin("");
        setError("PINs didn't match. Start again.");
        return;
      }
      start(async () => {
        const res = mode === "create" ? await createPin(value) : await unlockVault(value);
        if (!res.ok) {
          setError(res.error);
          setPin("");
          return;
        }
        router.refresh();
      });
    },
    [mode, first, router],
  );

  const press = useCallback(
    (d: string) => {
      if (pending) return;
      setError(null);
      setPin((p) => {
        if (p.length >= LENGTH) return p;
        const next = p + d;
        if (next.length === LENGTH) setTimeout(() => submit(next), 80);
        return next;
      });
    },
    [pending, submit],
  );

  // Typing digits on a keyboard works too.
  useEffect(() => {
    if (reset !== "off") return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, reset]);

  const title = mode === "create" ? (first === null ? "Create a Vault PIN" : "Confirm your PIN") : "Vault is locked";
  const subtitle =
    mode === "create" ? (first === null ? "6 digits. You'll enter it to open the Vault." : "Enter the same 6 digits again") : "Enter your 6-digit PIN";

  if (reset === "sent") {
    return (
      <div className="mx-auto mt-16 max-w-sm text-center">
        <h1 className="text-[22px] font-bold">Reset your PIN</h1>
        <p className="mt-1.5 text-[15px] text-muted">We emailed you a code. Enter it to clear your PIN and set a new one.</p>
        <form
          className="mt-6 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await resetPinWithCode(code);
              if (!res.ok) return setError(res.error);
              setReset("off");
              router.refresh();
            });
          }}
        >
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="Code from email"
            aria-label="Code from email"
            className="h-12 rounded-xl border border-line bg-surface px-3 text-center text-lg tracking-[0.3em] outline-none"
          />
          {error && <p className="text-sm text-now">{error}</p>}
          <PrimaryButton type="submit" disabled={pending || code.length < 6}>
            Reset PIN
          </PrimaryButton>
          <button type="button" onClick={() => setReset("off")} className="h-11 text-sm text-muted">
            Back
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center pt-10 text-center md:pt-20">
      <div className="flex size-16 items-center justify-center rounded-full bg-surface text-accent">
        <LockIcon size={28} />
      </div>
      <h1 className="mt-4 text-[22px] font-bold">{title}</h1>
      <p className="mt-1.5 min-h-[22px] text-[15px] text-muted" aria-live="polite">
        {error ? <span className="text-now">{error}</span> : subtitle}
      </p>
      <div aria-label={`${pin.length} of 6 digits entered`} className="mt-7 flex gap-4">
        {Array.from({ length: LENGTH }, (_, i) => (
          <span
            key={i}
            className={`size-3.5 rounded-full border-2 ${i < pin.length ? "border-accent bg-accent" : "border-[#525252]"}`}
          />
        ))}
      </div>
      <div className="mt-11 grid w-[300px] grid-cols-3 gap-y-3.5">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Key key={d} onClick={() => press(d)}>
            {d}
          </Key>
        ))}
        <span />
        <Key onClick={() => press("0")}>0</Key>
        <button
          aria-label="Delete digit"
          onClick={() => setPin((p) => p.slice(0, -1))}
          className="flex size-[76px] items-center justify-center justify-self-center rounded-full text-soft active:bg-surface"
        >
          <DeleteIcon size={26} strokeWidth={1.8} />
        </button>
      </div>
      {mode === "unlock" && (
        <button
          onClick={() =>
            start(async () => {
              const res = await sendPinResetCode();
              if (!res.ok) return setError(res.error);
              setError(null);
              setReset("sent");
            })
          }
          className="mt-3.5 h-11 text-sm text-muted hover:text-ink"
        >
          Forgot PIN?
        </button>
      )}
    </div>
  );
}

function Key({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="size-[76px] justify-self-center rounded-full bg-surface text-[28px] font-medium transition-colors active:bg-line"
    >
      {children}
    </button>
  );
}
