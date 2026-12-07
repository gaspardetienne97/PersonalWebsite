// The build-time content check. Content modules throw when a file in src/content
// is broken (a missing field or picture). Left alone, that would only surface at
// runtime, when the Footer loads the Studio and every page fails; prerendering
// this endpoint makes `vp build` (and so the Nix rebuild a CMS save triggers)
// evaluate them and fail instead, leaving the running site as it was.
// It answers with counts only.
import { json } from "@sveltejs/kit";
import { about } from "#lib/content/about.ts";
import { projects } from "#lib/content/projects.ts";
import { STUDIO } from "#lib/content/studio.ts";
import { getPosts } from "#lib/posts.ts";

export const prerender = true;

export function GET() {
  return json({
    studio: Object.fromEntries(Object.entries(STUDIO).map(([kind, items]) => [kind, items.length])),
    projects: projects.length,
    // English decides which posts exist, so reading them in English checks them all.
    posts: getPosts("en").length,
    aboutWork: about("en").work.length,
  });
}
