/**
 * Everything in the Studio. Every kind of thing I make sits side by side with the
 * same weight: doodles, drawings, music, paintings, photos, projects and videos.
 * Projects come from projects.ts; everything else from the content files.
 *
 * Content lives in src/content/studio/<kind>/: one JSON file per piece (all
 * languages) next to its picture or media. Add pieces at /admin or by hand.
 * - Images (doodles, drawings, paintings, photos) name their picture in `image`;
 *   the build makes a 720px version for the grid and a 1600px one for the viewer.
 * - A video gives a file `src` or a YouTube `youtubeId`, and ideally a `poster`.
 * - A piece of music gives an audio file `src` or an `embed` URL (SoundCloud,
 *   Bandcamp, Spotify or YouTube embed), and optionally a `cover` image.
 * Files are named relative to the JSON file; `src`, `poster` and `cover` can
 * also be full URLs. Anything without a picture gets generated circuit art as
 * its cover.
 */
import Camera from "@lucide/svelte/icons/camera";
import Clapperboard from "@lucide/svelte/icons/clapperboard";
import CodeXml from "@lucide/svelte/icons/code-xml";
import MusicIcon from "@lucide/svelte/icons/music";
import Palette from "@lucide/svelte/icons/palette";
import PenTool from "@lucide/svelte/icons/pen-tool";
import PencilLine from "@lucide/svelte/icons/pencil-line";
import { getLocale } from "@repo/i18n/runtime.js";
import {
  audioEntries,
  imageEntries,
  videoEntries,
  type ImageMeta,
  type StudioFile,
} from "./entries";
import { projects, type Project } from "./projects";
import { m } from "@repo/i18n/messages.js";

type Common = {
  id: string;
  title: string;
  year?: number;
  /** What it is made with ("ink on paper"), shown in the viewer when given. */
  medium?: string;
  /** A sentence about the piece, shown in the viewer when given. */
  note?: string;
};

export type ImageEntry = Common & {
  alt: string;
  small: string;
  large: string;
  /** Pixel size of the small image. */
  width: number;
  height: number;
};
export type VideoEntry = Common & { poster?: string; src?: string; youtubeId?: string };
export type AudioEntry = Common & { cover?: string; src?: string; embed?: string };

// Extensions in both cases: phones and cameras name files IMG_1234.JPG. The
// sources are often lossy already, so the viewer's copy is encoded at quality 90
// (the grid's small copy keeps the default).
const files = import.meta.glob<StudioFile>("/src/content/studio/*/*.json", {
  eager: true,
  import: "default",
});
const smalls = import.meta.glob<ImageMeta>(
  "/src/content/studio/*/*.{webp,png,jpg,jpeg,avif,WEBP,PNG,JPG,JPEG,AVIF}",
  {
    eager: true,
    query: "?w=720&format=webp&as=metadata",
    import: "default",
  },
);
const larges = import.meta.glob<string>(
  "/src/content/studio/*/*.{webp,png,jpg,jpeg,avif,WEBP,PNG,JPG,JPEG,AVIF}",
  {
    eager: true,
    query: "?w=1600&format=webp&quality=90",
    import: "default",
  },
);
// Posters and covers use the resized pictures: a `?url` glob of the pictures too
// would ship every original a third time (and the service worker would cache it).
const media = {
  ...larges,
  ...import.meta.glob<string>(
    "/src/content/studio/*/*.{mp3,m4a,ogg,wav,mp4,webm,MP3,M4A,OGG,WAV,MP4,WEBM}",
    {
      eager: true,
      query: "?url",
      import: "default",
    },
  ),
};

const ofKind = (kind: StudioKind) =>
  Object.fromEntries(
    Object.entries(files).filter(([path]) => path.startsWith(`/src/content/studio/${kind}/`)),
  );

/** Read on every call, so each entry's text follows the visitor's language. */
const locale = () => getLocale();

export const doodles = imageEntries(ofKind("doodles"), smalls, larges, locale);
export const drawings = imageEntries(ofKind("drawings"), smalls, larges, locale);
export const paintings = imageEntries(ofKind("paintings"), smalls, larges, locale);
export const photos = imageEntries(ofKind("photos"), smalls, larges, locale);
export const videos = videoEntries(ofKind("videos"), media, locale);
export const music = audioEntries(ofKind("music"), media, locale);

export type StudioKind =
  | "doodles"
  | "drawings"
  | "music"
  | "paintings"
  | "photos"
  | "projects"
  | "videos";

export type StudioMedia =
  | ({ type: "image" } & ImageEntry)
  | ({ type: "video" } & VideoEntry)
  | ({ type: "audio" } & AudioEntry)
  | ({ type: "project" } & Common & { project: Project });

export type StudioItem = { kind: StudioKind; media: StudioMedia };

export type StudioKindInfo = {
  kind: StudioKind;
  label: string;
  singular: string;
  /** CSS colour for the kind's dot (a --gm token, so it follows the theme). */
  dot: string;
  /** Trace colours for generated covers. */
  colors: string[];
  icon: typeof Camera;
  /** What an empty kind says while there's nothing in it yet. */
  empty: string;
};

