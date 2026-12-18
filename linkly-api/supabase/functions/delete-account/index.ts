// index.ts — the Supabase Edge Function.
//   POST /functions/v1/delete-account   with the user's session token; deletes that user and all their data.

import { createClient } from "npm:@supabase/supabase-js@2";
import { deleteAccount } from "./handler.ts";

// Supabase sets both variables on hosted and local functions. The service role key never leaves the server.
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve((req) => deleteAccount(req, admin.auth));
