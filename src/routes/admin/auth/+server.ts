import { CMS_GITHUB_TOKEN } from "$app/env/private";
import { requireOwner } from "#lib/server/cms.ts";
import { adminHeaders, allowsTokenRequest } from "#lib/cms/guard.ts";
import { authPage } from "#lib/cms/pages.ts";
import type { RequestHandler } from "./$types";

/**
 * The editor's sign-in popup: for an owner, the GitHub token from the server's
 * environment, handed to the editor that opened it. Only a popup opened by this
 * site gets it (allowsTokenRequest); any other request gets the page without it.
 */
export const GET: RequestHandler = (event) => {
  requireOwner(event);
  const token = allowsTokenRequest(event.request.headers) ? CMS_GITHUB_TOKEN || null : null;
  return new Response(authPage(token), { headers: adminHeaders("auth") });
};
