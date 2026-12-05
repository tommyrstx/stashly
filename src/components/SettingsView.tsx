"use client";

import { useState, useTransition } from "react";
import { changePin, setPassword, signOut } from "@/app/actions";
import { PageHeader } from "./PageHeader";
import { PrimaryButton } from "./Sheet";

export function SettingsView({ email, hasPin }: { email: string; hasPin: boolean }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [pw, setPw] = useState("");
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

  return (
    <div className="max-w-lg">
      <PageHeader title="Settings" />

      <section className="mt-6 rounded-2xl bg-surface p-4">
        <h2 className="text-[13px] font-semibold tracking-wider text-muted uppercase">Account</h2>
        <p className="mt-2 text-[15px]">{email}</p>
        <p className="mt-1 text-[13px] text-muted">Only this email can sign in.</p>
        <form action={signOut} className="mt-4">
          <button className="h-11 w-full rounded-xl border border-line-strong text-[15px] font-semibold">Sign out</button>
        </form>
      </section>

      <section className="mt-4 rounded-2xl bg-surface p-4">
        <h2 className="text-[13px] font-semibold tracking-wider text-muted uppercase">Sign-in password</h2>
        <p className="mt-2 text-[13px] text-muted">Use this to sign in on your iPhone home-screen app.</p>
        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await setPassword(pw);
              setPwMsg(res.ok ? { ok: true, text: "Password saved" } : { ok: false, text: res.error });
              if (res.ok) setPw("");
            });
          }}
        >
          <input
            type="password"
            autoComplete="new-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="New password (8+ characters)"
            aria-label="New password"
            className="h-12 rounded-xl border border-line bg-bg px-3 outline-none"
          />
          {pwMsg && <p className={`text-sm ${pwMsg.ok ? "text-accent" : "text-now"}`}>{pwMsg.text}</p>}
          <PrimaryButton type="submit" disabled={pending || pw.length < 8}>
            Save password
          </PrimaryButton>
        </form>
      </section>

      <section className="mt-4 rounded-2xl bg-surface p-4">
        <h2 className="text-[13px] font-semibold tracking-wider text-muted uppercase">Vault PIN</h2>
        {hasPin ? (
          <form
            className="mt-3 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await changePin(current, next);
                setMsg(res.ok ? { ok: true, text: "PIN changed" } : { ok: false, text: res.error });
                if (res.ok) {
                  setCurrent("");
                  setNext("");
                }
              });
            }}
          >
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={current}
              onChange={(e) => setCurrent(digits(e.target.value))}
              placeholder="Current PIN"
              aria-label="Current PIN"
              className="h-12 rounded-xl border border-line bg-bg px-3 tracking-[0.3em] outline-none"
            />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={next}
              onChange={(e) => setNext(digits(e.target.value))}
              placeholder="New 6-digit PIN"
              aria-label="New PIN"
              className="h-12 rounded-xl border border-line bg-bg px-3 tracking-[0.3em] outline-none"
            />
            {msg && <p className={`text-sm ${msg.ok ? "text-accent" : "text-now"}`}>{msg.text}</p>}
            <PrimaryButton type="submit" disabled={pending || current.length !== 6 || next.length !== 6}>
              Change PIN
            </PrimaryButton>
          </form>
        ) : (
          <p className="mt-2 text-[15px] text-muted">Open the Vault to create your PIN.</p>
        )}
        <p className="mt-3 text-[13px] text-muted">The Vault locks itself after 5 minutes without activity.</p>
      </section>
    </div>
  );
}
