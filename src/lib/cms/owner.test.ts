import { describe, expect, it } from "vite-plus/test";
import { idTokenGroups, isOwnerEmail, parseOwnerEmails, sharedGroups } from "./owner";

/** A JWT with this payload, UTF-8 JSON in unpadded base64url as a provider sends it. */
function token(payload: unknown): string {
  const part = (value: unknown) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
  return `${part({ alg: "RS256" })}.${part(payload)}.signature`;
}

describe("idTokenGroups", () => {
  it("reads the groups claim", () => {
    expect(idTokenGroups(token({ sub: "x", groups: ["homelab-admin", "family"] }))).toEqual([
      "homelab-admin",
      "family",
    ]);
  });
  it("decodes base64url payloads, including characters plain base64 spells + and /", () => {
    // "é" and the "?>" make the encoded payload contain - and _ in base64url.
    expect(idTokenGroups(token({ groups: ["é?>?>"] }))).toEqual(["é?>?>"]);
  });
  it("is empty without a token, without the claim, or for anything malformed", () => {
    expect(idTokenGroups(null)).toEqual([]);
    expect(idTokenGroups(undefined)).toEqual([]);
    expect(idTokenGroups("")).toEqual([]);
    expect(idTokenGroups("not-a-jwt")).toEqual([]);
    expect(idTokenGroups("a.%%%.c")).toEqual([]);
    expect(idTokenGroups(token({ sub: "x" }))).toEqual([]);
    expect(idTokenGroups(token({ groups: "homelab-admin" }))).toEqual([]);
    expect(idTokenGroups(token(["groups"]))).toEqual([]);
  });
  it("ignores entries that aren't strings", () => {
    expect(idTokenGroups(token({ groups: ["family", 1, null, { name: "x" }] }))).toEqual([
      "family",
    ]);
  });
});

describe("sharedGroups", () => {
  it("is the groups of the only account", () => {
    expect(sharedGroups([token({ groups: ["a", "b"] })])).toEqual(["a", "b"]);
  });
  it("keeps only the groups every account has", () => {
    expect(sharedGroups([token({ groups: ["a", "b"] }), token({ groups: ["b", "c"] })])).toEqual([
      "b",
    ]);
    expect(sharedGroups([token({ groups: ["a"] }), null])).toEqual([]);
  });
  it("is empty with no accounts", () => {
    expect(sharedGroups([])).toEqual([]);
  });
});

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
