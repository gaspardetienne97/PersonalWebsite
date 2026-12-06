import { describe, expect, it } from "vite-plus/test";
import { pick, requireFields } from "./localize";

const file = {
  en: { title: "Paisley", alt: "Ink paisley", order: 8 },
  fr: { title: "Cachemire", alt: "" },
};

describe("pick", () => {
  it("gives English for English", () => {
    expect(pick(file, "en")).toEqual(file.en);
  });
  it("lays a translation's filled fields over English", () => {
    expect(pick(file, "fr")).toEqual({ title: "Cachemire", alt: "Ink paisley", order: 8 });
  });
  it("falls back to English for a locale with no translation", () => {
    expect(pick(file, "ht")).toEqual(file.en);
  });
  it("never lets a translation blank a field", () => {
    expect(pick({ en: { a: "x" }, es: { a: null } } as never, "es")).toEqual({ a: "x" });
  });
});

describe("requireFields", () => {
  it("names the file and field that is missing", () => {
    expect(() => requireFields("studio/drawings/net.json", { title: "" }, ["title"])).toThrow(
      "studio/drawings/net.json: en.title is required",
    );
  });
  it("passes when every field is present", () => {
    expect(() => requireFields("x", { title: "t", order: 0 }, ["title", "order"])).not.toThrow();
  });
});
