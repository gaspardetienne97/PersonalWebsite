import { describe, expect, it } from "vite-plus/test";

import {
  CONTENT_ASSETS_DIR,
  contentAssetsPlugin,
  isContentAsset,
  pwaOptions,
} from "../../pwa.config";

describe("PWA configuration", () => {
  it("installs the site as a scoped app without overriding SSR navigation", () => {
    expect(pwaOptions).toBeDefined();
    expect(pwaOptions?.buildBase).toBe("/");
    expect(pwaOptions?.scope).toBe("/");
    expect(pwaOptions?.manifest).toMatchObject({
      id: "/",
      start_url: "/",
      scope: "/",
      display: "standalone",
    });
    expect(pwaOptions?.manifest?.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: "/pwa-192x192.png", sizes: "192x192" }),
        expect.objectContaining({ src: "/pwa-512x512.png", sizes: "512x512" }),
      ]),
    );
    expect(pwaOptions?.generateSW?.navigateFallback).toBeUndefined();
    expect(pwaOptions?.generateSW?.globIgnores).toContain(
      "client/_app/immutable/assets/web back*.svg",
    );
  });
});

describe("content pictures and the service worker", () => {
  it("leaves the content directory out of the precache", () => {
    expect(CONTENT_ASSETS_DIR).toBe("_app/immutable/content");
    expect(pwaOptions.generateSW.globIgnores).toContain("client/_app/immutable/content/**");
  });

  it("caches content pictures as they're viewed, bounded", () => {
    const [route] = pwaOptions.generateSW.runtimeCaching;
    expect(route.handler).toBe("CacheFirst");
    expect(route.options.expiration.maxEntries).toBeGreaterThan(0);
    expect(route.options.expiration.maxAgeSeconds).toBeGreaterThan(0);

    const matches = (path: string, destination: string) =>
      route.urlPattern({
        url: new URL(path, "https://example.com"),
        request: { destination } as Request,
      } as never);
    expect(matches("/_app/immutable/content/vase.CplD6WRs.webp", "image")).toBe(true);
    // Audio and video stream with range requests; other assets are precached.
    expect(matches("/_app/immutable/content/clip.B1a2b3c4.mp4", "video")).toBe(false);
    expect(matches("/_app/immutable/assets/logo.B1a2b3c4.webp", "image")).toBe(false);
  });

  it("recognises assets built from src/content only", () => {
    expect(isContentAsset({ originalFileNames: ["src/content/studio/drawings/vase.webp"] })).toBe(
      true,
    );
    expect(isContentAsset({ originalFileNames: ["src/content/projects/narrator.webp"] })).toBe(
      true,
    );
    expect(isContentAsset({ originalFileNames: ["src/lib/assets/logo.webp"] })).toBe(false);
    expect(isContentAsset({ originalFileNames: [] })).toBe(false);
    expect(isContentAsset({})).toBe(false);
  });

  it("names content assets into the content directory and leaves the rest to SvelteKit", () => {
    const hook = contentAssetsPlugin().outputOptions as (options: object) => {
      assetFileNames: (asset: { originalFileNames: string[] }) => string;
    };
    const kitPattern = "_app/immutable/assets/[name].[hash][extname]";
    const { assetFileNames } = hook({ assetFileNames: kitPattern });
    expect(assetFileNames({ originalFileNames: ["src/content/studio/drawings/vase.webp"] })).toBe(
      "_app/immutable/content/[name].[hash][extname]",
    );
    expect(assetFileNames({ originalFileNames: ["src/app.css"] })).toBe(kitPattern);
  });
});
