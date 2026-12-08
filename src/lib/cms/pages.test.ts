import { describe, expect, it } from "vite-plus/test";
import {
  ADMIN_SCRIPT_HASHES,
  AUTH_SCRIPT_HASH,
  SVELTIA_INTEGRITY,
  SVELTIA_URL,
  SVELTIA_VERSION,
  adminPage,
  authPage,
} from "./pages";

// Line and paragraph separators, built here so no tool turns an escape into the character.
const LS = String.fromCharCode(0x2028);
const PS = String.fromCharCode(0x2029);

/** The parsed contents of the page's JSON block with this id. */
const data = (html: string, id: string): unknown => {
  const match = html.match(new RegExp(`<script type="application/json" id="${id}">(.*?)</script>`));
  if (!match) throw new Error(`no JSON block #${id}`);
  return JSON.parse(match[1]);
};

/** The text of every inline script the browser runs (not JSON blocks, not src=). */
const inlineScripts = (html: string): string[] =>
  [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);

/** A script's CSP source, as the browser hashes it. */
async function cspHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`;
}

/** Loads the HTML in an iframe and returns its body text once its scripts have run. */
async function render(html: string): Promise<string> {
  const frame = document.createElement("iframe");
  const loaded = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  frame.srcdoc = html;
  document.body.append(frame);
  await loaded;
  await new Promise((resolve) => setTimeout(resolve, 50));
  const text = frame.contentDocument?.body.textContent ?? "";
  frame.remove();
  return text.trim();
}

describe("adminPage", () => {
  const html = adminPage({ backend: { name: "github" }, note: "</script><script>alert(1)" });

  it("loads a pinned Sveltia and starts it by hand with the config", () => {
    expect(SVELTIA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(SVELTIA_URL).toBe(
      `https://unpkg.com/@sveltia/cms@${SVELTIA_VERSION}/dist/sveltia-cms.js`,
    );
    expect(html).toContain(`<script src="${SVELTIA_URL}"`);
    expect(html).toContain("window.CMS_MANUAL_INIT = true");
    expect(html).toContain("CMS.init({ config:");
    // The flag has to be set before Sveltia's script runs.
    expect(html.indexOf("CMS_MANUAL_INIT")).toBeLessThan(html.indexOf("sveltia-cms.js"));
  });

  it("checks the script it loads against a pinned hash", () => {
    expect(SVELTIA_INTEGRITY).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
    expect(html).toContain(
      `<script src="${SVELTIA_URL}" integrity="${SVELTIA_INTEGRITY}" crossorigin="anonymous"></script>`,
    );
  });

  it("cannot be broken out of by text in the config", () => {
    expect(html).not.toContain("</script><script>alert(1)");
    // The JSON block, the flag, Sveltia and the start.
    expect(html.match(/<\/script>/g)).toHaveLength(4);
  });

  it("hands Sveltia the config unchanged", () => {
    const config = { a: "</script>", b: `line${LS}sep${PS}`, c: [1, true, null] };
    const html = adminPage(config);
    expect(html).not.toMatch(new RegExp(`[${LS}${PS}]`));
    expect(data(html, "cms-config")).toEqual(config);
  });

  it("says so when Sveltia didn't load, rather than showing a blank page", async () => {
    // A file that doesn't match the integrity hash is blocked, as a tampered one would be.
    const blocked = adminPage({}).replace(SVELTIA_URL, "data:text/javascript,");
    expect(await render(blocked)).toMatch(/editor didn.t load/i);
  });

  it("asks not to be indexed", () => {
    expect(html).toContain('<meta name="robots" content="noindex">');
  });
});

describe("authPage", () => {
  it("answers in the message Sveltia reads", () => {
    const message = data(authPage({ token: "ghp_abc" }), "cms-auth") as string;
    const [, json] = message.match(/^authorization:github:success:(.+)$/) ?? [];
    expect(JSON.parse(json)).toEqual({ token: "ghp_abc", provider: "github" });
  });

  it("sends the token only to the page's own origin", () => {
    const html = authPage({ token: "ghp_abc" });
    expect(html).toContain("const origin = window.location.origin;");
    const calls = [...html.matchAll(/postMessage\(([^)]*)\)/g)].map((match) => match[1]);
    expect(calls.length).toBeGreaterThan(0);
    for (const args of calls) expect(args).toMatch(/, origin$/);
    expect(html).not.toMatch(/postMessage\([^)]*["']\*["']/);
  });

  it("replies only to the editor that opened it", () => {
    const html = authPage({ token: "ghp_abc" });
    expect(html).toContain("event.origin !== origin");
    expect(html).toContain("event.source !== window.opener");
    expect(html).toContain('event.data !== "authorizing:github"');
  });

  /** The error the popup reports to the CMS (Sveltia shows `error`; it ignores other keys). */
  const reported = (html: string) => {
    const message = data(html, "cms-auth") as string;
    const [, json] = message.match(/^authorization:github:error:(.+)$/) ?? [];
    return JSON.parse(json);
  };

  it("tells the CMS when the server has no token", () => {
    expect(reported(authPage({ withheld: "not-set" }))).toEqual({
      provider: "github",
      error: "CMS_GITHUB_TOKEN is not set on the server.",
    });
  });

  it("tells the CMS to sign in from the editor when the request didn't come from it", () => {
    expect(reported(authPage({ withheld: "not-from-editor" }))).toEqual({
      provider: "github",
      error:
        "Open the editor at /admin and sign in from there. If your site session expired, sign in again first.",
    });
  });

  it("carries no token when it withholds one", () => {
    for (const withheld of ["not-set", "not-from-editor"] as const)
      expect(data(authPage({ withheld }), "cms-auth")).not.toMatch(/success|"token"/);
  });

  it("cannot be broken out of by a token", () => {
    const html = authPage({ token: "</script><script>alert(1)" });
    expect(html).not.toContain("</script><script>");
    // The JSON block and the script.
    expect(html.match(/<\/script>/g)).toHaveLength(2);
  });

  it("says what it is when opened on its own", async () => {
    expect(await render(authPage({ token: "ghp_abc" }))).toBe("Open this from the editor.");
  });
});

describe("inline scripts", () => {
  const pages = [
    adminPage({ a: 1 }),
    adminPage({ b: "</script>", backend: { base_url: "https://elsewhere.example" } }),
  ];
  const auths = [
    authPage({ token: "ghp_one" }),
    authPage({ token: "ghp_two" }),
    authPage({ withheld: "not-set" }),
    authPage({ withheld: "not-from-editor" }),
  ];

  it("carry no request data, so their hashes never change", () => {
    expect(inlineScripts(pages[1])).toEqual(inlineScripts(pages[0]));
    for (const html of auths) expect(inlineScripts(html)).toEqual(inlineScripts(auths[0]));
    for (const script of [...pages, ...auths].flatMap(inlineScripts)) {
      expect(script).not.toMatch(/ghp_|elsewhere|"a":|"b":/);
    }
  });

  it("match the exported CSP hashes", async () => {
    expect(await Promise.all(inlineScripts(pages[0]).map(cspHash))).toEqual(ADMIN_SCRIPT_HASHES);
    expect(await Promise.all(inlineScripts(auths[0]).map(cspHash))).toEqual([AUTH_SCRIPT_HASH]);
  });
});
