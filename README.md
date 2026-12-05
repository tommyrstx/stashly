# Stashly

A private place to save links: **Wishlist**, **Places** (from Google Maps) and a PIN-locked **Vault**.
Works on desktop and as a home-screen web app on iPhone. Built with Next.js, Supabase and Vercel, all on free tiers.

## How it works

- **Save a link:** tap **+** (phone) or press **⌘V** anywhere (desktop). Stashly reads the link and picks the section:
  - Google Maps links go to **Places**. Name, address and coordinates come from the link; city and category from OpenStreetMap.
  - Adult sites, and any site you have saved to the Vault before, go to the **Vault**.
  - Shops and product pages go to the **Wishlist**.
  - Anything else: you pick. Moving a site's link to another section teaches it for next time.
- **Nothing is mirrored.** Only text is stored (title, link, preview-image address, coordinates). Images and map tiles load live from their source.
- **Wishlist priority:** Now / Grab / Plan / Someday. A *need by* date within 7 days moves an item into Now.
- **Vault:** 6-digit PIN, checked on the server. Vault links are never sent to the browser while it is locked. It locks after 5 minutes without activity, and 5 wrong tries lock it for 5 minutes. Forgot the PIN? Reset it with your sign-in password.
- **Only you can sign in:** only `ALLOWED_EMAIL` is accepted. The first sign-in is by an emailed link (or code); then set a password in Settings and use it everywhere, including the iPhone home-screen app. Every row in the database is also locked to your user with row level security.

## Setup

### 1. Supabase (database + sign-in)

1. Create a free project at [supabase.com](https://supabase.com).
2. **SQL Editor** → paste the contents of [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
3. **Authentication → URL Configuration**: set **Site URL** to your Vercel address and add `https://<your-app>.vercel.app/**` to **Redirect URLs**.
4. Optional: **Authentication → Emails → Templates → Magic Link**: add `{{ .Token }}` to the message to also get a typeable code.
5. **Project Settings → API Keys**: copy the **Project URL** and the **publishable key**.

### 2. Vercel (hosting)

1. Import this GitHub repo at [vercel.com/new](https://vercel.com/new).
2. Add these **Environment Variables** (see [`.env.example`](.env.example)):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL from step 1.4 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key from step 1.4 |
   | `ALLOWED_EMAIL` | Your email address |
   | `VAULT_SECRET` | A long random string (`openssl rand -hex 32`) |
   | `CRON_SECRET` | Another random string (`openssl rand -hex 16`) |

3. Deploy, open the site on your computer, sign in with the emailed link, and set a password in **Settings**.
4. Optionally turn off **Authentication → Sign In / Providers → Allow new users to sign up** for an extra lock.

A daily Vercel Cron job (`vercel.json`) pings the database so the free Supabase project never pauses.

### 3. iPhone

Open your Vercel address in **Safari** → **Share** → **Add to Home Screen**, then sign in with your email and password.

## Development

```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev                  # http://localhost:3000
npm test                     # unit tests for link detection and parsing
```

Note: Supabase's built-in email sender only allows a few emails per hour, which is plenty for one person.
