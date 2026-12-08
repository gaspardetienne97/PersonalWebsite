# Git-based CMS: design

Date: 2026-12-06
Status: implemented (see Changed during implementation)

## Changed during implementation

The sections below are the design as approved. The build differs in these ways:

- **JSON, not YAML.** Content files are `.json` (blog posts stay Markdown with front
  matter). Each Studio item, project and the About page is one locale-keyed file in
  Sveltia's `single_file` i18n layout: every field under `en`, translations of some
  fields under `es`, `fr`, `ht`. Blog posts use `multiple_folders`
  (`src/content/blog/<locale>/<slug>.md`).
- **vite-imagetools, not `@sveltejs/enhanced-img`.** `studio.ts` globs the pictures with
  `?w=720&format=webp&as=metadata` for the grid and `?w=1600` for the viewer.
- **`/admin` is one `+server.ts` HTML page**, with the CMS config inlined in a JSON block;
  there is no `/admin/config.yml` route. The sign-in popup is `/admin/auth`.
- **The build is the content check.** A prerendered `src/routes/content.json` loads every
  content file and throws on a missing required field, picture or placeholder, so bad
  content fails `vp build` (and the homelab keeps the previous generation). A GitHub
  Action (`.github/workflows/content.yml`) runs the same build on each content commit.
- **Sveltia pinned**: 5.6.6 from unpkg with a Subresource Integrity hash (`SVELTIA_VERSION`
  and `SVELTIA_INTEGRITY` in `src/lib/cms/pages.ts`); upgrades are deliberate.
- **Token handoff** is gated by the owner check and by Fetch Metadata: `/admin/auth` hands
  over the token only to a same-origin top-level navigation (a popup opened by the editor),
  posts it only to its opener on the site's origin, and both pages send
  `Cross-Origin-Opener-Policy: same-origin` so the popup keeps its opener.

Open items:

- **Owner-email trust**: owners are matched by the email Authentik reports; that is only as
  strong as Authentik's email verification.
- **Token in localStorage**: Sveltia keeps the GitHub token in the browser's
  localStorage, so script running on `/admin` could read it. Keep the PAT fine-grained
  (this repo, contents only).
- **unpkg CSP breadth**: `script-src` allows all of `https://unpkg.com/`, since Sveltia
  imports more modules at run time that SRI doesn't cover.
- **Branch and deploy source**: saves go to `main` on GitHub, while the homelab builds
  from its flake input; confirm both point at the same branch before relying on the CMS.

## Goal

Let the owner add and edit the site's content (Studio items, blog posts, projects,
the About page, images) from a browser, in all four languages, without editing
code. Edits are commits to GitHub; the homelab picks them up and rebuilds.

## Decisions

| Question | Decision |
| --- | --- |
| Approach | Git-based CMS: Sveltia CMS, committing to this repo |
| Scope | Studio items, blog posts, projects, About page text, images |
| Translation | en required; es, fr, ht optional and fall back to en per field |
| UI strings | Stay in Paraglide (`packages/i18n`), not in the CMS |
| Admin access | Behind the existing Authentik sign-in, owners only, by email allowlist |
| Other users | Keep signing in as today; the admin is a 404 for them |
| GitHub auth | One fine-grained PAT held by the server, handed to the CMS after the owner check |
| Where saves go | Straight to `main`; a `published` flag keeps drafts off the site |
| Go-live | NixOS `system.autoUpgrade` refreshes the site flake input every 15 minutes |

## 1. Content layout

Content leaves TypeScript and becomes data files under `src/content/`:

```
src/content/
  blog/{en,es,fr,ht}/<slug>.md          mdsvex posts, one file per language (en required)
  studio/<kind>/<id>.yml + <id>.<ext>   doodles, drawings, music, paintings, photos, videos
  projects/<slug>.yml (+ cover image)   title, summary, description, stack, href, year,
                                        fullscreen, icon (name), colors
  pages/about.yml                       About sections: title, body, optional link
```

- Translatable fields in `.yml` files use Sveltia's `single_file` i18n structure:
  `title: { en: "Paisley", fr: "Cachemire" }`. Blog posts use `multiple_files`.
- English decides whether an item exists and whether it is published. Translations
  override text fields only.
- Projects name their icon (`icon: piano`) and the code maps names to Lucide
  components. The CMS offers only names the code knows, so content cannot break the
  build with an unknown icon. Colours come from the `MARKERS` palette or hex.
- Interface strings (`m.kind_drawings`, nav, buttons, empty states) stay in Paraglide.

### Loading

- `src/lib/content/studio.ts`, `src/lib/content/projects.ts` and `src/lib/posts.ts`
  keep their exported types and shapes. Only their data source changes, from
  hand-written entries to `import.meta.glob("/src/content/...")`.
- A helper `pick(field, locale)` returns the field in the visitor's locale
  (`getLocale()`, cookie-based) or falls back to `en`.
