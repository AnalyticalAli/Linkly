import { uuid } from 'expo';
import { domainOf } from './logic.ts';
import { prefs } from './repository.ts';
import { getSettings } from './settings.ts';
import { supabase } from './supabase.ts';
import type { Preview, Safety } from './types.ts';

const BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
// The API answers within 8 seconds; allow a little for the network.
const TIMEOUT = 10_000;

function deviceId() {
  let id = prefs.get('deviceId', null);
  if (!id) prefs.set('deviceId', (id = uuid.v4()));
  return id;
}

const VERDICTS = ['safe', 'warning', 'danger', 'unknown'];

function safety(s: any): Safety | null {
  if (!s || !VERDICTS.includes(s.verdict) || !webUrl(s.finalUrl)) return null;
  return {
    verdict: s.verdict,
    reasons: Array.isArray(s.reasons) ? s.reasons.filter((r: unknown) => str(r)).slice(0, 5) : [],
    adult: s.adult === true,
    display: str(s.display),
    finalUrl: s.finalUrl,
    pending: s.pending === true,
  };
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const webUrl = (v: unknown) => (typeof v === 'string' && /^https?:\/\//i.test(v) ? v : null);

/** Calls the link-preview edge function. Throws when there is no usable answer. */
export async function fetchPreview(url: string): Promise<Preview> {
  if (!BASE || !KEY) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (see .env.example).');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    // Signed in: the user's JWT (getSession refreshes it if expired). Local-only mode: the anon key.
    const token = (await supabase?.auth.getSession())?.data.session?.access_token ?? KEY;
    const res = await fetch(`${BASE}/functions/v1/link-preview`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, apikey: KEY, 'x-device-id': deviceId() },
      body: JSON.stringify({ url, scan: getSettings().scanLinks }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`link-preview answered ${res.status}`);
    const p = await res.json();
    const domain = str(p.domain) ?? domainOf(url);
    return {
      finalUrl: webUrl(p.finalUrl) ?? url,
      domain,
      title: str(p.title) ?? domain,
      description: str(p.description),
      image: webUrl(p.image),
      favicon: webUrl(p.favicon),
      siteName: str(p.siteName),
      type: str(p.type) ?? 'website',
      author: str(p.author),
      tags: Array.isArray(p.tags) ? p.tags.filter((t: unknown) => str(t)).slice(0, 6) : [],
      partial: p.partial === true,
      safety: safety(p.safety),
    };
  } finally {
    clearTimeout(timer);
  }
}
