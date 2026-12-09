# Deploying the CMS (Sveltia at /admin, and the site-only updater)

For the agent that runs the homelab, and for the owner. The site now has a
content editor at `/admin`. This file says what it needs in production, what has
to be done by hand, and how to check it.

Built on the `ge/git-cms` branch; none of it is live until that branch is merged
and pushed to GitHub `main` (`git branch -r --contains ge/git-cms` lists
`origin/main` once it is). Code: `src/routes/admin/`,
`src/lib/cms/`, `src/lib/server/cms.ts`, content in `src/content/`. The homelab
side is on the `website-cms-updater` branch of `nixos-config`
(`modules/system/personal-website.nix`).

## What the CMS does

`/admin` serves Sveltia CMS to the site's owners only: you must be signed in
through Authentik with an email listed in `CMS_OWNER_EMAILS` **and** be in the
Authentik group `CMS_OWNER_GROUP` (`homelab-admin`). The email alone isn't enough
because whoever enrolls through an invitation types their own; only an Authentik
admin can put someone in a group. The site reads the groups from the ID token
Authentik issued at sign-in, so a group change takes effect at the user's next
sign-in. Signed-out visitors are sent to sign in, and anyone else gets a 404. Its GitHub sign-in hands the
editor a token from the server's environment (`CMS_GITHUB_TOKEN`), and every save
is a commit straight to `main` on `github:gaspardetienne97/PersonalWebsite`. The
live site doesn't change on its own; what goes live, and when:

1. **Save** in the editor: a commit lands on GitHub `main` within seconds.
2. **Content check**: `.github/workflows/content.yml` runs the site's build on
   that commit. The build is the content check (the prerendered `/content.json`
   loads every content file and fails on a missing field, picture or
   placeholder), so a bad save shows a red check on its commit within minutes.
3. **Updater**: on the homelab, `personal-website-update.timer` runs every 15
   minutes (plus up to 2 minutes of random delay). It builds `main` with Nix into
   the profile `/nix/var/nix/profiles/personal-website` and, if the build changed,
   restarts `personal-website.service`. So a save is live within about 15
   minutes, plus however long the build takes.
4. **A failed build changes nothing.** The profile only moves when the build
   succeeds, so the old site keeps running; the unit fails and
   `journalctl -u personal-website-update` says why. The next run tries again,
   so fix the content on `main` (or revert the commit) and it catches up.

The updater builds against the site's own `flake.lock`, so it never bumps the
homelab's nixpkgs and needs no system rebuild. Old generations of the profile
are trimmed to the last 5 after each switch (each is a full build, about 1.5 GB);
nh's weekly clean prunes further.

**Rollback**, as root:

```sh
nix-env --profile /nix/var/nix/profiles/personal-website --rollback
systemctl restart personal-website
# The next run builds main again and moves forward, so if main itself is the
# problem, also pause the updater until it's fixed:
systemctl stop personal-website-update.timer
```

`systemctl start personal-website-update.timer` resumes it (a rebuild also
restarts it). `nix-env --profile /nix/var/nix/profiles/personal-website --list-generations`
shows what's there.

## 1. GitHub token

The editor commits with a fine-grained personal access token, scoped to this one
repository.

1. GitHub → **Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token**.
2. **Expiration**: pick one (90 days, or a custom date) and put a reminder in
   your calendar a few days before it: when it expires, saves fail until the
   token is replaced.
3. **Repository access**: **Only select repositories** → `PersonalWebsite`.
4. **Permissions → Repository permissions → Contents: Read and write.**
   Metadata: Read-only is added automatically. Nothing else.
5. Generate, and copy the token (`github_pat_…`); GitHub shows it once.
6. Add it to the homelab's sops file, from the `nixos-config` checkout:

   ```sh
   sops secrets/secrets.yaml
   ```

   and add, beside the existing `personal-website` keys:

   ```yaml
   personal-website:
       # (better_auth_secret and oidc_client_secret are already here)
       cms_github_token: github_pat_...
   ```

   The key must be exactly `personal-website/cms_github_token`: sops-nix checks
   it exists when the system builds, so add it **before** step 2 turns the CMS
   on.

To rotate: generate a new token, replace the value with `sops`, rebuild. The
rendered env file restarts the site on its own. Revoke the old token on GitHub.

## 2. Enable it in nixos-config

In `systems/homelab/configuration.nix`, inside `modules.website`:

```nix
website = {
  enable = true;
  auth.enable = true;
  autoUpdate.enable = true;   # already on
  cms = {
    enable = true;
    ownerEmails = [ "<your email, exactly as Authentik has it>" ];
    # ownerGroup = "homelab-admin";   # the default
  };
};
```

- `cms.enable` adds the token secret and puts `CMS_GITHUB_TOKEN` in the site's
  rendered env file (`/run/secrets/rendered/personal-website.env`, kept out of the
  Nix store). It requires `auth.enable` (an assertion says so).
- `cms.ownerEmails` becomes `CMS_OWNER_EMAILS` (comma-separated; matched
  case-insensitively). It's not a secret and is visible in the unit. Left empty,
  `/admin` stays off and the build warns.
- `cms.ownerGroup` becomes `CMS_OWNER_GROUP`: the Authentik group owners must also
  be in, compared exactly. The site asks Authentik for the `groups` scope, which
  every provider in `authentik-blueprints.nix` maps. Owners signed in before this
  change must sign out and in again, so their stored ID token carries the groups.

Then deploy the usual, deliberate way, once `ge/git-cms` is merged and pushed to
GitHub `main`:

