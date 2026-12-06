import { describe, expect, it } from "vite-plus/test";
import { audioEntries, imageEntries, mediaUrl, videoEntries, type StudioFile } from "./entries";

const dir = "/src/content/studio/drawings";
const files: Record<string, StudioFile> = {
  [`${dir}/b.json`]: { en: { title: "B", alt: "b", image: "b.webp", order: 2 } },
  [`${dir}/a.json`]: {
    en: { title: "A", alt: "a", image: "a.webp", order: 1 },
    fr: { title: "A-fr" },
  },
  [`${dir}/draft.json`]: { en: { title: "D", alt: "d", image: "a.webp", published: false } },
};
const smalls = {
  [`${dir}/a.webp`]: { src: "/a-720.webp", width: 720, height: 400 },
  [`${dir}/b.webp`]: { src: "/b-720.webp", width: 621, height: 900 },
};
const larges = { [`${dir}/a.webp`]: "/a-1600.webp", [`${dir}/b.webp`]: "/b-1600.webp" };

describe("imageEntries", () => {
  it("orders by `order`, drops drafts, and takes ids from file names", () => {
    const entries = imageEntries(files, smalls, larges, () => "en");
    expect(entries.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("uses the resized images and their size", () => {
    const [a] = imageEntries(files, smalls, larges, () => "en");
    expect(a).toMatchObject({
      small: "/a-720.webp",
      large: "/a-1600.webp",
      width: 720,
      height: 400,
    });
  });

  it("answers in the current locale each time it is read", () => {
    let locale = "en";
    const [a] = imageEntries(files, smalls, larges, () => locale);
    expect(a.title).toBe("A");
    locale = "fr";
    expect(a.title).toBe("A-fr");
    expect(a.alt).toBe("a");
  });

  it("fails with the file name when its image is missing", () => {
    const broken = { [`${dir}/x.json`]: { en: { title: "X", alt: "x", image: "nope.webp" } } };
    expect(() => imageEntries(broken, smalls, larges, () => "en")).toThrow(
      `${dir}/x.json: image "nope.webp" not found`,
    );
  });

  it("fails with the file name when a required field is empty", () => {
    const broken = { [`${dir}/x.json`]: { en: { title: "X", image: "a.webp" } } };
    expect(() => imageEntries(broken, smalls, larges, () => "en")).toThrow(
      `${dir}/x.json: en.alt is required`,
    );
  });
});

describe("videoEntries", () => {
  const vdir = "/src/content/studio/videos";
  const media = { [`${vdir}/clip.mp4`]: "/assets/clip.mp4", [`${vdir}/clip.webp`]: "/p.webp" };

  it("answers in the current locale and resolves its files", () => {
    let locale = "en";
    const [clip] = videoEntries(
      {
        [`${vdir}/clip.json`]: {
          en: { title: "Clip", src: "clip.mp4", poster: "clip.webp", year: 2024 },
          es: { title: "Clip-es" },
        },
      },
      media,
      () => locale,
    );
    expect(clip).toMatchObject({ id: "clip", src: "/assets/clip.mp4", poster: "/p.webp" });
    expect(clip.year).toBe(2024);
    expect(clip.title).toBe("Clip");
    locale = "es";
    expect(clip.title).toBe("Clip-es");
  });

  it("keeps a YouTube id", () => {
    const [clip] = videoEntries(
      { [`${vdir}/yt.json`]: { en: { title: "YT", youtubeId: "abc123" } } },
      media,
      () => "en",
    );
    expect(clip).toMatchObject({ youtubeId: "abc123", src: undefined });
  });

  it("wants a file or a YouTube id", () => {
    expect(() =>
      videoEntries({ [`${vdir}/x.json`]: { en: { title: "X" } } }, media, () => "en"),
    ).toThrow(`${vdir}/x.json: give en.src or en.youtubeId`);
  });
});

describe("audioEntries", () => {
  const adir = "/src/content/studio/music";
  const media = { [`${adir}/song.mp3`]: "/assets/song.mp3" };

  it("answers in the current locale and resolves its files", () => {
    let locale = "en";
    const [song] = audioEntries(
      {
        [`${adir}/song.json`]: {
          en: { title: "Song", src: "song.mp3", note: "A note" },
          ht: { title: "Chante", note: "" },
        },
      },
      media,
      () => locale,
    );
    expect(song).toMatchObject({ id: "song", src: "/assets/song.mp3" });
    expect(song.title).toBe("Song");
    locale = "ht";
    expect(song.title).toBe("Chante");
    expect(song.note).toBe("A note");
  });

  it("keeps an embed URL", () => {
    const [song] = audioEntries(
      { [`${adir}/e.json`]: { en: { title: "E", embed: "https://example.com/embed" } } },
      media,
      () => "en",
    );
    expect(song.embed).toBe("https://example.com/embed");
  });

  it("wants a file or an embed", () => {
    expect(() =>
      audioEntries({ [`${adir}/x.json`]: { en: { title: "X" } } }, media, () => "en"),
    ).toThrow(`${adir}/x.json: give en.src or en.embed`);
  });

  it("fails with the file name when a named file is missing", () => {
    expect(() =>
      audioEntries(
        { [`${adir}/x.json`]: { en: { title: "X", src: "gone.mp3" } } },
        media,
        () => "en",
      ),
    ).toThrow(`${adir}/x.json: file "gone.mp3" not found`);
  });
});

describe("mediaUrl", () => {
  it("keeps full URLs and resolves file names next to the entry", () => {
    const table = { [`${dir}/song.mp3`]: "/assets/song.mp3" };
    expect(mediaUrl(`${dir}/x.json`, "https://example.com/a.mp3", table)).toBe(
      "https://example.com/a.mp3",
    );
    expect(mediaUrl(`${dir}/x.json`, "song.mp3", table)).toBe("/assets/song.mp3");
    expect(mediaUrl(`${dir}/x.json`, undefined, table)).toBeUndefined();
  });
});
