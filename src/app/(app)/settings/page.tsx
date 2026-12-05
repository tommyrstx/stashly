import { SettingsView } from "@/components/SettingsView";
import { getPinState } from "@/lib/items";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Settings · Stashly" };

export default async function SettingsPage() {
  const { user } = await requireUser();
  const { hasPin } = await getPinState();
  return <SettingsView email={user.email ?? ""} hasPin={hasPin} />;
}
