// index.ts — the Supabase Edge Function (HTTP endpoint).
//   GET  /functions/v1/link-preview?url=https://...
//   POST /functions/v1/link-preview   body: { "url": "https://...", "scan": true }

import { handlePreview } from "./handler.ts";
import { checkStore, enqueueCheck, resolveHost } from "./server.ts";

Deno.serve((req) =>
  handlePreview(req, {
    resolveHost,
    githubToken: Deno.env.get("GITHUB_TOKEN"),
    figmaToken: Deno.env.get("FIGMA_TOKEN"),
    webRiskKey: Deno.env.get("WEB_RISK_API_KEY"),
    store: checkStore,
    enqueue: (finalUrl) => enqueueCheck(finalUrl),
  })
);
