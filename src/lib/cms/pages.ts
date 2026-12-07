/**
 * The two HTML pages behind /admin: Sveltia CMS itself, and the sign-in popup's
 * answer that hands it the GitHub token. Plain strings, so the routes can send
 * them without SvelteKit's layout and the tests can read them.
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
const SVELTIA_URL = `https://unpkg.com/@sveltia/cms@${SVELTIA_VERSION}/dist/sveltia-cms.js`;

/**
 * A value as a JavaScript literal that's safe inside <script>: no `<` to close
 * the tag or open a comment, and no U+2028/U+2029, which older engines read as
 * line breaks.
 */
const scriptJson = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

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
    `<script>window.CMS_MANUAL_INIT = true;</script>
<script src="${SVELTIA_URL}" integrity="${SVELTIA_INTEGRITY}" crossorigin="anonymous"></script>`,
    `<script>CMS.init({ config: ${scriptJson(config)} });</script>`,
  );
}

/**
 * The sign-in popup's answer, in the handshake Sveltia shares with Decap: the
 * popup says "authorizing:github" to the editor that opened it, the editor says
 * it back, and the popup answers with the token (or an error, which Sveltia
 * reads from `error`). Everything goes to `origin` only, and only an answer from
 * the opener at that origin gets the token.
 */
export function authPage(origin: string, token: string | null): string {
  const message = token
    ? `authorization:github:success:${JSON.stringify({ token, provider: "github" })}`
    : `authorization:github:error:${JSON.stringify({
        provider: "github",
        error: "CMS_GITHUB_TOKEN is not set on the server.",
      })}`;
  return page(
    "Signing in",
    "",
    `<script>
(() => {
  const origin = ${scriptJson(origin)};
  const message = ${scriptJson(message)};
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
</script>`,
  );
}
