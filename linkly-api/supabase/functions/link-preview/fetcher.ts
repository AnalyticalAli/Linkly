// fetcher.ts — downloads a page safely: checks every redirect hop,
// stops after a time limit, and never reads more than a set number of bytes.

import { assertSafeUrl, type HostResolver, PreviewError } from "./safety.ts";

export const BOT_UA = "Mozilla/5.0 (compatible; LinklyBot/1.0; +https://linkly.app/bot)";
// Some sites refuse unknown bots but serve their normal page to a browser.
export const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export interface FetchOptions {
  signal: AbortSignal;
  resolveHost?: HostResolver;
  userAgent?: string;
  accept?: string;
  headers?: Record<string, string>;
  maxRedirects?: number;
}

export interface FetchResult {
  response: Response;
  finalUrl: URL;
}

/** fetch() that follows redirects by hand so each new address gets the safety check. */
export async function safeFetch(url: URL, opts: FetchOptions): Promise<FetchResult> {
  const maxRedirects = opts.maxRedirects ?? 5;
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafeUrl(current, opts.resolveHost);
    let res: Response;
    try {
      res = await fetch(current.href, {
        redirect: "manual",
        signal: opts.signal,
        headers: {
          "user-agent": opts.userAgent ?? BOT_UA,
          accept: opts.accept ?? "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
          "accept-language": "en-US,en;q=0.9",
          ...opts.headers,
        },
      });
    } catch (err) {
      throw toPreviewError(err, opts.signal);
    }
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel().catch(() => {});
      try {
        current = new URL(location, current);
      } catch {
        throw new PreviewError("FETCH_FAILED", "The site sent a broken redirect.", 502);
      }
      continue;
    }
    return { response: res, finalUrl: current };
  }
  throw new PreviewError("TOO_MANY_REDIRECTS", "The link redirected too many times.", 502);
}

export function toPreviewError(err: unknown, signal?: AbortSignal): PreviewError {
  if (err instanceof PreviewError) return err;
  if (signal?.aborted || (err as Error)?.name === "TimeoutError" || (err as Error)?.name === "AbortError") {
    return new PreviewError("TIMEOUT", "The site took too long to respond.", 504);
  }
  return new PreviewError("FETCH_FAILED", "Couldn't reach that site.", 502);
}

/**
 * Reads the response as text, but stops after `maxBytes` or once the <head>
 * is finished (all the tags we need live there), so huge pages stay cheap.
 */
export async function readHtmlHead(res: Response, maxBytes = 1_000_000): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const peek = new TextDecoder("latin1"); // byte-safe for spotting "</head>"
  let tail = "";
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
      const text = tail + peek.decode(value, { stream: true });
      if (/<\/head\s*>/i.test(text)) break;
      tail = text.slice(-16);
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  const bytes = concat(chunks, Math.min(total, maxBytes));
  return decode(bytes, res.headers.get("content-type"));
}

export async function readJson<T>(res: Response, maxBytes = 500_000): Promise<T | null> {
  if (!res.ok || !res.body) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) return null;
      chunks.push(value);
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  try {
    return JSON.parse(new TextDecoder().decode(concat(chunks, total))) as T;
  } catch {
    return null;
  }
}

function concat(chunks: Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let offset = 0;
  for (const c of chunks) {
    if (offset >= length) break;
    const part = c.subarray(0, length - offset);
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

/** Picks the right text encoding (UTF-8, Shift_JIS, windows-1252...) from headers or <meta charset>. */
function decode(bytes: Uint8Array, contentType: string | null): string {
  let charset = contentType?.match(/charset=["']?([\w-]+)/i)?.[1];
  if (!charset) {
    const sniff = new TextDecoder("latin1").decode(bytes.subarray(0, 4096));
    charset = sniff.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  }
  try {
    return new TextDecoder(charset || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}
