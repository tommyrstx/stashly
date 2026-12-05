import { LogoMark } from "@/components/Logo";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Stashly" };

export default function LoginPage() {
  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="mb-8 flex items-center gap-2.5">
        <LogoMark size={36} radius={10} />
        <span className="text-2xl font-bold tracking-tight">Stashly</span>
      </div>
      <LoginForm />
    </main>
  );
}
