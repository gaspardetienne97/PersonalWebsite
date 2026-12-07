import { error, redirect, type RequestEvent } from "@sveltejs/kit";
import { cmsOwners } from "#lib/server/auth.ts";
import { adminAccess } from "#lib/cms/guard.ts";

/**
 * Owners only. Signed out: sign in and come back here, query string included (the
 * popup's provider, site_id and scope). Anyone else, or the admin turned off: a
 * plain 404, so /admin isn't advertised.
 */
export function requireOwner(event: RequestEvent): void {
  const { url, locals } = event;
  const access = adminAccess(cmsOwners(), locals.user);
  if (access === "ok") return;
  if (access === "sign-in")
    redirect(303, `/login?redirectTo=${encodeURIComponent(url.pathname + url.search)}`);
  error(404, "Not Found");
}
