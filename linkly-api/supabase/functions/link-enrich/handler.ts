// handler.ts — link-enrich drains the link_checks queue: checks that didn't finish inside
// link-preview's 8 seconds, and the nightly rechecks. pg_cron calls it every minute while work waits.

import type { Safety } from "../link-preview/check.ts";

export interface QueuedCheck {
  msg_id: number;
  read_ct: number;
  url: string;
  recheck: boolean;
}

export interface EnrichDeps {
  /** Shared with the cron job through Vault; anyone without it is turned away. */
  secret: string | undefined;
  read(n: number): Promise<QueuedCheck[]>;
  remove(msgId: number): Promise<void>;
  check(url: string, fresh: boolean): Promise<Safety>;
}

const BATCH = 20;
// A check that still can't finish after this many tries is dropped; the next preview of the link queues it again.
const MAX_TRIES = 5;

export async function enrich(req: Request, deps: EnrichDeps): Promise<Response> {
  if (req.method !== "POST") return new Response("Use POST.", { status: 405 });
  if (!deps.secret || req.headers.get("x-enrich-secret") !== deps.secret) return new Response("Unauthorized", { status: 401 });

  const messages = await deps.read(BATCH);
  const results = await Promise.all(
    messages.map(async (m) => {
      // An unfinished check stays on the queue and comes back when its visibility timeout runs out.
      const done = await deps.check(m.url, m.recheck).then((s) => s.complete, () => false);
      if (done || m.read_ct >= MAX_TRIES) await deps.remove(m.msg_id);
      return done;
    }),
  );
  return Response.json({ read: messages.length, checked: results.filter(Boolean).length });
}
