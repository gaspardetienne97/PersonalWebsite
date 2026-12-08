/**
 * Sveltia CMS's configuration for /admin: what the editor can change, and how it
 * writes the files the site reads (src/lib/content/*, src/lib/posts.ts). Field
 * names and required fields here must match the loaders; config.test.ts holds
 * them together. Option names follow Sveltia CMS 5.6 (see SVELTIA_VERSION).
 *
 * Files use Sveltia's single_file i18n layout, `{ "en": {...}, "fr": {...} }`:
 * every field under "en", only translatable fields under the other locales.
 * Blog posts are one Markdown file per language instead.
 */
import { locales } from "@repo/i18n/runtime.js";
import { ABOUT_LINKS, ABOUT_PLACEHOLDERS } from "#lib/content/about.ts";
import { PROJECT_ICONS } from "#lib/content/icons.ts";
import type { StudioKind } from "#lib/content/studio.ts";

const REPO = "gaspardetienne97/PersonalWebsite";
const DEFAULT_LOCALE = "en";
const BRANCH = "main";

type Widget =
  | "string"
  | "text"
  | "markdown"
  | "number"
  | "boolean"
  | "select"
  | "list"
  | "image"
  | "file"
  | "datetime"
  | "color";

export type CmsOption = string | { label: string; value: string };

/** The subset of Sveltia's field options this site uses. */
export type CmsField = {
  name: string;
  label: string;
  widget: Widget;
  /** true: written per language. "duplicate": English's value copied to every language. Absent: English only. */
  i18n?: true | "duplicate";
  /**
   * Sveltia treats a field as required unless this is false, and a translatable
   * one as required in every language: a list of locales narrows that.
   */
  required?: false | string[];
  hint?: string;
  default?: string | boolean;
  value_type?: "int";
  options?: CmsOption[];
  /** A list of single values (`list`). */
  field?: CmsField;
  /** A list of objects (`list`). */
  fields?: CmsField[];
  label_singular?: string;
  summary?: string;
  /** datetime: date only, and how it's written. */
  type?: "date";
  format?: string;
  /** image/file: allowed MIME types or extensions. */
  accept?: string;
  /** image/file: whether a URL can be given instead of a file. Default true. */
  choose_url?: boolean;
  /** color: let the hex value be typed as well as picked. */
  allowInput?: boolean;
  /**
   * A regular expression (as a string: the config travels as JSON) a non-empty
   * value must match before it can be saved, and the message shown when it
   * doesn't. A translatable field is checked in every language.
   */
  pattern?: [string, string];
};

type Translation = true | { structure: "multiple_folders"; initial_locales: "default" };

export type CmsEntryCollection = {
  name: string;
  label: string;
  label_singular: string;
  description?: string;
  folder: string;
  format: "json" | "frontmatter";
  extension: "json" | "md";
  create: true;
  slug: string;
  identifier_field: string;
  /** Relative to the entry's file; "" keeps uploads next to it. A leading slash is from the repo root. */
  media_folder: string;
  public_folder: string;
  i18n: Translation;
  fields: CmsField[];
};

export type CmsFileCollection = {
  name: string;
  label: string;
  format: "json";
  i18n: true;
  /** Each file needs its own `i18n: true` as well as the collection's. */
  files: {
    name: string;
    label: string;
    file: string;
    format: "json";
    i18n: true;
    fields: CmsField[];
  }[];
};

export type CmsCollection = (CmsEntryCollection | CmsFileCollection) & {
  media_folder?: string;
  public_folder?: string;
  extension?: string;
};

const optional = { required: false } as const;
/**
 * A field written in every language. Required in English only (unless made
 * optional): the loaders fall back to English, and Sveltia would otherwise hold
 * up every save until each language is filled in.
 */
const text = (
  name: string,
  label: string,
  widget: Widget = "string",
  extra: Partial<CmsField> = {},
) => ({ name, label, widget, i18n: true, required: [DEFAULT_LOCALE], ...extra }) satisfies CmsField;
/** A field written once, under English. */
const fixed = (name: string, label: string, widget: Widget, extra: Partial<CmsField> = {}) =>
  ({ name, label, widget, ...extra }) satisfies CmsField;

const year = fixed("year", "Year", "number", { value_type: "int", ...optional });
const order = fixed("order", "Order", "number", {
  value_type: "int",
  hint: "Lower comes first; pieces without one come last.",
  ...optional,
});
// The repository is public and the client bundle holds every post's text, so a
// draft is unlisted, not private.
const published = (on: boolean) =>
  fixed("published", "Published", "boolean", {
    default: on,
    hint: "Off hides it from the site, but it's still public in the GitHub repository.",
  });

