import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component, where cookies are read-only. The proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * The app's single database account. It is only an internal sign-in name: the ".invalid"
 * domain can never receive mail, so no email is ever sent or stored.
 */
export const ACCOUNT_LOGIN = "owner@stashly.invalid";

/** The signed-in owner, or a redirect to the login page. Anyone else is signed out. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) redirect("/login");
  if (user.email?.toLowerCase() !== ACCOUNT_LOGIN) {
    await supabase.auth.signOut();
    redirect("/login");
  }
  return { supabase, user };
});
