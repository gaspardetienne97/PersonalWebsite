#!/bin/sh
# The daily shelf download: up to MAX scores (default 20, MuseScore's stated daily limit), taken
# from the paths in this order, lowest levels first. Stops when MuseScore limits the account.
# Needs Orca running and signed in to MuseScore (see scripts/fetch-scores.mjs for its settings).
#
# The home server runs it nightly: a systemd user timer in the NixOS config's website module runs
# the copy shipped in the site's package, logging to the journal
# (`journalctl --user -u woodshed-fetch-scores`). Lower MAX there if MuseScore locks the account.
# Exits non-zero when a run stopped on something a person must fix (signed out, bot check, Orca).
cd "$(dirname "$0")/.." || exit 1
left=${MAX:-20}
status=0
date
for p in guitar ukulele piano pads aerophone jazz ear-theory reading; do
  [ "$left" -gt 0 ] || break
  out=$(node scripts/fetch-scores.mjs --path "$p" --max "$left" 2>&1)
  rc=$?
  echo "$out"
  n=$(echo "$out" | sed -n 's/^Fetched \([0-9]*\);.*/\1/p')
  left=$((left - ${n:-0}))
  [ "$rc" -ne 0 ] && status=$rc
  echo "$out" | grep -q "Stopping" && break
done
exit "$status"
