# Linkly – link preview API

Paste a link in, get a preview card out.

```
GET  /functions/v1/link-preview?url=https://youtu.be/dQw4w9WgXcQ
POST /functions/v1/link-preview   { "url": "https://youtu.be/dQw4w9WgXcQ", "scan": true }
```

Every request needs the project's anon (publishable) key in an `apikey` header, and the app also sends a random `x-device-id`.

<!-- Example of the response shape (values are illustrative) -->
```json
{
  "url": "https://youtu.be/dQw4w9WgXcQ",
  "finalUrl": "https://youtu.be/dQw4w9WgXcQ",
  "domain": "youtu.be",
  "title": "Rick Astley - Never Gonna Give You Up",
  "description": "The official video for …",
  "image": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
  "favicon": "https://www.youtube.com/s/desktop/…/favicon_144x144.png",
  "siteName": "YouTube",
  "type": "video",
  "author": "Rick Astley",
  "publishedAt": null,
  "themeColor": null,
  "tags": ["video", "youtube", "rick", "astley"],
  "source": "youtube-oembed+html",
  "partial": false,
  "safety": {
    "verdict": "safe",
    "reasons": [],
    "adult": false,
    "display": null,
    "finalUrl": "https://youtu.be/dQw4w9WgXcQ",
    "pending": false
  }
}
```

`title` and `favicon` are **always** filled, so the app can always draw a card.
If a site blocks us, you still get `200` with `partial: true` and a `warning`. Saving a link should never fail just because a site is unfriendly.
Only bad input gets an error (`400`): `INVALID_URL`, or `BLOCKED_ADDRESS` for private or local addresses.
A missing or wrong `apikey` gets `401`, and more than 60 previews in an hour from one device get `429`.

`safety` is `null` when the request sends `"scan": false` (the app's "Check links for safety" setting is off).

## How it works (plain version)

1. **Clean the link.** Add `https://` if it's missing, drop `#anchors`, and refuse anything that isn't a normal web address.
2. **Safety check.** Look up where the address really points. Refuse `localhost`, home or office network addresses, and cloud-internal addresses, so nobody can use our server to peek inside private networks (an attack called SSRF). Every redirect is checked again.
3. **Two lookups at once:**
   - **Site helpers** for sites that are hard to read: YouTube, GitHub (API, plus repo topics as tags), X, Instagram, Figma, Dribbble/Behance, Pinterest, Vimeo, Spotify.
   - **Read the page.** Download only the page's `<head>` (max 1 MB, 8 seconds total) and read its preview tags in this order: Open Graph (`og:title`, `og:image`…), then Twitter Card tags, then the plain `<title>`, meta description and favicon.
4. **Merge.** Site-helper data wins and the page fills the gaps. If there's still no image, ask the site's oEmbed endpoint if it has one.
5. **Suggest tags (max 6):** the kind of site (github → `code`, dribbble → `design`), the kind of content (`article`, `video`), tags the site provides (keywords, GitHub topics), then the strongest words in the title.

## Link safety (plain version)

Every link gets a **verdict**: `safe`, `warning`, `danger` or `unknown`, with plain-language `reasons`, and a separate `adult` flag.
The verdict is stored once per final URL in the `link_checks` table and shared by everyone who saves that link.

1. **Shape rules** (`safety.ts`): a bare IP address, an `@` before the site name (`bank.com@evil.com`), a very long subdomain, look-alike letters (punycode, `xn--`), or a spammy ending such as `.tk` or `.zip`. Each one gives a **warning**, never a danger, because real sites trip them too.
2. **Short links** (bit.ly, t.co, tinyurl…) are followed to where they land, with the same private-network protection as previews. The verdict is about the real site, and `display` reads `"bit.ly → realsite.com"`.
3. **Google Web Risk** (the commercial version of Safe Browsing; Safe Browsing itself is non-commercial only). A match is a **danger**. A result less than 24 hours old in `link_checks` is reused instead of asking again.
4. **Adult**: Cloudflare's family resolver (1.1.1.3) blocks malware *and* adult sites, its security resolver (1.1.1.2) only malware. Blocked by the first but not the second means `adult: true`. Blocked by both gives a warning. The `adult_domains` table adds our own list (a row for `example.com` covers its subdomains). Adult never makes a link dangerous.
5. **Fast answer, slow finish.** link-preview checks within its 8 seconds. Whatever doesn't answer in time goes on the `link_checks` queue (Supabase Queues), and `pending` is `true`. pg_cron calls the `link-enrich` function every minute while the queue has work.
6. **Rechecks.** Each night pg_cron queues the links that are due: warnings and dangers daily, new links weekly for their first month, older links monthly.
7. **Push.** When a recheck turns a saved link dangerous, its owners get a push notification. The `push_tokens` table holds each phone's Expo push token. pg_cron also sends the Sunday review (9:00 in each phone's time zone) and per-link reminders through Expo's push service. These read the server's `links` table, which the app doesn't fill yet; until it does, the app still plans those notifications on the phone.

