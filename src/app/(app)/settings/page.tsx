import { SettingsView } from "@/components/SettingsView";
import { getPinState } from "@/lib/items";

export const metadata = { title: "Settings · Stashly" };

export default async function SettingsPage() {
  const { hasPin } = await getPinState();
  return <SettingsView hasPin={hasPin} />;
}
