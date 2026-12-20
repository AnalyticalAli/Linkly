// Runs the real link-preview handler (../linkly-api) on this machine without Docker or the Supabase CLI.
// Unlike the deployed function, it doesn't check the JWT and has no database: no verdict cache, queue or rate limit.
// Safety scans still run when WEB_RISK_API_KEY is set; without it verdicts come back "unknown".
import { promises as dns } from 'node:dns';
import { createServer } from 'node:http';
import { handlePreview } from '../../linkly-api/supabase/functions/link-preview/handler.ts';

const PORT = 54321;
const PATH = '/functions/v1/link-preview';

const resolveHost = async (host) => {
  const [a, aaaa] = await Promise.allSettled([dns.resolve(host, 'A'), dns.resolve(host, 'AAAA')]);
  return [...(a.status === 'fulfilled' ? a.value : []), ...(aaaa.status === 'fulfilled' ? aaaa.value : [])];
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname !== PATH) return res.writeHead(404).end();
  try {
    const chunks = await Array.fromAsync(req);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const answer = await handlePreview(new Request(url, { method: req.method, headers: req.headers, body }), {
      resolveHost,
      githubToken: process.env.GITHUB_TOKEN,
      figmaToken: process.env.FIGMA_TOKEN,
      webRiskKey: process.env.WEB_RISK_API_KEY,
      apiKeys: ['local-dev'],
    });
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
// HOST=0.0.0.0 lets phones on the same Wi-Fi reach it (staging APK); the default stays local only.
}).listen(PORT, process.env.HOST ?? '127.0.0.1', () => console.log(`link-preview on http://${process.env.HOST ?? '127.0.0.1'}:${PORT}${PATH}`));
