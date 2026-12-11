// Try the extractor on real links from your computer (no Supabase needed):
//   bun scripts/try.ts https://github.com/supabase/supabase https://youtu.be/dQw4w9WgXcQ
//   (or with Node 22+: node --experimental-strip-types scripts/try.ts <urls>)
import dns from "node:dns";
import { getLinkPreview } from "../supabase/functions/link-preview/extract.ts";

const resolveHost = async (h: string) => (await dns.promises.lookup(h, { all: true })).map((a) => a.address);
const urls = process.argv.slice(2);
if (!urls.length) {
  console.log("Usage: bun scripts/try.ts <url> [more urls...]");
  process.exit(1);
}
for (const url of urls) {
  const t = Date.now();
  try {
    const p = await getLinkPreview(url, { resolveHost, githubToken: process.env.GITHUB_TOKEN });
    console.log(`\n✅ ${url}  (${Date.now() - t} ms)\n` + JSON.stringify(p, null, 2));
  } catch (e) {
    console.log(`\n⛔ ${url}  (${Date.now() - t} ms) ->`, (e as { code?: string }).code, (e as Error).message);
  }
}
