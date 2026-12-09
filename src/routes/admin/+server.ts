import { requireOwner } from "#lib/server/cms.ts";
import { cmsConfig } from "#lib/cms/config.ts";
import { adminHeaders } from "#lib/cms/guard.ts";
import { adminPage } from "#lib/cms/pages.ts";
import type { RequestHandler } from "./$types";

/**
 * Sveltia CMS, for owners. Its sign-in popup opens at {origin}/admin/auth, so the
 * origin must be the one the browser sees: behind the homelab's proxy that's
 * adapter-node's ORIGIN, which sign-in already needs (handoff/homelab-auth.md).
 */
export const GET: RequestHandler = async (event) => {
  await requireOwner(event);
  return new Response(adminPage(cmsConfig(event.url.origin)), { headers: adminHeaders("admin") });
};
