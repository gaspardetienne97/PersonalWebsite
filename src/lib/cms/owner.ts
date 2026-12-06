/** CMS_OWNER_EMAILS as a list: comma-separated, trimmed, lowercased, blanks dropped. */
export function parseOwnerEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/** Whether this email is one of the owners. No owners means no one is. */
export function isOwnerEmail(email: string | null | undefined, owners: string[]): boolean {
  const normal = (email ?? "").trim().toLowerCase();
  return normal !== "" && owners.includes(normal);
}
