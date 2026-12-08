import { describe, expect, it } from "vite-plus/test";

// The Studio's pictures are resized at build time. This proves the image pipeline
// (vite-imagetools + sharp) works in the tests, on whichever picture the Studio
// has first. The Nix build proves sharp loads there; studio.ts imports the same
// resized images, so the build runs real transforms.
// imagetools 12 never upscales unless asked to (`allowUpscale`), so no directive
// is needed to keep a small picture from being blown up.
type Meta = { src: string; width: number; height: number; format: string };
const originals = import.meta.glob<Meta>(
  "/src/content/studio/*/*.{webp,png,jpg,jpeg,avif,WEBP,PNG,JPG,JPEG,AVIF}",
  { eager: true, query: "?as=metadata", import: "default" },
);
const smalls = import.meta.glob<Meta>(
  "/src/content/studio/*/*.{webp,png,jpg,jpeg,avif,WEBP,PNG,JPG,JPEG,AVIF}",
  { eager: true, query: "?w=720&format=webp&as=metadata", import: "default" },
);

describe("image pipeline", () => {
  it("resizes to at most 720px wide and reports the size", async ({ skip }) => {
    const [path] = Object.keys(smalls).sort();
    if (!path) skip("the Studio has no pictures");
    const meta = smalls[path];
    expect(meta.width).toBe(Math.min(720, originals[path].width));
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
