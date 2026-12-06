import { describe, expect, it } from "vite-plus/test";
import { getLocale, overwriteGetLocale } from "@repo/i18n/runtime.js";
import { PROJECT_ICONS } from "./icons";
import { projects } from "./projects";

describe("the projects, read from src/content/projects", () => {
  const bySlug = (slug: string) => projects.find((project) => project.slug === slug)!;

  it("keeps every project, in its order", () => {
    expect(projects.map((project) => project.slug)).toEqual([
      "woodshed",
      "narrator",
      "listplay",
      "this-website",
    ]);
  });

  it("gives each its icon, its cover when it has one, and its year", () => {
    const woodshed = bySlug("woodshed");
    expect(woodshed.icon).toBe(PROJECT_ICONS.piano);
    expect(woodshed.cover).toEqual(expect.any(String));
    expect(woodshed).toMatchObject({ href: "/music", fullscreen: true, year: 2026 });
    expect(bySlug("listplay").cover).toBeUndefined();
  });

  it("answers in the current language each time it is read", () => {
    const site = bySlug("this-website");
    expect(site.title).toBe("This website");
    const original = getLocale;
    try {
      overwriteGetLocale(() => "fr");
      expect(site.title).toBe("Ce site");
    } finally {
      overwriteGetLocale(original);
    }
    expect(site.title).toBe("This website");
  });
});
