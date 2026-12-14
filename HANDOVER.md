# Stashly: handover

Private link saver for one person (the owner). Live at **https://stashly-7hoq.vercel.app**, used mostly as an
iPhone home-screen web app, also on desktop. Three sections: **Wishlist**, **Places**, **Vault** (adult links,
PIN-locked). The owner is not a developer: explain in plain words and ask before big UI changes; they like
seeing design previews first (see "Design canvas").

## Stack and where things live

| What | Where |
|---|---|
| Code | `tommyrstx/stashly`, branch `claude/cool-knuth-m01tgw` (the repo's only and default branch) |
| App | Next.js 16 App Router + Tailwind 4, TypeScript. Read `node_modules/next/dist/docs/` before Next APIs (see AGENTS.md); middleware is `src/proxy.ts` |
| Hosting | Vercel project `stashly-7hoq` (id `prj_aVW5sjVO4HYwWVAld0Ope5xUOfL2`), team `team_WTM9nAkU6udIkGt26hKWYpUw`, functions in `sin1` |
| Database, auth, storage | Supabase project `stashly` (id `bygabwppmofcftnsonlx`, Singapore). Schema in `supabase/schema.sql` |
| Design canvas | https://claude.ai/artifact/Vz5xMA5B7sB7PDYfXhGqC8 (all mockups: screens, icons, Wishlist v2, layout options) |

### Deploying (important quirk)
Vercel's production branch is set to `main`, which doesn't exist, so a push only makes a **preview**.
To go live, after pushing, create a production deployment for the pushed commit (Vercel MCP `create_deployment`
with `target: "production"` and `gitSource {type: github, org: tommyrstx, repo: stashly, ref: claude/cool-knuth-m01tgw, sha}`),
then wait for `READY`. Creating a `main` branch would fix this, but only with the owner's OK.

### Environment variables (Vercel; values are secret, never print them)
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `APP_PASSCODE` (the owner's sign-in passcode;
changing it needs a redeploy), `SUPABASE_USER_PASSWORD` (server-only password of the single Supabase user),
`VAULT_SECRET` (signs the Vault unlock cookie), `CRON_SECRET` (keep-alive cron). `ALLOWED_EMAIL` is unused
(safe to delete).

## How it works

- **Sign-in: passcode only, no email.** `signInWithPasscode` (src/app/actions.ts) checks `APP_PASSCODE`, then signs
  in to Supabase as the single user `owner@stashly.invalid` with `SUPABASE_USER_PASSWORD`. Wrong passcodes are
  counted in table `login_throttle` via SQL functions `login_gate` / `login_record`: 5 in a row lock 15 minutes.
  `requireUser()` rejects any other user. All tables use row level security (`user_id = auth.uid()`).
- **Saving a link:** `previewLink` → `buildPreview` (src/lib/preview.ts) reads Open Graph tags server-side with
  SSRF-safe fetching (src/lib/net.ts), follows short links (src/lib/sharelink.ts), reads name/price from shared text,
  and picks a section (src/lib/detect.ts): Google Maps → Places; adult sites or sites previously saved to the Vault
  → Vault; shops / product pages → Wishlist; it learns from where you saved a site before.
- **Places:** name + coordinates from the Maps URL, city/area/category from OpenStreetMap Nominatim
  (src/lib/places.ts); dark Leaflet map with CARTO tiles. Nothing from Google is copied.
- **Vault:** 6-digit PIN (bcrypt in `settings`), signed httpOnly cookie, auto-locks after 5 min idle, 5 wrong
  PINs lock 5 min; "Forgot PIN" asks for the app passcode. Vault rows are never sent while locked. Platform
  filter is built from the links (src/lib/platform.ts). 102 links were imported from the owner's Notion page.
- **Wishlist:** priorities Now / Grab / Plan / Someday (need-by date within 7 days pulls into Now unless
  `priority_locked`). Owner's own **categories** (table `categories`, 23 of them, managed in Settings) with name-based
  suggestions (src/lib/wishcats.ts). Group by priority/category/none, sort, filter, press-and-hold drag (phone) /
  drag between columns (desktop) with @dnd-kit, Select mode for bulk priority/category/move/delete.
  **Cards are Tokopedia-size:** square pictures, 2-column grid on phone, 188px columns on desktop.
- **Pictures:** Wishlist pictures are copied to Supabase Storage bucket `thumbs` (src/lib/thumbs.ts) because
  Tokopedia's image links expire within an hour. Vault pictures are not copied.
- **Import:** `/import` page + "Copy to Stashly" bookmarklet (src/lib/bookmarklet.ts) that scrolls a Shopee likes /
  Tokopedia wishlist page in the owner's own browser and hands items over in the URL fragment. Re-importing
  refreshes picture and price of existing items. Also accepts any pasted list of links.
- **Keep-alive:** daily Vercel cron hits `/api/keepalive` so the free Supabase project doesn't pause.
- **App icon:** black inbox tray on mint (`src/components/Logo.tsx`, `src/app/icon.tsx`, `apple-icon.tsx`).
- **Look:** dark OLED black + mint `#34D399`, system font. Tokens in `src/app/globals.css`.

## Checks before shipping
`npx tsc --noEmit`, `npx eslint src`, `npx vitest run` (unit tests in `src/lib/lib.test.ts`),
`npx next build` (needs dummy `NEXT_PUBLIC_SUPABASE_*` env). For UI checks, a temporary `src/app/devtest` page plus
adding `/devtest` to `PUBLIC_PATHS` in `src/proxy.ts` works; remove both afterwards.

## Known limits and decisions
- Tokopedia blocks server-side page reads, so items saved from the **phone** often have no picture. Decided
  **not** to spoof chat-app crawler user agents. Pictures come via the bookmarklet import, or "Refresh details"
  in the edit sheet.
- The GitHub repo is public (no secrets in it).
- Supabase email templates are untouched; no email is used anywhere.

## Open items / ideas not done yet
- Google Maps saved lists import: plan is Google Takeout ("Saved", delivered to Drive) → read via the Drive
  connector → geocode → insert into Places. Owner hasn't exported yet.
- iOS Shortcut for sharing straight into Stashly (the app supports `?add=<url>`).
- Reordering categories; creator/tag filters for the Vault ("later" per owner).
- Optionally create a `main` branch so pushes go live automatically.
