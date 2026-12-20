import { describe, expect, test } from "bun:test";
import { normalizeUrl, shapeReasons } from "../supabase/functions/link-preview/safety.ts";

const reasons = (input: string) => shapeReasons(normalizeUrl(input), input);

describe("shape rules", () => {
  test("a normal link has no warnings", () => {
    for (const u of ["https://github.com/expo/expo", "medium.com/@sam/post", "https://www.youtube.com/@channel", "https://docs.google.com/document/d/1"]) {
      expect(reasons(u)).toEqual([]);
    }
  });

  test("an IP host", () => {
    expect(reasons("http://93.184.216.34/login")).toEqual(["The address is a bare IP number instead of a site name."]);
  });

  test("an @ before the host", () => {
    for (const u of ["https://paypal.com@evil.com/", "paypal.com@evil.com/login", "https://user:pw@example.com"]) {
      expect(reasons(u)).toContain("The address has an @ that can hide the real site.");
    }
  });

  test("a very long subdomain", () => {
    expect(reasons("https://paypal.com.secure.login.verify.example.com/")).toEqual(["The address has an unusually long subdomain."]);
    expect(reasons("https://my-really-long-account-verification-portal-name.example.com/")).toEqual(["The address has an unusually long subdomain."]);
    expect(reasons("https://a.b.c.example.com/")).toEqual([]);
  });

  test("punycode look-alikes, typed in either form", () => {
    // The first letter is Cyrillic "а"; URL turns the host into xn--pple-43d.com.
    expect(reasons("https://аpple.com/")).toEqual(["The address uses look-alike letters from another alphabet."]);
    expect(reasons("https://xn--pple-43d.com/")).toEqual(["The address uses look-alike letters from another alphabet."]);
  });

  test("spammy top-level domains", () => {
    expect(reasons("https://free-prizes.tk/")).toEqual(["Addresses ending in .tk are often used for spam."]);
    expect(reasons("https://example.com/file.zip")).toEqual([]);
  });

  test("several rules add up", () => {
    expect(reasons("https://bank.com@login.verify.account.secure.example.top/")).toHaveLength(3);
  });
});
