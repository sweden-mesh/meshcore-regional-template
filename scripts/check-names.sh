#!/bin/sh
# Does a script in assets/js use a name that doesn't exist where it is used? Hugo's build doesn't say so, and the fault
# shows only when that line runs: the map lost every live node update that way until 2026-12-28.
# TypeScript reads the plain JavaScript; only its messages about names count, not those about types.
# TSC is a tsc command; without it npx fetches the version below.
set -eu
cd "$(dirname "$0")/.."
TSC=${TSC:-npx -y -p typescript@5.9.3 tsc}
OUT=$(mktemp -d); trap 'rm -rf "${OUT:?}"' EXIT
names() { # files... → the lines about names, or that tsc itself broke. It ends 1 or 2 for types too, so those codes say nothing
  rc=0
  $TSC --noEmit --allowJs --checkJs --skipLibCheck --target es2022 --lib es2023,dom,dom.iterable,webworker \
    --module esnext --moduleResolution bundler --pretty false "$@" > "$OUT/all" 2>&1 || rc=$?
  if [ "$rc" -gt 2 ] || { [ "$rc" -ne 0 ] && ! grep -q "error TS" "$OUT/all"; }; then echo "tsc broke: exit code $rc"; fi
  grep -E 'Cannot find name|error TS(2304|2552|2305|2307|2448|2454|18004):' "$OUT/all" || true
}
printf 'export function a() { const inside = 1; return inside; }\nexport const b = () => inside;\n' > "$OUT/planted.js"
names "$OUT/planted.js" | grep -q "planted.js(2,.*'inside'" || { echo "FAIL names: the check doesn't see a planted fault"; head -5 "$OUT/all"; exit 1; }
n=$(find assets/js -name '*.js' | wc -l)
# shellcheck disable=SC2046 # our own file names, no spaces
found=$(names $(find assets/js -name '*.js' | sort))
[ -z "$found" ] || { echo "FAIL names that don't exist:"; echo "$found"; exit 1; }
[ "$n" -gt 50 ] || { echo "FAIL names: only $n scripts were read"; exit 1; }
echo "ok   names: every name used in $n scripts exists there"
