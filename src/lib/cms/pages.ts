/**
 * The two HTML pages behind /admin: Sveltia CMS itself, and the sign-in popup's
 * answer that hands it the GitHub token. Plain strings, so the routes can send
 * them without SvelteKit's layout and the tests can read them.
 *
 * The scripts that run are constant text, so a Content-Security-Policy can allow
 * them by hash (ADMIN_SCRIPT_HASHES, AUTH_SCRIPT_HASH); what changes per request
 * (the config, the token) sits in <script type="application/json"> blocks, which
 * never run, and the scripts read it from there.
 */

/** Sveltia CMS, pinned: its config options and sign-in handshake are checked against this version. */
export const SVELTIA_VERSION = "5.6.6";
/**
 * Subresource Integrity hash of dist/sveltia-cms.js at SVELTIA_VERSION, so a
 * changed file on the CDN doesn't run on a page that holds the GitHub token. On
 * an upgrade: curl -s <url> | openssl dgst -sha384 -binary | openssl base64 -A
 */
export const SVELTIA_INTEGRITY =
  "sha384-DUzu20DCsx7J6PTKYUlaAa9scFBbp1BRjJNqnnlK2rzQ2Fqdm26xGJ0eFbovXZv4";
export const SVELTIA_URL = `https://unpkg.com/@sveltia/cms@${SVELTIA_VERSION}/dist/sveltia-cms.js`;

/** Must run before Sveltia's script, or it starts itself and looks for config.yml. */
const MANUAL_INIT = "window.CMS_MANUAL_INIT = true;";

/** Starts Sveltia with the config block, or says why there's nothing to show. */
const START = `
if (window.CMS) {
  CMS.init({ config: JSON.parse(document.getElementById("cms-config").textContent) });
} else {
  document.body.textContent = "The editor didn't load. Check your connection and reload the page.";
}
`;

/**
 * The sign-in popup's side of the handshake Sveltia shares with Decap: the popup
 * says "authorizing:github" to the editor that opened it, the editor says it
 * back, and the popup answers with the message in the cms-auth block (the token,
 * or an error, which Sveltia reads from `error`). Like Sveltia's own popup, it
 * talks to its own origin only, and only an answer from its opener there gets
 * the token.
 */
const HANDSHAKE = `
(() => {
  const message = JSON.parse(document.getElementById("cms-auth").textContent);
  const origin = window.location.origin;
  if (!window.opener) {
    document.body.textContent = "Open this from the editor.";
    return;
  }
  window.addEventListener("message", function answer(event) {
    if (event.origin !== origin) return;
    if (event.source !== window.opener) return;
    if (event.data !== "authorizing:github") return;
    window.removeEventListener("message", answer);
    window.opener.postMessage(message, origin);
    window.close();
  });
  window.opener.postMessage("authorizing:github", origin);
})();
`;

/**
 * CSP sources for the admin page's inline scripts (MANUAL_INIT, START) and the
 * popup's (HANDSHAKE). pages.test.ts fails when a script changes without its hash.
 */
export const ADMIN_SCRIPT_HASHES = [
  "'sha256-Hx47mYK7okpadKVYneZvwqwuJSl8ZUaC0EMxEJ/t+8c='",
  "'sha256-bHf2vAOJkIx2HErWmdgyG2tPi9pcsAmvrG17GuDyUPc='",
];
export const AUTH_SCRIPT_HASH = "'sha256-nTpaCIHbWMTCU6Vt2nhMZRV3AnCaDb/LslzlSUzL93g='";

/**
 * A value as JSON that's safe inside <script>: no `<` to close the tag or open
 * a comment, and no U+2028/U+2029, which older engines read as line breaks.
 */
const scriptJson = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

const dataBlock = (id: string, value: unknown) =>
  `<script type="application/json" id="${id}">${scriptJson(value)}</script>`;

const page = (title: string, head: string, body: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
${head}
</head>
<body>
${body}
</body>
</html>`;

/** The editor: Sveltia from the CDN, started with this site's config rather than a config.yml. */
export function adminPage(config: unknown): string {
  return page(
    "Edit site",
    `${dataBlock("cms-config", config)}
<script>${MANUAL_INIT}</script>
<script src="${SVELTIA_URL}" integrity="${SVELTIA_INTEGRITY}" crossorigin="anonymous"></script>`,
    `<script>${START}</script>`,
  );
}

/**
 * What the sign-in popup hands the editor: the token, or why there's none.
 * "not-set": the server has no CMS_GITHUB_TOKEN. "not-from-editor": the popup
 * wasn't opened by the editor (see allowsTokenRequest in guard.ts).
 */
export type AuthAnswer = { token: string } | { withheld: "not-set" | "not-from-editor" };

/** What Sveltia shows the owner when the token is withheld. Owner-only, so English. */
const WITHHELD = {
  "not-set": "CMS_GITHUB_TOKEN is not set on the server.",
  "not-from-editor":
    "Open the editor at /admin and sign in from there. If your site session expired, sign in again first.",
};

/** The sign-in popup's answer: the token, or an error Sveltia shows when there's none. */
export function authPage(answer: AuthAnswer): string {
  const message =
    "token" in answer
      ? `authorization:github:success:${JSON.stringify({ token: answer.token, provider: "github" })}`
      : `authorization:github:error:${JSON.stringify({
          provider: "github",
          error: WITHHELD[answer.withheld],
        })}`;
  return page("Signing in", dataBlock("cms-auth", message), `<script>${HANDSHAKE}</script>`);
}
