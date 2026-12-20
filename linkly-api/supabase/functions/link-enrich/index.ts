// index.ts — the Supabase Edge Function. POST /functions/v1/link-enrich, called by pg_cron with x-enrich-secret.

import { checkLink } from "../link-preview/check.ts";
import { admin, checkStore, resolveHost } from "../link-preview/server.ts";
import { enrich } from "./handler.ts";

Deno.serve((req) =>
  enrich(req, {
    secret: Deno.env.get("ENRICH_SECRET"),
    async read(n) {
      const { data, error } = await admin.rpc("read_link_checks", { n });
      if (error) throw error;
      return data;
    },
    async remove(msgId) {
      const { error } = await admin.rpc("delete_link_check", { msg_id: msgId });
      if (error) throw error;
    },
    check: (url, fresh) =>
      checkLink(url, { signal: AbortSignal.timeout(20_000), resolveHost, webRiskKey: Deno.env.get("WEB_RISK_API_KEY"), store: checkStore, fresh }),
  })
);
