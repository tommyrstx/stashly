import { WishlistView } from "@/components/WishlistView";
import { listItems } from "@/lib/items";

export const metadata = { title: "Wishlist · Stashly" };

export default async function WishlistPage() {
  return <WishlistView items={await listItems("wishlist")} />;
}
