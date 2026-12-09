import { describe, expect, it } from "vite-plus/test";
import {
  adminAccess,
  adminHeaders,
  allowsTokenRequest,
  authAnswer,
  SVELTIA_SCRIPT_PATHS,
} from "./guard";
import { ADMIN_SCRIPT_HASHES, AUTH_SCRIPT_HASH, SVELTIA_URL } from "./pages";

describe("adminAccess", () => {
  const owners = { emails: ["me@example.com"], group: "homelab-admin" };
  const owner = { email: "me@example.com", groups: ["family", "homelab-admin"] };

  it("is off for everyone without owner emails or an owner group, signed in or not", () => {
    for (const off of [
      { emails: [], group: "homelab-admin" },
      { emails: ["me@example.com"], group: "" },
      { emails: [], group: "" },
    ]) {
      expect(adminAccess(off, null)).toBe("off");
      expect(adminAccess(off, owner)).toBe("off");
    }
  });

  it("asks a signed-out visitor to sign in", () => {
    expect(adminAccess(owners, null)).toBe("sign-in");
    expect(adminAccess(owners, undefined)).toBe("sign-in");
  });

  it("denies anyone signed in who isn't an owner, or has no email", () => {
    const groups = owner.groups;
    expect(adminAccess(owners, { email: "you@example.com", groups })).toBe("denied");
    expect(adminAccess(owners, { email: "", groups })).toBe("denied");
    expect(adminAccess(owners, { email: null, groups })).toBe("denied");
    expect(adminAccess(owners, { groups })).toBe("denied");
  });

  it("denies an owner's email outside the owner group, which anyone could type when invited", () => {
    expect(adminAccess(owners, { email: "me@example.com", groups: ["family"] })).toBe("denied");
    expect(adminAccess(owners, { email: "me@example.com", groups: [] })).toBe("denied");
    expect(adminAccess(owners, { email: "me@example.com", groups: null })).toBe("denied");
    expect(adminAccess(owners, { email: "me@example.com" })).toBe("denied");
    // Group names are compared exactly, as Authentik names them.
    expect(adminAccess(owners, { email: "me@example.com", groups: ["Homelab-Admin"] })).toBe(
      "denied",
    );
  });

  it("lets an owner in: their email, whatever its case, and the owner group", () => {
    expect(adminAccess(owners, owner)).toBe("ok");
    expect(adminAccess(owners, { ...owner, email: "Me@Example.com" })).toBe("ok");
  });
});

describe("allowsTokenRequest", () => {
  const headers = (values: Record<string, string>) => new Headers(values);

  it("allows a page load started by this site, as the editor's popup is", () => {
    expect(
      allowsTokenRequest(
        headers({ "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": "document" }),
      ),
    ).toBe(true);
  });

  it("refuses requests from elsewhere, typed in, or not made by a browser", () => {
    for (const site of ["cross-site", "same-site", "none"])
      expect(
        allowsTokenRequest(headers({ "Sec-Fetch-Site": site, "Sec-Fetch-Dest": "document" })),
      ).toBe(false);
    expect(allowsTokenRequest(headers({}))).toBe(false);
    expect(allowsTokenRequest(headers({ "Sec-Fetch-Dest": "document" }))).toBe(false);
  });

  it("refuses fetches and frames, even from this site", () => {
    for (const dest of ["empty", "iframe", "frame", "script", "embed", "object"])
      expect(
        allowsTokenRequest(headers({ "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": dest })),
      ).toBe(false);
    expect(allowsTokenRequest(headers({ "Sec-Fetch-Site": "same-origin" }))).toBe(false);
  });
});

