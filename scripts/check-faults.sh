#!/bin/sh
# Do the page checks notice a wrong page? Plants every fault in tests/planted-faults.json, one at a time,
# in a copy of this repository, builds both example sites there and runs the page checks on them.
# A fault that no check notices is a check that passes on a wrong page: the run fails and names it.
#
#   BREAK_CHECK=/path/to/break-check.py [SEALED=/path/to/sealed] scripts/check-faults.sh [faults.json]
#
# break-check.py is the tool that makes the copy, plants one fault, runs a command and restores; it is not
# part of this repository. It takes [["path", "text that stands once in the file", "replacement"], ...].
# Exit code: 0 every fault was noticed, 1 one was missed (or the tool itself broke: read its last lines), 2 no result (the unbroken site is red, the tool is
# missing, a fault's text no longer stands once in its file: correct the file then).
# A run builds both sites for every fault, up to 40 seconds each on two cores: before a release, not in CI. A long list can
# be run in parts: every part starts and ends with the unbroken site.
# SEALED is a command that runs another one without a network. The sites are therefore built and checked once before
# it, with the network, so that Hugo has the Beacon answers saved. They are saved per hour, so Hugo's clock stands
# still for the whole run (CHECK_CLOCK): otherwise every build fails from the next full hour, and a build that fails
# looks like a fault that was noticed. For the same reason the answers are saved in a folder of the run's own, locked after
# the first build (only the answers: Hugo keeps its image tool in the shared cache):
# another build on the machine, or a planted fault that leaves an answer unused, makes "hugo --gc" delete it.
# When a check is added, add its fault here, in Swedish and in English where the page has both.
set -eu
cd "$(dirname "$0")/.."
: "${BREAK_CHECK:?set BREAK_CHECK to the path of break-check.py}"
[ -f "$BREAK_CHECK" ] || { echo "check-faults: no result, $BREAK_CHECK is not there"; exit 2; }
CHECK_CLOCK=$(date -u +%Y-%m-%dT%H:%M:%SZ)
ANSWERS=$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/hugo-faults-XXXXXX")
HUGO_CACHES_GETRESOURCE_DIR="$ANSWERS/:project"
export CHECK_CLOCK HUGO_CACHES_GETRESOURCE_DIR
trap 'chmod -R u+w "${ANSWERS:?}"; rm -rf "${ANSWERS:?}"' EXIT
trap 'exit 2' HUP INT TERM
checks='
  cd exampleSite && rm -rf public && hugo --gc --minify --panicOnWarning --clock "$CHECK_CLOCK" >/dev/null 2>&1 &&
  cd .. && scripts/check-regional.sh >/dev/null 2>&1 && scripts/check-national.sh >/dev/null 2>&1 &&
  node scripts/check-ts-tools.mjs . exampleNational/public >/dev/null 2>&1'
sh -c "$checks" || { echo "check-faults: no result, the page checks are red before any fault is planted"; exit 2; }
[ -n "$(find "$ANSWERS" -type f | head -1)" ] || { echo "check-faults: no result, no answers were saved in the run's own folder"; exit 2; }
chmod -R a-w "$ANSWERS"
rc=0
${SEALED:-} python3 "$BREAK_CHECK" --timeout 300 . "${1:-tests/planted-faults.json}" -- sh -c "$checks" || rc=$?
exit "$rc"
