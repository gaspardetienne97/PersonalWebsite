import { redirect } from "@sveltejs/kit";
import { getAuth } from "#lib/server/auth.ts";
import { isOwner } from "#lib/server/cms.ts";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  if (!locals.user) redirect(303, `/login?redirectTo=${encodeURIComponent(url.pathname)}`);
  const { name, email, image } = locals.user;
  // Only whether to show the link to /admin leaves the server, not the owner list.
  return { user: { name, email, image }, isOwner: await isOwner(locals.user) };
};

export const actions: Actions = {
  signOut: async ({ request }) => {
    await getAuth()?.api.signOut({ headers: request.headers });
    redirect(303, "/");
  },
};
