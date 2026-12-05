import { PinPad } from "@/components/PinPad";
import { VaultView } from "@/components/VaultView";
import { getPinState, isVaultUnlocked, listItems } from "@/lib/items";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Stashly" };

export default async function VaultPage() {
  const { user } = await requireUser();
  const { hasPin, lockedOut } = await getPinState();
  if (!hasPin) return <PinPad key="create" mode="create" lockedOut={false} />;
  if (!(await isVaultUnlocked(user.id))) return <PinPad key="unlock" mode="unlock" lockedOut={lockedOut} />;
  return <VaultView items={await listItems("vault")} />;
}
