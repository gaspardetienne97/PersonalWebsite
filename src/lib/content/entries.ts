/**
 * Builds the Studio's entries and the projects from their content files
 * (src/content/studio/<kind>/ and src/content/projects/), given the glob tables
 * Vite makes of them. Pure, so the tests can hand it tables.
 */
import { pick, requireFields, type Localized } from "./localize";
import { PROJECT_ICONS, type ProjectIconName } from "./icons";
import type { Project } from "./projects";
import type { AudioEntry, ImageEntry, VideoEntry } from "./studio";

/** What imagetools gives for `?as=metadata`. */
export type ImageMeta = { src: string; width: number; height: number };

/** Fields every Studio file can carry; which ones are required depends on the kind. */
export type StudioFields = {
  title: string;
  order?: number;
  year?: number;
  medium?: string;
  note?: string;
  published?: boolean;
  alt?: string;
  image?: string;
  src?: string;
  embed?: string;
  cover?: string;
  poster?: string;
  youtubeId?: string;
};
export type StudioFile = Localized<StudioFields>;

const dirOf = (path: string) => path.slice(0, path.lastIndexOf("/"));
const idOf = (path: string) => path.slice(path.lastIndexOf("/") + 1).replace(/\.json$/, "");

/** Published files, ordered by `order` then id. */
export function published<F extends { en: { order?: number; published?: boolean } }>(
  files: Record<string, F>,
): [string, F][] {
  return Object.entries(files)
    .filter(([, file]) => file.en.published !== false)
    .sort(
      ([a, fa], [b, fb]) =>
        (fa.en.order ?? Infinity) - (fb.en.order ?? Infinity) || idOf(a).localeCompare(idOf(b)),
    );
}

/** A file kept next to its entry, from a glob table, or a full URL as given. */
export function mediaUrl(
  entryPath: string,
  value: string | undefined,
  table: Record<string, string>,
): string | undefined {
  if (!value) return undefined;
  if (/^https?:\/\//.test(value)) return value;
  const url = table[`${dirOf(entryPath)}/${value}`];
  if (!url) throw new Error(`${entryPath}: file "${value}" not found`);
  return url;
}

/** The text fields, as getters, so they answer in the locale of whoever reads them. */
function common(path: string, file: StudioFile, locale: () => string) {
  const text = () => pick(file, locale());
  return {
    id: idOf(path),
    year: file.en.year,
    get title() {
      return text().title;
    },
    get medium() {
      return text().medium;
    },
    get note() {
      return text().note;
    },
  };
}

export function imageEntries(
  files: Record<string, StudioFile>,
  smalls: Record<string, ImageMeta>,
  larges: Record<string, string>,
  locale: () => string,
): ImageEntry[] {
  return published(files).map(([path, file]) => {
    requireFields(path, file.en, ["title", "alt", "image"]);
    const key = `${dirOf(path)}/${file.en.image}`;
    const small = smalls[key];
    const large = larges[key];
    if (!small || !large) throw new Error(`${path}: image "${file.en.image}" not found`);
    return Object.defineProperties(common(path, file, locale), {
      alt: { get: () => pick(file, locale()).alt, enumerable: true },
      small: { value: small.src, enumerable: true },
      large: { value: large, enumerable: true },
      width: { value: small.width, enumerable: true },
      height: { value: small.height, enumerable: true },
    }) as ImageEntry;
  });
}

export function videoEntries(
  files: Record<string, StudioFile>,
  media: Record<string, string>,
  locale: () => string,
): VideoEntry[] {
  return published(files).map(([path, file]) => {
    requireFields(path, file.en, ["title"]);
    if (!file.en.src && !file.en.youtubeId) throw new Error(`${path}: give en.src or en.youtubeId`);
    // The getters live on common()'s object, the target, so they survive.
    return Object.assign(common(path, file, locale), {
      src: mediaUrl(path, file.en.src, media),
      poster: mediaUrl(path, file.en.poster, media),
      youtubeId: file.en.youtubeId,
    });
  });
}

export function audioEntries(
  files: Record<string, StudioFile>,
  media: Record<string, string>,
  locale: () => string,
): AudioEntry[] {
  return published(files).map(([path, file]) => {
    requireFields(path, file.en, ["title"]);
    if (!file.en.src && !file.en.embed) throw new Error(`${path}: give en.src or en.embed`);
    return Object.assign(common(path, file, locale), {
      src: mediaUrl(path, file.en.src, media),
      embed: file.en.embed,
      cover: mediaUrl(path, file.en.cover, media),
    });
  });
}

/** The fields of a project file (src/content/projects/<slug>.json). */
export type ProjectFields = {
  title: string;
  summary: string;
  description: string;
  href: string;
  fullscreen?: boolean;
  stack?: string[];
  /** A name from PROJECT_ICONS. */
  icon: string;
  colors?: string[];
  cover?: string;
  year?: number;
  order?: number;
  published?: boolean;
};

export function projectEntries(
  files: Record<string, Localized<ProjectFields>>,
  covers: Record<string, string>,
  locale: () => string,
): Project[] {
  return published(files).map(([path, file]) => {
    requireFields(path, file.en, ["title", "summary", "description", "href", "icon"]);
    // Own keys only, so "constructor" and the like don't resolve to something inherited.
    const name = file.en.icon;
    if (!Object.hasOwn(PROJECT_ICONS, name)) throw new Error(`${path}: unknown icon "${name}"`);
    const text = () => pick(file, locale());
    return {
      slug: idOf(path),
      get title() {
        return text().title;
      },
      get summary() {
        return text().summary;
      },
      get description() {
        return text().description;
      },
      href: file.en.href,
      fullscreen: file.en.fullscreen ?? false,
      stack: file.en.stack ?? [],
      icon: PROJECT_ICONS[name as ProjectIconName],
      colors: file.en.colors ?? [],
      cover: mediaUrl(path, file.en.cover, covers),
      year: file.en.year,
    };
  });
}
