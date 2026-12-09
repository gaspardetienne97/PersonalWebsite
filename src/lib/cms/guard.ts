/**
 * Who may open /admin, when the sign-in popup may carry the GitHub token, and
 * the headers both pages go out with. Pure, so the tests can hold them; the
 * routes apply them through src/lib/server/cms.ts.
 */
import { isOwnerEmail } from "#lib/cms/owner.ts";
import {
  ADMIN_SCRIPT_HASHES,
  AUTH_SCRIPT_HASH,
  SVELTIA_VERSION,
  type AuthAnswer,
} from "#lib/cms/pages.ts";

/**
 * "off": no owners are configured, so the admin doesn't exist. "sign-in": signed
 * out. "denied": signed in, but not an owner. "ok": an owner.
 */
export type AdminAccess = "off" | "sign-in" | "denied" | "ok";

/**
 * Owners: CMS_OWNER_EMAILS, and the Authentik group (CMS_OWNER_GROUP) they must
 * also be in. Both, because an email is typed by whoever enrolls, while only an
 * Authentik admin can put someone in a group.
 */
export interface CmsOwners {
  emails: string[];
  group: string;
}

export function adminAccess(
  owners: CmsOwners,
  user: { email?: string | null; groups?: readonly string[] | null } | null | undefined,
): AdminAccess {
  if (owners.emails.length === 0 || !owners.group) return "off";
  if (!user) return "sign-in";
  const inGroup = user.groups?.includes(owners.group) ?? false;
  return isOwnerEmail(user.email, owners.emails) && inGroup ? "ok" : "denied";
}

/**
 * Whether this request for /admin/auth may get the token: only a page load
 * (not fetch, not a frame) started by a page of this site, which is how the
 * editor at /admin opens its sign-in popup. A typed or bookmarked URL, a link
 * from elsewhere, a redirect through another site (signing in again inside the
 * popup), and browsers that don't send Fetch Metadata all get the page without
 * the token. A script already running on this site could still open the popup:
 * nothing on the server can tell that apart from the editor.
 */
export function allowsTokenRequest(headers: Headers): boolean {
  return (
    headers.get("sec-fetch-site") === "same-origin" && headers.get("sec-fetch-dest") === "document"
  );
}

/**
 * What /admin/auth answers an owner: the token for the editor's popup, else why
 * not. A request the editor didn't make isn't told whether a token is set.
 */
export function authAnswer(headers: Headers, token: string | undefined): AuthAnswer {
  if (!allowsTokenRequest(headers)) return { withheld: "not-from-editor" };
  return token ? { token } : { withheld: "not-set" };
}

/**
 * The CDN paths Sveltia CMS loads code from at SVELTIA_VERSION: its own chunks,
 * @sveltia/ui, and the packages it imports on demand at the versions its bundle
 * pins (Ube in dist/sveltia-cms.js). Re-read them on an upgrade.
 */
export const SVELTIA_SCRIPT_PATHS = [
  `@sveltia/cms@${SVELTIA_VERSION}/`,
  "@sveltia/ui@0.99.0/",
  "@shikijs/langs@4.6.0/",
  "@shikijs/themes@4.6.0/",
  "dayjs@1.11.23/",
  "@discourse/heic@1.0.0/",
  "exifr@7.1.3/",
  "immutable@5.2.1/",
  "@jsquash/webp@1.5.0/",
  "leaflet@1.9.4/",
  "pdfjs-dist@6.5.438/",
  "@sindresorhus/transliterate@3.1.0/",
  "svgo@4.1.0/",
  "turndown@7.2.5/",
].map((path) => `https://unpkg.com/${path}`);

const join = (directives: string[]) => directives.join("; ");

/**
 * The editor's enforced policy pins what may run: the page's two inline scripts
 * by hash, Sveltia's code from unpkg, and WebAssembly (image conversion, syntax
 * highlighting). Workers fall back to script-src, so blob: workers are allowed
 * by name.
 *
 * Residual risk: script-src allows all of https://unpkg.com/, because Sveltia
 * imports chunks and packages from it after sign-in that couldn't be checked
 * here without a real GitHub sign-in. sveltia-cms.js itself is pinned by SRI,
 * but those later imports aren't, so a file changed on unpkg (or any package
 * there) could run on this page, which holds the GitHub token. The report-only
 * policy below narrows scripts to SVELTIA_SCRIPT_PATHS: once a real editing
 * session shows no violations in the console, move that list into the enforced
 * policy.
 */
const ADMIN_CSP = join([
  `script-src ${ADMIN_SCRIPT_HASHES.join(" ")} https://unpkg.com/ 'wasm-unsafe-eval'`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
]);

/** The fuller policy the editor should live with, reported (in the console) but not enforced. */
const ADMIN_CSP_REPORT_ONLY = join([
  "default-src 'self'",
  `script-src ${ADMIN_SCRIPT_HASHES.join(" ")} ${SVELTIA_SCRIPT_PATHS.join(" ")} 'wasm-unsafe-eval'`,
  // data: for Sveltia's own icons; githubstatus.com for its GitHub outage notice.
  "connect-src 'self' data: https://api.github.com https://unpkg.com https://www.githubstatus.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com",
  "font-src https://cdn.jsdelivr.net https://unpkg.com data:",
  "worker-src 'self' blob:",
  "manifest-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
]);

/** The popup runs its one inline script and nothing else. */
const AUTH_CSP = join([
  "default-src 'none'",
  `script-src ${AUTH_SCRIPT_HASH}`,
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
]);

/**
 * Response headers for the editor ("admin") and the sign-in popup ("auth").
 * Cross-Origin-Opener-Policy must be the same on both: the popup keeps its
 * window.opener (and so can hand over the token) only when it matches.
 */
export function adminHeaders(kind: "admin" | "auth"): Record<string, string> {
  const shared = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-frame-options": "DENY",
    "cross-origin-opener-policy": "same-origin",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "cross-origin-resource-policy": "same-origin",
    "x-robots-tag": "noindex, nofollow",
  };
  return kind === "admin"
    ? {
        ...shared,
        "content-security-policy": ADMIN_CSP,
        "content-security-policy-report-only": ADMIN_CSP_REPORT_ONLY,
      }
    : { ...shared, "content-security-policy": AUTH_CSP };
}
