#!/bin/sh
# Checks of the regional example site's built pages (exampleSite/public), run from check.sh after the build.
# On its own: build exampleSite first.
# The drawn way (UX-SV-37) on a regional site, which lacks Konfigkollen and the companion's quick setup:
# the step for the first is left out whole, and the second falls back to the guide.
R=exampleSite/public/kom-igang/index.html
if grep -q 'konfigkoll\|Kontrollera inställningarna' "$R"; then echo "FAIL path: a regional site shows the step for a tool it lacks"; exit 1; fi
grep -q '<p class=path-go><a href=/guider/companion/>' "$R" || { echo "FAIL path: no fallback to the companion guide on a regional site"; exit 1; }
# The fallback is also the step's second way there: the guide is linked once, not twice (UX-SV-52).
grep -q '<p class=path-go><a href=/guider/companion/>[^<]*</a></p>' "$R" || { echo "FAIL path: the companion step on a regional site links its guide twice, or not alone"; exit 1; }
[ "$(grep -o 'class=path-step' "$R" | wc -l)" = 15 ] || { echo "FAIL path: a regional site should show 15 stations"; exit 1; }
echo "ok   path: a regional site leaves out the tool it lacks and falls back to the guide"
