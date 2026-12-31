#!/bin/sh
# The daily shelf download: up to MAX scores (default 20, MuseScore's stated daily limit), taken
# path by path, lowest levels first within a path, songs that failed before last. Stops when MuseScore limits the account.
#
# The path that goes first rotates daily (by the date, so a rerun the same day starts at the same
# path). A fixed order starved the last path: a night that hit the account limit early never
# reached it, and reading, last, kept most of the shelf undownloaded. Rotating gives every path a
# night at the front in turn; paths with nothing left take seconds, so the rest of a night's budget
# still flows on to the next.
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
set -- guitar ukulele piano pads aerophone jazz ear-theory reading
turn=$(($(date +%s) / 86400 % $#))
while [ "$turn" -gt 0 ]; do
  first=$1
  shift
  set -- "$@" "$first"
  turn=$((turn - 1))
done
echo "Order tonight: $*"
for p in "$@"; do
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
