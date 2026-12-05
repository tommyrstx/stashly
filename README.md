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
- **Vault:** 6-digit PIN, checked on the server. Vault links are never sent to the browser while it is locked. It locks after 5 minutes without activity, and 5 wrong tries lock it for 5 minutes. Forgot the PIN? Reset it with your app passcode.
- **Only you can sign in:** you open the app with a passcode (`APP_PASSCODE`), no email involved. The server then signs in to Supabase as the single user with a long random password (`SUPABASE_USER_PASSWORD`). 5 wrong passcodes lock sign-in for 15 minutes. Every row in the database is also locked to that user with row level security.

## Setup

### 1. Supabase (database)

1. Create a free project at [supabase.com](https://supabase.com).
2. **SQL Editor** → run [`supabase/schema.sql`](supabase/schema.sql).
3. **Authentication → Users → Add user**: create a user with your email and a long random password (`openssl rand -hex 32`). That password goes in `SUPABASE_USER_PASSWORD`.
4. **Project Settings → API Keys**: copy the **Project URL** and the **publishable key**.

### 2. Vercel (hosting)

1. Import this GitHub repo at [vercel.com/new](https://vercel.com/new).
2. Add these **Environment Variables** (see [`.env.example`](.env.example)):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
   | `ALLOWED_EMAIL` | The user's email from step 1.3 |
   | `SUPABASE_USER_PASSWORD` | The user's password from step 1.3 |
   | `APP_PASSCODE` | The passcode you'll type to open the app |
   | `VAULT_SECRET` | A long random string (`openssl rand -hex 32`) |
   | `CRON_SECRET` | Another random string (`openssl rand -hex 16`) |

3. Deploy. Changing `APP_PASSCODE` later needs a redeploy to take effect.

A daily Vercel Cron job (`vercel.json`) pings the database so the free Supabase project never pauses.

### 3. iPhone

Open your Vercel address in **Safari** → **Share** → **Add to Home Screen**, then enter your passcode.

## Development

```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev                  # http://localhost:3000
npm test                     # unit tests for link detection and parsing
```

Note: Supabase's built-in email sender only allows a few emails per hour, which is plenty for one person.