```sh
cd ~/nixos-config
nix flake update personal-website    # the locked build is the first-boot fallback
nhs                                  # or: sudo nixos-rebuild switch --flake .#nixos
```

The first switch with `autoUpdate` seeds the profile from the locked build
(`personal-website-profile.service`), so the site starts even with no network.
After that the live site follows `main`; `nix flake update personal-website`
only refreshes that fallback. Turning `autoUpdate.enable` off goes back to running
the locked build straight from the store.

## 3. Authentik hardening (required before relying on /admin)

The owner gate checks the email Authentik reports and membership of the owner
group, so a user who makes Authentik report your email still needs to be in that
group. Keep both checks strong: anyone who passes them gets `/admin`, and with it
a token that can write to the repo.

The site also refuses to attach a second Authentik account to an existing site
user with the same email (Better Auth's implicit account linking is off), so
another account using your email can't sign in as you.

1. **Users must not change their own email.** Admin interface → **System →
   Settings** → turn off **Allow users to change email** (and, while there,
   **Allow users to change username**). Then sign in as a normal user and check
   the user settings page has no editable email field; if your user-settings
   flow has its own prompt stage with an email field, remove that field.
2. **No open enrollment.** The site's application is bound to the
   `homelab-admin` group (see `authentik-blueprints.nix`). Check that no
   enrollment flow is reachable (Flows → anything with designation *Enrollment*,
   and the *Enrollment flow* setting on your authentication flow's identification
   stage should be empty), and that nothing adds new users to `homelab-admin`
   automatically. Invitation flows are fine as long as none of them puts new
   users in the owner group.
3. Owners' Authentik accounts should have MFA.

## 4. Known limits and open security items

- **The token lives in the browser.** Sveltia keeps the GitHub token in
  `localStorage` on the site's origin. Any script running on the site could read
  it, and signing out of the site doesn't clear it. If in doubt (a shared or lost
  computer, a suspicious script), clear the site's data in the browser and revoke
  the token on GitHub. Possible future fixes: serve the CMS from its own
  subdomain, so the main site's scripts can't reach that storage, or a GitHub App
  with short-lived tokens instead of a PAT.
- **`/admin`'s CSP allows all of `https://unpkg.com/`.** Sveltia's main script is
  pinned by version and Subresource Integrity, but it loads more modules from
  unpkg, so the enforced policy allows the whole host. A report-only policy lists
  the exact paths (`src/lib/cms/guard.ts`). After a real editing session shows
  no violations in the browser console, narrow the enforced policy to those
  paths.
- **The CMS interface is English only.** It edits all four languages' content,
  but its own buttons and labels aren't translated.
- **Saves land on GitHub, not on your machine.** Before working locally,
  `git pull --ff-only` on `main`, or your next push will be rejected (or worse,
  merged over a save).
- **Drafts are unlisted, not private.** The repository is public and the site's
  JavaScript carries every entry's text, so a post or piece with **Published**
  off is hidden from the site's pages but anyone can still read it on GitHub.
  Don't save anything in the editor you wouldn't publish.
- **The token is code execution on the homelab.** It can change any file on
  `main`, not only `src/content/`, and the updater builds whatever is on `main`
  and runs it as the site's service. Whoever holds the token (including a script
  that reads it from the browser, above) can run code on the homelab. Keep it
  short-lived, revoke it at the first doubt, and keep untrusted scripts
  (third-party embeds, analytics, tag managers) off the site.
- **A rollback is temporary** while the updater runs: it builds `main` again on
  its next run. Stop the timer, or fix `main`.
- **A bad deploy that builds but crashes** isn't caught: the updater restarts the
  site and doesn't check it came back. `systemctl status personal-website` and a
  rollback are the remedy.

## 5. Check it works

1. Sign in on the site; `/private` shows **Edit site**.
2. Click it: `/admin` loads the editor. (Signed in but not an owner, or no
   owners set: 404.)
3. **Sign in with GitHub**: a popup opens and closes, and the editor shows the
   collections. (If it says "CMS_GITHUB_TOKEN is not set on the server.", the token
   isn't reaching the service.)
4. Open a drawing in the studio collection, change its French title, save.
5. On GitHub: a new commit on `main`, and the **Content** check on it goes green.
6. Within about 15 minutes, `journalctl -u personal-website-update` on the homelab
   shows `switching to <commit>` then `personal-website now runs <commit>`, and
   the drawing's French title is on the site (switch the language to Français).

Useful while checking: `systemctl list-timers personal-website-update` (next
run), and `sudo systemctl start personal-website-update` to run it now.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `/admin` is a 404 while signed in | Your Authentik email isn't in `cms.ownerEmails` exactly, you aren't in `cms.ownerGroup`, you signed in before the site asked for groups (sign out and in again), or `cms.enable` is off |
| "account not linked" when signing in | An Authentik account with a different identity gives the email of an existing site user. Expected for anyone using someone else's email; if it's really you (e.g. a recreated Authentik account), delete your old row in `auth_account`/`auth_user` |
| Editor says "CMS_GITHUB_TOKEN is not set on the server." | `cms.enable` off, or the sops key is missing or misnamed |
| Save fails with 401/403 from GitHub | Token expired, revoked, or lacks Contents: write on this repo |
| Commit on GitHub, check red | The content broke the build; the site keeps the old version. Fix or revert on `main` |
| Check green, site unchanged after 20 min | `journalctl -u personal-website-update`: network, a failed Nix build, or the timer stopped |
| Build fails with "attribute 'web' missing" or a hash mismatch | `flake.nix` changed on `main` (e.g. a stale `pnpmDeps` hash after a lockfile change) |
