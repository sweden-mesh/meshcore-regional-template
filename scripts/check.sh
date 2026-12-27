#!/bin/sh
# Build the example site with warnings as errors, then check its links and HTML.
# Used by CI and locally: needs hugo and htmltest on PATH.
set -eu
cd "$(dirname "$0")/.."
node --test tests/*.test.mjs
cd exampleSite
rm -rf public
hugo --gc --minify --panicOnWarning
pagefind --site public --quiet
cd ..
htmltest --conf .htmltest.yml
# The drawn way (UX-SV-37) on a regional site, which lacks Konfigkollen and the companion's quick setup:
# the step for the first is left out whole, and the second falls back to the guide.
R=exampleSite/public/kom-igang/index.html
if grep -q 'konfigkoll\|Kontrollera inställningarna' "$R"; then echo "FAIL path: a regional site shows the step for a tool it lacks"; exit 1; fi
grep -q '<p class=path-go><a href=/guider/companion/>' "$R" || { echo "FAIL path: no fallback to the companion guide on a regional site"; exit 1; }
[ "$(grep -o 'class=path-step' "$R" | wc -l)" = 15 ] || { echo "FAIL path: a regional site should show 15 stations"; exit 1; }
echo "ok   path: a regional site leaves out the tool it lacks and falls back to the guide"
node scripts/check-glossary.mjs
node scripts/translation-status.mjs .
scripts/check-overrides.sh
scripts/check-national.sh
node scripts/check-ts-tools.mjs . exampleNational/public
node scripts/check-breadcrumbs.mjs exampleSite/public exampleNational/public
scripts/guide-titles.sh
scripts/search-scopes.sh
