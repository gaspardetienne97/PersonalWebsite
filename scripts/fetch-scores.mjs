#!/usr/bin/env node
// Download the path shelves' MusicXML from MuseScore through the Orca browser, signed in to your
// MuseScore account, into <MUSIC_SCORES_DIR>/<path>/<song>.<ext> (default .music-scores; git
// ignores it; the app serves it from /api/music/scores). One tab of its own, one score at a time,
// a pause between pages.
//
//   node scripts/fetch-scores.mjs --path guitar --levels 1,2 [--dry] [--downloads ~/Downloads]
//                                 [--profile <orca browser profile id>]
//
// Paths: guitar ukulele piano jazz aerophone pads ear-theory reading. Songs already downloaded
// are skipped; a song whose first MuseScore link fails tries its next one. Official scores are
// skipped: MuseScore lets them be viewed and played but never downloaded, on any plan.
// Runs are capped at 20 songs (--max), MuseScore's daily download limit per account. A song whose
// every link has shown no Download button 2 nights sits out a week (dead-links.json, beside
// manifest.json); give it a new link in the path data and it is tried again the next night.
// Songs that failed on an earlier night go after the ones not tried yet (failed.json).
//
// Where it runs: the home server, nightly, as the user whose desktop session runs Orca (a systemd
// user timer from the NixOS config's website module, running the copy shipped in the site's
// package). Orca's browser is a real windowed Chromium; a headless browser on the server gets
// Cloudflare's "Just a moment" check from MuseScore instead of the page. Settings, all optional:
//   ORCA_CLI          the Orca command (default `orca`; `orca-ide` where `orca` is GNOME's screen reader)
//   ORCA_PROFILE      Orca browser profile for the tab (--profile); keeps MuseScore's session apart
//   MUSIC_SCORES_DIR  where scores and manifest.json live
// Sign-in is a person's job, once: open an Orca browser tab on that profile, sign in to
// MuseScore. This script never signs in; when it finds the session signed out, or a bot check,
// it stops with a line saying so.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const file = arg("path");
if (!file)
  throw new Error(
    "Give --path (guitar, ukulele, piano, jazz, aerophone, pads, ear-theory, reading).",
  );
const levels = arg("levels")?.split(",");
const dry = process.argv.includes("--dry");
// MuseScore allows 20 downloads a day per account (PRO+ does not raise it), so one run fetches 20 at most.
const max = Number(arg("max", "20"));
const downloads = resolve(arg("downloads", join(homedir(), "Downloads")).replace(/^~/, homedir()));
const root = resolve(process.env.MUSIC_SCORES_DIR || ".music-scores");
const profile = arg("profile", process.env.ORCA_PROFILE);
const ORCA = process.env.ORCA_CLI || "orca";

// The path data sits beside the script in the repo and in the packaged copy alike.
const repo = fileURLToPath(new URL("..", import.meta.url));
const data = JSON.parse(
  readFileSync(join(repo, "packages/music-core/src/data/paths", `${file}.json`), "utf8"),
);
const dir = join(root, data.id);
const manifestFile = join(root, "manifest.json");
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : {};
// "Download and print options are not available due to established limitations" shows on a
// score whose download is off, and on every score once the account reaches its 20 a day, so
// several in a row stop the run rather than push on.
let blockedInARow = 0;
let unloadedInARow = 0;
let stop = false;
const EXT = /\.(mxl|musicxml|xml|mid)$/;
const have = (song) =>
  existsSync(dir) && readdirSync(dir).some((f) => f.startsWith(`${song}.`) && EXT.test(f));

// Songs whose every link showed no Download button at all (the uploader turned downloads off, for
// good as a rule). After DEAD_NIGHTS such nights a song sits out DEAD_REST_DAYS, so it stops
// taking one of the night's 20 tries; then it gets one more try. Changing the song's links in the
// path data (a new alternative) clears its record, so new links are tried the next night.
const DEAD_NIGHTS = 2;
const DEAD_REST_DAYS = 7;
const deadFile = join(root, "dead-links.json");
const dead = existsSync(deadFile) ? JSON.parse(readFileSync(deadFile, "utf8")) : {};
const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local
const linksOf = (s) => s.scores.map((sc) => sc.url).join(" ");
const addDays = (day, n) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
};
function restingUntil(s) {
  const r = dead[`${data.id}/${s.id}`];
  if (!r || r.links !== linksOf(s) || r.nights < DEAD_NIGHTS) return null;
  const until = addDays(r.last, DEAD_REST_DAYS);
  return today < until ? until : null;
}