**What leaves our server:** Google gets the link's final URL; Cloudflare gets only its hostname. Neither gets a user id, email or anything else about the person.

### Setting it up

```bash
supabase secrets set WEB_RISK_API_KEY=...       # Google Cloud: enable the Web Risk API, create an API key restricted to it
supabase secrets set ENRICH_SECRET=<long random string>
```

Then in the SQL editor, so pg_cron can call link-enrich:

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
select vault.create_secret('<the same long random string>', 'enrich_secret');
```

Without `WEB_RISK_API_KEY` everything still works, but verdicts are `unknown` unless a shape rule or Cloudflare finds something.

## Files

| File | What it does |
|---|---|
| `supabase/functions/link-preview/index.ts` | The web endpoint (Supabase Edge Function) |
| `…/handler.ts` | The endpoint's logic: API key, rate limit, preview and safety check side by side |
| `…/check.ts` | The safety verdict: short links, Web Risk, Cloudflare DNS, recheck schedule |
| `…/server.ts` | Deno-only parts shared with link-enrich: DNS and the database |
| `…/extract.ts` | `getLinkPreview(url)`: the main function |
| `…/html.ts` | Reads tags from the HTML |
| `…/special.ts` | YouTube, GitHub, X, Instagram, Figma, Dribbble, Pinterest, Vimeo, Spotify |
| `…/tags.ts` | Tag suggestions |
| `…/safety.ts` | URL cleaning, private-network blocking, and the shape rules |
| `…/fetcher.ts` | Safe download: redirects, time limit, size limit |
| `supabase/functions/link-enrich/` | Finishes queued safety checks and rechecks |
| `supabase/functions/delete-account/` | Deletes the caller's account; their links and folders cascade |
| `supabase/migrations/` | Tables `links`, `folders`, `link_folders` (row level security); `link_checks`, `adult_domains`, `preview_hits`, `push_tokens`; the queue and pg_cron jobs |
| `tests/` | 52 automated tests (`bun test`); `bun run typecheck` needs [Deno](https://deno.com) |
| `scripts/try.ts` | Try real links from your terminal |

## Try it on your computer

You need [Bun](https://bun.sh) (or Node 22+).

```bash
bun test                                   # automated tests
bun scripts/try.ts https://dribbble.com/shots/... https://youtu.be/...
# Node instead: node --experimental-strip-types scripts/try.ts <urls>
```

## Run and deploy on Supabase

```bash
npm i -g supabase            # or: brew install supabase/tap/supabase
supabase login
supabase link --project-ref <your-project-ref>   # found in Supabase dashboard → Project Settings

supabase functions serve link-preview --no-verify-jwt   # local test at http://localhost:54321/functions/v1/link-preview
supabase db push --remote                                #  create the tables
supabase functions deploy                                # put link-preview, link-enrich and delete-account live
```

Optional secrets for better results:

```bash
supabase secrets set GITHUB_TOKEN=ghp_...   # raises GitHub's limit from 60 to 5,000 lookups/hour
supabase secrets set FIGMA_TOKEN=figd_...   # lets private-ish Figma files show their real title and thumbnail
```

## Calling it from the Expo app

```ts
const { data, error } = await supabase.functions.invoke("link-preview", { body: { url } });
// data.title, data.image, data.description, data.favicon, data.tags
```

## Known limits and next steps

- **Instagram and X** often hide images from servers. Expect the title and author, with the image sometimes missing. Show `favicon` + `themeColor` as the card fallback.
- **Cache results** in a `link_previews` table, keyed by `finalUrl`, so the same link isn't fetched twice. This is the next step once the database exists.
- **Smarter tags:** later, send the title and description to an AI model for more human tags (e.g. "onboarding", "fintech"). The rules here are free and instant, and that would be an upgrade.
- **URLhaus** (abuse.ch's malware URL feed) would be a free second opinion next to Web Risk, loaded nightly into a table. Not built yet.
- DNS checks run before each request. A very determined attacker could still switch DNS between the check and the fetch (DNS rebinding). That is fine for an app like this, and we can add a fetch-by-IP proxy later if needed.
