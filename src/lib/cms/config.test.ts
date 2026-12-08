import { describe, expect, it } from "vite-plus/test";
import { locales } from "@repo/i18n/runtime.js";
import { PROJECT_ICONS } from "#lib/content/icons.ts";
import { ABOUT_LINKS, ABOUT_PLACEHOLDERS, type About } from "#lib/content/about.ts";
import { STUDIO_KINDS } from "#lib/content/studio.ts";
import type { ProjectFields, StudioFields } from "#lib/content/entries.ts";
import type { Post } from "#lib/types.ts";
import { cmsConfig, type CmsCollection, type CmsField } from "./config";

const config = cmsConfig("https://example.com");

const collection = (name: string): CmsCollection => {
  const found = config.collections.find((c) => c.name === name);
  if (!found) throw new Error(`no collection "${name}"`);
  return found;
};
const fieldsOf = (c: CmsCollection): CmsField[] =>
  "fields" in c ? c.fields : c.files.flatMap((file) => file.fields);
const field = (fields: CmsField[], name: string): CmsField => {
  const found = fields.find((f) => f.name === name);
  if (!found) throw new Error(`no field "${name}"`);
  return found;
};
const optionValues = (f: CmsField) =>
  (f.options ?? []).map((option) => (typeof option === "string" ? option : option.value));
/** Required in English: Sveltia's default (absent), or a list of locales that includes it. */
const isRequired = (f: CmsField) =>
  f.required === undefined || (Array.isArray(f.required) && f.required.includes("en"));
/** Whether Sveltia would accept a non-empty value: it builds a RegExp from the string. */
const passes = (f: CmsField, value: string) => {
  if (!f.pattern) throw new Error(`no pattern on "${f.name}"`);
  return new RegExp(f.pattern[0]).test(value);
};
/** Every field, list subfields included. */
const allFields = (fields: CmsField[]): CmsField[] =>
  fields.flatMap((f) => [
    f,
    ...allFields(f.fields ?? []),
    ...(f.field ? allFields([f.field]) : []),
  ]);

// Every key the loaders read, written out so a field the CMS saves under a name
// no loader knows fails here. `satisfies` keeps each list honest to its type.
const STUDIO_KEYS = [
  "title",
  "order",
  "year",
  "medium",
  "note",
  "published",
  "alt",
  "image",
  "src",
  "embed",
  "cover",
  "poster",
  "youtubeId",
] as const satisfies readonly (keyof StudioFields)[];
const PROJECT_KEYS = [
  "title",
  "summary",
  "description",
  "href",
  "fullscreen",
  "stack",
  "icon",
  "colors",
  "cover",
  "year",
  "order",
  "published",
] as const satisfies readonly (keyof ProjectFields)[];
const ABOUT_KEYS = [
  "lede",
  "work_intro",
  "work",
  "outside_heading",
  "outside_music",
  "outside_creative",
  "site_intro",
  "intro_heading",
  "intro_body",
  "hello_body",
  "hello_body_social",
] as const satisfies readonly (keyof About)[];
const POST_KEYS = [
  "title",
  "description",
  "date",
  "categories",
  "published",
  "cover",
] as const satisfies readonly (keyof Post)[];
const IMAGE_KINDS = ["doodles", "drawings", "paintings", "photos"];
const pieceKinds = STUDIO_KINDS.map((k) => k.kind).filter((kind) => kind !== "projects");

