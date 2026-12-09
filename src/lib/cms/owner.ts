/** CMS_OWNER_EMAILS as a list: comma-separated, trimmed, lowercased, blanks dropped. */
export function parseOwnerEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * The `groups` claim of an OpenID Connect ID token: Authentik's group names, as its
 * "groups" scope mapping puts them. The signature isn't checked, so only pass a token
 * the server itself received from the provider's token endpoint (as Better Auth keeps
 * on the account row), never one from a browser. Anything malformed reads as no groups.
 */
export function idTokenGroups(idToken: string | null | undefined): string[] {
  const payload = idToken?.split(".")[1];
  if (!payload) return [];
  try {
    const base64 = payload.replaceAll("-", "+").replaceAll("_", "/");
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const claims: unknown = JSON.parse(new TextDecoder().decode(bytes));
    const groups = (claims as { groups?: unknown } | null)?.groups;
    return Array.isArray(groups) ? groups.filter((g): g is string => typeof g === "string") : [];
  } catch {
    return [];
  }
}

/**
 * The groups every one of these ID tokens carries: a user's Authentik accounts, so
 * that a second account linked to the same site user can't lend it groups. No
 * accounts means no groups.
 */
export function sharedGroups(idTokens: readonly (string | null | undefined)[]): string[] {
  const [first, ...rest] = idTokens.map(idTokenGroups);
  return (first ?? []).filter((group) => rest.every((groups) => groups.includes(group)));
}

/** Whether this email is one of the owners. No owners means no one is. */
export function isOwnerEmail(email: string | null | undefined, owners: string[]): boolean {
  const normal = (email ?? "").trim().toLowerCase();
  return normal !== "" && owners.includes(normal);
}