- Content stays build-time: no runtime file reads, no database for content.

### Images

- The owner uploads one image per item. `@sveltejs/enhanced-img` generates the small
  (about 720px) and large (about 1600px) versions and their dimensions at build time,
  replacing the hand-made `-sm`/`-lg` pairs and hardcoded `width`/`height`.
- Sveltia converts uploads to WebP and caps dimensions before committing, to keep the
  repository small.
- Risk to check first: `enhanced-img` uses `sharp` (native). Verify it builds inside
  the Nix sandbox before anything depends on it.

### Migration

A one-off script moves today's entries out of `studio.ts` and `projects.ts`, and the
About sections out of `about/+page.svelte`. It carries their existing translations from
`packages/i18n` (`m.drawing_*`, `m.project_*`, `m.about_work_*`, ...) into the new
files, then removes those keys from the message files. Blog posts move from
`src/lib/blog-posts/<slug>.md` to `src/content/blog/<locale>/<slug>.md`.

## 2. The admin

### Routes

```
src/routes/admin/+page.server.ts         requireOwner(); signed out -> /login?redirectTo=/admin
src/routes/admin/+page.svelte            full-screen page that mounts Sveltia CMS (pinned version)
src/routes/admin/config.yml/+server.ts   requireOwner(); serves the CMS config
src/routes/admin/auth/+server.ts         requireOwner(); GitHub token handoff popup
```

All three routes run the owner check. Gating only the page would let a signed-in
non-owner fetch `/admin/auth` directly and receive the token.

### Who can do what

| Who | Sign in | Rest of site | `/admin*` | "Edit site" link |
| --- | --- | --- | --- | --- |
| Signed out | n/a | public pages | redirect to `/login` | hidden |
| Any signed-in user | unchanged | unchanged | 404 | hidden |
| Owner | unchanged | unchanged | allowed | shown |

- `CMS_OWNER_EMAILS` (comma-separated, compared case-insensitively) lists owners.
  `isOwner(user)` lives in `src/lib/server/auth.ts` beside `musicLoginRequired()`.
- When `CMS_OWNER_EMAILS` is unset the admin is off (404 for everyone), matching how
  `getAuth()` turns sign-in off when its config is missing. Local dev and the e2e
  preview run this way.
- Non-owners get 404, not 403, so the admin is not advertised.
- `+layout.server.ts` adds an `isOwner` boolean so the header's sign-in menu can show
  "Edit site". Only that boolean leaves the server.

### GitHub token handoff

- `CMS_GITHUB_TOKEN`: a fine-grained PAT scoped to this repository only, with
  Contents read/write and an expiry. Set through the homelab's NixOS secrets.
- The CMS config points the GitHub backend's auth at `/admin/auth`. That route checks
  the owner, then returns a small HTML page that completes the Decap/Sveltia popup
  handshake (`authorizing:github`, then
  `authorization:github:success:{"token":...,"provider":"github"}`).
- `postMessage` targets the site's own origin, never `"*"`. The response carries
  `Cache-Control: no-store`.
- The token reaches the owner's browser, because Sveltia calls the GitHub API
  directly. That is acceptable for a single editor; a GitHub OAuth App per editor is
  the upgrade path if that changes.

### Saving

Each save is a commit to `main`. Drafts are items with `published: false`; the loaders
drop them.

## 3. Going live, failures, testing

### Going live

In the homelab NixOS configuration (outside this repository): `system.autoUpgrade`
every 15 minutes, refreshing only the `personal-website` flake input. Confirm the
exact flags against the installed Nix version (`--update-input` is being replaced by
`nix flake update <input>`). Content-only commits never touch `pnpm-lock.yaml`, so the
`pnpmDeps` hash in `flake.nix` stays valid.

### Failures

- A build that fails (bad YAML, missing image) leaves the previous generation serving.
  The risk is a silent failure, not downtime.
- Loaders validate every content file at build time and fail with the file and field,
  for example `studio/drawings/paisley.yml: title.en is required`.
- A GitHub Action on push to `main` runs only the content tests, so a broken save
  shows a failed check on the commit within a minute.

### Testing

- Unit (Vitest, server): `pick()` fallback; each loader parses the migrated content
  and rejects bad files; `isOwner` with unset env, non-owner, owner, mixed-case email;
  the three admin routes give 404 to non-owners and redirect when signed out.
- Regression: the existing `studio.test.ts` and `posts.test.ts` pass unchanged after
  the migration.
- E2E (Playwright, preview without a database): `/admin` is 404; Studio, blog and
  About render every migrated item in each locale.
- Manual (owner): sign in, edit a drawing's French title, save, see the commit on
  GitHub and the change on the site after the next timer run.

## Out of scope

- Editing Paraglide UI strings from the CMS.
- Multiple editors or per-editor GitHub identities.
- Review branches or pull-request workflows for content.
- Runtime (database-backed) content.