/** Images, audio and video the build can read (see the globs in studio.ts). */
const IMAGE_TYPES = ".webp,.png,.jpg,.jpeg,.avif";
const AUDIO_TYPES = ".mp3,.m4a,.ogg,.wav";
const VIDEO_TYPES = ".mp4,.webm";

/** Fields every Studio piece has, around the kind's own. */
const piece = (own: CmsField[]): CmsField[] => [
  text("title", "Title"),
  ...own,
  text("medium", "Medium", "string", {
    hint: "What it's made with, like ink on paper.",
    ...optional,
  }),
  text("note", "Note", "text", { hint: "A sentence about the piece.", ...optional }),
  year,
  order,
  published(true),
];

const picture: CmsField[] = [
  // The build resizes it, so it has to be a file here, not a URL.
  fixed("image", "Picture", "image", { accept: IMAGE_TYPES, choose_url: false }),
  text("alt", "Description for screen readers"),
];

const STUDIO: Record<
  Exclude<StudioKind, "projects">,
  { label: string; one: string; own: CmsField[] }
> = {
  doodles: { label: "Doodles", one: "Doodle", own: picture },
  drawings: { label: "Drawings", one: "Drawing", own: picture },
  paintings: { label: "Paintings", one: "Painting", own: picture },
  photos: { label: "Photos", one: "Photo", own: picture },
  music: {
    label: "Music",
    one: "Piece of music",
    own: [
      fixed("src", "Audio file", "file", {
        accept: AUDIO_TYPES,
        choose_url: true,
        hint: "Give an audio file or an embed URL.",
        ...optional,
      }),
      fixed("embed", "Embed URL", "string", {
        hint: "A SoundCloud, Bandcamp, Spotify or YouTube embed URL.",
        ...optional,
      }),
      fixed("cover", "Cover", "image", { accept: IMAGE_TYPES, ...optional }),
    ],
  },
  videos: {
    label: "Videos",
    one: "Video",
    own: [
      fixed("youtubeId", "YouTube video ID", "string", {
        hint: "Give a YouTube ID (the part after `v=`) or a video file.",
        ...optional,
      }),
      fixed("src", "Video file", "file", { accept: VIDEO_TYPES, choose_url: true, ...optional }),
      fixed("poster", "Poster", "image", { accept: IMAGE_TYPES, ...optional }),
    ],
  },
};

/** A JSON file per entry in `folder`, its uploads beside it. */
const entries = (
  name: string,
  label: string,
  label_singular: string,
  folder: string,
  fields: CmsField[],
): CmsEntryCollection => ({
  name,
  label,
  label_singular,
  folder,
  format: "json",
  extension: "json",
  create: true,
  slug: "{{slug}}",
  identifier_field: "title",
  media_folder: "",
  public_folder: "",
  i18n: true,
  fields,
});

const projects = entries("projects", "Projects", "Project", "src/content/projects", [
  text("title", "Title"),
  text("summary", "Summary", "string", { hint: "One line, shown on the card." }),
  text("description", "Description", "text"),
  fixed("href", "Link", "string", {
    hint: "A path on this site, like /pdf, or a full https:// URL.",
    // "//host" would leave the site, and javascript: or http: links have no place here.
    pattern: [
      "^(?:/(?!/)|https://[^/\\s])\\S*$",
      "Give a path on this site starting with one /, like /pdf, or a full https:// URL.",
    ],
  }),
  fixed("fullscreen", "Opens full screen", "boolean", { default: false }),
  fixed("stack", "Built with", "list", optional),
  fixed("icon", "Icon", "select", { options: Object.keys(PROJECT_ICONS) }),
  fixed("colors", "Colours", "list", {
    field: fixed("color", "Colour", "color", { allowInput: true }),
    hint: "Hex colours like #2bc4ff, for the generated cover.",
    ...optional,
  }),
  fixed("cover", "Cover", "image", {
    accept: IMAGE_TYPES,
    hint: "Square, about 720px.",
    ...optional,
  }),
  year,
  order,
  published(true),
]);

