# Linkly app

Save, organize and revisit links. Expo (React Native) and TypeScript. Sign-in uses Supabase Auth. The library is still stored on the phone: the Supabase tables exist, but the app doesn't read or write them yet.

## Run it

```sh
npm install
cp .env.example .env     # where the link-preview API lives
npm run preview-api      # runs ../linkly-api on this machine, in its own terminal (Node 22.18+)
npm run android          # or: npm run ios (needs a Mac)
```

Linkly needs its own build: receiving shares doesn't work in Expo Go.
On the Android emulator, use `http://10.0.2.2:54321` in `.env`, or run `adb reverse tcp:54321 tcp:54321` and keep `127.0.0.1`.

With the `local-dev` key from `.env.example`, the app skips sign-in and runs as before. To use a real Supabase project, follow the next section.

## Connect Supabase (database and sign-in)

You need the [Supabase CLI](https://supabase.com/docs/guides/cli) and a project at [supabase.com](https://supabase.com).

```sh
cd ../linkly-api
supabase login
supabase link --project-ref <project-ref>   # Dashboard → Project Settings → General
supabase db push --remote                    # creates the tables, row level security, queue and pg_cron jobs
supabase functions deploy                   # link-preview, link-enrich and delete-account
```

`delete-account` uses the project's service role key, which Supabase gives every function by itself; don't put it in the app's `.env`.

Put the project's URL and anon key in `linkly-app/.env` (Dashboard → Project Settings → API), then restart Expo with `npx expo start -c` so it reads the new values.

In the Supabase dashboard:

1. **Authentication → Sign In / Providers → Email**: keep it enabled. Turning off "Confirm email" isn't needed.
2. **Authentication → URL Configuration**: set *Site URL* to `linkly://`, and add `linkly://**` to *Redirect URLs* (add `http://localhost:8081/**` too if you use Expo web). Without this, magic links open the Site URL instead of the app.
3. **Authentication → Email Templates**: in both *Magic Link* and *Confirm signup*, add the code, for example `<p>Your code: {{ .Token }}</p>`. The default templates only have the link, and the app's sign-in screen asks for the code.
4. Optional, before real users: **Authentication → Emails → SMTP Settings**. Supabase's built-in sender is rate-limited to a few emails an hour and is only meant for testing.

The magic link only works on the phone that asked for it (PKCE). On another device, type the code instead.

Push notifications (danger alerts, and later the server's reminders) need push credentials in the build: `eas credentials` sets up FCM for Android and an APNs key for iOS. Without them the app still plans its reminders on the phone.

To run everything locally instead (needs Docker): `supabase start` in `../linkly-api`, then use the URL and anon key it prints. Sign-in emails arrive in the local mail viewer it prints (Mailpit/Inbucket).

## Check it

```sh
npm test
npm run typecheck
```

## Where things are

| Path | What |
| --- | --- |
| `src/app` | Screens: Home, folder, search, weekly review, sign-in, and "Open anyway?" for dangerous links |
| `src/sheets` | Bottom sheets: save, link actions, edit, move, folder, reminder, account |
| `src/ui` | Linkly's own components: link card, folder card, rows, chips |
| `src/components`, `src/primitives`, `src/hooks` | Copied from beUI Native and tuned to the design |
| `src/styles/theme.css` | Design tokens, light and dark |
| `src/data/repository.ts` | Storage. Write a second `Repository` here to add a backend |
| `src/data/supabase.ts`, `src/data/auth.ts` | The Supabase client (session kept in the phone's secure store), sign-in, sign-out, account deletion |
| `src/sheets/account-sheet.tsx` | Account and settings (the person button on Home): Hide adult links, Check links for safety, sign out, delete account |
| `src/data/settings.ts` | Those two settings, kept on the phone |
| `../linkly-api/supabase/migrations` | Database tables and row level security |
| `src/data/preview.ts` | The link-preview API client |

The design spec is in `../design/design.md`.
