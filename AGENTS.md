# AGENTS.md

Guidance for coding agents working in this repository. Claude Code reads it
through `CLAUDE.md`. Nested `AGENTS.md` files add rules for their folders; where
one conflicts with this file, the nested one wins for files in its scope.

## History

`history/` holds the background: the brief and running log of the music app's
clean-room rebuild (finished and merged 2026-11-04), everything known about the
previous app (feature catalog, research, hardware notes, verified music data,
scoring rules, lessons learned, design rounds, screenshots) and past handoffs.
Start at [history/README.md](history/README.md). It explains why things are the
way they are; it is not current instruction, and this file wins where they
disagree.

## Tech Stack

- **Monorepo**: **Vite+** (`vp`) workspace on pnpm, NOT Turborepo. One SvelteKit deployment serves the site (`/`), Woodshed (`/music`) and Narrator (`/pdf`). Shared code lives in `packages/*`: `@repo/ui`, `@repo/i18n`, `@repo/music-core`, `@repo/pdf-core`.
- **Framework**: SvelteKit 3 with Svelte 5 (using runes). No `svelte.config.js`: Kit options live in `vite.config.ts`, and `#lib/...` imports replace `$lib`
- **Styling**: Tailwind CSS 4, set up in CSS (`src/app.css`; there is no `tailwind.config`), with bits-ui based components surfaced via `@repo/ui`
- **Database**: PostgreSQL with Drizzle ORM, for sign-in only. Woodshed keeps its data in the browser (IndexedDB through Dexie)
- **Authentication**: Better Auth with Authentik (OpenID Connect). Without the environment variables the site runs signed out
- **i18n**: Paraglide-JS with locales: en, es, fr, ht (compiled into `@repo/i18n`)
- **Testing**: Vitest in Chromium (unit and component), Playwright (E2E)
- **Content**: MDsveX for markdown processing
- **Deployment**: Node.js (adapter-node), built by the Nix flake ([flake.nix](flake.nix)) on the owner's homelab

## Development Commands

Node 24 and pnpm 10. `nix develop` (or direnv, through `.envrc`) gives you both, and puts `node_modules/.bin` on `PATH`, so `vp` is the vite-plus the repo pins (run `pnpm install` first).

```bash
pnpm install             # Install, then compile messages and set up the git hooks
vp dev                   # Start the dev server (http://localhost:5173)
vp build                 # Build the site
vp preview               # Preview the production build

vp run -r check          # Type-check every workspace package (use this, not just vp check)
vp test --run            # Run the whole Vitest suite once
vp test                  # Vitest in watch mode
vp run -r build          # Build every workspace package
vp run @repo/<pkg>#<task> # Run a task for one package

vp lint                  # Lint
vp fmt                   # Format (the pre-commit hook runs it on staged files)

pnpm test:e2e            # Playwright E2E tests

pnpm db:start            # Start PostgreSQL via Docker Compose
pnpm db:push             # Push schema changes to the database
pnpm db:migrate          # Run migrations
pnpm db:studio           # Drizzle Studio

pnpm storybook           # Storybook dev server (port 6006)
pnpm build-storybook     # Build static Storybook

nix build                # Build the deployable server (result/bin/personal-website)
```

Use `vp run -r <task>` for recursive workspace tasks. Do NOT add Turborepo or duplicate the workspace orchestration.

**Database setup**: set `DATABASE_URL` (see `.env.example`). `docker-compose.yml` runs a local PostgreSQL at `postgresql://root:mysecretpassword@localhost:5432/local`.

**Dependencies**: every package is a devDependency. adapter-node bundles devDependencies into the server and leaves `dependencies` for Node to load from `node_modules`, so keeping them all as devDependencies is what lets the flake ship `build/` alone. Versions live in the catalog in `pnpm-workspace.yaml`; packages use `"catalog:"`. When `pnpm-lock.yaml` changes, the `pnpmDeps` hash in `flake.nix` must change too: CI's Nix build fails with a hash mismatch and prints the new value (`got:`).

