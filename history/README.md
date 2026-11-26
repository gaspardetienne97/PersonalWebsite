# History

Background on how the site and its apps came to be. Nothing here is code, and
nothing here is current instructions: the live guidance is the root
`AGENTS.md` and the nested `AGENTS.md` files. Read these when you need the
intent behind a feature, a past decision, or evidence for one.

| Path | What it is |
|---|---|
| `BRIEF.md` | The brief for the clean-room rebuild of the music app (Woodshed), written 2026-09-25. The rebuild was finished and merged into `main` on 2026-11-04. |
| `TASKS.md` | The rebuild's running log: what was done and dropped, the decisions made (storage, rewards, architecture), and the hardware checks left for the owner. Code comments cite its decisions. |
| `context/` | Everything known about the previous music app and the rebuild: the feature catalog, research digest, hardware and device notes, verified music data (`context/data/`, the source of `packages/music-core/src/data`), scoring rules, lessons learned, the curriculum research behind the learning paths, design rounds, specs and plans, and reference screenshots. Its own `README.md` says what each file holds. |
| `handoff/` | One-off handoffs from the move to Better Auth: `homelab-auth.md` (deploying sign-in on the homelab: environment, Authentik, database tables, checks) and `music-auth.md` (moving Woodshed's login over). |
