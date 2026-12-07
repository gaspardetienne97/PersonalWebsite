import { error } from "@sveltejs/kit";
import type { Component } from "svelte";
import { getLocale } from "@repo/i18n/runtime.js";
import { getPosts, postHeadings, postPath } from "#lib/posts.ts";
import type { PageLoad } from "./$types";

const modules = import.meta.glob<{ default: Component }>("/src/content/blog/*/*.md");

export const load: PageLoad = async ({ params }) => {
  // On the client getLocale() reads the cookie; changing language reloads the page.
  const locale = getLocale();
  const posts = getPosts(locale);
  const index = posts.findIndex((post) => post.slug === params.slug);
  const load = modules[postPath(params.slug, locale)];
  if (index === -1 || !load) error(404, `No post called “${params.slug}”`);

  const { default: Content } = await load();
  return {
    post: posts[index],
    Content,
    headings: postHeadings(params.slug, locale),
    // The language the page was loaded in: a post not translated into it says so.
    locale,
    // The posts before and after this one in the list, which is newest first.
    newer: posts[index - 1] ?? null,
    older: posts[index + 1] ?? null,
  };
};
