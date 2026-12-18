// Runs the real link-preview function (../linkly-api) on this machine without Docker or the Supabase CLI,
// by giving it the three Deno calls it uses. Unlike the deployed function, it doesn't check the JWT.
import { promises as dns } from 'node:dns';
import { createServer } from 'node:http';

const PORT = 54321;
const PATH = '/functions/v1/link-preview';

globalThis.Deno = {
  env: { get: (name) => process.env[name] },
  resolveDns: (host, type) => dns.resolve(host, type),
  serve: (handler) =>
    createServer(async (req, res) => {
      const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
      if (url.pathname !== PATH) return res.writeHead(404).end();
      try {
        const chunks = await Array.fromAsync(req);
        const body = chunks.length ? Buffer.concat(chunks) : undefined;
        const answer = await handler(new Request(url, { method: req.method, headers: req.headers, body }));
        res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
      } catch (error) {
        console.error(error);
        res.writeHead(500).end();
      }
    // HOST=0.0.0.0 lets phones on the same Wi-Fi reach it (staging APK); the default stays local only.
    }).listen(PORT, process.env.HOST ?? '127.0.0.1', () => console.log(`link-preview on http://${process.env.HOST ?? '127.0.0.1'}:${PORT}${PATH}`)),
};

await import('../../linkly-api/supabase/functions/link-preview/index.ts');