// Songs that failed on an earlier run, by the day they last did. They go last, longest ago first:
// at the front they would use up each night's tries before the songs not tried yet. As above, new
// links in the path data clear a song's record.
const failedFile = join(root, "failed.json");
const failedBefore = existsSync(failedFile) ? JSON.parse(readFileSync(failedFile, "utf8")) : {};
function lastFailed(s) {
  const r = failedBefore[`${data.id}/${s.id}`];
  return r && r.links === linksOf(s) ? r.last : "";
}

const missing = data.levels
  .filter((l) => !levels || levels.includes(l.id))
  .flatMap((l) => l.shelf.map((s) => ({ level: l.id, ...s })))
  // Official scores need a purchase or PRO+ (not in plain Pro), so only community scores download.
  .map((s) => ({ ...s, scores: s.scores.filter((sc) => !sc.official) }))
  .filter((s) => s.scores.length && !have(s.id));
const resting = missing.filter(restingUntil);
// The sort is stable, so songs not tried yet keep the shelf's order, lowest levels first.
const wanted = missing
  .filter((s) => !restingUntil(s))
  .sort((a, b) => lastFailed(a).localeCompare(lastFailed(b)));
console.log(
  `${wanted.length} songs to fetch for ${data.id}${levels ? ` (levels ${levels})` : ""}.`,
);
if (resting.length)
  console.log(
    `  sitting out (no Download button ${DEAD_NIGHTS}+ nights): ${resting.map((s) => `${s.id} until ${restingUntil(s)}`).join(", ")}`,
  );
if (dry) {
  for (const s of wanted) console.log(`  ${s.level} ${s.id}: ${s.scores[0].url}`);
  process.exit(0);
}

const orca = (...args) => execFileSync(ORCA, args, { encoding: "utf8" }).trim();
const firstLine = (e) =>
  String(e.stderr || e.message)
    .trim()
    .split("\n")[0];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabList = () => JSON.parse(orca("tab", "list", "--json")).result.tabs;
let page;
// Tabs open before this run are someone's; only this run's tabs get closed at the end.
let before = new Set();
try {
  before = new Set(tabList().map((t) => t.browserPageId));
  page = JSON.parse(
    orca(
      "tab",
      "create",
      "--url",
      "about:blank",
      ...(profile ? ["--profile", profile] : []),
      "--json",
    ),
  ).result.browserPageId;
} catch (e) {
  console.log(
    `Stopping: cannot open an Orca browser tab with \`${ORCA}\` (${firstLine(e)}). Is Orca running?`,
  );
  process.exit(2);
}
const run = (js) => orca("eval", "--page", page, "--expression", `(() => { ${js} })()`);
const click = (label) =>
  run(
    `const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)}); b?.click(); return !!b;`,
  ) === "true";
// false when the page did not load (Orca's navigation timed out, the Mac asleep, the network down).
function goto(url) {
  try {
    orca("goto", "--page", page, "--url", url);
    return true;
  } catch (e) {
    console.log(`  page did not load ${url}: ${firstLine(e)}`);
    return false;
  }
}

const downloadOff = () =>
  run(
    `return /established limitations/.test(document.body.innerText) || !![...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Download" && b.disabled);`,
  ) === "true";
// Cloudflare's interstitial, which MuseScore shows a browser it takes for a bot.
const botCheck = () =>
  run(
    `return /^just a moment/i.test(document.title) || /checking your connection|verify you are human/i.test(document.body.innerText);`,
  ) === "true";
// Signed out, MuseScore's header shows a visible "Log in" button; signed in, it shows the account.
const signedOut = () =>
  run(
    `return [...document.querySelectorAll("button, a")].some((b) => b.textContent.trim() === "Log in" && b.offsetParent !== null);`,
  ) === "true";
// Three blocked in a row may be three scores with downloads off, so look at the last score that
// downloaded: blocked too means the account is limited. With nothing downloaded yet, assume it is.
function accountLimited() {
  const last = Object.values(manifest)
    .sort((a, b) => a.at.localeCompare(b.at))
    .at(-1);
  if (!last) return true;
  if (!goto(last.url)) return true;
  execFileSync("sleep", ["5"]);
  return downloadOff();
}

async function newDownload(since, ms = 30_000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(1000)) {
    const hit = readdirSync(downloads).find(
      (f) => EXT.test(f) && statSync(join(downloads, f)).mtimeMs >= since,
    );
    if (hit) return hit;
  }
  return null;
}

