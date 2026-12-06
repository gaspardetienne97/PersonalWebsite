// scripts/cms-migrate.mjs
// One-off: moves hand-written content into src/content/ for the CMS.
//   node scripts/cms-migrate.mjs write                      create src/content from code and messages
//   node scripts/cms-migrate.mjs drop studio|projects|about remove migrated keys from messages/*.json
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const LOCALES = ["en", "es", "fr", "ht"];
const raw = Object.fromEntries(LOCALES.map((l) => [l, readFileSync(`messages/${l}.json`, "utf8")]));
const messages = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(raw[l])]));

// Copied from src/lib/circuit/router.ts.
const MARKERS = {
  red: "#e8452c",
  blue: "#4f6ff5",
  green: "#2e8b4a",
  violet: "#a35be0",
  yellow: "#f2b705",
};
// In the order of src/lib/content/studio.ts: drawing-01 is trace-maze, drawing-09 is net.
const DRAWINGS = [
  "trace-maze",
  "lattice",
  "thicket",
  "shards",
  "vase",
  "red-fold",
  "curtain",
  "paisley",
  "net",
];
// As in src/lib/content/projects.ts.
const PROJECTS = [
  {
    slug: "woodshed",
    title: "Woodshed",
    key: "woodshed",
    href: "/music",
    fullscreen: true,
    stack: ["Svelte 5", "Web Audio", "Web MIDI", "Tone.js", "IndexedDB"],
    icon: "piano",
    colors: [MARKERS.yellow, MARKERS.red, MARKERS.green, MARKERS.violet],
    cover: "woodshed.webp",
    year: 2026,
  },
  {
    slug: "narrator",
    title: "Narrator",
    key: "narrator",
    href: "/pdf",
    fullscreen: true,
    stack: ["PDF.js", "Kokoro TTS", "WebGPU", "Svelte 5"],
    icon: "audio-lines",
    colors: ["#1291fa", "#a21fb8", "#ff0c0d", MARKERS.blue],
    cover: "narrator.webp",
    year: 2026,
  },
  {
    slug: "listplay",
    title: "Listplay",
    key: "listplay",
    href: "/listplay",
    fullscreen: false,
    stack: ["Spotify Web API", "OAuth PKCE", "SvelteKit"],
    icon: "list-music",
    colors: [MARKERS.green, MARKERS.blue, MARKERS.yellow],
    year: 2025,
  },
  {
    slug: "this-website",
    titleKey: "project_site_title",
    key: "site",
    href: "/about#this-website",
    fullscreen: false,
    stack: ["SvelteKit", "Tailwind CSS", "PostgreSQL", "Nix"],
    icon: "circuit-board",
    colors: ["#2bc4ff", "#c531f2", "#ff1f2a", "#ff6fa6"],
    cover: "this-website.webp",
  },
];
const ABOUT_FIELDS = {
  lede: "about_lede",
  work_intro: "about_work_intro",
  outside_heading: "about_outside_heading",
  outside_music: "about_outside_music",
  outside_creative: "about_outside_creative",
  site_intro: "about_site_intro",
  intro_heading: "about_intro_heading",
  intro_body: "about_intro_body",
  hello_body: "about_hello_body",
  hello_body_social: "about_hello_body_social",
};
// Each area of "What I work on" and where its link leads ("" for none).
const ABOUT_WORK = [
  ["interfaces", "projects"],
  ["data", ""],
  ["infra", "this-website"],
  ["tools", ""],
];

const KEYS = {
  studio: DRAWINGS.flatMap((id) => [
    `drawing_${id.replaceAll("-", "_")}`,
    `drawing_${id.replaceAll("-", "_")}_alt`,
  ]),
  projects: [
    "project_site_title",
    ...PROJECTS.flatMap((p) => [`project_${p.key}_summary`, `project_${p.key}_description`]),
  ],
  about: [
    ...Object.values(ABOUT_FIELDS),
    ...ABOUT_WORK.flatMap(([k]) => [`about_work_${k}`, `about_work_${k}_body`]),
  ],
};

/** A message's text, or undefined when a translation lacks it. English must have it. */
function text(locale, key) {
  const value = messages[locale][key];
  if (value === undefined) {
    if (locale === "en") throw new Error(`messages/en.json has no "${key}"`);
    return undefined;
  }
  if (typeof value !== "string") throw new Error(`${locale}.${key} is not a plain string`);
  return value;
}

