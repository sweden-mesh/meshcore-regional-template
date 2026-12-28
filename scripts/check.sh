#!/bin/sh
# Build the example site with warnings as errors, then check its links and HTML.
# Used by CI and locally: needs hugo and htmltest on PATH.
set -eu
cd "$(dirname "$0")/.."
node --test tests/*.test.mjs
scripts/check-names.sh
cd exampleSite
rm -rf public
hugo --gc --minify --panicOnWarning
pagefind --site public --quiet
cd ..
htmltest --conf .htmltest.yml
scripts/check-regional.sh
node scripts/check-glossary.mjs
node scripts/translation-status.mjs .
scripts/check-overrides.sh
scripts/check-national.sh
scripts/check-error-reports.sh
node scripts/check-ts-tools.mjs . exampleNational/public
node scripts/check-breadcrumbs.mjs exampleSite/public exampleNational/public
scripts/guide-titles.sh
scripts/search-scopes.sh