mkdirSync(dir, { recursive: true });
let ok = 0;
const failed = [];
let exitCode = 0;
try {
  for (const song of wanted.slice(0, max)) {
    let saved = false;
    // Stays true only while every link tried shows no Download button; any other failure (a page
    // that did not load, downloads off, which the account's daily limit also shows) may pass.
    let allDead = true;
    for (const score of song.scores) {
      if (!goto(score.url)) {
        allDead = false;
        if (++unloadedInARow >= 3) {
          console.log(
            "Three pages in a row did not load: Orca or the network is not working. Stopping; try again tomorrow.",
          );
          stop = true;
          break;
        }
        continue;
      }
      unloadedInARow = 0;
      await sleep(5000);
      if (botCheck()) {
        console.log(
          `Stopping: MuseScore showed a bot check ("Just a moment" / "Verify you are human") at ${score.url}. Not working around it.`,
        );
        stop = true;
        exitCode = 3;
        break;
      }
      if (signedOut()) {
        console.log(
          `Stopping: MuseScore is signed out in Orca${profile ? ` (browser profile ${profile})` : ""}. Sign in once in that profile; this job never signs in itself.`,
        );
        stop = true;
        exitCode = 2;
        break;
      }
      if (downloadOff()) {
        allDead = false;
        console.log(`  download off ${song.id} ${score.url}`);
        if (++blockedInARow >= 3 && !accountLimited()) {
          console.log(
            "  a score that downloaded before still can: these scores are off, going on.",
          );
          blockedInARow = 0;
        } else if (blockedInARow >= 3) {
          console.log(
            "Three scores in a row will not download: MuseScore is likely limiting the account. Stopping; try again tomorrow.",
          );
          stop = true;
          break;
        }
        continue;
      }
      blockedInARow = 0;
      if (!click("Download")) {
        console.log(`  no Download button ${song.id} ${score.url}`);
        continue;
      }
      allDead = false;
      await sleep(2500);
      const since = Date.now() - 1000;
      if (!click("MusicXML") && !click("MIDI")) {
        console.log(`  no MusicXML or MIDI option ${song.id} ${score.url}`);
        continue;
      }
      const got = await newDownload(since);
      if (!got) {
        console.log(
          `  download timed out (30 s, nothing new in ${downloads}) ${song.id} ${score.url}`,
        );
        continue;
      }
      const ext = got.match(EXT)[1];
      // Write a new file, then remove: it takes the scores folder's group (setgid on the server, so
      // the site can read it); a rename, or copyFileSync, keeps the download's group.
      writeFileSync(join(dir, `${song.id}.${ext}`), readFileSync(join(downloads, got)));
      unlinkSync(join(downloads, got));
      manifest[`${data.id}/${song.id}`] = {
        url: score.url,
        label: score.label,
        file: `${song.id}.${ext}`,
        at: new Date().toISOString(),
      };
      writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
      console.log(`  ok ${song.level} ${song.id} <- ${score.url}`);
      saved = true;
      ok++;
      break;
    }
    if (stop) break;
    const key = `${data.id}/${song.id}`;
    if (saved && dead[key]) {
      delete dead[key];
      writeFileSync(deadFile, JSON.stringify(dead, null, 2));
    }
    if (saved && failedBefore[key]) {
      delete failedBefore[key];
      writeFileSync(failedFile, JSON.stringify(failedBefore, null, 2));
    }
    if (!saved) {
      failedBefore[key] = { links: linksOf(song), last: today };
      writeFileSync(failedFile, JSON.stringify(failedBefore, null, 2));
      failed.push(song.id);
      console.log(`  failed ${song.level} ${song.id}`);
      // One count per day, so a rerun the same night does not add up.
      const r =
        dead[key]?.links === linksOf(song) ? dead[key] : { links: linksOf(song), nights: 0 };
      if (allDead && r.last !== today) {
        dead[key] = { ...r, nights: r.nights + 1, last: today };
        writeFileSync(deadFile, JSON.stringify(dead, null, 2));
        if (dead[key].nights >= DEAD_NIGHTS)
          console.log(
            `  ${song.id} had no Download button on any link ${dead[key].nights} nights: sitting out until ${addDays(today, DEAD_REST_DAYS)}`,
          );
      }
    }
    await sleep(4000);
  }
} finally {
  try {
    // This run's tab, and any blank tab that opened during the run (MuseScore's MusicXML
    // download can leave one behind). Highest index first, so the others' indexes hold.
    const ours = tabList()
      .filter(
        (t) =>
          !before.has(t.browserPageId) &&
          (t.browserPageId === page || ["", "about:blank", "data:text/html,"].includes(t.url)),
      )
      .sort((a, b) => b.index - a.index);
    for (const t of ours) orca("tab", "close", "--index", String(t.index));
  } catch (e) {
    console.log(`  could not close the Orca tab: ${firstLine(e)}`);
  }
}
console.log(
  `Fetched ${ok}; failed ${failed.length}${failed.length ? `: ${failed.join(", ")}` : ""}.`,
);
process.exit(exitCode);
