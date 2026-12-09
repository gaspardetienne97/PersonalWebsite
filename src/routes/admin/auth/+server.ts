import { CMS_GITHUB_TOKEN } from "$app/env/private";
import { requireOwner } from "#lib/server/cms.ts";
import { adminHeaders, authAnswer } from "#lib/cms/guard.ts";
import { authPage } from "#lib/cms/pages.ts";
import type { RequestHandler } from "./$types";

/**
 * The editor's sign-in popup: for an owner, the GitHub token from the server's
 * environment, handed to the editor that opened it. Only a popup opened by this
 * site gets it (authAnswer); any other request is told to sign in from the editor.
 */
export const GET: RequestHandler = async (event) => {
  await requireOwner(event);
  const answer = authAnswer(event.request.headers, CMS_GITHUB_TOKEN);
  return new Response(authPage(answer), { headers: adminHeaders("auth") });
};
