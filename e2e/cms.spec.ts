import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// The content is edited at /admin, so these read what to expect from the content
// files rather than pinning today's wording.
const CONTENT = join(import.meta.dirname, "..", "src", "content");
const read = (path: string) => readFileSync(join(CONTENT, path), "utf8");
const filesIn = (dir: string, ext: string) =>
  readdirSync(join(CONTENT, dir)).filter((name) => name.endsWith(ext));

type Localized = { en: Record<string, unknown> } & Record<string, Record<string, unknown>>;

/** A translated field, or the English one when it's empty, as the loaders do. */
const inLocale = (file: Localized, locale: string, field: string) => {
  const value = file[locale]?.[field];
  return typeof value === "string" && value !== "" ? value : String(file.en[field]);
};

/** The language comes from the PARAGLIDE_LOCALE cookie, as the language menu sets it. */
const useLocale = (page: Page, baseURL: string | undefined, locale: string) =>
  page.context().addCookies([{ name: "PARAGLIDE_LOCALE", value: locale, url: baseURL! }]);

test("without owners configured, /admin and its sign-in are not there", async ({ request }) => {
  for (const path of ["/admin", "/admin/auth"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
    // Neither the editor nor the sign-in popup's answer, which carries the token.
    expect(await response.text(), path).not.toMatch(
      /authorization:github|cms-auth|sveltia|"token"|gh[opsu]_\w{20,}/i,
    );
  }
});

test("the Studio shows the first drawing's French title", async ({ page, baseURL }) => {
  // Published drawings in the Studio's order: by `order`, then by id.
  const drawings = filesIn("studio/drawings", ".json")
    .map((name) => ({
      id: name.replace(/\.json$/, ""),
      file: JSON.parse(read(`studio/drawings/${name}`)) as Localized,
    }))
    .filter(({ file }) => file.en.published !== false)
    .sort(
      (a, b) =>
        Number(a.file.en.order ?? Infinity) - Number(b.file.en.order ?? Infinity) ||
        a.id.localeCompare(b.id),
    );
  test.skip(drawings.length === 0, "no published drawings");
  await useLocale(page, baseURL, "fr");
  await page.goto("/studio?type=drawings");
  await expect(
    page.getByText(inLocale(drawings[0].file, "fr", "title"), { exact: true }).first(),
  ).toBeVisible();
});

test("every published post opens, and an unpublished one is not there", async ({ page }) => {
  const posts = filesIn("blog/en", ".md").map((name) => {
    const front = read(`blog/en/${name}`).match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
    const field = (key: string) =>
      front
        .match(new RegExp(`^${key}:[ \\t]*(.*)$`, "m"))?.[1]
        .trim()
        .replace(/^(['"])(.*)\1$/, "$2");
    return {
      slug: name.replace(/\.md$/, ""),
      title: field("title") ?? "",
      published: field("published") === "true",
    };
  });
  expect(posts.length).toBeGreaterThan(0);
  for (const post of posts) {
    const response = await page.goto(`/blog/${post.slug}`);
    if (post.published) {
      expect(response?.status(), post.slug).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: post.title })).toBeVisible();
    } else expect(response?.status(), post.slug).toBe(404);
  }
});

test("About in French shows the French lede", async ({ page, baseURL }) => {
  const about = JSON.parse(read("pages/about.json")) as Localized;
  await useLocale(page, baseURL, "fr");
  await page.goto("/about");
  await expect(page.getByText(inLocale(about, "fr", "lede"), { exact: true })).toBeVisible();
});
