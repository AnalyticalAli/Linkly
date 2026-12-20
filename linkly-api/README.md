# Linkly – link preview API

Paste a link in, get a preview card out.

```
GET  /functions/v1/link-preview?url=https://youtu.be/dQw4w9WgXcQ
POST /functions/v1/link-preview   { "url": "https://youtu.be/dQw4w9WgXcQ" }
```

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
  "partial": false
}
```

`title` and `favicon` are **always** filled, so the app can always draw a card.
If a site blocks us, you still get `200` with `partial: true` and a `warning`. Saving a link should never fail just because a site is unfriendly.
Only bad input gets an error (`400`): `INVALID_URL`, or `BLOCKED_ADDRESS` for private or local addresses.

## How it works (plain version)

1. **Clean the link.** Add `https://` if it's missing, drop `#anchors`, and refuse anything that isn't a normal web address.
2. **Safety check.** Look up where the address really points. Refuse `localhost`, home or office network addresses, and cloud-internal addresses, so nobody can use our server to peek inside private networks (an attack called SSRF). Every redirect is checked again.
3. **Two lookups at once:**
   - **Site helpers** for sites that are hard to read: YouTube, GitHub (API, plus repo topics as tags), X, Instagram, Figma, Dribbble/Behance, Pinterest, Vimeo, Spotify.
   - **Read the page.** Download only the page's `<head>` (max 1 MB, 8 seconds total) and read its preview tags in this order: Open Graph (`og:title`, `og:image`…), then Twitter Card tags, then the plain `<title>`, meta description and favicon.
4. **Merge.** Site-helper data wins and the page fills the gaps. If there's still no image, ask the site's oEmbed endpoint if it has one.
5. **Suggest tags (max 6):** the kind of site (github → `code`, dribbble → `design`), the kind of content (`article`, `video`), tags the site provides (keywords, GitHub topics), then the strongest words in the title.

## Files

| File | What it does |
|---|---|
| `supabase/functions/link-preview/index.ts` | The web endpoint (Supabase Edge Function) |
| `…/extract.ts` | `getLinkPreview(url)`: the main function |
| `…/html.ts` | Reads tags from the HTML |
| `…/special.ts` | YouTube, GitHub, X, Instagram, Figma, Dribbble, Pinterest, Vimeo, Spotify |
| `…/tags.ts` | Tag suggestions |
| `…/safety.ts` | URL cleaning and private-network blocking |
| `…/fetcher.ts` | Safe download: redirects, time limit, size limit |
| `supabase/functions/delete-account/` | Deletes the caller's account; their links and folders cascade |
| `supabase/migrations/` | Tables `links`, `folders`, `link_folders`, with row level security |
| `tests/` | 19 automated tests (`bun test`); `bun run typecheck` needs [Deno](https://deno.com) |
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
supabase functions deploy                                # put link-preview and delete-account live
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
- DNS checks run before each request. A very determined attacker could still switch DNS between the check and the fetch (DNS rebinding). That is fine for an app like this, and we can add a fetch-by-IP proxy later if needed.
