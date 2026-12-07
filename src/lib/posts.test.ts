import { describe, expect, it } from "vite-plus/test";
import {
  collectPosts,
  comparePosts,
  getPosts,
  hasLatest,
  headingsOf,
  postFile,
  sharedCategories,
} from "./posts.ts";
import { formatDate } from "@repo/i18n/format";

describe("hasLatest", () => {
  const dated = (...dates: string[]) => dates.map((date) => ({ date }));

  it("is true for one post, and for a first post newer than the second", () => {
    expect(hasLatest(dated("2024-9-16"))).toBe(true);
    expect(hasLatest(dated("2025-1-2", "2024-9-16"))).toBe(true);
    expect(hasLatest(dated("2024-9-16 18:30", "2024-9-16"))).toBe(true);
  });

  it("is false with no posts, and while the first two share a date", () => {
    expect(hasLatest([])).toBe(false);
    expect(hasLatest(dated("2024-9-16", "2024-9-16", "2024-9-16"))).toBe(false);
  });
});

describe("sharedCategories", () => {
  const tagged = (...lists: string[][]) => lists.map((categories) => ({ categories }));

  it("lists the categories every post carries", () => {
    expect(sharedCategories(tagged(["blog", "personal"], ["personal", "blog"]))).toEqual([
      "blog",
      "personal",
    ]);
    expect(sharedCategories(tagged(["blog", "svelte"], ["blog"], ["blog", "audio"]))).toEqual([
      "blog",
    ]);
  });

  it("is empty when nothing is shared, and for a single post", () => {
    expect(sharedCategories(tagged(["svelte"], ["audio"]))).toEqual([]);
    expect(sharedCategories(tagged(["blog"]))).toEqual([]);
    expect(sharedCategories([])).toEqual([]);
  });
});

describe("comparePosts", () => {
  const sorted = (posts: { date: string; slug: string }[]) =>
    posts.sort(comparePosts).map((post) => post.slug);

  it("puts the newest first, and reads a time on the same day", () => {
    expect(
      sorted([
        { date: "2024-9-16", slug: "a" },
        { date: "2025-1-2", slug: "b" },
        { date: "2024-9-16 18:30", slug: "c" },
      ]),
    ).toEqual(["b", "c", "a"]);
  });

  it("orders posts of one date by slug, whatever order they arrive in", () => {
    const day = (slug: string) => ({ date: "2024-9-16", slug });
    expect(sorted([day("post2"), day("post3"), day("welcome")])).toEqual([
      "welcome",
      "post3",
      "post2",
    ]);
    expect(sorted([day("welcome"), day("post3"), day("post2")])).toEqual([
      "welcome",
      "post3",
      "post2",
    ]);
  });
});

describe("headingsOf", () => {
  it("lists h2 and h3 with ids, skipping front matter, code and other levels", () => {
    const source = [
      "---",
      "title: A post",
      "---",
      "# Title",
      "## Why I built it",
      "```md",
      "## not a heading",
      "```",
      "### The `router` and [its grid](/about)",
      "#### Too deep",
      "## Été à Boston",
    ].join("\n");
    expect(headingsOf(source)).toEqual([
      { depth: 2, text: "Why I built it", id: "why-i-built-it" },
      { depth: 3, text: "The router and its grid", id: "the-router-and-its-grid" },
      { depth: 2, text: "Été à Boston", id: "ete-a-boston" },
    ]);
  });

  it("keeps ids unique when headings repeat", () => {
    expect(headingsOf("## Notes\n\n## Notes\n\n## !!!").map((h) => h.id)).toEqual([
      "notes",
      "notes-2",
      "section",
    ]);
  });
});