## Architecture

### Authentication Flow
- Better Auth is set up in [src/lib/server/auth.ts](src/lib/server/auth.ts). `getAuth()` returns `null` when the database or secret is missing, and the site then runs signed out
- [src/hooks.server.ts](src/hooks.server.ts) lets Better Auth answer `/api/auth/*` and puts the signed-in user and session on `event.locals` for every request
- Sign-in goes through Authentik (OIDC). `MUSIC_LOGIN=required` keeps Woodshed behind the login
- Runtime environment variables are declared in [src/env.ts](src/env.ts); `.env.example` documents them

### Database Layer
- **Lazy initialization** in [src/lib/server/db/index.ts](src/lib/server/db/index.ts) through a Proxy, so the build does not need `DATABASE_URL`
- Schema in [src/lib/server/db/schema.ts](src/lib/server/db/schema.ts): Better Auth's `auth_user`, `auth_session`, `auth_account` and `auth_verification` tables
- Always use the exported `db` instance, never create new connections
- The deployed server has no drizzle-kit (no `node_modules`): the Nix build writes the schema's SQL with `drizzle-kit export` into `lib/schema.sql`, and the homelab applies it only to a database without the auth tables. A schema change stays a deliberate `pnpm db:push`

### i18n (Internationalization)
- **Paraglide-JS** compiles messages into the `@repo/i18n` package ([packages/i18n/paraglide/](packages/i18n/paraglide/), generated and gitignored) through its Vite plugin on dev/build, and `pnpm run i18n` (run by `prepare`) for type-checking and the packages' own tests. The app, `@repo/music-core` and `@repo/pdf-core` all import from it
- Middleware in [hooks.server.ts:6-13](src/hooks.server.ts#L6-L13) sets locale per request
- Message files live in [messages/](messages/), one set per area: `messages/{locale}.json` for the site, `messages/narrator/{locale}.json` for Narrator, and `messages/music/<area>/{locale}.json` for Woodshed. Every file is listed in `pathPattern` in [project.inlang/settings.json](project.inlang/settings.json). `en.json` is the source; `es`, `fr`, `ht` must have the same keys and inputs, and no key may appear in two areas, all enforced by `src/lib/i18n.test.ts`. Use them as `m.key()` from `@repo/i18n/messages.js`
- Language comes from the `PARAGLIDE_LOCALE` cookie (set by the header's language menu and the apps' settings), then the browser's preference, then English; URLs are not localized. The site, Woodshed (`/music`) and Narrator (`/pdf`) are translated
- Supported locales: en (base), es, fr, ht
- HTML lang attribute injected via `%paraglide.lang%` placeholder in [src/app.html](src/app.html)

#### Making changes with Paraglide
Every visible string goes through a message: headings, body copy, button labels, `aria-label`, `alt`, `title`, `<svelte:head>` titles and descriptions, placeholders, empty states, toasts and error text. These stay as they are: product and app names (Woodshed, Narrator, Listplay, GitHub, Authentik, Aerophone, MPC, Kokoro), the language names in the language menus, code samples, and musical symbols (note letters C D E, chord symbols like Cmaj7 and G7, Roman numerals like ii–V–I, MIDI, BPM).

- **Adding or changing a string**: add the key to the area's `en.json` first, then add it to `es.json`, `fr.json` and `ht.json` in the same change, translated, not copied English. The Spanish is Latin American: use `tú` (never `vosotros`), the simple past over the perfect ("se canceló", not "se ha cancelado") and Latin American words ("video", "publicación", "computadora", "celular", "manejar"), not Spain's ("vídeo", "entrada", "ordenador", "móvil", "conducir"). The French is Haitian French: standard spelling and grammar with `vous`, in a plain, slightly formal register. Write out words that France clips or slangs ("application", "football", "typographie", "introduction", "synthétiseur", not "appli", "foot", "typo", "intro", "synthé") and avoid Parisian casual phrasing ("sympa", "truc", "Salut, moi c’est"). The Haitian Creole uses standard Kreyòl spelling (IPN orthography: "mizik", "pratike", "nòt", "akò" (chord; "kòd" is a string), "ritm", "son"), addresses the reader as `ou`, and keeps a technical word in French or English only when Haitian musicians would. `src/lib/i18n.test.ts` fails if a locale is missing a key, has an empty value or uses different inputs. When English copy changes meaning, update the other three too; a stale translation passes the test but is wrong.
- **Key names**: snake_case, prefixed by area and then page or component: `nav_`, `home_`, `studio_`, `about_` and so on for the site, `narrator_` for Narrator, `music_<area>_` for Woodshed (`music_shell_`, `music_hubs_`, `music_lessons_`…). Look for an existing key before adding one. Delete keys you stop using, from all four files.
- **Using a message**: `import { m } from "@repo/i18n/messages.js";` then call `m.key()` or `m.key({ name })`. On the server-rendered site, call it where it renders (in markup or a `$derived`), never once at module top level: a module-level `const label = m.nav_home()` is fixed to whichever locale loaded the module first. Woodshed and Narrator render only in the browser (`ssr = false`) and changing language reloads the page, so their module-level calls are safe, but a getter or function is still the better habit.
- **Strings in data modules** (`src/lib/config.ts`, `src/lib/content/*.ts`, `music-core` content): expose them as getters (`get label() { return m.nav_home(); }`) or build them in a function, so they read the current locale. Don't spread or `structuredClone` these objects, which freezes the getter's value; `studio.ts` uses `Object.assign(Object.create(entry), …)` to extend them for this reason.
- **Never translate what code relies on**: ids, slugs, storage and IndexedDB keys, URL paths, analytics names, values compared in logic (`if (label === "Major")`), and anything saved to disk or exported. Translate only what is shown. If code compares or stores a display string today, give it an id and translate the label.
- **Placeholders, not concatenation**: word order differs between languages, so put variables inside the message (`"studio_empty_title": "No {kind} yet"`) instead of joining fragments in code. For a link inside a sentence, pass the anchor HTML as a placeholder and render with `{@html}`, as `src/routes/about/+page.svelte` does with its `link()` helper. Only do that with HTML you build yourself, never with user input.
- **Counts**: use a plural variant rather than adding an "s" in code:
  ```json
  "music_x_half_steps": [{ "declarations": ["input count", "local countPlural = count: plural"], "selectors": ["countPlural"], "match": { "countPlural=one": "{count} half step", "countPlural=other": "{count} half steps" } }]
  ```
  Haitian Creole nouns don't take a plural ending, so its `one` and `other` are usually the same text.
- **Dates, numbers and lists**: use `formatDate`, `formatNumber` and `formatList` from `@repo/i18n/format` (the site also re-exports them from `#lib/utils.ts`). They follow the current locale, format Spanish as `es-419` and French as `fr-HT`, and handle Haitian Creole, which most `Intl` data lacks. For anything else from `Intl`, pass `intlLocale()` from the same module rather than the bare locale. Ordinals ("1st", "2nd") go in messages.
- **Prerendering**: a prerendered page is built once, in English. A page with translated text needs `export const prerender = false` (see `src/routes/about/+page.ts`).
- **Switching language**: call `setLocale()` from `@repo/i18n/runtime.js`, which sets the cookie and reloads. Don't build per-locale URLs or read `navigator.language` yourself.
- **Tests stay in English**: unit tests (Node and the browser runner) and Playwright run with English as the locale, so the English messages must keep the exact wording the tests and the rest of the app expect. Moving a string into a message must not change its English.
- **Not translated**: content people make themselves (journal entries, uploaded files, song titles). The site's own content (Studio, projects, About, blog posts) is translated in its files in `src/content/`, not in messages (see Content & Routing).
- **Adding a locale**: add it to `locales` in `project.inlang/settings.json`, create `<locale>.json` next to every `en.json` under `messages/`, add its endonym to the language menus, and add it to `LOCALES` in `src/lib/i18n.test.ts`. If `Intl` lacks data for it, handle it in `packages/i18n/src/format.ts` the way `ht` is.
- **Woodshed's learning paths** (`packages/music-core/src/data/paths/*.json`) are not messages: each language has one dictionary, `packages/music-core/src/data/paths/i18n/<locale>.json`, from the English string to its translation, loaded for the current language by the music layout (`progress/path-text.ts`). A string with no entry shows in English, so editing a path's English never shows a stale translation. After editing path text, run `node packages/music-core/scripts/path-text.mjs` to see what each language is missing, `… <locale> --missing` for the list, and `… <locale> --prune` to drop entries no longer used. Song titles and artists stay as they are.
- **Woodshed and Narrator conventions**: the drill modes are Check (Prueba / Contrôle / Tès) and Practice (Práctica / Pratique / Pratik). Look up a control's existing translation in `messages/music/*/` before naming it in other text, so instructions match the buttons. Display text that code needs to recognise (timing rows, saved lick sources, section labels, strum prefixes) carries an id or `kind` instead: never compare or regex-match translated text.
- **Note names in Woodshed** follow the user's Note names setting: letters (C D E), fixed do (Do Re Mi… Si) or movable do (Do is the key's tonic, minor keys la-based); letters by default in English, fixed do in es/fr/ht. Every note, chord or key name shown goes through `note()`, `chord()`, `keyName()` from `src/lib/music/names.svelte.ts` (app) or `showNote`, `showChord`, `showKeyName` from `packages/music-core/src/theory/note-names.ts` (core). Keep letters for ids, params, parsing, picker values and anything saved. Messages never spell a note: pass it as a placeholder (`"Play {note}"`). A drill with a key calls `useNamingKey(() => ({ tonic, minor }))` so movable do counts from it. Notes inside learning-path text are marked `⟦C⟧`, `⟦Dm7⟧` in the path dictionaries (including `i18n/en.json` for English); mark notes in any path text you add or translate.
- **Adding an area**: create `messages/<area>/{en,es,fr,ht}.json` and add `./messages/<area>/{locale}.json` to `pathPattern` in `project.inlang/settings.json`.
- **Verify**: `pnpm run i18n`, `vp test --run src/lib/i18n.test.ts`, then switch languages (site header menu, or the app's settings) on the screens you touched and look for leftover English and text that overflows (French and Spanish run about a third longer than English).

### Hook Sequence
[hooks.server.ts](src/hooks.server.ts) runs three hooks in sequence:
1. `handleParaglide`: sets the locale and injects the `lang` attribute
2. `handleAuth`: Better Auth's routes, and the user and session on `event.locals`
3. `handleMusicApi`: `/api/music` needs a signed-in user when `MUSIC_LOGIN=required`

### Monorepo Structure
- **`packages/ui/`** (`@repo/ui`): shared bits-ui-based primitives (Avatar, Badge, Button, Card, Carousel, Dialog, Dropdown Menu, Input, Label, Popover, Progress, ScrollArea, Select, Separator, Sheet, Sidebar, Skeleton, Slider, Toggle, Toggle Group, Tooltip). Consume these instead of copying shadcn/bits-ui code into route folders. `components.json` points the shadcn-svelte CLI here.
- **`packages/i18n/`** (`@repo/i18n`): the compiled Paraglide messages and the locale-aware formatters.
- **`packages/music-core/`** (`@repo/music-core`): Woodshed's framework-free domain code: theory, signal processing, scoring, content, progress.
- **`packages/pdf-core/`** (`@repo/pdf-core`): Narrator's reader services, stores, and components.
- **`src/lib/components/site/`**: site-only shell components (e.g. `Header`, `Footer`). The global `Header` is `sticky top-0` and `Footer` renders below all routes.
- App routes live in `src/routes/`: the site pages, `/music` (Woodshed) and `/pdf` (Narrator).

### UI Components
- Shared primitives live in **`packages/ui/src/`** and are imported as `@repo/ui/<component>` (NOT `src/lib/components/ui/`, which no longer exists).
- Built on **bits-ui** (headless component library); styled with Tailwind utility classes + theme tokens.
- Do not hardcode colors; drive everything from theme tokens (`bg-background`, `text-foreground`, `bg-primary`, etc.).
- Storybook covers the shared primitives and site components (`*.stories.svelte` next to the component). Add a story when you add or change one.

### Nested Agent Guidance
- Personal site pages and the site shell (home, About, Writing, Studio, Listplay, sign-in, the error page, and [src/lib/components/site/](src/lib/components/site/)) follow [src/lib/components/site/AGENTS.md](src/lib/components/site/AGENTS.md): the site's identity, tokens, shared classes and the design rules learned from the UI climb. Read it before changing how any site page looks or behaves.
- Narrator (`/pdf`) and [packages/pdf-core/](packages/pdf-core/) follow [src/routes/pdf/AGENTS.md](src/routes/pdf/AGENTS.md).
- The screenshot-judged UI climb harness is documented in [scripts/ui-climb/README.md](scripts/ui-climb/README.md).

### Local Planning & Prototype Files
- The owner keeps local-only files and folders, excluded through `.git/info/exclude` rather than `.gitignore`: `docs/`, `domain/`, `old prompts/`, `.codex/`, `.superpowers/`, `.claude/`, `.ui-climb/`, `.ui-climb-site/`, `.recordings/`.
- Read them for context when asked, but do NOT stage, commit, delete, or "clean up" these unless the user explicitly asks for that exact action.
- `.recordings/` holds the owner's private audio. Neither it nor copyrighted music ever goes in the repo.

### Content & Routing
- **Content lives in [src/content/](src/content/)**, not in code: the Studio (`studio/<kind>/<id>.json` next to its picture or media), the projects (`projects/<slug>.json` and cover), the About page's prose (`pages/about.json`) and blog posts (`blog/<locale>/<slug>.md`, Markdown with front matter; English is the original and a post can be translated per locale). Each JSON file holds every language: all fields under `en`, translations under `es`, `fr`, `ht`.
- **Edited at `/admin`** (Sveltia CMS, saving to GitHub) by owners only: signed-in users whose email is in `CMS_OWNER_EMAILS` and who are in the Authentik group `CMS_OWNER_GROUP` (read from the ID token kept on their account). Without both set, `/admin` and `/admin/auth` are 404. Code in [src/lib/cms/](src/lib/cms/) (config, pages, guard) and [src/lib/server/cms.ts](src/lib/server/cms.ts). The CMS's own interface is English only by design (an owner tool); the content it edits is translated. Hand edits to the files work too.
- **Loaders** in [src/lib/content/](src/lib/content/) (`studio.ts`, `projects.ts`, `about.ts`, through `entries.ts` and `localize.ts`) and [src/lib/posts.ts](src/lib/posts.ts) read the files at build time; a missing or empty translation shows the English. Text fields are getters, so they follow the current locale.
- **Bad content fails the build**: the prerendered [src/routes/content.json](src/routes/content.json/+server.ts) loads every file and throws on a missing required field, picture or placeholder, naming the file. The GitHub Action [.github/workflows/content.yml](.github/workflows/content.yml) runs the build on every content change, so a broken save shows a failed check. Tests check invariants of the content, never today's wording.
- MDsveX processes `.md`, `.mdx`, `.svx` files (an mdsvex Vite plugin in [vite.config.ts](vite.config.ts))
- Site config in [src/lib/config.ts](src/lib/config.ts) (name, title, nav, socials)
- Routes follow SvelteKit conventions in [src/routes/](src/routes/)

### Woodshed's MuseScore Scores
- Shelf songs' scores are downloaded from MuseScore, never committed or bundled (copyrighted): `<MUSIC_SCORES_DIR>/<path>/<song>.<mxl|musicxml|xml|mid>` plus `manifest.json`, served by `/api/music/scores` ([src/lib/server/scores.ts](src/lib/server/scores.ts)). Locally `MUSIC_SCORES_DIR` defaults to `.music-scores` (git ignored).
- [scripts/fetch-scores.mjs](scripts/fetch-scores.mjs) (one path, `--dry` lists what is left) and [scripts/fetch-daily.sh](scripts/fetch-daily.sh) (the nightly run, `MAX` a night) drive Orca's browser, signed in to MuseScore. Their headers list the settings (`ORCA_CLI`, `ORCA_PROFILE`). A song tries its links in order; one whose every link shows no Download button 2 nights sits out a week (`dead-links.json` beside `manifest.json`). Songs that failed on an earlier night are tried last (`failed.json`). The fix is a new community link in the path data: changing a song's links clears its record.
- The nightly run happens on the homelab, not a laptop: the flake ships the job in the site's package (`bin/woodshed-fetch-scores`), and a systemd user timer in `nixos-config`'s website module runs it in the desktop session where Orca runs. A headless browser on the server gets MuseScore's Cloudflare check; Orca's windowed one does not. Never add evasion for a bot check: the script stops and says so.

### Testing Strategy
- **Vitest** runs every `*.test.ts` / `*.spec.ts` under `src/` and `packages/` in headless Chromium (Playwright provider, see `test` in [vite.config.ts](vite.config.ts)), with the clock in America/New_York so day boundaries never fall on UTC midnight.
- **Playwright** E2E tests live in [e2e/](e2e/), against a production build (`vp build && vp preview` on port 4173) unless `PW_BASE_URL` points at a running server.
- **CI** ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs type checks, the Vitest suite, the build and the Nix build on every push and pull request.

## Key Patterns

### Git & Commit Workflow
- **Never commit directly to `main`/`master`**: a `PreToolUse` hook blocks it. Work on a feature branch, then merge to `main` locally (`git checkout main && git merge --ff-only <branch>`).
- A **pre-commit hook auto-formats staged files** (`vp fmt`); expect staged files to be reformatted on commit.
- **`origin/main` can move without you**: the CMS at `/admin` commits content (`src/content/**`) straight to GitHub `main`. Update before starting local work and again before merging into `main` (`git checkout main && git pull --ff-only`, then rebase the branch onto it if it moved). Never force-push `main`.
- **Pushing `main` is deploying**: the homelab's site-only updater (in `nixos-config`; see [handoff/homelab-cms.md](handoff/homelab-cms.md)) builds `origin/main` every 15 minutes and runs it, so anything pushed is live within about 15 minutes.
- **Either way, do not push unless the owner explicitly asks.** Feature branches pushed for work on another machine do not deploy.
- One logical commit per unit of work; stage only the relevant files (the working tree may contain unrelated local-only deletions/edits; do not sweep them in).
- Run the verification gates (`vp run -r check`, `vp test --run`, `vp run -r build`) before claiming work complete.

### Server-Only Code
- All code in `src/lib/server/` is **server-only** (never sent to client)
- Database operations, auth logic, and sensitive operations stay here
- Import from `#lib/server/*` in `+page.server.ts`, `+server.ts`, or `hooks.server.ts` only

### Type Safety
- Auth types: `Auth`, `SessionUser` and `Session` exported from [src/lib/server/auth.ts](src/lib/server/auth.ts), inferred from Better Auth
- SvelteKit types in [src/app.d.ts](src/app.d.ts) for `event.locals`

### Svelte 5 Runes
This project uses Svelte 5 with runes. When working with components:
- Use `$state()`, `$derived()`, `$effect()` instead of stores/reactive statements
- Prefer runes for reactivity in `.svelte` files
- Use `.svelte.ts` for shared reactive logic outside components
