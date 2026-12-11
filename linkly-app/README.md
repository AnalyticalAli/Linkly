# Linkly app

Save, organize and revisit links. Expo (React Native) and TypeScript, with data stored on the phone.

## Run it

```sh
npm install
cp .env.example .env     # where the link-preview API lives
npm run preview-api      # runs ../linkly-api on this machine, in its own terminal (Node 22.18+)
npm run android          # or: npm run ios (needs a Mac)
```

Linkly needs its own build: receiving shares doesn't work in Expo Go.
On the Android emulator, use `http://10.0.2.2:54321` in `.env`, or run `adb reverse tcp:54321 tcp:54321` and keep `127.0.0.1`.

To use the real API, put your Supabase URL and anon key in `.env`. The function requires a JWT, so use the anon key that is one.

## Check it

```sh
npm test
npm run typecheck
```

## Where things are

| Path | What |
| --- | --- |
| `src/app` | Screens: Home, folder, search, weekly review |
| `src/sheets` | Bottom sheets: save, link actions, edit, move, folder |
| `src/ui` | Linkly's own components: link card, folder card, rows, chips |
| `src/components`, `src/primitives`, `src/hooks` | Copied from beUI Native and tuned to the design |
| `src/styles/theme.css` | Design tokens, light and dark |
| `src/data/repository.ts` | Storage. Write a second `Repository` here to add a backend |
| `src/data/preview.ts` | The link-preview API client |

The design spec is in `../design/design.md`.
