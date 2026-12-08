import { describe, expect, it } from "vite-plus/test";
import { getLocale, locales, overwriteGetLocale } from "@repo/i18n/runtime.js";
import type { ProjectFields } from "./entries";
import { PROJECT_ICONS } from "./icons";
import type { Localized } from "./localize";
import { projects } from "./projects";

// The projects are edited at /admin, so these check what holds for any content
// rather than today's projects.
describe("the projects, read from src/content/projects", () => {
  const files = import.meta.glob<Localized<ProjectFields>>("/src/content/projects/*.json", {
    eager: true,
    import: "default",
  });
  const fileOf = (slug: string) => files[`/src/content/projects/${slug}.json`];

  it("keeps every published project, ordered by its order", () => {
    const shown = Object.values(files).filter((file) => file.en.published !== false);
    expect(projects).toHaveLength(shown.length);
    const orders = projects.map((project) => fileOf(project.slug).en.order ?? Infinity);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it("gives each its icon, its link, and its cover when the file names one", () => {
    const icons = Object.values(PROJECT_ICONS) as unknown[];
    for (const project of projects) {
      const { en } = fileOf(project.slug);
      expect(icons, project.slug).toContain(project.icon);
      expect(project.icon, project.slug).toBe(PROJECT_ICONS[en.icon as keyof typeof PROJECT_ICONS]);
      expect(project.href, project.slug).toBe(en.href);
      if (en.cover) expect(project.cover, project.slug).toEqual(expect.any(String));
      else expect(project.cover, project.slug).toBeUndefined();
    }
  });

  it("reads its text in the current language, English when there's no translation", () => {
    const original = getLocale;
    try {
      for (const locale of locales) {
        overwriteGetLocale(() => locale);
        for (const project of projects) {
          const file = fileOf(project.slug);
          const label = `${project.slug} in ${locale}`;
          expect(project.title, label).toBe(file[locale]?.title || file.en.title);
          expect(project.summary, label).toBe(file[locale]?.summary || file.en.summary);
        }
      }
    } finally {
      overwriteGetLocale(original);
    }
  });

  it("follows a change of language on the same project", () => {
    // A project whose French summary differs from its English one, if any.
    const project = projects.find((p) => {
      const file = fileOf(p.slug);
      return file.fr?.summary && file.fr.summary !== file.en.summary;
    });
    if (!project) return;
    const file = fileOf(project.slug);
    const original = getLocale;
    try {
      overwriteGetLocale(() => "en");
      expect(project.summary).toBe(file.en.summary);
      overwriteGetLocale(() => "fr");
      expect(project.summary).toBe(file.fr!.summary);
    } finally {
      overwriteGetLocale(original);
    }
  });
});
