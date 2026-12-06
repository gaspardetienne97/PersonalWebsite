import { describe, expect, it } from "vite-plus/test";
import { isOwnerEmail, parseOwnerEmails } from "./owner";

describe("parseOwnerEmails", () => {
  it("is empty when unset or blank, which turns the admin off", () => {
    expect(parseOwnerEmails(undefined)).toEqual([]);
    expect(parseOwnerEmails("  ")).toEqual([]);
  });
  it("splits on commas, trims and lowercases", () => {
    expect(parseOwnerEmails(" Me@Example.com, you@example.com ,")).toEqual([
      "me@example.com",
      "you@example.com",
    ]);
  });
});

describe("isOwnerEmail", () => {
  const owners = ["me@example.com"];
  it("matches regardless of case and surrounding space", () => {
    expect(isOwnerEmail(" ME@example.com ", owners)).toBe(true);
  });
  it("rejects anyone else, and everyone when there are no owners", () => {
    expect(isOwnerEmail("you@example.com", owners)).toBe(false);
    expect(isOwnerEmail("me@example.com", [])).toBe(false);
    expect(isOwnerEmail("", owners)).toBe(false);
    expect(isOwnerEmail(null, owners)).toBe(false);
  });
});
