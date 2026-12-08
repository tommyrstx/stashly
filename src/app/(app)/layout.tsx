import { AppShell } from "@/components/AppShell";
import { listCategories, sectionCounts } from "@/lib/items";
import { requireUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const [counts, categories] = await Promise.all([sectionCounts(), listCategories()]);
  return (
    <AppShell counts={counts} categories={categories}>
      {children}
    </AppShell>
  );
}
