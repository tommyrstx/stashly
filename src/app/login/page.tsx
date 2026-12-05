import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in · Stashly" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="mb-8 flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-[10px] bg-accent text-xl font-extrabold text-black">S</span>
        <span className="text-2xl font-bold tracking-tight">Stashly</span>
      </div>
      <LoginForm linkFailed={error === "link"} />
    </main>
  );
}