/** Alphabetical, so no kind leads. */
export const STUDIO_KINDS: StudioKindInfo[] = [
  {
    kind: "doodles",
    get label() {
      return m.kind_doodles();
    },
    get singular() {
      return m.kind_doodles_one();
    },
    dot: "var(--gm-pink)",
    colors: ["#ff6fa6", "#c531f2", "#2bc4ff"],
    icon: PencilLine,
    get empty() {
      return m.kind_doodles_empty();
    },
  },
  {
    kind: "drawings",
    get label() {
      return m.kind_drawings();
    },
    get singular() {
      return m.kind_drawings_one();
    },
    dot: "var(--gm-red)",
    colors: ["#e8452c", "#4f6ff5", "#2e8b4a", "#a35be0"],
    icon: PenTool,
    get empty() {
      return m.kind_drawings_empty();
    },
  },
  {
    kind: "music",
    get label() {
      return m.kind_music();
    },
    get singular() {
      return m.kind_music_one();
    },
    dot: "var(--gm-yellow)",
    colors: ["#f2b705", "#e8452c", "#ff6fa6"],
    icon: MusicIcon,
    get empty() {
      return m.kind_music_empty();
    },
  },
  {
    kind: "paintings",
    get label() {
      return m.kind_paintings();
    },
    get singular() {
      return m.kind_paintings_one();
    },
    dot: "var(--gm-violet)",
    colors: ["#a35be0", "#4f6ff5", "#f2b705"],
    icon: Palette,
    get empty() {
      return m.kind_paintings_empty();
    },
  },
  {
    kind: "photos",
    get label() {
      return m.kind_photos();
    },
    get singular() {
      return m.kind_photos_one();
    },
    dot: "var(--gm-green)",
    colors: ["#2e8b4a", "#2bc4ff", "#f2b705"],
    icon: Camera,
    get empty() {
      return m.kind_photos_empty();
    },
  },
  {
    kind: "projects",
    get label() {
      return m.kind_projects();
    },
    get singular() {
      return m.kind_projects_one();
    },
    dot: "var(--gm-cyan)",
    colors: ["#2bc4ff", "#c531f2", "#ff1f2a"],
    icon: CodeXml,
    get empty() {
      return m.kind_projects_empty();
    },
  },
  {
    kind: "videos",
    get label() {
      return m.kind_videos();
    },
    get singular() {
      return m.kind_videos_one();
    },
    dot: "var(--gm-blue)",
    colors: ["#4f6ff5", "#a35be0", "#2bc4ff"],
    icon: Clapperboard,
    get empty() {
      return m.kind_videos_empty();
    },
  },
];

export const kindInfo = (kind: StudioKind) =>
  STUDIO_KINDS.find((k) => k.kind === kind) as StudioKindInfo;

export const isStudioKind = (value: string | null): value is StudioKind =>
  STUDIO_KINDS.some((k) => k.kind === value);

/**
 * The entry plus its media type. The entry is the prototype instead of being
 * spread in, so translated getters (title, alt) keep answering in the visitor's
 * language instead of being read once when this module loads.
 */
function typed<T extends object, K extends StudioMedia["type"]>(type: K, entry: T) {
  return Object.assign(Object.create(entry) as T, { type }) as T & { type: K };
}

const image =
  (kind: StudioKind) =>
  (entry: ImageEntry): StudioItem => ({ kind, media: typed("image", entry) });

/** Every kind's items, in the order they're listed. */
export const STUDIO: Record<StudioKind, StudioItem[]> = {
  doodles: doodles.map(image("doodles")),
  drawings: drawings.map(image("drawings")),
  music: music.map((entry) => ({ kind: "music", media: typed("audio", entry) })),
  paintings: paintings.map(image("paintings")),
  photos: photos.map(image("photos")),
  projects: projects.map((project) => ({
    kind: "projects",
    media: {
      type: "project",
      id: project.slug,
      get title() {
        return project.title;
      },
      get note() {
        return project.summary;
      },
      year: project.year,
      project,
    },
  })),
  videos: videos.map((entry) => ({ kind: "videos", media: typed("video", entry) })),
};

/**
 * The kinds for lists that lead with work: those that hold something first, the
 * ones still empty after, each group in its usual (alphabetical) order. Every
 * kind is still there and drawn the same size.
 */
export function kindsByWork(): StudioKindInfo[] {
  const has = (info: StudioKindInfo) => STUDIO[info.kind].length > 0;
  return [...STUDIO_KINDS.filter(has), ...STUDIO_KINDS.filter((info) => !has(info))];
}

/**
 * Everything together, dealt out one kind at a time (a drawing, then some music,
 * then a photo, and round again) so no kind crowds out the others.
 */
export function everything(): StudioItem[] {
  const lists = STUDIO_KINDS.map(({ kind }) => STUDIO[kind]);
  const longest = Math.max(0, ...lists.map((list) => list.length));
  const out: StudioItem[] = [];
  for (let i = 0; i < longest; i++) for (const list of lists) if (list[i]) out.push(list[i]);
  return out;
}

/**
 * The newest piece of each kind that holds work: the latest year, and the
 * list's own order among equals.
 */
export function newestByKind(): StudioItem[] {
  return kindsByWork().flatMap(({ kind }) => {
    const [first, ...rest] = STUDIO[kind];
    if (!first) return [];
    const year = (item: StudioItem) => item.media.year ?? 0;
    return [rest.reduce((best, item) => (year(item) > year(best) ? item : best), first)];
  });
}

/**
 * The viewer's zoom steps for one picture, as multiples of its fitted width:
 * twice always, four times only while that stays within one and a half times
 * the picture's own pixels (past that it would only blur).
 */
export function zoomSteps(fittedWidth: number, ownWidth: number): number[] {
  return [2, 4].filter((step, i) => i === 0 || fittedWidth * step <= ownWidth * 1.5);
}
