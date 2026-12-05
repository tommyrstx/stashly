"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendLoginCode, signInWithPassword, verifyLoginCode } from "@/app/actions";
import { PrimaryButton } from "@/components/Sheet";

const input = "h-12 rounded-xl border border-line bg-surface px-3 outline-none";

export function LoginForm({ linkFailed }: { linkFailed: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"password" | "email" | "code">("password");
  const [error, setError] = useState<string | null>(
    linkFailed ? "That sign-in link didn't work here. Open it in the browser you requested it from, or use your password." : null,
  );
  const [pending, start] = useTransition();

  const done = () => {
    router.replace("/wishlist");
    router.refresh();
  };

  if (mode === "code") {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          start(async () => {
            const res = await verifyLoginCode(code);
            if (!res.ok) return setError(res.error);
            done();
          });
        }}
        className="flex flex-col gap-3"
      >
        <h1 className="text-xl font-bold">Check your email</h1>
        <p className="text-sm text-muted">
          Enter the code from the email, or click its link in this browser.
        </p>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
          placeholder="Code"
          aria-label="Code"
          className={`${input} mt-2 text-center text-xl tracking-[0.3em]`}
        />
        {error && <p className="text-sm text-now">{error}</p>}
        <PrimaryButton type="submit" disabled={pending || code.length < 6}>
          {pending ? "Checking…" : "Sign in"}
        </PrimaryButton>
        <button type="button" onClick={() => setMode("password")} className="h-11 text-sm text-muted">
          Back
        </button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          if (mode === "password") {
            const res = await signInWithPassword(email, password);
            if (!res.ok) return setError(res.error);
            return done();
          }
          const res = await sendLoginCode(email);
          if (!res.ok) return setError(res.error);
          setMode("code");
        });
      }}
      className="flex flex-col gap-3"
    >
      <h1 className="text-xl font-bold">Sign in</h1>
      <input
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Email"
        aria-label="Email"
        className={`${input} mt-2`}
      />
      {mode === "password" && (
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          aria-label="Password"
          className={input}
        />
      )}
      {error && <p className="text-sm text-now">{error}</p>}
      <PrimaryButton type="submit" disabled={pending || !email || (mode === "password" && !password)}>
        {pending ? "One moment…" : mode === "password" ? "Sign in" : "Email me a sign-in link"}
      </PrimaryButton>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setMode(mode === "password" ? "email" : "password");
        }}
        className="h-11 text-sm text-muted"
      >
        {mode === "password" ? "No password yet? Sign in by email" : "Use password instead"}
      </button>
    </form>
  );
}
