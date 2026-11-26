# PersonalWebsite

My personal site and the apps that live on it, as one SvelteKit deployment:

- `/`: the site itself (about, writing, studio, sign-in)
- `/music`: Woodshed, a music practice app for piano, guitar, ukulele, finger drums and the Roland Aerophone
- `/pdf`: Narrator, a PDF, EPUB and text reader that reads aloud

Built with SvelteKit 3, Svelte 5, Tailwind CSS 4 and Vite+, in English, Spanish, French and Haitian Creole.

## Getting started

You need Node 24 and pnpm 10, or Nix: `nix develop` (or direnv) provides both.

```bash
pnpm install
cp .env.example .env    # optional: without it the site runs signed out
vp dev                  # http://localhost:5173
```

For sign-in, start a local database with `pnpm db:start`, fill in `.env` and run `pnpm db:push`.

## Commands

```bash
vp run -r check         # type-check every package
vp test --run           # unit and component tests (Chromium)
pnpm test:e2e           # end-to-end tests (Playwright)
vp run -r build         # build everything
vp lint && vp fmt       # lint and format
pnpm storybook          # component stories
nix build               # the deployable server: result/bin/personal-website
```

## Layout

| Path | What it is |
|---|---|
| `src/routes/` | The site and the app routes |
| `packages/ui` | Shared UI components (bits-ui, shadcn-svelte style) |
| `packages/i18n` | Translations, compiled by Paraglide |
| `packages/music-core` | Woodshed's theory, audio analysis, scoring and content |
| `packages/pdf-core` | Narrator's reader, text extraction and speech |
| `messages/` | Translation source files |
| `e2e/` | Playwright tests |
| `scripts/` | Data and evaluation scripts, and the UI climb harness |
| `history/` | How the apps came to be: briefs, research, decisions, screenshots |

`AGENTS.md` is the full guide for working in the repo (Claude Code reads it through `CLAUDE.md`).
