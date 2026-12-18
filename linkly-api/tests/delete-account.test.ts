import { describe, expect, test } from "bun:test";
import { type AdminAuth, deleteAccount } from "../supabase/functions/delete-account/handler.ts";

/** A fake admin client: `alice-token` belongs to user `alice`; records who got deleted. */
function fakeAuth(deleteError: unknown = null) {
  const deleted: string[] = [];
  const auth: AdminAuth = {
    getUser: async (jwt) => ({ data: { user: jwt === "alice-token" ? { id: "alice" } : null } }),
    admin: { deleteUser: async (id) => (deleted.push(id), { error: deleteError }) },
  };
  return { auth, deleted };
}

const post = (token?: string, body?: unknown) =>
  new Request("http://x/delete-account", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

describe("delete-account", () => {
  test("deletes the user the token belongs to, ignoring any id in the body", async () => {
    const { auth, deleted } = fakeAuth();
    const res = await deleteAccount(post("alice-token", { userId: "bob" }), auth);
    expect(res.status).toBe(200);
    expect(deleted).toEqual(["alice"]);
  });

  test("refuses calls without a user session", async () => {
    for (const token of [undefined, "anon-key"]) {
      const { auth, deleted } = fakeAuth();
      expect((await deleteAccount(post(token), auth)).status).toBe(401);
      expect(deleted).toEqual([]);
    }
  });

  test("reports a failed delete and only accepts POST", async () => {
    expect((await deleteAccount(post("alice-token"), fakeAuth("boom").auth)).status).toBe(500);
    expect((await deleteAccount(new Request("http://x", { method: "GET" }), fakeAuth().auth)).status).toBe(405);
  });
});
