import type { withPwa } from "@vite-pwa/sveltekit";
import type { Plugin } from "vite-plus";

// Pictures from src/content (the Studio's 720 and 1600px copies, project covers,
// posters and media) are emitted here instead of SvelteKit's _app/immutable/assets,
// so the service worker can leave them out of the precache: the CMS adds two
// copies per upload, and precaching them all would make every visitor download
// the whole Studio. They're cached as they're viewed instead (runtimeCaching).
export const CONTENT_ASSETS_DIR = "_app/immutable/content";

/** Is this emitted asset built from a file under src/content? */
export function isContentAsset(asset: { originalFileNames?: readonly string[] }): boolean {
  const sources = asset.originalFileNames ?? [];
  return sources.length > 0 && sources.every((name) => name.startsWith("src/content/"));
}

/**
 * Names content assets `_app/immutable/content/[name].[hash][extname]` and leaves
 * every other asset to SvelteKit's pattern. SvelteKit enforces assetFileNames in
 * the config, so this wraps it at output time instead. It runs for the server
 * build too, so the URLs server-rendered pages use match the client's files
 * (both name by content hash). Still under _app/immutable, so they're served
 * with the immutable cache headers.
 */
export function contentAssetsPlugin(): Plugin {
  return {
    name: "content-assets-dir",
    outputOptions(options) {
      const fallback = options.assetFileNames;
      if (fallback === undefined) return null;
      return {
        ...options,
        assetFileNames: (asset) =>
          isContentAsset(asset)
            ? `${CONTENT_ASSETS_DIR}/[name].[hash][extname]`
            : typeof fallback === "function"
              ? fallback(asset)
              : fallback,
      };
    },
  };
}

export const pwaOptions = {
  scope: "/",
  buildBase: "/",
  registerType: "autoUpdate",
  kit: {
    includeVersionFile: true,
  },
  manifest: {
    id: "/",
    name: "Gaspard Etienne",
    short_name: "Gaspard Etienne",
    description: "Personal website and route apps.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0f172a",
    icons: [
      {
        src: "/pwa-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/pwa-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  },
  // The narrator's neural-TTS runtime (Kokoro/transformers, /pdf, opt-in) is a
  // single lazy ~2.2 MB chunk, split out in vite.config; raise the precache
  // ceiling so the service worker build doesn't fail on it.
  maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
  generateSW: {
    navigateFallback: undefined,
    cleanupOutdatedCaches: true,
    globIgnores: [
      "client/_app/immutable/assets/web back*.svg",
      // Content pictures: cached as they're viewed, below, not all up front.
      `client/${CONTENT_ASSETS_DIR}/**`,
    ],
    // Hashed, so a cached copy never goes stale; bounded so browsing the whole
    // Studio doesn't keep every picture forever. Images only: audio and video are
    // streamed with range requests, which a cache-first route would break.
    runtimeCaching: [
      {
        // Copied into sw.js as source, so it spells the path out rather than
        // using CONTENT_ASSETS_DIR.
        urlPattern: ({ url, request }) =>
          request.destination === "image" && url.pathname.includes("/_app/immutable/content/"),
        handler: "CacheFirst",
        options: {
          cacheName: "content-images",
          expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true },
        },
      },
    ],
    // Pages render per request in the visitor's language, so the only thing
    // prerendered is the small build-time content check, /content.json.
    globStrict: false,
  },
} satisfies NonNullable<Parameters<typeof withPwa>[1]>;

// @vite-pwa/sveltekit 2 also loads this file on its own and reads its default export.
export default pwaOptions;
