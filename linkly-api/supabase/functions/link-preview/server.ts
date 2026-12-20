// server.ts — the Deno-only parts link-preview and link-enrich share: DNS and the database.

import { createClient } from "npm:@supabase/supabase-js@2";
import type { CheckStore } from "./check.ts";

export async function resolveHost(hostname: string): Promise<string[]> {
  const [a, aaaa] = await Promise.allSettled([Deno.resolveDns(hostname, "A"), Deno.resolveDns(hostname, "AAAA")]);
  return [...(a.status === "fulfilled" ? a.value : []), ...(aaaa.status === "fulfilled" ? aaaa.value : [])];
}

// Supabase sets both variables on hosted and local functions. The service role key never leaves the server.
export const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const checkStore: CheckStore = {
  async get(finalUrl) {
    const { data, error } = await admin.from("link_checks").select("verdict, reasons, adult, checked_at, first_seen_at").eq("final_url", finalUrl).maybeSingle();
    if (error) throw error;
    return data && { verdict: data.verdict, reasons: data.reasons, adult: data.adult, checkedAt: Date.parse(data.checked_at), firstSeenAt: Date.parse(data.first_seen_at) };
  },
  async save(finalUrl, r) {
    // first_seen_at is left out, so an update keeps the original.
    const { error } = await admin.from("link_checks").upsert({
      final_url: finalUrl,
      verdict: r.verdict,
      reasons: r.reasons,
      adult: r.adult,
      checked_at: new Date().toISOString(),
      next_check_at: new Date(r.nextCheckAt).toISOString(),
    });
    if (error) throw error;
  },
  async adultListed(domains) {
    const { count, error } = await admin.from("adult_domains").select("domain", { count: "exact", head: true }).in("domain", domains);
    if (error) throw error;
    return (count ?? 0) > 0;
  },
};

export async function enqueueCheck(finalUrl: string, recheck = false) {
  const { error } = await admin.rpc("enqueue_link_check", { final_url: finalUrl, recheck });
  if (error) throw error;
}

/** The legacy anon key and any new publishable keys (a JSON object of name -> key), as Supabase sets them. */
export function publicKeys(): string[] {
  const keys = [Deno.env.get("SUPABASE_ANON_KEY")];
  try {
    keys.push(...Object.values(JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}") as Record<string, string>));
  } catch {
    console.error("SUPABASE_PUBLISHABLE_KEYS is not JSON");
  }
  return keys.filter((k): k is string => !!k);
}

export async function hitPreview(device: string): Promise<number> {
  const { data, error } = await admin.rpc("hit_preview", { p_device: device });
  if (error) throw error;
  return data;
}
