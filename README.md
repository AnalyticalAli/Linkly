# Linkly

Save, organize and revisit links.

| Folder | What |
| --- | --- |
| [`linkly-app`](linkly-app) | The Expo (React Native) app |
| [`linkly-api`](linkly-api) | Supabase: database migrations and Edge Functions (`link-preview`, `delete-account`) |
| [`design`](design) | The design spec |

## Set up

Without a Supabase project, the app runs signed-out with everything on the phone: see [`linkly-app/README.md`](linkly-app/README.md#run-it).

With one ([Supabase CLI](https://supabase.com/docs/guides/cli) needed):

```sh
cd linkly-api
supabase login
supabase link --project-ref <project-ref>
supabase db push --remote            # tables and row level security
supabase functions deploy   # link-preview and delete-account
```

Then put the project URL and anon key in `linkly-app/.env` (see `linkly-app/.env.example`) and finish the dashboard steps in [`linkly-app/README.md`](linkly-app/README.md#connect-supabase-database-and-sign-in).

## Checks

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request:

- `linkly-app`: `npm run typecheck`, `npm test`
- `linkly-api`: `bun run typecheck` (Deno), `bun test`

Builds: `linkly-app/eas.json` has a `staging` profile (internal Android APK) and a `production` profile.
