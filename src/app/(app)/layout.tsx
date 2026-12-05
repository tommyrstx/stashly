import { AppShell } from "@/components/AppShell";
import { sectionCounts } from "@/lib/items";
import { requireUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const counts = await sectionCounts();
  return <AppShell counts={counts}>{children}</AppShell>;
}
