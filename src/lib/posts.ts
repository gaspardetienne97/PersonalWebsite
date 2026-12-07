import type { Post, PostHeading } from "#lib/types.ts";
import { requireFields } from "#lib/content/localize.ts";
import { m } from "@repo/i18n/messages.js";
import { getLocale } from "@repo/i18n/runtime.js";

/** A post's front matter, as mdsvex gives it. */
type PostFields = Partial<Omit<Post, "slug" | "readingMinutes" | "lang">>;
export type PostModule = { metadata?: PostFields };

// One folder per language, as Sveltia's multiple_folders i18n layout writes them:
// src/content/blog/<locale>/<slug>.md. English is the original.
const modules = import.meta.glob<PostModule>("/src/content/blog/*/*.md", { eager: true });
const sources = import.meta.glob<string>("/src/content/blog/*/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});

const ENGLISH = /^\/src\/content\/blog\/en\/(.+)\.md$/;

/** Rough reading time at 230 words a minute, ignoring front matter and code fences. */
export function readingMinutes(source: string): number {
  const body = source.replace(/^---[\s\S]*?---/, "").replace(/```[\s\S]*?```/g, " ");
  const words = body.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 230));
}

/**
 * Newest first. Posts of one date fall back to the slug, descending, so the order
 * is the same on every page and never depends on how the files were read.
 */
export function comparePosts(a: Pick<Post, "date" | "slug">, b: Pick<Post, "date" | "slug">) {
  const byDate = parseDate(b.date).getTime() - parseDate(a.date).getTime();
  return byDate || (a.slug < b.slug ? 1 : a.slug > b.slug ? -1 : 0);
}

/**
 * Whether the first post of a newest-first list is the latest one for certain:
 * the only post, or strictly newer than the second. Two posts of one date say
 * nothing about which came last, so the list does not call either "Latest".
 */
export function hasLatest(posts: Pick<Post, "date">[]): boolean {
  if (posts.length < 2) return posts.length === 1;
  return parseDate(posts[0].date).getTime() > parseDate(posts[1].date).getTime();
}

/** Categories every post carries. A tag they all share tells none of them apart. */
export function sharedCategories(posts: Pick<Post, "categories">[]): string[] {
  if (posts.length < 2) return [];
  return posts[0].categories.filter((name) =>
    posts.every((post) => post.categories.includes(name)),
  );
}

/**
 * The h2 and h3 headings of a post's Markdown, each with an id for a link.
 * ponytail: read from the source text, so smart punctuation and inline HTML in a
 * heading are not applied here. If that matters, turn on mdsvex's `heading_ids`
 * and read the headings from the rendered page instead.
 */
export function headingsOf(source: string): PostHeading[] {
  const body = source.replace(/^---[\s\S]*?---/, "").replace(/```[\s\S]*?```/g, "");
  const seen = new Map<string, number>();
  return [...body.matchAll(/^(#{2,3})[ \t]+(.+?)[ \t]*#*$/gm)].map(([, marks, raw]) => {
    const text = raw.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*_]/g, "");
    const slug =
      text
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "section";
    const count = (seen.get(slug) ?? 0) + 1;
    seen.set(slug, count);
    return { depth: marks.length as 2 | 3, text, id: count > 1 ? `${slug}-${count}` : slug };
  });
}

/** Whether a post file has any text after its front matter. */
const hasBody = (source: string | undefined) =>
  !!source && source.replace(/^---\r?\n[\s\S]*?\r?\n---[^\n]*(\r?\n|$)/, "").trim() !== "";

/**
 * The file to show for a post, from the tables of post files keyed by path
 * (`modules` for front matter, `sources` for the Markdown): its translation when
 * there is one, else English. Sveltia writes a translation's file as soon as its
 * language is turned on, so a translation with no title or no body counts as
 * none, and English shows.
 */
export function postFile(
  modules: Record<string, PostModule>,
  sources: Record<string, string>,
  slug: string,
  locale: string,
): string {
  const translated = `/src/content/blog/${locale}/${slug}.md`;
  const title = modules[translated]?.metadata?.title;
  const usable =
    locale !== "en" &&
    typeof title === "string" &&
    title.trim() !== "" &&
    hasBody(sources[translated]);
  return usable ? translated : `/src/content/blog/en/${slug}.md`;
}

/**
 * Published posts, newest first, from the tables Vite makes of the post files
 * (`modules` for front matter, `sources` for the Markdown). English decides which
 * posts exist, their date, categories, cover and whether they are published, and
 * a published English post without a title or date throws (failing the build).
 * A translation gives only its own title, description and body; a translation
 * with no English original, or with no title or body (see postFile), is ignored.
 */
export function collectPosts(
  modules: Record<string, PostModule>,
  sources: Record<string, string>,
  locale: string,
): Post[] {
  const posts: Post[] = [];
  for (const [path, file] of Object.entries(modules)) {
    const slug = path.match(ENGLISH)?.[1];
    const en = file.metadata;
    if (!slug || !en?.published) continue;
    requireFields(path, en, ["title", "date"]);
    const date = dayOf(en.date);
    if (typeof en.date !== "string" || Number.isNaN(parseDate(date).getTime()))
      throw new Error(
        `${path}: en.date must be a date like 2024-9-16, got ${JSON.stringify(en.date)}`,
      );
    const shown = postFile(modules, sources, slug, locale);
    const translation = modules[shown]?.metadata;
    posts.push({
      slug,
      title: translation?.title || en.title!,
      description: translation?.description || en.description || "",
      date,
      categories: en.categories ?? [],
      published: true,
      cover: en.cover,
      readingMinutes: readingMinutes(sources[shown] ?? ""),
      lang: shown === path ? "en" : locale,
    });
  }
  return posts.sort(comparePosts);
}

/** The file to show for a post in a language. */
export const postPath = (slug: string, locale: string = getLocale()) =>
  postFile(modules, sources, slug, locale);

/** The headings of one published post, in reading order. */
export const postHeadings = (slug: string, locale: string = getLocale()) =>
  headingsOf(sources[postPath(slug, locale)] ?? "");

/** Published posts in a language, newest first. */
export const getPosts = (locale: string = getLocale()): Post[] =>
  collectPosts(modules, sources, locale);

/**
 * A category is an id in a post's front matter. The ones listed here are shown
 * in the visitor's language; any other shows as written.
 */
const CATEGORY_LABELS: Record<string, () => string> = {
  blog: m.blog_category_blog,
  personal: m.blog_category_personal,
};
export const categoryLabel = (category: string) => CATEGORY_LABELS[category]?.() ?? category;

/**
 * An ISO datetime (2024-09-16T10:00:00Z, as a CMS may write) cut to its day, which
 * every page can read; 2024-9-16 and 2024-9-16 18:30 stay as written.
 */
const dayOf = (date: unknown) =>
  typeof date === "string" && date.includes("T") ? date.slice(0, 10) : String(date);

/**
 * Dates in front matter look like 2024-9-16, or 2024-9-16 18:30; Safari wants
 * slashes. An ISO datetime is read by its day.
 */
export function parseDate(date: string): Date {
  return new Date(dayOf(date).replaceAll("-", "/"));
}
