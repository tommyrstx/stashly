import { createClient } from "@supabase/supabase-js";

/** Vercel Cron calls this daily so the free Supabase project never pauses from inactivity. */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
  // Row level security returns nothing to an anonymous caller, but the query still counts as activity.
  const { error } = await supabase.from("items").select("id", { head: true, count: "exact" });
  return Response.json({ ok: !error });
}
