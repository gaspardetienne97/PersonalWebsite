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
  it("treats an empty translated list as untranslated", () => {
    const list = { en: { work: [{ title: "A" }] }, fr: { work: [] } };
    expect(pick(list, "fr").work).toEqual([{ title: "A" }]);
  });
  it("replaces the English list whole with a filled translated one", () => {
    const list = {
      en: { work: [{ title: "A" }, { title: "B" }] },
      fr: { work: [{ title: "Un" }] },
    };
    expect(pick(list, "fr").work).toEqual([{ title: "Un" }]);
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
  it("treats a missing field and null as missing", () => {
    expect(() => requireFields("x", {}, ["title"])).toThrow("x: en.title is required");
    expect(() => requireFields("x", { title: null }, ["title"])).toThrow("x: en.title is required");
  });
  it("counts false and 0 as present", () => {
    expect(() => requireFields("x", { draft: false, order: 0 }, ["draft", "order"])).not.toThrow();
  });
  it("treats an empty list as missing", () => {
    expect(() => requireFields("x", { work: [] }, ["work"])).toThrow("x: en.work is required");
  });
});
