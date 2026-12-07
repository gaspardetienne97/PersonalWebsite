import { describe, expect, it } from "vite-plus/test";
import { about, aboutFrom, fill, type About } from "./about";
import type { Localized } from "./localize";

describe("fill", () => {
  it("escapes the text, then puts the given HTML in its placeholders", () => {
    expect(fill("Try <b> & {app}.", { app: '<a href="/music">Woodshed</a>' })).toBe(
      'Try &lt;b&gt; &amp; <a href="/music">Woodshed</a>.',
    );
  });
  it("leaves unknown placeholders as written", () => {
    expect(fill("{nope}", {})).toBe("{nope}");
  });
});

describe("about", () => {
  it("has the prose and the work items in English", () => {
    const en = about("en");
    expect(en.lede).toBeTruthy();
    expect(en.work.length).toBeGreaterThan(0);
  });
  it("falls back to English per field", () => {
    expect(about("ht").lede).toBeTruthy();
  });
  it("gives every work item a title and a body in every language", () => {
    for (const locale of ["en", "es", "fr", "ht"])
      for (const item of about(locale).work) {
        expect(item.title).toBeTruthy();
        expect(item.body).toBeTruthy();
      }
  });
});

const english: About = {
  lede: "Lede",
  work_intro: "Work intro",
  work: [
    { title: "One", body: "First", link: "projects" },
    { title: "Two", body: "Second", link: "" },
    { title: "Three", body: "Third", link: "this-website" },
  ],
  outside_heading: "Outside",
  outside_music: "Music {woodshed}",
  outside_creative: "Creative {studio}",
  site_intro: "Site",
  intro_heading: "Intro",
  intro_body: "Intro body",
  hello_body: "Hello",
  hello_body_social: "Find me on {places}",
};
const file = (over: Record<string, Partial<About>> = {}) =>
  ({ en: english, ...over }) as Localized<About>;

describe("aboutFrom", () => {
  it("takes translated fields and English for the rest", () => {
    const fr = aboutFrom(file({ fr: { lede: "Chapeau", outside_heading: "" } }), "fr");
    expect(fr.lede).toBe("Chapeau");
    expect(fr.outside_heading).toBe("Outside");
    expect(fr.intro_body).toBe("Intro body");
  });

  it("is English for a locale the file has nothing in", () => {
    expect(aboutFrom(file(), "ht")).toEqual(english);
  });

  it("takes each work item's link from English by position", () => {
    const es = aboutFrom(
      file({
        es: {
          work: [
            { title: "Uno", body: "Primero", link: "" },
            { title: "Dos", body: "Segundo", link: "projects" },
            { title: "Tres", body: "Tercero" },
          ],
        },
      }),
      "es",
    );
    expect(es.work).toEqual([
      { title: "Uno", body: "Primero", link: "projects" },
      { title: "Dos", body: "Segundo", link: "" },
      { title: "Tres", body: "Tercero", link: "this-website" },
    ]);
  });

  it("keeps English for a work item's untranslated title or body", () => {
    const es = aboutFrom(
      file({
        es: {
          work: [
            { title: "Uno", body: "" },
            { title: "", body: "Segundo" },
            { title: "Tres", body: "Tercero" },
          ],
        },
      }),
      "es",
    );
    expect(es.work[0]).toEqual({ title: "Uno", body: "First", link: "projects" });
    expect(es.work[1]).toEqual({ title: "Two", body: "Segundo", link: "" });
  });

  it("uses the English list when a translation's list is a different length", () => {
    const es = aboutFrom(
      file({ es: { lede: "Hola", work: [{ title: "Uno", body: "Primero" }] } }),
      "es",
    );
    expect(es.lede).toBe("Hola");
    expect(es.work).toEqual(english.work);
  });

  it("fails naming the file when a required English field is empty", () => {
    expect(() => aboutFrom(file({ en: { ...english, lede: "" } }), "en")).toThrow(
      /src\/content\/pages\/about\.json: en\.lede/,
    );
  });

  it("fails naming the file when an English work item has no body", () => {
    const work = [{ title: "One", body: "" }];
    expect(() => aboutFrom(file({ en: { ...english, work } }), "en")).toThrow(
      /src\/content\/pages\/about\.json: en\.work\[0\]\.body/,
    );
  });
});
