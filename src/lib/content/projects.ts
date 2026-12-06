/**
 * The projects, one JSON file each in src/content/projects/ (all languages), next
 * to its cover picture. Add or edit them at /admin or by hand; `icon` names one of
 * PROJECT_ICONS (icons.ts).
 */
import type Piano from "@lucide/svelte/icons/piano";
import { getLocale } from "@repo/i18n/runtime.js";
import { projectEntries, type ProjectFields } from "./entries";
import type { Localized } from "./localize";

export type Project = {
  slug: string;
  title: string;
  /** One line for cards. */
  summary: string;
  /** A short paragraph for the Studio. */
  description: string;
  href: string;
  /**
   * Big apps open full screen with their own look and navigation instead of
   * sitting inside the site's header and footer.
   */
  fullscreen: boolean;
  stack: string[];
  icon: typeof Piano;
  /** Trace colours for the cover art. */
  colors: string[];
  /**
   * A square picture of the project (about 720px, in src/content/projects/):
   * a tight crop of one interaction that still reads at tile size, not a whole
   * screen. Without one the cover is generated circuit art.
   */
  cover?: string;
  /** The year it started (its first commit), used to find what's newest. */
  year?: number;
};

const files = import.meta.glob<Localized<ProjectFields>>("/src/content/projects/*.json", {
  eager: true,
  import: "default",
});
// Extensions in both cases, as in studio.ts. Covers are resized to the 720px the
// tiles need.
const covers = import.meta.glob<string>(
  "/src/content/projects/*.{webp,png,jpg,jpeg,avif,WEBP,PNG,JPG,JPEG,AVIF}",
  {
    eager: true,
    query: "?w=720&format=webp",
    import: "default",
  },
);

export const projects: Project[] = projectEntries(files, covers, () => getLocale());
