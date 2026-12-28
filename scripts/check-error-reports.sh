#!/bin/sh
# Error reports to Sentry (params.errorReports): off means no trace of them on any page, on means the first module on
# every page, and never on a noindex build. Run after check.sh has built exampleSite and exampleNational.
set -eu
cd "$(dirname "$0")/.."
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
DSN="https://0123456789abcdef0123456789abcdef@o1.ingest.example.sentry.io/1"
build() { d=$1; shift; (cd exampleSite && env HUGO_PARAMS_ERRORREPORTS_ON=true HUGO_PARAMS_ERRORREPORTS_DSN="$DSN" "$@" hugo --minify --panicOnWarning --quiet -d "$OUT/$d"); }
build on & A=$!
build noindex HUGO_PARAMS_NOINDEX=true & B=$!
wait "$A"; wait "$B"
build off HUGO_PARAMS_ERRORREPORTS_ON=false & A=$! # a DSN alone switches nothing on
build nodsn HUGO_PARAMS_ERRORREPORTS_DSN= & B=$!
wait "$A"; wait "$B"
if build baddsn HUGO_PARAMS_ERRORREPORTS_DSN=https://abc@example.org/1 >/dev/null 2>&1; then echo "FAIL a DSN that can't be used is built without a word"; exit 1; fi
(cd exampleNational && env HUGO_PARAMS_ERRORREPORTS_ON=true HUGO_PARAMS_ERRORREPORTS_DSN="$DSN" hugo --minify --panicOnWarning --quiet -d "$OUT/national")
bad=0
for d in exampleSite/public exampleNational/public "$OUT/noindex" "$OUT/off" "$OUT/nodsn"; do
  m=$(grep -rl "<main" "$d" --include=*.html | wc -l)
  [ "$m" -gt 50 ] || { echo "FAIL $d has only $m pages"; bad=1; continue; }
  if grep -rlE 'data-error-reports|/js/errors/' "$d" --include=*.html | head -3 | grep .; then echo "FAIL error reports on a page in $d, and they are off there"; bad=1; fi
done
n=0
for f in $(find "$OUT/on" -name '*.html'); do
  grep -q '<main' "$f" || continue   # a redirect has no page
  n=$((n + 1))
  first=$(grep -oE '<script[^>]*type="?module[^>]*>' "$f" | head -1)
  page=$(grep -oE '<link rel="?canonical"? href="?[^"> ]+' "$f" | sed -E 's/.*href="?//')
  case "$f" in */404.html) page=$(printf '%s' "$first" | grep -oE 'https?://[^/]*/404\.html');; esac   # it has no canonical
  if [ -z "$page" ] || ! printf '%s' "$first" | tr -d '"' | grep -qF "data-error-reports=$DSN data-page=$page data-lang="; then
    echo "FAIL $f: error reports with its own address are not its first module"; bad=1
  fi
done
# the privacy page says it exactly when it is so, in the site's own language
if ! grep -q 'id="\{0,1\}felrapporter' "$OUT/on/integritet/index.html"; then echo "FAIL reports are on and the privacy page doesn't say so"; bad=1; fi
for p in integritet:felrapporter en/privacy:error-reports; do
  if ! grep -q "id=\"\{0,1\}${p#*:}" "$OUT/national/${p%:*}/index.html"; then echo "FAIL reports are on and /${p%:*}/ on the national site doesn't say so"; bad=1; fi
done
for d in exampleSite/public "$OUT/noindex" "$OUT/off" "$OUT/nodsn"; do
  if grep -q 'sentry.io' "$d/integritet/index.html"; then echo "FAIL $d: the privacy page speaks of error reports, and they are off"; bad=1; fi
done
[ "$n" -gt 50 ] || { echo "FAIL only $n pages looked at"; bad=1; }
[ "$bad" = 0 ] && echo "ok   error reports: off by default, without on = true and on noindex, first module, with the page's own address, on $n pages when on"
exit "$bad"
