import { describe, expect, it } from "vite-plus/test";

// The Studio's pictures are resized at build time. This proves the image pipeline
// (vite-imagetools + sharp) runs here, and in CI and the Nix build.
// imagetools 12 never upscales unless asked to (`allowUpscale`), so no directive
// is needed to keep a small picture from being blown up.
const smalls = import.meta.glob<{ src: string; width: number; height: number; format: string }>(
  "/src/lib/images/studio/drawing-01-lg.webp",
  { eager: true, query: "?w=720&format=webp&as=metadata", import: "default" },
);

describe("image pipeline", () => {
  it("resizes to 720px wide and reports the size", async () => {
    const [meta] = Object.values(smalls);
    expect(meta.width).toBe(720);
    expect(meta.height).toBeGreaterThan(0);
    expect(meta.format).toBe("webp");

    // The dev server serves the image under an id with no extension (a build
    // emits a hashed .webp), so check the bytes it serves instead of the name.
    const response = await fetch(meta.src);
    expect(response.headers.get("content-type")).toBe("image/webp");
    const bitmap = await createImageBitmap(await response.blob());
    expect([bitmap.width, bitmap.height]).toEqual([meta.width, meta.height]);
  });
});