describe("authAnswer", () => {
  const fromEditor = new Headers({ "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": "document" });
  const typedIn = new Headers({ "Sec-Fetch-Site": "none", "Sec-Fetch-Dest": "document" });

  it("hands the token to the editor's popup", () => {
    expect(authAnswer(fromEditor, "ghp_abc")).toEqual({ token: "ghp_abc" });
  });

  it("says the token isn't set, to the editor's popup only", () => {
    for (const token of [undefined, ""])
      expect(authAnswer(fromEditor, token)).toEqual({ withheld: "not-set" });
  });

  it("sends anything else back to the editor, whether or not a token is set", () => {
    for (const token of ["ghp_abc", undefined])
      expect(authAnswer(typedIn, token)).toEqual({ withheld: "not-from-editor" });
    expect(authAnswer(new Headers(), "ghp_abc")).toEqual({ withheld: "not-from-editor" });
  });
});

describe("adminHeaders", () => {
  /** A policy as a map of directive to its sources. */
  const policy = (value: string | undefined) =>
    new Map(
      (value ?? "")
        .split(";")
        .map((part) => part.trim().split(/\s+/))
        .filter(([name]) => name)
        .map(([name, ...sources]) => [name, sources]),
    );

  it("keeps both pages out of caches, frames, search and other sites' reach", () => {
    for (const kind of ["admin", "auth"] as const) {
      const h = adminHeaders(kind);
      expect(h["content-type"]).toBe("text/html; charset=utf-8");
      expect(h["cache-control"]).toBe("no-store");
      expect(h["x-frame-options"]).toBe("DENY");
      expect(h["referrer-policy"]).toBe("no-referrer");
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["cross-origin-resource-policy"]).toBe("same-origin");
      expect(h["x-robots-tag"]).toBe("noindex, nofollow");
      expect(policy(h["content-security-policy"]).get("frame-ancestors")).toEqual(["'none'"]);
      expect(policy(h["content-security-policy"]).get("base-uri")).toEqual(["'none'"]);
      expect(policy(h["content-security-policy"]).get("form-action")).toEqual(["'none'"]);
    }
  });

  it("gives both pages the same opener policy, or the popup loses its opener", () => {
    expect(adminHeaders("admin")["cross-origin-opener-policy"]).toBe("same-origin");
    expect(adminHeaders("auth")["cross-origin-opener-policy"]).toBe(
      adminHeaders("admin")["cross-origin-opener-policy"],
    );
  });

  it("lets the popup run its one script and load nothing", () => {
    const csp = policy(adminHeaders("auth")["content-security-policy"]);
    expect(csp.get("default-src")).toEqual(["'none'"]);
    expect(csp.get("script-src")).toEqual([AUTH_SCRIPT_HASH]);
    expect(adminHeaders("auth")["content-security-policy-report-only"]).toBeUndefined();
  });

  it("lets the editor run its inline scripts by hash and Sveltia from unpkg, nothing inline else", () => {
    const csp = policy(adminHeaders("admin")["content-security-policy"]);
    const scripts = csp.get("script-src")!;
    for (const hash of ADMIN_SCRIPT_HASHES) expect(scripts).toContain(hash);
    expect(scripts).toContain("'wasm-unsafe-eval'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
    expect(scripts).not.toContain("'strict-dynamic'");
    expect(scripts.filter((source) => !source.startsWith("'"))).toEqual(["https://unpkg.com/"]);
    expect(csp.get("worker-src")).toEqual(["'self'", "blob:"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
  });

  it("reports scripts outside Sveltia's own paths, which include sveltia-cms.js", () => {
    const report = policy(adminHeaders("admin")["content-security-policy-report-only"]);
    const scripts = report.get("script-src")!;
    expect(scripts.filter((source) => source.startsWith("https:"))).toEqual(SVELTIA_SCRIPT_PATHS);
    expect(SVELTIA_SCRIPT_PATHS.some((path) => SVELTIA_URL.startsWith(path))).toBe(true);
    expect(report.get("default-src")).toEqual(["'self'"]);
    expect(report.get("connect-src")).toEqual([
      "'self'",
      "data:",
      "https://api.github.com",
      "https://unpkg.com",
      "https://www.githubstatus.com",
    ]);
  });
});
