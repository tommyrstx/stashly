"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendLoginCode, verifyLoginCode } from "@/app/actions";
import { PrimaryButton } from "@/components/Sheet";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (step === "email") {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          start(async () => {
            const res = await sendLoginCode(email);
            if (!res.ok) return setError(res.error);
            setStep("code");
          });
        }}
        className="flex flex-col gap-3"
      >
        <h1 className="text-xl font-bold">Sign in</h1>
        <p className="text-sm text-muted">We&apos;ll email you a sign-in code.</p>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          aria-label="Email"
          className="mt-2 h-12 rounded-xl border border-line bg-surface px-3 outline-none"
        />
        {error && <p className="text-sm text-now">{error}</p>}
        <PrimaryButton type="submit" disabled={pending || !email}>
          {pending ? "Sending…" : "Email me a code"}
        </PrimaryButton>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await verifyLoginCode(code);
          if (!res.ok) return setError(res.error);
          router.replace("/wishlist");
          router.refresh();
        });
      }}
      className="flex flex-col gap-3"
    >
      <h1 className="text-xl font-bold">Check your email</h1>
      <p className="text-sm text-muted">Enter the code we sent to {email}.</p>
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
        placeholder="Code"
        aria-label="Code"
        className="mt-2 h-12 rounded-xl border border-line bg-surface px-3 text-center text-xl tracking-[0.3em] outline-none"
      />
      {error && <p className="text-sm text-now">{error}</p>}
      <PrimaryButton type="submit" disabled={pending || code.length < 6}>
        {pending ? "Checking…" : "Sign in"}
      </PrimaryButton>
      <button type="button" onClick={() => setStep("email")} className="h-11 text-sm text-muted">
        Use a different email
      </button>
    </form>
  );
}
