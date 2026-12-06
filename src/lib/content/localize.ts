/**
 * A content file in Sveltia's single_file i18n layout: every field under "en",
 * translations of some fields under the other locales.
 */
export type Localized<T extends object> = { en: T } & Partial<Record<string, Partial<T>>>;

/** Whether a field has content: not absent, null, "" or an empty list. */
const filled = (value: unknown) =>
  value !== undefined &&
  value !== null &&
  value !== "" &&
  !(Array.isArray(value) && value.length === 0);

/** The file in one locale: the translation's filled fields over the English ones. */
export function pick<T extends object>(file: Localized<T>, locale: string): T {
  const over = locale === "en" ? undefined : file[locale];
  if (!over) return file.en;
  const out = { ...file.en } as Record<string, unknown>;
  for (const [key, value] of Object.entries(over)) if (filled(value)) out[key] = value;
  return out as T;
}

/** Fail the build with the file and field when a required English field is empty. */
export function requireFields(path: string, en: object, fields: string[]): void {
  const values = en as Record<string, unknown>;
  for (const field of fields)
    if (!filled(values[field])) throw new Error(`${path}: en.${field} is required`);
}
