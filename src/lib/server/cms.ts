import { error, redirect, type RequestEvent } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import { AUTHENTIK, cmsOwners, type SessionUser } from "#lib/server/auth.ts";
import { db } from "#lib/server/db/index.ts";
import { authAccount } from "#lib/server/db/schema.ts";
import { adminAccess, type AdminAccess } from "#lib/cms/guard.ts";
import { isOwnerEmail, sharedGroups } from "#lib/cms/owner.ts";

/**
 * The user's Authentik groups as of their last sign-in, from the ID token Better
 * Auth keeps on their account (refreshed on each sign-in). So adding someone to the
 * owner group, or removing them, takes effect when they next sign in. A database
 * error counts as no groups: the admin fails closed.
 */
async function authentikGroups(userId: string): Promise<string[]> {
  try {
    const accounts = await db
      .select({ idToken: authAccount.idToken })
      .from(authAccount)
      .where(and(eq(authAccount.userId, userId), eq(authAccount.providerId, AUTHENTIK)));
    return sharedGroups(accounts.map((account) => account.idToken));
  } catch (cause) {
    console.error("[cms] could not read the user's Authentik groups", cause);
    return [];
  }
}

/** The admin's answer for this user. Only an owner's email costs a database read. */
export async function cmsAccess(user: SessionUser | null | undefined): Promise<AdminAccess> {
  const owners = cmsOwners();
  const candidate = user && owners.group && isOwnerEmail(user.email, owners.emails);
  const groups = candidate ? await authentikGroups(user.id) : [];
  return adminAccess(owners, user && { email: user.email, groups });
}

/** Whether this user may use the CMS at /admin: the same rule as its gate (requireOwner). */
export const isOwner = async (user: SessionUser | null | undefined) =>
  (await cmsAccess(user)) === "ok";

/**
 * Owners only. Signed out: sign in and come back here, query string included (the
 * popup's provider, site_id and scope). Anyone else, or the admin turned off: a
 * plain 404, so /admin isn't advertised.
 */
export async function requireOwner(event: RequestEvent): Promise<void> {
  const { url, locals } = event;
  const access = await cmsAccess(locals.user);
  if (access === "ok") return;
  if (access === "sign-in")
    redirect(303, `/login?redirectTo=${encodeURIComponent(url.pathname + url.search)}`);
  error(404, "Not Found");
}