/** { en: {...fixed, ...en}, fr: {...}, ... } keeping only locales with something in them. */
function localized(fixed, translated) {
  const out = {};
  for (const locale of LOCALES) {
    const fields = Object.fromEntries(
      Object.entries(translated(locale)).filter(([, v]) => v !== undefined),
    );
    if (locale === "en") out.en = { ...fixed, ...fields };
    else if (Object.keys(fields).length) out[locale] = fields;
  }
  return out;
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
}
function copy(from, to) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

function write() {
  DRAWINGS.forEach((id, i) => {
    const key = `drawing_${id.replaceAll("-", "_")}`;
    copy(
      `src/lib/images/studio/drawing-${String(i + 1).padStart(2, "0")}-lg.webp`,
      `src/content/studio/drawings/${id}.webp`,
    );
    writeJson(
      `src/content/studio/drawings/${id}.json`,
      localized({ image: `${id}.webp`, order: i + 1, published: true }, (l) => ({
        title: text(l, key),
        alt: text(l, `${key}_alt`),
      })),
    );
  });

  PROJECTS.forEach((p, i) => {
    if (p.cover) copy(`src/lib/images/projects/${p.cover}`, `src/content/projects/${p.slug}.webp`);
    const fixed = {
      href: p.href,
      fullscreen: p.fullscreen,
      stack: p.stack,
      icon: p.icon,
      colors: p.colors,
      ...(p.cover ? { cover: `${p.slug}.webp` } : {}),
      ...(p.year ? { year: p.year } : {}),
      order: i + 1,
      published: true,
    };
    writeJson(
      `src/content/projects/${p.slug}.json`,
      localized(fixed, (l) => ({
        title: p.titleKey ? text(l, p.titleKey) : l === "en" ? p.title : undefined,
        summary: text(l, `project_${p.key}_summary`),
        description: text(l, `project_${p.key}_description`),
      })),
    );
  });

  writeJson(
    "src/content/pages/about.json",
    localized({}, (l) => ({
      ...Object.fromEntries(
        Object.entries(ABOUT_FIELDS).map(([field, key]) => [field, text(l, key)]),
      ),
      work: ABOUT_WORK.every(([k]) => text(l, `about_work_${k}`) !== undefined)
        ? ABOUT_WORK.map(([k, link]) => ({
            title: text(l, `about_work_${k}`),
            body: text(l, `about_work_${k}_body`),
            link,
          }))
        : undefined,
    })),
  );

  for (const name of readdirSync("src/lib/blog-posts").filter((f) => f.endsWith(".md")))
    copy(`src/lib/blog-posts/${name}`, `src/content/blog/en/${name}`);
}

/**
 * Removes each key's line from the file as written, so everything else (indent, key
 * order, the formatter's one-line arrays in plural messages) stays as it was. Every
 * migrated message is a plain string, which the formatter keeps on one line.
 */
function drop(group) {
  const keys = KEYS[group];
  if (!keys) throw new Error(`Unknown group "${group}". Use studio, projects or about.`);
  for (const locale of LOCALES) {
    const indent = raw[locale].match(/\n([ \t]+)"/)?.[1] ?? "  ";
    const lines = raw[locale].split("\n");
    const expected = { ...messages[locale] };
    for (const key of keys) {
      if (expected[key] === undefined) continue;
      if (typeof expected[key] !== "string")
        throw new Error(`${locale}.${key} is not a plain string`);
      const at = lines.findIndex((line) => line.startsWith(`${indent}${JSON.stringify(key)}:`));
      if (at === -1 || JSON.parse(`{${lines[at].replace(/,\s*$/, "")}}`)[key] !== expected[key])
        throw new Error(`messages/${locale}.json: "${key}" is not on a line of its own`);
      lines.splice(at, 1);
      delete expected[key];
    }
    // The entry now last before the closing brace loses its comma.
    const next = lines.join("\n").replace(/,(\s*\n\}\s*)$/, "$1");
    if (JSON.stringify(JSON.parse(next)) !== JSON.stringify(expected))
      throw new Error(`messages/${locale}.json: dropping ${group} changed other messages`);
    writeFileSync(`messages/${locale}.json`, next);
  }
}

const [command, arg] = process.argv.slice(2);
if (command === "write") write();
else if (command === "drop") drop(arg);
else throw new Error("Usage: node scripts/cms-migrate.mjs write | drop <studio|projects|about>");
