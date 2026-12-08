import { describe, expect, it } from "vitest";
import { STUDIO, STUDIO_KINDS, kindsByWork, newestByKind, zoomSteps } from "./studio";
import { getLocale, locales, overwriteGetLocale } from "@repo/i18n/runtime.js";
import type { StudioFile } from "./entries";

describe("kindsByWork", () => {
  const kinds = kindsByWork();

  it("keeps every kind, once", () => {
    expect(kinds.map((k) => k.kind).sort()).toEqual(STUDIO_KINDS.map((k) => k.kind).sort());
  });

  it("puts kinds that hold work before the empty ones, each group in the usual order", () => {
    const counts = kinds.map((k) => STUDIO[k.kind].length);
    const firstEmpty = counts.findIndex((n) => n === 0);
    if (firstEmpty !== -1) expect(counts.slice(firstEmpty).every((n) => n === 0)).toBe(true);
    const order = (list: typeof kinds) => list.map((k) => STUDIO_KINDS.indexOf(k));
    const split = firstEmpty === -1 ? kinds.length : firstEmpty;
    for (const group of [kinds.slice(0, split), kinds.slice(split)])
      expect(order(group)).toEqual([...order(group)].sort((a, b) => a - b));
  });
});

describe("newestByKind", () => {
  it("gives one piece for each kind that holds work, none older than its siblings", () => {
    const picks = newestByKind();
    expect(picks.map((p) => p.kind)).toEqual(
      kindsByWork()
        .filter((k) => STUDIO[k.kind].length > 0)
        .map((k) => k.kind),
    );
    for (const pick of picks)
      for (const other of STUDIO[pick.kind])
        expect(pick.media.year ?? 0).toBeGreaterThanOrEqual(other.media.year ?? 0);
  });
});

describe("zoomSteps", () => {
  it("offers twice and four times while four times stays near the picture's own pixels", () => {
    // A tall drawing fitted at 385px, its file 1600px wide: 4x is 1540px.
    expect(zoomSteps(385, 1600)).toEqual([2, 4]);
    // One and a half times its own pixels is the limit.
    expect(zoomSteps(600, 1600)).toEqual([2, 4]);
    expect(zoomSteps(601, 1600)).toEqual([2]);
  });

  it("always offers the first step, even for a picture already near its own size", () => {
    expect(zoomSteps(1000, 1600)).toEqual([2]);
    expect(zoomSteps(1500, 1600)).toEqual([2]);
  });
});

// The drawings are edited at /admin, so these check what holds for any content
// rather than today's drawings.
describe("the drawings, read from src/content/studio/drawings", () => {
  const files = import.meta.glob<StudioFile>("/src/content/studio/drawings/*.json", {
    eager: true,
    import: "default",
  });
  const fileOf = (id: string) => files[`/src/content/studio/drawings/${id}.json`];
  const drawings = STUDIO.drawings;

  it("keeps every published drawing, ordered by its order", () => {
    const shown = Object.values(files).filter((file) => file.en.published !== false);
    expect(drawings).toHaveLength(shown.length);
    const orders = drawings.map((item) => fileOf(item.media.id).en.order ?? Infinity);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it("gives each a small picture of a real size and a large one for the viewer", () => {
    for (const { media } of drawings) {
      if (media.type !== "image") throw new Error(`${media.id} should be an image`);
      expect(media.width, media.id).toBeGreaterThan(0);
      expect(media.width, media.id).toBeLessThanOrEqual(720);
      expect(media.height, media.id).toBeGreaterThan(0);
      expect(media.small, media.id).toEqual(expect.any(String));
      expect(media.large, media.id).toEqual(expect.any(String));
    }
  });

  it("reads titles in the current language, English when there's no translation", () => {
    const original = getLocale;
    try {
      for (const locale of locales) {
        overwriteGetLocale(() => locale);
        for (const { media } of drawings) {
          const file = fileOf(media.id);
          expect(media.title, `${media.id} in ${locale}`).toBe(
            file[locale]?.title || file.en.title,
          );
        }
      }
    } finally {
      overwriteGetLocale(original);
    }
  });

  it("follows a change of language on the same entry", () => {
    // A drawing whose French title differs from its English one, if any.
    const item = drawings.find(({ media }) => {
      const file = fileOf(media.id);
      return file.fr?.title && file.fr.title !== file.en.title;
    });
    if (!item) return;
    const file = fileOf(item.media.id);
    const original = getLocale;
    try {
      overwriteGetLocale(() => "en");
      expect(item.media.title).toBe(file.en.title);
      overwriteGetLocale(() => "fr");
      expect(item.media.title).toBe(file.fr!.title);
    } finally {
      overwriteGetLocale(original);
    }
  });
});
