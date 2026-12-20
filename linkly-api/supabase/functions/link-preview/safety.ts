// safety.ts — checks that keep the server from being tricked into
// fetching things it shouldn't (internal networks, cloud metadata, etc.).
// This class of attack is called SSRF (server-side request forgery).

export type PreviewErrorCode = "INVALID_URL" | "BLOCKED_ADDRESS" | "TIMEOUT" | "FETCH_FAILED" | "TOO_MANY_REDIRECTS";

export class PreviewError extends Error {
  code: PreviewErrorCode;
  status: number;
  constructor(code: PreviewErrorCode, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** Looks up the IP addresses for a hostname. Supplied by the runtime (Deno, Node...). */
export type HostResolver = (hostname: string) => Promise<string[]>;

const ALLOWED_PORTS = new Set(["", "80", "443"]);
const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".intranet", ".corp"];

/** Turns whatever the user pasted into a clean http(s) URL, or throws INVALID_URL. */
export function normalizeUrl(input: string): URL {
  let raw = (input ?? "").trim();
  if (!raw) throw new PreviewError("INVALID_URL", "No URL was given.");
  if (raw.length > 2048) throw new PreviewError("INVALID_URL", "That URL is too long.");
  // People often paste "example.com/page" with no scheme.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw.replace(/^\/+/, "");

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PreviewError("INVALID_URL", "That doesn't look like a web address.");
  }
  // "bank.com@evil.com" goes to evil.com; shapeReasons warns about it, and we never send the credentials.
  url.username = url.password = "";
  assertSafeUrlShape(url);
  url.hash = ""; // #fragments never change what the server sends back
  return url;
}

export type Verdict = "safe" | "warning" | "danger" | "unknown";

// Top-level domains that are cheap and mostly used for spam and phishing (Spamhaus's most-abused list).
const SPAMMY_TLDS = new Set(["tk", "ml", "ga", "cf", "gq", "top", "work", "click", "country", "stream", "download", "racing", "loan", "men", "zip", "mov", "rest", "bar", "buzz", "cam", "icu", "cyou", "sbs", "cfd", "lol", "quest", "monster"]);

/**
 * Warnings that come from the address alone. Plenty of real sites trip one, so these are
 * never a danger. `raw` is what the person pasted, which still holds any "user@" part.
 */
export function shapeReasons(url: URL, raw = url.href): string[] {
  const host = bareHost(url.hostname);
  const reasons: string[] = [];
  if (isIpLiteral(host)) {
    reasons.push("The address is a bare IP number instead of a site name.");
  } else {
    const labels = host.split(".");
    // shortcut: treats the last two labels as the site (wrong for co.uk-style domains, which then need one more level to trip); use the public suffix list if that matters.
    const sub = labels.slice(0, -2);
    if (sub.length >= 4 || sub.join(".").length > 40) reasons.push("The address has an unusually long subdomain.");
    if (labels.some((l) => l.startsWith("xn--"))) reasons.push("The address uses look-alike letters from another alphabet.");
    const tld = labels.at(-1)!;
    if (SPAMMY_TLDS.has(tld)) reasons.push(`Addresses ending in .${tld} are often used for spam.`);
  }
  // Only before the host: "/@name" paths (Medium, YouTube) are normal.
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/*[^/?#\s]*@/i.test(raw.trim())) reasons.push("The address has an @ that can hide the real site.");
  return reasons;
}

/** Checks we can do without the network: scheme, credentials, port and hostname. */
export function assertSafeUrlShape(url: URL): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new PreviewError("INVALID_URL", "Only http and https links are supported.");
  }
  if (url.username || url.password) {
    throw new PreviewError("INVALID_URL", "Links with a username or password are not supported.");
  }
  if (!ALLOWED_PORTS.has(url.port)) {
    throw new PreviewError("BLOCKED_ADDRESS", "Links to unusual ports are not allowed.");
  }
  const host = bareHost(url.hostname);
  if (isIpLiteral(host)) {
    if (isPrivateIp(host)) throw blocked();
    return;
  }
  if (host === "localhost" || !host.includes(".") || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw blocked();
  }
}

/** Full check: shape, then DNS, so "evil.com -> 127.0.0.1" tricks are caught too. */
export async function assertSafeUrl(url: URL, resolve?: HostResolver): Promise<void> {
  assertSafeUrlShape(url);
  const host = bareHost(url.hostname);
  if (isIpLiteral(host) || !resolve) return;
  let addresses: string[] = [];
  try {
    addresses = await resolve(host);
  } catch {
    // If DNS fails the fetch will fail too; let that produce the error.
    return;
  }
  if (addresses.some((a) => isPrivateIp(a))) throw blocked();
}

function blocked() {
  return new PreviewError("BLOCKED_ADDRESS", "That link points to a private or local network address.", 400);
}

function bareHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
}

export function isIpLiteral(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
}

/** True for loopback, private LAN, link-local (incl. cloud metadata 169.254.169.254), multicast, reserved... */
export function isPrivateIp(ip: string): boolean {
  ip = bareHost(ip);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return isPrivateV4(ip.split(".").map(Number));
  const v6 = parseV6(ip);
  if (!v6) return true; // can't understand it -> don't risk it
  return isPrivateV6(v6);
}

function isPrivateV4([a, b, c]: number[]): boolean {
  return (
    a === 0 || // "this" network
    a === 10 || // private
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local + cloud metadata
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 0 && (c === 0 || c === 2)) || // IETF / docs
    (a === 192 && b === 168) || // private
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) || // docs
    (a === 203 && b === 0 && c === 113) || // docs
    a >= 224 // multicast + reserved + broadcast
  );
}

/** Parses an IPv6 address into 8 numbers (16-bit groups). Returns null if invalid. */
function parseV6(ip: string): number[] | null {
  ip = ip.split("%")[0]; // drop zone id
  // Handle a trailing embedded IPv4 like ::ffff:1.2.3.4
  const v4 = ip.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) {
    const p = v4[1].split(".").map(Number);
    if (p.some((n) => n > 255)) return null;
    ip = ip.slice(0, -v4[1].length) + ((p[0] << 8) | p[1]).toString(16) + ":" + ((p[2] << 8) | p[3]).toString(16);
  }
  const halves = ip.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/i.test(g) ? parseInt(g, 16) : NaN));
  return nums.some(Number.isNaN) ? null : nums;
}

function isPrivateV6(g: number[]): boolean {
  const allZeroUntil = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (allZeroUntil(8)) return true; // ::
  if (allZeroUntil(7) && g[7] === 1) return true; // ::1 loopback
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d)
  if (allZeroUntil(5) && (g[5] === 0xffff || g[5] === 0)) {
    return isPrivateV4([g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255]);
  }
  // NAT64 64:ff9b::/96 wraps an IPv4 address
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isPrivateV4([g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255]);
  }
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
  return false;
}
