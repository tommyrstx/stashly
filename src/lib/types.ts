export type Section = "wishlist" | "places" | "vault";
export type Priority = "now" | "grab" | "plan" | "someday";

export const SECTIONS: Section[] = ["wishlist", "places", "vault"];
export const PRIORITIES: Priority[] = ["now", "grab", "plan", "someday"];

export const PRIORITY_INFO: Record<Priority, { label: string; hint: string; color: string }> = {
  now: { label: "Now", hint: "Important · urgent", color: "#FB7185" },
  grab: { label: "Grab", hint: "Urgent · nice to have", color: "#FBBF24" },
  plan: { label: "Plan", hint: "Important · can wait", color: "#60A5FA" },
  someday: { label: "Someday", hint: "Not urgent · not important", color: "#A3A3A3" },
};

export const PLACE_CATEGORIES = [
  "Dining",
  "Coffee shop",
  "Bars",
  "Dessert",
  "Attractions",
  "Nature",
  "Shopping",
  "Stays",
  "Other",
] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

export interface Item {
  id: string;
  section: Section;
  url: string;
  title: string;
  description: string | null;
  image_url: string | null;
  site_name: string | null;
  domain: string | null;
  price: string | null;
  priority: Priority | null;
  need_by: string | null;
  category: string | null;
  city: string | null;
  area: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  platform: string | null;
  category_id: string | null;
  priority_locked: boolean;
  created_at: string;
}

/** One of your own Wishlist categories. */
export interface Category {
  id: string;
  name: string;
  position: number;
}

/** What the app learns from a link before it is saved. */
export interface LinkPreview {
  url: string;
  section: Section | null;
  reason: string | null;
  title: string;
  description: string | null;
  image_url: string | null;
  site_name: string | null;
  domain: string;
  price: string | null;
  platform: string | null;
  category: string | null;
  city: string | null;
  area: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
}