describe("collectPosts and postFile, over a table of post files", () => {
  const en = (slug: string, fields: Record<string, unknown> = {}) => ({
    [`/src/content/blog/en/${slug}.md`]: {
      metadata: {
        title: `English ${slug}`,
        description: `About ${slug}.`,
        date: "2024-9-16",
        categories: ["blog"],
        published: true,
        ...fields,
      },
    },
  });
  const translated = (locale: string, slug: string, fields: Record<string, unknown>) => ({
    [`/src/content/blog/${locale}/${slug}.md`]: { metadata: fields },
  });
  // Bodies long enough to tell their reading times apart: 230 words a minute.
  const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");

  it("lists a post with no translation in every locale, in English", () => {
    const modules = en("solo");
    for (const locale of ["en", "es", "fr", "ht"])
      expect(collectPosts(modules, {}, locale)).toMatchObject([
        { slug: "solo", title: "English solo", description: "About solo.", lang: "en" },
      ]);
  });

  it("takes title, description and reading time from a translation, the rest from English", () => {
    const modules = {
      ...en("hello", { date: "2025-1-2", categories: ["blog", "personal"], cover: "/c.webp" }),
      ...translated("fr", "hello", {
        title: "Bonjour",
        description: "Un billet.",
        date: "1999-1-1",
        categories: ["autre"],
        published: false,
        cover: "/autre.webp",
      }),
    };
    const sources = {
      "/src/content/blog/en/hello.md": words(230),
      "/src/content/blog/fr/hello.md": words(230 * 3),
    };
    expect(collectPosts(modules, sources, "fr")).toEqual([
      {
        slug: "hello",
        title: "Bonjour",
        description: "Un billet.",
        date: "2025-1-2",
        categories: ["blog", "personal"],
        published: true,
        cover: "/c.webp",
        readingMinutes: 3,
        lang: "fr",
      },
    ]);
    expect(collectPosts(modules, sources, "en")).toMatchObject([
      { title: "English hello", description: "About hello.", readingMinutes: 1, lang: "en" },
    ]);
  });

  it("hides an unpublished English post, even when it has a translation", () => {
    const modules = {
      ...en("draft", { published: false }),
      ...translated("fr", "draft", { title: "Brouillon", published: true }),
    };
    expect(collectPosts(modules, {}, "fr")).toEqual([]);
    expect(collectPosts(modules, {}, "en")).toEqual([]);
  });

  it("ignores a translation with no English original", () => {
    const modules = { ...en("kept"), ...translated("fr", "orphan", { title: "Orphelin" }) };
    expect(collectPosts(modules, {}, "fr").map((post) => post.slug)).toEqual(["kept"]);
  });

  it("falls back to English for a translation's empty description", () => {
    const modules = {
      ...en("half"),
      ...translated("es", "half", { title: "Mitad", description: "" }),
    };
    const sources = { "/src/content/blog/es/half.md": "---\ntitle: Mitad\n---\nHola." };
    expect(collectPosts(modules, sources, "es")).toMatchObject([
      { title: "Mitad", description: "About half.", lang: "es" },
    ]);
  });

  // Sveltia writes a translation's file when its language is turned on, even if
  // nothing is filled in: such a file is no translation, and English shows.
  it("shows English for a translation with an empty title or an empty body", () => {
    const modules = {
      ...en("untitled"),
      ...translated("fr", "untitled", { title: "", description: "Pas de titre." }),
      ...en("empty", { date: "2024-9-15" }),
      ...translated("fr", "empty", { title: "Vide", description: "Pas de texte." }),
    };
    const sources = {
      "/src/content/blog/en/untitled.md": words(230),
      "/src/content/blog/fr/untitled.md": `---\ntitle: ""\n---\n${words(230 * 3)}`,
      "/src/content/blog/en/empty.md": words(230),
      "/src/content/blog/fr/empty.md": "---\ntitle: Vide\ndescription: Pas de texte.\n---\n \n\t\n",
    };
    expect(collectPosts(modules, sources, "fr")).toMatchObject([
      { slug: "untitled", title: "English untitled", description: "About untitled.", lang: "en" },
      { slug: "empty", title: "English empty", description: "About empty.", lang: "en" },
    ]);
    expect(collectPosts(modules, sources, "fr")[0].readingMinutes).toBe(1);
    for (const slug of ["untitled", "empty"])
      expect(postFile(modules, sources, slug, "fr")).toBe(`/src/content/blog/en/${slug}.md`);
  });

  it("shows English for a translation whose source can't be found", () => {
    const modules = { ...en("hello"), ...translated("fr", "hello", { title: "Bonjour" }) };
    expect(postFile(modules, {}, "hello", "fr")).toBe("/src/content/blog/en/hello.md");
  });

  it("fails with the file when an English post has no title or date", () => {
    expect(() => collectPosts(en("untitled", { title: "" }), {}, "en")).toThrow(
      "/src/content/blog/en/untitled.md: en.title is required",
    );
    expect(() => collectPosts(en("undated", { date: undefined }), {}, "fr")).toThrow(
      "/src/content/blog/en/undated.md: en.date is required",
    );
  });

  it("orders the posts newest first", () => {
    const modules = { ...en("old", { date: "2020-1-1" }), ...en("new", { date: "2025-1-1" }) };
    expect(collectPosts(modules, {}, "en").map((post) => post.slug)).toEqual(["new", "old"]);
  });

  it("reads an ISO datetime by its day, which the pages can show", () => {
    const modules = {
      ...en("iso", { date: "2024-09-16T10:00:00Z" }),
      ...en("older", { date: "2024-9-15" }),
      ...en("newer", { date: "2024-9-17 08:00" }),
    };
    const posts = collectPosts(modules, {}, "en");
    expect(posts.map((post) => post.slug)).toEqual(["newer", "iso", "older"]);
    const iso = posts.find((post) => post.slug === "iso")!;
    expect(iso.date).toBe("2024-09-16");
    expect(formatDate(iso.date, "long", "en")).toBe("September 16, 2024");
  });

  it("fails with the file when an English post's date can't be read", () => {
    expect(() => collectPosts(en("bad", { date: "not a date" }), {}, "en")).toThrow(
      '/src/content/blog/en/bad.md: en.date must be a date like 2024-9-16, got "not a date"',
    );
    expect(() => collectPosts(en("odd", { date: 20240916 }), {}, "en")).toThrow(
      "/src/content/blog/en/odd.md: en.date must be a date like 2024-9-16, got 20240916",
    );
  });

  it("finds a post's file: the translation when there is one, English otherwise", () => {
    const modules = { ...en("hello"), ...translated("fr", "hello", { title: "Bonjour" }) };
    const sources = {
      "/src/content/blog/en/hello.md": "---\ntitle: Hello\n---\nHi.",
      "/src/content/blog/fr/hello.md": "---\ntitle: Bonjour\n---\nSalut.",
    };
    expect(postFile(modules, sources, "hello", "fr")).toBe("/src/content/blog/fr/hello.md");
    expect(postFile(modules, sources, "hello", "es")).toBe("/src/content/blog/en/hello.md");
    expect(postFile(modules, sources, "hello", "en")).toBe("/src/content/blog/en/hello.md");
  });
});

describe("the posts, read from src/content/blog", () => {
  it("has posts, and lists the same ones in every language", () => {
    const slugs = (locale: string) => getPosts(locale).map((post) => post.slug);
    expect(slugs("en").length).toBeGreaterThan(0);
    for (const locale of ["es", "fr", "ht"]) expect(slugs(locale)).toEqual(slugs("en"));
  });
});