describe("cmsConfig", () => {
  it("offers exactly the site's languages, English first and default", () => {
    expect(config.i18n.locales).toEqual([...locales]);
    expect(config.i18n.locales[0]).toBe("en");
    expect(config.i18n.default_locale).toBe("en");
    expect(config.i18n.structure).toBe("single_file");
  });

  it("signs in through this site's /admin/auth", () => {
    expect(config.backend).toMatchObject({
      name: "github",
      repo: "gaspardetienne97/PersonalWebsite",
      branch: "main",
      base_url: "https://example.com",
      auth_endpoint: "admin/auth",
    });
  });

  it("signs in only through GitHub, not with a pasted token", () => {
    expect(config.backend.auth_methods).toEqual(["oauth"]);
  });

  it("leaves empty optional fields out of the files, so an empty order can't sort first", () => {
    expect(config.output).toEqual({ omit_empty_optional_fields: true });
  });

  it("requires translatable fields in English only, so a save needn't wait for translations", () => {
    for (const c of config.collections)
      for (const f of allFields(fieldsOf(c)))
        if (f.i18n === true)
          expect([false, ["en"]], `${c.name}.${f.name}`).toContainEqual(f.required);
  });

  it("is the whole configuration, so no config.yml is fetched", () => {
    expect(config.load_config_file).toBe(false);
  });

  it("keeps every collection inside src/content", () => {
    for (const c of config.collections) {
      const paths = "folder" in c ? [c.folder] : c.files.map((file) => file.file);
      for (const path of paths) expect(path, c.name).toMatch(/^src\/content\//);
    }
  });

  it("turns on translation in every collection and file, or field-level i18n is ignored", () => {
    for (const c of config.collections) {
      expect(c.i18n, c.name).toBeTruthy();
      if ("files" in c) for (const file of c.files) expect(file.i18n, file.name).toBe(true);
    }
  });

  it("gives every pattern a valid regular expression and a message", () => {
    for (const c of config.collections)
      for (const f of allFields(fieldsOf(c)))
        if (f.pattern) {
          expect(() => new RegExp(f.pattern![0]), `${c.name}.${f.name}`).not.toThrow();
          expect(f.pattern[1], `${c.name}.${f.name}`).not.toBe("");
        }
  });

  it("says that switching off Published hides an entry but doesn't make it private", () => {
    for (const c of config.collections)
      for (const f of fieldsOf(c))
        if (f.name === "published") expect(f.hint, c.name).toMatch(/still public in the GitHub/);
  });

  it("offers only icons the code can draw", () => {
    const icon = field(fieldsOf(collection("projects")), "icon");
    expect(icon.widget).toBe("select");
    expect(optionValues(icon)).toEqual(Object.keys(PROJECT_ICONS));
    expect(isRequired(icon)).toBe(true);
  });
});

describe("studio collections", () => {
  it("has one JSON collection per kind of piece, in that kind's folder", () => {
    for (const kind of pieceKinds) {
      const c = collection(kind);
      expect("folder" in c && c.folder).toBe(`src/content/studio/${kind}`);
      expect(c.format).toBe("json");
    }
  });

  it("stores media as bare file names next to the entry", () => {
    for (const kind of pieceKinds) {
      const c = collection(kind);
      expect(c.media_folder, kind).toBe("");
      expect(c.public_folder, kind).toBe("");
    }
  });

  it("writes only fields the loader reads", () => {
    for (const kind of pieceKinds)
      for (const f of fieldsOf(collection(kind)))
        expect(STUDIO_KEYS as readonly string[], `${kind}.${f.name}`).toContain(f.name);
  });

  it("requires what the loader requires of a picture", () => {
    for (const kind of IMAGE_KINDS) {
      const fields = fieldsOf(collection(kind));
      for (const name of ["title", "alt", "image"])
        expect(isRequired(field(fields, name)), `${kind}.${name}`).toBe(true);
      expect(field(fields, "image").widget).toBe("image");
    }
  });

  it("requires a title of music and videos, and leaves their media optional", () => {
    for (const kind of ["music", "videos"]) {
      const fields = fieldsOf(collection(kind));
      expect(isRequired(field(fields, "title"))).toBe(true);
      for (const f of fields.filter((f) => f.name !== "title" && f.name !== "published"))
        expect(isRequired(f), `${kind}.${f.name}`).toBe(false);
    }
  });

  it("translates the text and keeps the rest in English only", () => {
    for (const kind of pieceKinds)
      for (const f of fieldsOf(collection(kind))) {
        const text = ["title", "medium", "note", "alt"].includes(f.name);
        expect(Boolean(f.i18n), `${kind}.${f.name}`).toBe(text);
      }
  });
});

describe("projects collection", () => {
  const c = collection("projects");
  const fields = fieldsOf(c);

  it("is a JSON file per project with its media next to it", () => {
    expect("folder" in c && c.folder).toBe("src/content/projects");
    expect(c.format).toBe("json");
    expect(c.media_folder).toBe("");
    expect(c.public_folder).toBe("");
  });

  it("writes only fields the loader reads", () => {
    for (const f of fields) expect(PROJECT_KEYS as readonly string[]).toContain(f.name);
  });

  it("requires what the loader requires", () => {
    for (const name of ["title", "summary", "description", "href", "icon"])
      expect(isRequired(field(fields, name)), name).toBe(true);
  });

  it("accepts a link only to a path on this site or an https:// URL", () => {
    const href = field(fields, "href");
    for (const ok of ["/pdf", "/", "/about#this-website", "https://example.com/x?y=1"])
      expect(passes(href, ok), ok).toBe(true);
    for (const bad of [
      "//example.com",
      "pdf",
      "http://example.com",
      "https://",
      "javascript:alert(1)",
      "/pdf and more",
    ])
      expect(passes(href, bad), bad).toBe(false);
  });

  it("lists colours as colour pickers", () => {
    expect(field(fields, "colors").field?.widget).toBe("color");
  });
});

describe("blog collection", () => {
  const c = collection("blog");
  const fields = fieldsOf(c);

  it("keeps each language's post in its own folder as Markdown with front matter", () => {
    expect("folder" in c && c.folder).toBe("src/content/blog");
    // Only English is on for a new post: a translation file is written only when
    // one is turned on, and postFile() shows English for one left empty.
    expect(c.i18n).toEqual({ structure: "multiple_folders", initial_locales: "default" });
    expect(c.extension).toBe("md");
    expect(c.format).toBe("frontmatter");
  });

  it("writes only front matter the loader reads, plus the body", () => {
    for (const f of fields)
      if (f.name !== "body") expect(POST_KEYS as readonly string[]).toContain(f.name);
    expect(field(fields, "body").widget).toBe("markdown");
  });

  it("requires a title and a date", () => {
    for (const name of ["title", "date"]) expect(isRequired(field(fields, name)), name).toBe(true);
  });

  it("warns that braces in a post break the build", () => {
    expect(field(fields, "body").hint).toMatch(/Curly braces/);
  });

  it("writes the date alone, the way the posts already do", () => {
    const date = field(fields, "date");
    expect(date).toMatchObject({ widget: "datetime", type: "date", format: "YYYY-M-D" });
  });

  it("lets English alone decide the date, categories, cover and publishing", () => {
    for (const name of ["date", "categories", "cover", "published"])
      expect(field(fields, name).i18n ?? false, name).toBe(false);
  });

  it("puts uploaded pictures where the site serves them", () => {
    expect(c.media_folder).toBe("/static/uploads/blog");
    expect(c.public_folder).toBe("/uploads/blog");
  });
});

describe("about page", () => {
  const c = collection("pages");
  const about = "files" in c ? c.files.find((file) => file.name === "about") : undefined;
  const fields = about?.fields ?? [];

  it("edits src/content/pages/about.json", () => {
    expect(about?.file).toBe("src/content/pages/about.json");
    expect(about?.format ?? c.format).toBe("json");
  });

  it("has exactly the fields the page reads, all required and translatable", () => {
    expect(fields.map((f) => f.name).sort()).toEqual([...ABOUT_KEYS].sort());
    for (const f of fields) {
      expect(isRequired(f), f.name).toBe(true);
      expect(f.i18n, f.name).toBe(true);
    }
  });

  it("offers the links the page knows, copied from English rather than translated", () => {
    const work = field(fields, "work");
    const link = field(work.fields ?? [], "link");
    expect(link.widget).toBe("select");
    // No link is an empty choice, not an option.
    expect(["", ...optionValues(link)]).toEqual([...ABOUT_LINKS]);
    expect(isRequired(link)).toBe(false);
    expect(link.i18n).toBe("duplicate");
    for (const name of ["title", "body"]) {
      const sub = field(work.fields ?? [], name);
      expect(sub.i18n, name).toBe(true);
      expect(isRequired(sub), name).toBe(true);
    }
  });

  it("won't save a language's text without the placeholder the page fills", () => {
    for (const [name, placeholder] of Object.entries(ABOUT_PLACEHOLDERS)) {
      const f = field(fields, name);
      expect(f.hint, name).toContain(`{${placeholder}}`);
      // Checked in every language, since a translation without it falls back to English.
      expect(f.i18n, name).toBe(true);
      expect(passes(f, `Before {${placeholder}} after.`), name).toBe(true);
      expect(passes(f, `Before ${placeholder} after.`), name).toBe(false);
      expect(passes(f, `Before {${placeholder.toUpperCase()}} after.`), name).toBe(false);
    }
  });
});

describe("media fields", () => {
  // Where the loader reads only a file next to the entry, a URL can't be offered;
  // mediaUrl() lets src, cover and poster be full URLs, and blog covers are used as given.
  const URL_OK: Record<string, boolean> = {
    "doodles.image": false,
    "drawings.image": false,
    "paintings.image": false,
    "photos.image": false,
    "music.src": true,
    "music.cover": true,
    "videos.src": true,
    "videos.poster": true,
    "projects.cover": true,
    "blog.cover": true,
  };

  it("offers a URL only where the loader can read one", () => {
    const seen: Record<string, boolean> = {};
    for (const c of config.collections)
      for (const f of allFields(fieldsOf(c)))
        if (f.widget === "image" || f.widget === "file")
          seen[`${c.name}.${f.name}`] = f.choose_url ?? true;
    expect(seen).toEqual(URL_OK);
  });
});

describe("uploads", () => {
  it("are renamed to plain lowercase names and saved as WebP", () => {
    const media = config.media_libraries.default.config;
    expect(media.slugify_filename).toBe(true);
    expect(media.transformations.raster_image.format).toBe("webp");
  });
});