const blog: CmsEntryCollection = {
  name: "blog",
  label: "Blog",
  label_singular: "Post",
  folder: "src/content/blog",
  format: "frontmatter",
  extension: "md",
  create: true,
  slug: "{{slug}}",
  identifier_field: "title",
  media_folder: "/static/uploads/blog",
  public_folder: "/uploads/blog",
  // src/content/blog/<locale>/<slug>.md, as src/lib/posts.ts reads them.
  // Only English is on for a new post; a translation's file is written only once
  // it's turned on in the editor's menu, so the site never finds an empty one.
  i18n: { structure: "multiple_folders", initial_locales: "default" },
  fields: [
    text("title", "Title"),
    text("description", "Description", "text"),
    // Date only, unpadded like the existing posts; "YYYY-MM-DD" couldn't read 2024-9-16.
    fixed("date", "Date", "datetime", { type: "date", format: "YYYY-M-D" }),
    fixed("categories", "Categories", "list", optional),
    fixed("cover", "Cover", "image", { accept: IMAGE_TYPES, ...optional }),
    published(false),
    // mdsvex compiles each post as a Svelte component: a brace opens an expression,
    // and a tag like <script> passes through as code. A lone < is escaped.
    text("body", "Body", "markdown", {
      hint: "Curly braces { } in the text break the site's build: put them in `code`, or write `&#123;` and `&#125;`. Put HTML tags meant as text, like `<script>`, in `code` too.",
    }),
  ],
};

const LINK_LABELS: Record<Exclude<(typeof ABOUT_LINKS)[number], "">, string> = {
  projects: "Projects",
  "this-website": "About this website",
};

/**
 * A field the page fills with a link or a list: its {placeholder} must survive
 * in every language, or the page falls back to English for it.
 */
const keeps = (field: keyof typeof ABOUT_PLACEHOLDERS, becomes: string): Partial<CmsField> => {
  const name = ABOUT_PLACEHOLDERS[field];
  return {
    hint: `{${name}} becomes ${becomes}; keep it in every language.`,
    pattern: [`\\{${name}\\}`, `Keep {${name}} in the text: it becomes ${becomes}.`],
  };
};

const pages: CmsFileCollection = {
  name: "pages",
  label: "Pages",
  format: "json",
  i18n: true,
  files: [
    {
      name: "about",
      label: "About",
      file: "src/content/pages/about.json",
      i18n: true,
      format: "json",
      fields: [
        text("lede", "Opening", "text"),
        text("work_intro", "Work introduction", "text"),
        text("work", "What I work on", "list", {
          label_singular: "Area",
          summary: "{{fields.title}}",
          fields: [
            text("title", "Title"),
            text("body", "Text", "text"),
            // Item i links where English item i does; copied, never translated.
            fixed("link", "Links to", "select", {
              i18n: "duplicate",
              options: ABOUT_LINKS.filter((link) => link !== "").map((value) => ({
                label: LINK_LABELS[value],
                value,
              })),
              hint: "Leave empty for no link.",
              ...optional,
            }),
          ],
        }),
        text("outside_heading", "Outside work heading"),
        text("outside_music", "Outside work: music", "text", keeps("outside_music", "a link")),
        text(
          "outside_creative",
          "Outside work: making things",
          "text",
          keeps("outside_creative", "a link"),
        ),
        text("site_intro", "About this website", "text"),
        text("intro_heading", "Intro heading"),
        text("intro_body", "Intro text", "text"),
        text("hello_body", "Say hello", "text"),
        text(
          "hello_body_social",
          "Say hello, with social links",
          "text",
          keeps("hello_body_social", "the list of places to find me"),
        ),
      ],
    },
  ],
};

const collections: CmsCollection[] = [
  ...Object.entries(STUDIO).map(([kind, { label, one, own }]) =>
    entries(kind, label, one, `src/content/studio/${kind}`, piece(own)),
  ),
  projects,
  blog,
  pages,
];

/** Sveltia's configuration, for the site at `origin` (where /admin/auth answers sign-in). */
export function cmsConfig(origin: string) {
  return {
    // Everything is here; don't fetch /admin/config.yml.
    load_config_file: false as const,
    backend: {
      name: "github" as const,
      repo: REPO,
      branch: BRANCH,
      base_url: origin,
      auth_endpoint: "admin/auth",
      // Sign in through the popup only; no "Sign In Using Access Token".
      auth_methods: ["oauth" as const],
    },
    site_url: origin,
    // Uploads outside a collection's own folder (none today).
    media_folder: "static/uploads",
    public_folder: "/uploads",
    media_libraries: {
      default: {
        config: {
          // IMG_1234.JPG becomes img-1234.webp.
          slugify_filename: true,
          transformations: {
            // The build resizes again; this keeps the repo from holding 12MP originals.
            raster_image: { format: "webp" as const, quality: 90, width: 2400, height: 2400 },
          },
        },
      },
    },
    slug: { encoding: "ascii" as const, clean_accents: true },
    // An empty optional field is left out rather than written as "", which the
    // loaders would read as a value (an order of "" sorts first).
    output: { omit_empty_optional_fields: true },
    i18n: {
      structure: "single_file" as const,
      locales: [...locales],
      default_locale: DEFAULT_LOCALE,
    },
    collections,
  };
}
