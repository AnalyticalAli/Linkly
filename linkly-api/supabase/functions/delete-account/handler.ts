// handler.ts — deletes the caller's own account. No imports, so tests can run it with a fake admin client.

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...CORS } });

/** The part of a service-role supabase-js `auth` client this needs. */
export type AdminAuth = {
  getUser(jwt: string): Promise<{ data: { user: { id: string } | null } }>;
  admin: { deleteUser(id: string): Promise<{ error: unknown }> };
};

export async function deleteAccount(req: Request, auth: AdminAuth): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." } }, 405);

  // The user comes from their own session token, never from the body, so nobody can delete someone else.
  // The anon key is a valid JWT too, but it has no user, so getUser returns null for it.
  const jwt = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const user = jwt ? (await auth.getUser(jwt)).data.user : null;
  if (!user) return json({ error: { code: "UNAUTHORIZED", message: "Sign in first." } }, 401);

  // Links, folders and link_folders reference auth.users with on delete cascade, so they go too.
  const { error } = await auth.admin.deleteUser(user.id);
  if (error) {
    console.error("delete-account failed", error);
    return json({ error: { code: "INTERNAL", message: "Couldn't delete the account." } }, 500);
  }
  return json({ deleted: true });
}
