import { describe, expect, it } from "vite-plus/test";
import { SVELTIA_INTEGRITY, SVELTIA_VERSION, adminPage, authPage } from "./pages";

/** The script's string literal after `const name =`, as the browser would read it. */
const literal = (html: string, name: string): unknown => {
  const match = html.match(new RegExp(`const ${name} = (.*);\\n`));
  if (!match) throw new Error(`no const ${name}`);
  return JSON.parse(match[1]);
};

describe("adminPage", () => {
  const html = adminPage({ backend: { name: "github" }, note: "</script><script>alert(1)" });

  it("loads a pinned Sveltia and starts it by hand with the config", () => {
    expect(SVELTIA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(html).toContain(`https://unpkg.com/@sveltia/cms@${SVELTIA_VERSION}/dist/sveltia-cms.js`);
    expect(html).toContain("window.CMS_MANUAL_INIT = true");
    expect(html).toContain("CMS.init({ config:");
    // The flag has to be set before Sveltia's script runs.
    expect(html.indexOf("CMS_MANUAL_INIT")).toBeLessThan(html.indexOf("sveltia-cms.js"));
  });

  it("checks the script it loads against a pinned hash", () => {
    expect(SVELTIA_INTEGRITY).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
    expect(html).toMatch(
      new RegExp(
        `<script src="[^"]+sveltia-cms\\.js" integrity="${SVELTIA_INTEGRITY.replace(/[+/]/g, "\\$&")}" crossorigin="anonymous"></script>`,
      ),
    );
  });

  it("cannot be broken out of by text in the config", () => {
    expect(html).not.toContain("</script><script>alert(1)");
    expect(html.match(/<\/script>/g)).toHaveLength(3);
  });

  it("hands Sveltia the config unchanged", () => {
    const config = { a: "</script>", b: "line\u2028sep\u2029", c: [1, true, null] };
    const html = adminPage(config);
    expect(html).not.toMatch(/[\u2028\u2029]/);
    const json = html.match(/CMS\.init\(\{ config: (.*) \}\);/)?.[1] ?? "";
    expect(JSON.parse(json)).toEqual(config);
  });

  it("asks not to be indexed", () => {
    expect(html).toContain('<meta name="robots" content="noindex">');
  });
});

describe("authPage", () => {
  it("sends the token only to this site's origin", () => {
    const html = authPage("https://example.com", "ghp_abc");
    expect(literal(html, "origin")).toBe("https://example.com");
    expect(html).toContain("authorization:github:success:");
    expect(html).not.toMatch(/postMessage\([^)]*["']\*["']/);
  });

  it("answers in the message Sveltia reads", () => {
    const message = literal(authPage("https://example.com", "ghp_abc"), "message") as string;
    const [, json] = message.match(/^authorization:github:success:(.+)$/) ?? [];
    expect(JSON.parse(json)).toEqual({ token: "ghp_abc", provider: "github" });
  });

  it("replies only to the editor that opened it", () => {
    const html = authPage("https://example.com", "ghp_abc");
    expect(html).toContain("event.origin !== origin");
    expect(html).toContain("event.source !== window.opener");
    expect(html).toContain('event.data !== "authorizing:github"');
  });

  it("reports an error to the CMS when the server has no token", () => {
    const message = literal(authPage("https://example.com", null), "message") as string;
    const [, json] = message.match(/^authorization:github:error:(.+)$/) ?? [];
    // Sveltia shows `error`; it ignores other keys.
    expect(JSON.parse(json)).toMatchObject({ provider: "github", error: expect.any(String) });
  });

  it("cannot be broken out of by a token or origin", () => {
    const html = authPage("https://example.com</script>", "</script><script>alert(1)");
    expect(html).not.toContain("</script><script>");
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });
});
