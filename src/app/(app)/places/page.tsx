import { PlacesView } from "@/components/PlacesView";
import { listItems } from "@/lib/items";

export const metadata = { title: "Places · Stashly" };

export default async function PlacesPage() {
  return <PlacesView items={await listItems("places")} />;
}
