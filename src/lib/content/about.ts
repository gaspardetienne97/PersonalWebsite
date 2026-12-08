/**
 * The About page's prose, from src/content/pages/about.json (all languages).
 * Edit it at /admin or by hand. Headings, labels and the rest of the page's
 * interface stay in the Paraglide messages.
 */
import { getLocale } from "@repo/i18n/runtime.js";
import file from "../../content/pages/about.json";
import { pick, requireFields, type Localized } from "./localize";

/**
 * Where a work item can lead on the site: nowhere, the projects, or this page's
 * "About this website". The page and the CMS's choices are built from this list.
 */
export const ABOUT_LINKS = ["", "projects", "this-website"] as const;
export type AboutLink = (typeof ABOUT_LINKS)[number];
export type AboutWork = { title: string; body: string; link?: AboutLink };
export type About = {
  lede: string;
  work_intro: string;
  work: AboutWork[];
  outside_heading: string;
  /** Has a {woodshed} placeholder, the link to the app. */
  outside_music: string;
  /** Has a {studio} placeholder, the link to the drawings. */
  outside_creative: string;
  site_intro: string;
  intro_heading: string;
  intro_body: string;
  hello_body: string;
  /** Has a {places} placeholder, the list of places to find the owner. */
  hello_body_social: string;
};

const PATH = "src/content/pages/about.json";
/** The fields the page fills with HTML or a list, and the placeholder each must keep. */
export const ABOUT_PLACEHOLDERS = {
  outside_music: "woodshed",
  outside_creative: "studio",
  hello_body_social: "places",
} as const;
const placeholderFields = Object.keys(ABOUT_PLACEHOLDERS) as (keyof typeof ABOUT_PLACEHOLDERS)[];
const hasPlaceholder = (text: string, field: keyof typeof ABOUT_PLACEHOLDERS) =>
  text.includes(`{${ABOUT_PLACEHOLDERS[field]}}`);
const REQUIRED: (keyof About)[] = [
  "lede",
  "work_intro",
  "work",
  "outside_heading",
  "outside_music",
  "outside_creative",
  "site_intro",
  "intro_heading",
  "intro_body",
  "hello_body",
  "hello_body_social",
];

/** Fail with the file and field when the English is missing something the page shows. */
function validate(en: About): void {
  requireFields(PATH, en, REQUIRED);
  for (const field of placeholderFields)
    if (!hasPlaceholder(en[field], field))
      throw new Error(`${PATH}: en.${field} must contain {${ABOUT_PLACEHOLDERS[field]}}`);
  en.work.forEach((item, i) => {
    for (const field of ["title", "body"] as const)
      if (!item?.[field]) throw new Error(`${PATH}: en.work[${i}].${field} is required`);
    if (!(ABOUT_LINKS as readonly unknown[]).includes(item.link ?? ""))
      throw new Error(
        `${PATH}: en.work[${i}].link is "${String(item.link)}", not one of ${ABOUT_LINKS.map((link) => `"${link}"`).join(", ")}`,
      );
  });
}

/**
 * The prose in a locale from a file in Sveltia's single_file layout: each field
 * translated or English. Work items keep their English links, which aren't
 * translated; a translated list of another length than the English one (an item
 * added or removed in English only) is set aside for the English list. A
 * translation that lost a placeholder the page fills (a link, the list of
 * places) is set aside for the English text, so the link stays on the page.
 */
export function aboutFrom(content: Localized<About>, locale: string): About {
  validate(content.en);
  const picked = pick(content, locale);
  const en = content.en.work;
  const work =
    picked.work !== en && picked.work.length === en.length
      ? picked.work.map((item, i) => ({
          title: item?.title || en[i].title,
          body: item?.body || en[i].body,
          link: en[i].link,
        }))
      : en;
  const out = { ...picked, work };
  for (const field of placeholderFields)
    if (!hasPlaceholder(out[field], field)) out[field] = content.en[field];
  return out;
}

const content = file as Localized<About>;
// At import, so a broken file fails the build's content check (content.json).
validate(content.en);

/** The About page's prose in a locale (the visitor's by default), English where a field isn't translated. */
export const about = (locale: string = getLocale()): About => aboutFrom(content, locale);

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Text from the CMS made safe for {@html}: the text is escaped, then each
 * {placeholder} the page knows becomes the HTML given for it (a link).
 */
export function fill(template: string, html: Record<string, string>): string {
  return escape(template).replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(html, name) ? html[name] : whole,
  );
}
