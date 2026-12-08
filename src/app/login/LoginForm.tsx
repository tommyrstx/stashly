"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { signInWithPasscode } from "@/app/actions";
import { PrimaryButton } from "@/components/Sheet";

export function LoginForm() {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await signInWithPasscode(passcode);
          if (!res.ok) {
            setPasscode("");
            return setError(res.error);
          }
          // Arrived from the "Copy to Stashly" bookmark while signed out: carry its items on to Import.
          const hash = window.location.hash;
          router.replace(hash.startsWith("#stashly=") ? `/import${hash}` : "/wishlist");
          router.refresh();
        });
      }}
      className="flex flex-col gap-3"
    >
      <h1 className="text-xl font-bold">Enter passcode</h1>
      <input
        type="password"
        autoFocus
        autoComplete="current-password"
        value={passcode}
        onChange={(e) => setPasscode(e.target.value)}
        placeholder="Passcode"
        aria-label="Passcode"
        className="mt-2 h-12 rounded-xl border border-line bg-surface px-3 text-center text-lg tracking-[0.2em] outline-none"
      />
      {error && <p className="text-sm text-now">{error}</p>}
      <PrimaryButton type="submit" disabled={pending || !passcode}>
        {pending ? "Checking…" : "Unlock"}
      </PrimaryButton>
    </form>
  );
}
