#!/bin/sh
# National mode (params.national), checked on the built exampleNational site: three counties, one
# with its own site. Run by scripts/check.sh after the regional checks.
#
# Writing a check here (learned 2026-12-27, when six checks passed on a wrong page):
# - Start the pattern at the element it is about (its heading id, its class), not at a word that
#   also stands in the menu, the footer or the description.
# - Check the Swedish and the English page; their ids and link forms differ.
# - Inside $(...), end a grep that may find nothing with `|| true`, so the test after it prints FAIL
#   instead of the script ending without a word.
# - Never `|| true` after a tool that does the checking (tsc, hugo, node): a crash then looks like "nothing found".
#   Keep its exit code and say which ones are fine (check-names.sh, 2026-12-28).
# - Plant a fault in the text itself, in each language, and see the check fail before trusting it.
set -eu
cd "$(dirname "$0")/../exampleNational"
rm -rf public
# CHECK_CLOCK (RFC 3339) holds Hugo's clock still: the saved Beacon answers are keyed by the hour (check-faults.sh).
hugo --gc --minify --panicOnWarning ${CHECK_CLOCK:+--clock "$CHECK_CLOCK"} >/dev/null
P=public
fail=0
check() { if grep -q "$2" "$P/$1"; then echo "ok   $3"; else echo "FAIL $3"; fail=1; fi; }
# named PAGE-AS-ONE-LINE NAME TITLE: the drawing NAME is there with TITLE as its name for a screen reader and a description.
named() { echo "$1" | grep -q "<figure class=\"diagram diagram-$2\"><svg role=\"img\" viewBox=\"[^\"]*\" aria-labelledby=\"dg-$2-[0-9]*-t dg-$2-[0-9]*-d\"><title id=\"dg-$2-[0-9]*-t\">$3</title><desc id=\"dg-$2-[0-9]*-d\">[^<]"; }
check index.html "<title>MeshCore i Sverige – karta" "strings: the front page's title names Sverige"
check index.html "<h1>MeshCore i Sverige</h1>" "strings: the hero names Sverige"
check guider/etikett/index.html "<title>Sändningstid är gemensam – MeshCore Sverige</title>" "strings: a guide's title ends in MeshCore Sverige"
check guider/regioner/index.html "<title>MeshCore-regioner: så ställer du in region (scope)</title>" "strings: a seoTitle that names MeshCore keeps it (SEO-SV-40)"
check lan/index.html ">MeshCore-regioner</a>" "/lan/ links the region guide by its search name (SEO-SV-40)"
check guider/regioner/index.html "<span data-r=name>Sverige</span><br>Regionens scope: <code class=scope data-r=scope>se</code>" "strings: the footer holds the county spans, Sverige and se"
check index.html '<li>Riksexemplet</li><li><a href=https://example.org/county-data class="ext footer-help" target=_blank rel=noopener>Vill du hjälpa?</a></li>' "footer: Vill du hjälpa? last under Med bidrag från (UX-SV-17)"
# The drawn way on "Kom igång" (UX-SV-37): {{< path >}} and {{< step >}}.
check kom-igang/index.html '<ol class="path path-overview" aria-label="Vägen från nybörjare till expert"><li class=path-step>' "path: the overview is an ordered list with its label"
check kom-igang/index.html '<p class=path-title><a href=#bygg-natet>Bygg nätet</a></p>' "path: an overview station's title links its part of the page"
check kom-igang/index.html '<h3 class=path-title id=skaffa-en-radio>Skaffa en radio</h3><p class=path-meta>Från några hundra kronor</p>' "path: a step has its heading, its id and its fact"
check kom-igang/index.html '<ul class="path path-choices" aria-label="Sätt att bygga nätet">' "path: choices are an unordered list"
check kom-igang/index.html '<p class=path-go><a href=/wizard/companion-snabb/>[^<]*</a> <a href=/guider/companion/>Sätt upp en MeshCore companion</a></p>' "path: a step links its tool first and a second way, each by the page's own title"
check kom-igang/index.html '<p class=path-go><a href=/wizard/konfigkoll/>Konfigkoll</a></p>' "path: the step for Konfigkollen, which a national site has"
check kom-igang/index.html '<a href=https://flasher.meshcore.io class=ext target=_blank rel=noopener>Öppna webbflashern</a>' "path: an outside address taken from the site's params"
check kom-igang/index.html '<a href=/guider/firmware-lou/>Firmware lou med fjärrstyrning</a>' "path: a link with its own words"
check en/get-started/index.html '<p class=path-go><a href=/en/wizard/config-check/>Config check</a></p>' "path: English steps link the English pages"
n=$(grep -o 'class=path-step' "$P/kom-igang/index.html" | wc -l); if [ "$n" = 16 ]; then echo "ok   path: 16 stations"; else echo "FAIL path: $n stations, expected 16"; fail=1; fi
# Each station has the drawing its step names: 11 different drawings on the page (the message, the pin,
# the sliders, the mast and the house are used twice), and the radio's on the step that gets one.
n=$(grep -o '<span class=path-icon><svg[^>]*><path d="[^"]*"' "$P/kom-igang/index.html" | sort -u | wc -l); if [ "$n" = 11 ]; then echo "ok   path: 11 different drawings"; else echo "FAIL path: $n different drawings, expected 11"; fail=1; fi
check kom-igang/index.html '<path d="M7 9h10a1 1 0 011 1v10a1 1 0 01-1 1H7a1 1 0 01-1-1V10a1 1 0 011-1zM9 9V3m.5 9.5h5v3h-5z"/></svg></span><div class=path-body><h3 class=path-title id=skaffa-en-radio>' "path: the radio's drawing is on the step that gets a radio"
n=$(grep -o 'class=path-step' "$P/en/get-started/index.html" | wc -l); if [ "$n" = 16 ]; then echo "ok   path: 16 stations in English"; else echo "FAIL path: $n stations in English, expected 16"; fail=1; fi
if grep -q '&lt;ol\|&lt;ul\|&lt;li' "$P/kom-igang/index.html"; then echo "FAIL path: a list tag came out as text"; fail=1; else echo "ok   path: no list tag as text"; fi
# The quick starts as drawn steps (UX-SV-40): path-open, step-open, step-close, path-close.
for q in "guider/snabbstart-companion 4" "guider/snabbstart-forsta-meddelandet 4" "guider/snabbstart-repeater 5" "en/guides/quickstart-companion 4" "en/guides/quickstart-first-message 4" "en/guides/quickstart-repeater 5" "guider/forsta-meddelandet 5" "en/guides/first-message 5" "guider/repeater 7" "en/guides/repeater 7" "guider/companion 7" "en/guides/companion 7"; do
  set -- $q
  n=$(grep -o '<li class=path-step><span class=path-icon><svg[^>]*><path d="[^"]*"/></svg></span><div class=path-body><h2 id=[^ >]* class=path-title>' "$P/$1/index.html" | wc -l)
  if [ "$n" = "$2" ]; then echo "ok   quick start $1: $2 stations, each with a drawing and a main heading"; else echo "FAIL quick start $1: $n stations, expected $2"; fail=1; fi
  n=$(grep -o '<span class=path-icon><svg[^>]*><path d="[^"]*"' "$P/$1/index.html" | sort -u | wc -l)
  if [ "$n" = "$2" ]; then echo "ok   quick start $1: no drawing is used twice"; else echo "FAIL quick start $1: $n different drawings, expected $2"; fail=1; fi
  # A station ends right where the next begins. (A bare count of "</div></li>" also counts a command block
  # that ends a list item inside a station; the last station's end is held by the open/close count below.)
  n=$(grep -o '</div></li><li class=path-step>' "$P/$1/index.html" | wc -l)
  if [ "$n" = "$(($2 - 1))" ]; then echo "ok   quick start $1: every station is closed before the next opens"; else echo "FAIL quick start $1: $n stations closed before the next, expected $(($2 - 1))"; fail=1; fi
  # The last station and the list end together, right before what follows the list (a heading, or the tip on "First message").
  n=$(tr '\n' ' ' < "$P/$1/index.html" | grep -o '</div></li></ol><\(h2 id=\|div class="alert alert-tip"\)' | wc -l)
  if [ "$n" = 1 ]; then echo "ok   quick start $1: the last station closes with the list"; else echo "FAIL quick start $1: the last station and the list do not close together ($n places)"; fail=1; fi
done
check guider/snabbstart-companion/index.html '<ol class="path path-steps path-guide" aria-label="Fyra steg till en companion"><li class=path-step>' "quick start: the list opens with its label"
check guider/snabbstart-companion/index.html '<h2 id=2-flasha-companion-firmware class=path-title>Flasha companion-firmware</h2>' "quick start: a station keeps the heading's old id"
check guider/snabbstart-companion/index.html '<li><a href=#2-flasha-companion-firmware>Flasha companion-firmware</a></li>' "quick start: the stations stand in the page's contents list"
# The page has line breaks inside it, so this one is read as one line.
if tr '\n' ' ' < "$P/guider/snabbstart-companion/index.html" | grep -q '<h2 id=4-ställ-in-radion class=path-title>Ställ in radion</h2>.*<dl class=settings>.*</div></li></ol><h2 id=klart>'; then echo "ok   quick start: the settings table stands inside its station"; else echo "FAIL quick start: the settings table stands inside its station"; fail=1; fi
check guider/snabbstart-repeater/index.html '</div></li></ol><h2 id=nästa-steg>' "quick start: the list is closed before the next heading"
check guider/snabbstart-repeater/index.html '<path d="M4 7h9m4 0h3M4 17h3m4 0h9M15 5v4M9 15v4"/></svg></span><div class=path-body><h2 id=3-ställ-in-den-med-guiden' "quick start: the sliders are on the step that sets the repeater up"
# "First message" (UX-SV-41): the drawing of a test and its replies, inside the third station.
check guider/forsta-meddelandet/index.html '<figure class="diagram diagram-test"><svg role="img" viewBox="0 0 360 214" aria-labelledby="dg-test-[0-9]*-t dg-test-[0-9]*-d"><title id="dg-test-[0-9]*-t">Ett test och svaren på det</title>' "first message: the drawing has its title for a screen reader"
check guider/forsta-meddelandet/index.html '<figcaption>Du skriver test. Repeater A hör dig' "first message: the drawing has its caption"
check en/guides/first-message/index.html '<figcaption>You type test. Repeater A hears you' "first message: the drawing's caption in English"
if tr '\n' ' ' < "$P/guider/forsta-meddelandet/index.html" | grep -q '<h2 id=3-testa-i-testkanalen class=path-title>.*diagram-test.*<h2 id=4-direktmeddelande-eller-kanal'; then echo "ok   first message: the drawing stands in the station that tests"; else echo "FAIL first message: the drawing is not in the station that tests"; fail=1; fi
check en/guides/first-message/index.html '<title id="dg-test-[0-9]*-t">A test and the replies to it</title>' "first message: the drawing's title in English"
check en/guides/first-message/index.html '<h2 id=3-testa-i-testkanalen class=path-title>Test in the test channel</h2>' "first message: the English station keeps the shared id"
n=$(grep -o '<circle class="dg-box dg-ok" cx="[0-9]*" cy="58"' "$P/guider/forsta-meddelandet/index.html" | wc -l); if [ "$n" = 3 ]; then echo "ok   first message: three repeaters in the drawing"; else echo "FAIL first message: $n repeaters in the drawing, expected 3"; fail=1; fi
if tr '\n' ' ' < "$P/guider/forsta-meddelandet/index.html" | grep -q '<h2 id=3-testa-i-testkanalen class=path-title>.*<table class=channels-table>.*<h2 id=4-direktmeddelande-eller-kanal'; then echo "ok   first message: the channel table stands in the station that tests"; else echo "FAIL first message: no channel table in the station that tests"; fail=1; fi
n=$(grep -o '<circle class="dg-dot" cx="[0-9]*" cy="164"' "$P/guider/forsta-meddelandet/index.html" | wc -l); if [ "$n" = 3 ]; then echo "ok   first message: three replies on the time line"; else echo "FAIL first message: $n replies on the time line, expected 3"; fail=1; fi
check guider/forsta-meddelandet/index.html 'Inget av det: <a href=../../felsokning/>felsökningen</a>' "first message: no answer leads to troubleshooting"
# "Flash firmware" (UX-SV-43): four choices of firmware, then three stations.
for q in guider/flasha-firmware en/guides/flash-firmware; do
  n=$(grep -o '<h3 class=path-title id=[^>]*>' "$P/$q/index.html" | wc -l); if [ "$n" = 4 ]; then echo "ok   flash $q: four choices of firmware"; else echo "FAIL flash $q: $n choices of firmware, expected 4"; fail=1; fi
  n=$(grep -o '<h2 id=[^ >]* class=path-title>' "$P/$q/index.html" | wc -l); if [ "$n" = 3 ]; then echo "ok   flash $q: three stations"; else echo "FAIL flash $q: $n stations, expected 3"; fail=1; fi
  n=$(grep -o '</div></li>' "$P/$q/index.html" | wc -l); if [ "$n" = 7 ]; then echo "ok   flash $q: every choice and station is closed"; else echo "FAIL flash $q: $n closed, expected 7"; fail=1; fi
  n=$(grep -o '<span class=path-icon><svg[^>]*><path d="[^"]*"' "$P/$q/index.html" | sort -u | wc -l); if [ "$n" = 7 ]; then echo "ok   flash $q: no drawing is used twice"; else echo "FAIL flash $q: $n different drawings, expected 7"; fail=1; fi
  check $q/index.html '<h3 class=path-title id=companion>Companion</h3>' "flash $q: the anchor #companion, which 8 links use"
  check $q/index.html '<h3 class=path-title id=repeater>Repeater</h3>' "flash $q: the anchor #repeater, which 4 links use"
  check $q/index.html '<h2 id=2-anslut-radion class=path-title>' "flash $q: the station to connect keeps its id"
done
check guider/flasha-firmware/index.html '<p class=path-go><a href=/guider/companion/>Sätt upp en companion</a> <a href=https://flasher.meshcore.io class=ext target=_blank rel=noopener>Öppna webbflashern</a></p>' "flash: the companion choice links its guide and the web flasher"
check guider/flasha-firmware/index.html '<a href=https://observer.gessaman.com/ class=ext target=_blank rel=noopener>Öppna Observer-flashern</a>' "flash: the map choice links the Observer flasher"
check guider/flasha-firmware/index.html '<a href="https://sweden-mesh.github.io/firmware/?lang=sv" class=ext target=_blank rel=noopener>Öppna lou-väljaren</a>' "flash: the lou choice links the lou picker from the site's params"
for q in guider/flasha-firmware en/guides/flash-firmware; do
  n=$(grep -o '<p class=path-go><a href=[^>]*>[^<]*</a> <a href=[^>]* class=ext target=_blank rel=noopener>' "$P/$q/index.html" | wc -l); if [ "$n" = 4 ]; then echo "ok   flash $q: every choice links a guide and a flasher"; else echo "FAIL flash $q: $n choices link a guide and a flasher, expected 4"; fail=1; fi
done
check en/guides/flash-firmware/index.html '<p class=path-go><a href=/en/guides/companion/>Set up a companion</a>' "flash: English choices link English guides"
if tr '\n' ' ' < "$P/guider/flasha-firmware/index.html" | grep -o '<h2 id=3-flasha class=path-title>.*<h2 id=4-efter-flashningen' | sed 's#</details>#\n#g' | grep -q '<details.*<table>'; then echo "ok   flash: the two-file table is folded away inside the flashing station"; else echo "FAIL flash: no folded two-file table in the flashing station"; fail=1; fi
if tr '\n' ' ' < "$P/guider/flasha-firmware/index.html" | grep -q '<h2 id=4-efter-flashningen class=path-title>.*<dl class=settings>.*</div></li></ol><h2 id=om-något-krånglar>'; then echo "ok   flash: the settings stand in the last station"; else echo "FAIL flash: the settings are not in the last station"; fail=1; fi
# "Set up a companion" (UX-SV-42): seven stations; the anchors other pages link stay.
for q in guider/companion en/guides/companion; do
  check $q/index.html '<h2 id=2-anslut-appen class=path-title>' "companion $q: the anchor #2-anslut-appen, which 4 links use"
  check $q/index.html '<h3 id=väg-id-3-byte>' "companion $q: the anchor #väg-id-3-byte, which 4 links use"
  if tr '\n' ' ' < "$P/$q/index.html" | grep -q '<h2 id=6-skicka-en-advert-och-testa class=path-title>.*<table class=channels-table>.*<h2 id=7-testa-med-två-radior'; then echo "ok   companion $q: the channel table stands in the station that tests"; else echo "FAIL companion $q: no channel table in the station that tests"; fail=1; fi
  if tr '\n' ' ' < "$P/$q/index.html" | grep -q '<h2 id=3-ställ-in-radion class=path-title>.*<dl class=settings>.*href=/[a-z/]*wizard/[a-z-]*/.*<h3 id=väg-id-3-byte>'; then echo "ok   companion $q: the settings and the wizard link stand in the station that sets the radio up"; else echo "FAIL companion $q: settings or wizard link missing in the station that sets the radio up"; fail=1; fi
  if tr '\n' ' ' < "$P/$q/index.html" | grep -q '<h2 id=4-ge-radion-ett-namn class=path-title>.*<div class=namecheck .*<h2 id=5-position-eller-inte'; then echo "ok   companion $q: the name checker stands in the station that names the radio"; else echo "FAIL companion $q: no name checker in the station that names the radio"; fail=1; fi
  if tr '\n' ' ' < "$P/$q/index.html" | grep -o '<h2 id=1-flasha-companion-firmware class=path-title>.*<h2 id=2-anslut-appen' | sed 's#</details>#\n#g' | grep -q '<details.*nytt-i-lou-22'; then echo "ok   companion $q: the lou companion is folded away in the first station"; else echo "FAIL companion $q: no folded lou note in the first station"; fail=1; fi
done
# "What is MeshCore" (UX-SV-44): a drawing of the roles, and what you need as drawn choices.
for q in guider/vad-ar-meshcore en/guides/what-is-meshcore; do
  check $q/index.html '<h2 id=fungerar-utan-internet-och-mobilnät>' "what-is $q: the anchor other pages link (no internet)"
  check $q/index.html '<h2 id=så-tar-sig-ett-meddelande-fram>' "what-is $q: the anchor other pages link (how a message travels)"
  if tr '\n' ' ' < "$P/$q/index.html" | grep -q '<h2 id=nodernas-roller>.*<figure class="diagram diagram-roles">.*<h2 id=så-tar-sig-ett-meddelande-fram>'; then echo "ok   what-is $q: the drawing of the roles stands under the roles"; else echo "FAIL what-is $q: no drawing of the roles under the roles"; fail=1; fi
  n=$(tr '\n' ' ' < "$P/$q/index.html" | grep -o '<figure class="diagram diagram-roles">.*</figure>' | grep -o '<text class="dg-strong"[^>]*>[^<]*' | sed 's/.*>//' | sort -u | wc -l); if [ "$n" = 5 ]; then echo "ok   what-is $q: the drawing names companion, repeater, observer, room server and the map"; else echo "FAIL what-is $q: the drawing names $n things, expected 5"; fail=1; fi
  t=$(tr '\n' ' ' < "$P/$q/index.html" | grep -o '<h2 id=det-här-behöver-du>.*<h2 id=källor>' | grep -o '<p class=path-go><a href=/[^>]*>' | wc -l); if [ "$t" = 5 ]; then echo "ok   what-is $q: five linked choices in all"; else echo "FAIL what-is $q: $t linked choices in all, expected 5"; fail=1; fi
  n=$(tr '\n' ' ' < "$P/$q/index.html" | grep -o '<h2 id=det-här-behöver-du>.*<h2 id=källor>' | grep -o '<p class=path-go><a href=/[^>]*>' | sort -u | wc -l); if [ "$n" = 5 ]; then echo "ok   what-is $q: five choices under what you need, each to its own guide"; else echo "FAIL what-is $q: $n linked choices under what you need, expected 5"; fail=1; fi
  d=$(tr '\n' ' ' < "$P/$q/index.html" | grep -o '<figure class="diagram diagram-roles">.*</figure>' || true)
  case $q in en/*) names='>Companion<|>Repeater<|>Observer<|>Room server<|>The map<';; *) names='>Companion<|>Repeater<|>Observatör<|>Room server<|>Kartan<';; esac
  miss=""; old=$IFS; IFS='|'; for c in $names; do echo "$d" | grep -o '<text class="dg-strong"[^>]*>[^<]*<' | grep -qF "$c" || miss="$miss [$c]"; done; IFS=$old
  if [ -z "$miss" ]; then echo "ok   what-is $q: the drawing's five names are the right ones"; else echo "FAIL what-is $q: names missing in the drawing:$miss"; fail=1; fi
  n=$(echo "$d" | grep -o '<text class="dg-note"[^>]*>Bluetooth<' | wc -l); m=$(echo "$d" | grep -o '<text class="dg-note"[^>]*>LoRa<' | wc -l)
  if [ "$n" = 1 ] && [ "$m" = 2 ]; then echo "ok   what-is $q: one Bluetooth link and two LoRa links in the drawing"; else echo "FAIL what-is $q: $n Bluetooth and $m LoRa links in the drawing, expected 1 and 2"; fail=1; fi
  if tr '\n' ' ' < "$P/$q/index.html" | grep -q '<h2 id=nodernas-roller>.*href=[^ >#]*room-server/[ >].*href=[^ >#]*\(namnge-noden\|name-your-node\)/[ >].*href=[^ >#]*\(ordlista\|glossary\)/[ >].*<h2 id=så-tar-sig-ett-meddelande-fram>'; then echo "ok   what-is $q: the roles link the room server guide, naming and the glossary"; else echo "FAIL what-is $q: a link is missing under the roles"; fail=1; fi
  n=$(grep -o '<h2 id=[^>]*>' "$P/$q/index.html" | wc -l); if [ "$n" = 10 ]; then echo "ok   what-is $q: ten main headings"; else echo "FAIL what-is $q: $n main headings, expected 10"; fail=1; fi
done
check guider/vad-ar-meshcore/index.html '<title id="dg-roles-[0-9]*-t">Rollerna i ett MeshCore-nät</title>' "what-is: the drawing has its Swedish title"
check en/guides/what-is-meshcore/index.html '<title id="dg-roles-[0-9]*-t">The roles in a MeshCore mesh</title>' "what-is: the drawing has its English title"
check guider/vad-ar-meshcore/index.html '<figcaption>Appen pratar med din companion över Bluetooth\. Companion och repeatrar pratar LoRa' "what-is: the drawing's caption says who talks to whom"
check en/guides/what-is-meshcore/index.html '<figcaption>The app talks to your companion over Bluetooth\. Companions and repeaters talk LoRa' "what-is: the English caption says who talks to whom"
check guider/vad-ar-meshcore/index.html '<a href=/guider/skaffa-hardvara/>Skaffa hårdvara</a>' "what-is: the radio choice links the hardware guide"
check en/guides/what-is-meshcore/index.html '<p class=path-go><a href=/en/guides/regions/>' "what-is: English choices link English guides"
# "Get hardware" (UX-SV-45): four drawn choices by where the radio will be; the tables stay.
for q in guider/skaffa-hardvara en/guides/get-hardware; do
  n=$(grep -o '<h3 class=path-title id=[^>]*>' "$P/$q/index.html" | wc -l); if [ "$n" = 4 ]; then echo "ok   hardware $q: four choices"; else echo "FAIL hardware $q: $n choices, expected 4"; fail=1; fi
  n=$(grep -o '<span class=path-icon><svg[^>]*><path d="[^"]*"' "$P/$q/index.html" | sort -u | wc -l); if [ "$n" = 4 ]; then echo "ok   hardware $q: no drawing is used twice"; else echo "FAIL hardware $q: $n different drawings, expected 4"; fail=1; fi
  t=$(grep -o '<p class=path-go><a href=/[^ >]*' "$P/$q/index.html" | wc -l); if [ "$t" = 4 ]; then echo "ok   hardware $q: four first links in all"; else echo "FAIL hardware $q: $t first links in all, expected 4"; fail=1; fi
  n=$(grep -o '<p class=path-go><a href=/[^ >]*' "$P/$q/index.html" | sort -u | wc -l); if [ "$n" = 4 ]; then echo "ok   hardware $q: each choice leads to its own page"; else echo "FAIL hardware $q: $n different first links, expected 4"; fail=1; fi
  if tr '\n' ' ' < "$P/$q/index.html" | grep -q '<h2 id=var-ska-radion-vara>[^<]*</h2><ul class="path path-choices"'; then echo "ok   hardware $q: the choices stand under a main heading"; else echo "FAIL hardware $q: no main heading right above the choices"; fail=1; fi
  n=$(grep -o '<table>' "$P/$q/index.html" | wc -l); if [ "$n" = 2 ]; then echo "ok   hardware $q: both comparison tables stay"; else echo "FAIL hardware $q: $n tables, expected 2"; fail=1; fi
  if tr '\n' ' ' < "$P/$q/index.html" | grep -q '</svg>868 MHz</p>.*<ul class="path path-choices".*<dl>'; then echo "ok   hardware $q: the 868 MHz warning comes before the choices, the shops after"; else echo "FAIL hardware $q: the order warning, choices, shops is broken"; fail=1; fi
done
check guider/skaffa-hardvara/index.html '<a href=/guider/skaffa-hardvara/companion/>Välj en companion</a>' "hardware: the pocket choice leads to the companions"
check guider/skaffa-hardvara/index.html '<a href=/guider/solnoder/>[^<]*</a> <a href=/guider/skaffa-hardvara/repeater/>Välj en repeater</a>' "hardware: the roof choice leads to solar nodes and to the repeaters"
check guider/skaffa-hardvara/index.html '<a href=/guider/skaffa-hardvara/antenn/>' "hardware: the antenna choice leads to the antennas"
check en/guides/get-hardware/index.html '<p class=path-go><a href=/en/guides/get-hardware/repeater/>Choose a repeater</a></p>' "hardware: the English window choice leads to the repeaters"
check guider/skaffa-hardvara/index.html '<p class=path-go><a href=/guider/skaffa-hardvara/repeater/>Välj en repeater</a></p>' "hardware: the window choice leads to the repeaters"
check en/guides/get-hardware/index.html '<p class=path-go><a href=/en/guides/get-hardware/companion/>Choose a companion</a></p>' "hardware: the English pocket choice leads to the companions"
# The footer's help link (UX-SV-39): the caution colour alone is 3.9:1 on the page background in
# light mode, so neither the link nor its hover and focus state may use it unmixed.
n=$(grep -c 'a\.footer-help[^{]*{ color: color-mix(in srgb, var(--caution) 70%, var(--fg));' ../assets/css/main.css || true)
if [ "$n" = 2 ] && ! grep -q 'footer-help[^{]*{[^}]*color: var(--caution)' ../assets/css/main.css; then echo "ok   footer: the help link and its hover use the darker mixed colour"; else echo "FAIL footer: the help link uses the caution colour unmixed ($n of 2 rules mixed)"; fail=1; fi
# The footer's version line (UX-SV-39): the muted colour thinned to 80 % was 3.6:1 at 12 px in light mode.
if grep -q '^\.site-version {[^}]* color: var(--muted);' ../assets/css/main.css && ! grep -q '^\.site-version {[^}]*opacity' ../assets/css/main.css; then echo "ok   footer: the version line uses the full muted colour"; else echo "FAIL footer: the version line does not use the full muted colour"; fail=1; fi
# "Channels" (UX-SV-47): a drawing of the three kinds of channels; the anchors other pages link stay.
for q in guider/kanaler en/guides/channels; do
  check $q/index.html '<h2 id=hur-långt-kan-ett-meddelande-vara>' "channels $q: the anchor on message length, which 4 links use"
  check $q/index.html '<h2 id=skapa-en-privat-kanal>' "channels $q: the anchor on a private channel, which 2 links use"
  d=$(tr '\n' ' ' < "$P/$q/index.html" | grep -o '<h2 id=tre-sorters-kanaler>.*<h2 id=hur-långt-kan-ett-meddelande-vara>' | grep -o '<figure class="diagram diagram-channels">.*</figure>' || true)
  n=$(echo "$d" | grep -o '<rect class="dg-box[^"]*"' | wc -l); m=$(echo "$d" | grep -o '<rect class="dg-box dg-ok"' | wc -l); t=$(echo "$d" | grep -o '<text class="dg-note"[^>]*>[^<]*' | sed 's/.*>//' | sort -u | wc -l)
  if [ "$n" = 3 ] && [ "$m" = 1 ] && [ "$t" = 6 ]; then echo "ok   channels $q: three kinds under their heading, one marked, each with its key and its readers"; else echo "FAIL channels $q: $n kinds, $m marked, $t different lines; expected 3, 1 and 6"; fail=1; fi
  if echo "$d" | tr -d '\n' | grep -q '<rect class="dg-box" [^>]*y="8"[^>]*/>.*<rect class="dg-box" [^>]*y="88"[^>]*/>.*<rect class="dg-box dg-ok" [^>]*y="168"'; then echo "ok   channels $q: the private channel is the marked one, last"; else echo "FAIL channels $q: the marked channel is not the last one"; fail=1; fi
done
check guider/kanaler/index.html '<text class="dg-strong"[^>]*>Public</text><text class="dg-note"[^>]*>Nyckel: känd, finns i alla radior</text><text class="dg-note"[^>]*>Läses av: alla</text>' "channels: Public is read by all"
check guider/kanaler/index.html '>Privat kanal</text><text class="dg-note"[^>]*>Nyckel: slumpad, du delar den själv</text><text class="dg-note"[^>]*>Läses av: bara de som har nyckeln</text>' "channels: a private channel is read only by those with the key"
check en/guides/channels/index.html '>Hashtag channel, #name</text><text class="dg-note"[^>]*>Key: worked out from the name</text><text class="dg-note"[^>]*>Read by: anyone who knows the name</text>' "channels: an English hashtag channel is read by those who know the name"
check guider/kanaler/index.html '>Hashtag-kanal, #namn</text><text class="dg-note"[^>]*>Nyckel: räknas fram ur namnet</text><text class="dg-note"[^>]*>Läses av: alla som vet namnet</text>' "channels: a hashtag channel's key comes from its name"
check guider/kanaler/index.html '<figcaption>Public kan alla läsa, en hashtag-kanal kan den läsa som vet namnet, och en privat kanal bara de som har fått nyckeln' "channels: the Swedish caption"
if tr '\n' ' ' < "$P/guider/kanaler/index.html" | grep -q 'annars i den vanliga <code class=nobreak>#test</code>, och inte i chatt'; then echo "ok   channels: tests go to a test channel, not to the chat channels"; else echo "FAIL channels: the page no longer says that tests stay out of the chat channels"; fail=1; fi
if tr '\n' ' ' < "$P/en/guides/channels/index.html" | grep -q 'otherwise in the common <code class=nobreak>#test</code>, and not in the chat channels'; then echo "ok   channels: English tests go to a test channel, not to the chat channels"; else echo "FAIL channels: the English page no longer says that tests stay out of the chat channels"; fail=1; fi
for q in guider/kanaler en/guides/channels; do
  if tr '\n' ' ' < "$P/$q/index.html" | grep -o '<h2 id=tre-sorters-kanaler>.*<h2 id=hur-långt-kan-ett-meddelande-vara>' | grep -q '</figure> *<p>[^<]*<code[^>]*>#</code>[^<]*<code data-r=chat[^>]*>#[^<]*</code>'; then echo "ok   channels $q: the region's chat channel is the example of a hashtag channel"; else echo "FAIL channels $q: no example of a hashtag channel under the drawing"; fail=1; fi
done
check en/guides/channels/index.html '<text class="dg-strong"[^>]*>Public</text><text class="dg-note"[^>]*>Key: known, in every radio</text><text class="dg-note"[^>]*>Read by: anyone</text>' "channels: English Public is read by anyone"
check en/guides/channels/index.html '>Private channel</text><text class="dg-note"[^>]*>Key: random, you share it yourself</text><text class="dg-note"[^>]*>Read by: only those who have the key</text>' "channels: an English private channel is read only by those with the key"
check en/guides/channels/index.html '<figcaption>Anyone can read Public, anyone who knows the name can read a hashtag channel' "channels: the English caption"
# Whole-guide stations: every opened station and path is closed again (the shortcodes cannot see a
# forgotten close themselves; the page would then keep the rest of its text inside the last station).
files=0; open=0
for f in $(grep -rl 'path-open\|step-open' ../content ../content.en); do
  files=$((files + 1))
  a=$(grep -o '{{< path-open' "$f" | wc -l); b=$(grep -o '{{< path-close' "$f" | wc -l); c=$(grep -o '{{< step-open' "$f" | wc -l); d=$(grep -o '{{< step-close' "$f" | wc -l)
  if [ "$a" = "$b" ] && [ "$c" = "$d" ] && [ "$a" -ge 1 ]; then :; else echo "FAIL stations $f: $a paths opened and $b closed, $c stations opened and $d closed"; fail=1; open=1; fi
done
if [ "$files" -ge 6 ] && [ "$open" = 0 ]; then echo "ok   stations: every opened path and station is closed in $files files"; else echo "FAIL stations: $files files with stations (expected at least 6), or one left open"; fail=1; fi
# "Set up a repeater" (UX-SV-46): seven stations; the headings other pages link stay and stay outside the
# folded blocks, so a link lands on something visible; each setting's command and advice stay visible.
for q in guider/repeater en/guides/repeater; do
  page=$(tr '\n' ' ' < "$P/$q/index.html")
  miss=""; for a in 4-finjustera duty-cycle slingskydd väg-id mottagarförstärkning kontaktuppgift; do echo "$page" | grep -q "<h[23] id=$a[ >]" || miss="$miss $a"; done
  if [ -z "$miss" ]; then echo "ok   repeater $q: the six headings other pages link are there"; else echo "FAIL repeater $q: linked headings missing:$miss"; fail=1; fi
  if echo "$page" | sed 's#</details>#\n#g' | grep -q '<details class="alert.*<h[23] id='; then echo "FAIL repeater $q: a heading is inside a folded block"; fail=1; else echo "ok   repeater $q: no heading inside a folded block"; fi
  if echo "$page" | grep -q '<h2 id=1-välj-plats class=path-title>.*<figure class="diagram diagram-fresnel">.*<h2 id=2-flasha-repeater-firmware'; then echo "ok   repeater $q: the line-of-sight drawing is in the first station"; else echo "FAIL repeater $q: no line-of-sight drawing in the first station"; fail=1; fi
  case $q in en/*) t='The Fresnel zone between two antennas';; *) t='Fresnelzonen mellan två antenner';; esac
  if named "$page" fresnel "$t"; then echo "ok   repeater $q: the line-of-sight drawing has its name for a screen reader"; else echo "FAIL repeater $q: the line-of-sight drawing has no name for a screen reader"; fail=1; fi
  # The settings station with its folded blocks cut away: what a reader sees without opening anything.
  seen=$(echo "$page" | grep -o '<h2 id=3-ställ-in-med-kommandon.*<h2 id=4-finjustera' | sed 's#</details>#\n#g' | sed 's#<details class="alert.*##' || true)
  miss=""; for c in 'set radio ' 'set tx ' 'set name ' 'set lat ' 'set lon ' 'set owner.info ' 'password ' 'region save' 'set dutycycle 10' 'set path.hash.mode 2' 'set loop.detect moderate' 'set radio.rxgain on'; do echo "$seen" | grep -qF "<span class=cl>$c" || miss="$miss [$c]"; done
  if [ -z "$miss" ]; then echo "ok   repeater $q: every setting's command is visible"; else echo "FAIL repeater $q: commands not visible:$miss"; fail=1; fi
  case $q in en/*) adv='<strong>Use 3 bytes.</strong>|<strong>Use <code class=nobreak>moderate</code>.</strong>|<strong>Turn it on.</strong>';; *) adv='<strong>Använd 3 byte.</strong>|<strong>Använd <code class=nobreak>moderate</code>.</strong>|<strong>Slå på den.</strong>';; esac
  miss=""; old=$IFS; IFS='|'; for c in $adv; do echo "$seen" | grep -qF "$c" || miss="$miss [$c]"; done; IFS=$old
  if [ -z "$miss" ]; then echo "ok   repeater $q: the advice on path hash, loop detection and receive gain is visible"; else echo "FAIL repeater $q: advice not visible:$miss"; fail=1; fi
  n=$(echo "$page" | grep -o '<h2 id=3-ställ-in-med-kommandon.*<h2 id=4-finjustera' | grep -o '<details class="alert' | wc -l)
  if [ "$n" = 5 ]; then echo "ok   repeater $q: five folded backgrounds in the settings station"; else echo "FAIL repeater $q: $n folded blocks in the settings station, expected 5"; fail=1; fi
  if echo "$page" | grep -o '<h2 id=7-checklista class=path-title>.*<h2 id=om-något-krånglar' | sed 's#</details>#\n#g' | grep -q '<details class="alert.*set dutycycle 10'; then echo "ok   repeater $q: the checklist is folded in the last station"; else echo "FAIL repeater $q: no folded checklist in the last station"; fail=1; fi
done
if tr '\n' ' ' < "$P/guider/repeater/index.html" | grep -q '<h3 id=duty-cycle>.*<strong>Sätt den aldrig högre än 10.</strong></p><details'; then echo "ok   repeater: never above 10 is said outside the folded block"; else echo "FAIL repeater: the advice never above 10 is not visible"; fail=1; fi
if tr '\n' ' ' < "$P/en/guides/repeater/index.html" | grep -q '<h3 id=duty-cycle>.*<strong>Never set it higher than 10.</strong></p><details'; then echo "ok   repeater: English never above 10 is said outside the folded block"; else echo "FAIL repeater: the English advice never above 10 is not visible"; fail=1; fi
check guider/repeater/index.html '<h2 id=7-checklista class=path-title>Checklista</h2><p><a href=https://meshcoresverige.se/wizard/konfigkoll/' "repeater: the last station opens with Konfigkollen"
check en/guides/repeater/index.html '<h2 id=7-checklista class=path-title>Checklist</h2><p>The <a href=https://meshcoresverige.se/en/wizard/config-check/' "repeater: the English last station opens with the config check"
# "Build a repeater" (UX-SV-48): each build has a wiring drawing; the first build is four steps on a line; the
# headings other pages link keep their ids; the polarity warning stays in the soldering step.
for q in guider/bygg-en-repeater en/guides/build-a-repeater; do
  page=$(tr '\n' ' ' < "$P/$q/index.html")
  # Every label and both captions, per language: a drawing with a box left unnamed is a wrong drawing.
  case $q in
    en/*) pol='Wrong polarity can destroy the board'; ant='Antenna for 868 MHz, first'; sol='>Nothing to solder.<'
          lab1='>soldered underneath<|>Battery 3.7 V<|>Charger + panel<|<figcaption>The antenna sits on the radio module, which sits on top of the XIAO board. The battery is soldered to the pads on the underside of the board, plus and minus as marked. Solar goes through a charger to the battery.</figcaption>'
          lab2='>USB power<|<figcaption>The antenna and a USB power adapter are all that connects to the Heltec V4.</figcaption>';;
    *)    pol='Fel polaritet kan förstöra kortet'; ant='Antenn för 868 MHz, först'; sol='>Inget att löda.<'
          lab1='>löds på undersidan<|>Batteri 3,7 V<|>Laddare + panel<|<figcaption>Antennen sitter på radiomodulen, som sitter ovanpå XIAO-kortet. Batteriet löds till plattorna på kortets undersida, plus och minus enligt märkningen. Sol går genom en laddare till batteriet.</figcaption>'
          lab2='>USB-ström<|<figcaption>Antennen och en USB-strömadapter är allt som ansluts till Heltec V4.</figcaption>';;
  esac
  miss=""; for a in bygge-1-seeed-xiao-med-wio-sx1262 bygge-2-heltec-v4 spara-ström sändeffekten flasha flasha-1 när-den-är-byggd; do echo "$page" | grep -q "<h[23] id=$a[ >]" || miss="$miss $a"; done
  if [ -z "$miss" ]; then echo "ok   build $q: the headings other pages link are there"; else echo "FAIL build $q: headings missing:$miss"; fail=1; fi
  one=$(echo "$page" | grep -o '<h2 id=bygge-1-seeed-xiao-med-wio-sx1262.*<h3 id=flasha>' || true)
  two=$(echo "$page" | grep -o '<h2 id=bygge-2-heltec-v4.*<h3 id=sändeffekten>' || true)
  fig=$(echo "$one" | grep -o '<figure class="diagram diagram-wiring-xiao">.*</figure>' || true)
  miss=""; old=$IFS; IFS='|'; for c in "$ant" '>Wio-SX1262<' '>XIAO nRF52840<' '>USB-C<' '>+<' '>−<' $lab1; do echo "$fig" | grep -qF "$c" || miss="$miss [$c]"; done; IFS=$old
  if [ -n "$fig" ] && [ -z "$miss" ]; then echo "ok   build $q: build 1 has its wiring drawing, every label and its caption"; else echo "FAIL build $q: build 1's wiring drawing lacks:$miss"; fail=1; fi
  case $q in en/*) t1='How build 1 is wired'; t2='How build 2 is wired'; steps='Build in four steps';; *) t1='Så kopplas bygge 1'; t2='Så kopplas bygge 2'; steps='Bygg i fyra steg';; esac
  if named "$one" wiring-xiao "$t1" && named "$two" wiring-heltec "$t2"; then echo "ok   build $q: both wiring drawings have their names for a screen reader"; else echo "FAIL build $q: a wiring drawing has no name for a screen reader"; fail=1; fi
  if echo "$one" | grep -q "</figure><ol class=\"path path-steps\" aria-label=\"$steps\"><li class=path-step>"; then echo "ok   build $q: the steps follow the drawing"; else echo "FAIL build $q: no steps right after build 1's drawing"; fail=1; fi
  n=$(echo "$one" | grep -o '<li class=path-step><span class=path-icon><svg[^>]*><path d="[^"]*"/></svg></span><div class=path-body><h3 class=path-title id=[^ >]*>' | wc -l)
  d=$(echo "$one" | grep -o '<span class=path-icon><svg[^>]*><path d="[^"]*"' | sort -u | wc -l)
  if [ "$n" = 4 ] && [ "$d" = 4 ]; then echo "ok   build $q: four steps, each with its own drawing and heading"; else echo "FAIL build $q: $n steps with $d different drawings, expected 4 and 4"; fail=1; fi
  if echo "$one" | grep -o '<h3 class=path-title id=[^ >]*>[^<]*</h3><p>[^<]*' | sed -n 3p | grep -qF "$pol"; then echo "ok   build $q: the polarity warning is in the soldering step"; else echo "FAIL build $q: no polarity warning in the third step"; fail=1; fi
  fig=$(echo "$two" | grep -o '<figure class="diagram diagram-wiring-heltec">.*</figure>' || true)
  miss=""; old=$IFS; IFS='|'; for c in "$ant" '>Heltec V4<' "$sol" $lab2; do echo "$fig" | grep -qF "$c" || miss="$miss [$c]"; done; IFS=$old
  if [ -n "$fig" ] && [ -z "$miss" ]; then echo "ok   build $q: build 2 has its wiring drawing"; else echo "FAIL build $q: build 2's wiring drawing lacks:$miss"; fail=1; fi
  n=$(echo "$page" | grep -o '<figure class="diagram diagram-wiring-[a-z]*">' | wc -l)
  if [ "$n" = 2 ]; then echo "ok   build $q: two wiring drawings in all"; else echo "FAIL build $q: $n wiring drawings, expected 2"; fail=1; fi
done
# "Set up a companion" (UX-SV-49): the station "Connect the app" opens with the drawing of phone, radio and
# repeater, with every label and its caption in the page's language.
for q in guider/companion en/guides/companion; do
  # The site puts soft hyphens in long Swedish words ("mobil-nät"); they are taken out before comparing.
  page=$(tr '\n' ' ' < "$P/$q/index.html" | sed 's/\xc2\xad//g')
  case $q in
    en/*) lab='>Phone<|>Your radio<|>Repeater<|>Bluetooth<|>LoRa<|>The phone needs neither mobile data nor Wi-Fi.<|<figcaption>The app on the phone talks to your radio over Bluetooth. The radio sends the message on over LoRa to a repeater, and from there out into the mesh.</figcaption>';;
    *)    lab='>Telefon<|>Din radio<|>Repeater<|>Bluetooth<|>LoRa<|>Telefonen behöver varken mobilnät eller wifi.<|<figcaption>Appen i telefonen talar med din radio över Bluetooth. Radion skickar meddelandet vidare över LoRa till en repeater, och därifrån ut i nätet.</figcaption>';;
  esac
  fig=$(echo "$page" | grep -o '<h2 id=2-anslut-appen class=path-title>[^<]*</h2><figure class="diagram diagram-companion">.*<h2 id=3-ställ-in-radion' | grep -o '<figure class="diagram diagram-companion">.*</figure>' || true)
  miss=""; old=$IFS; IFS='|'; for c in $lab; do echo "$fig" | grep -qF "$c" || miss="$miss [$c]"; done; IFS=$old
  if [ -n "$fig" ] && [ -z "$miss" ]; then echo "ok   companion $q: the station Connect the app opens with the drawing, every label and its caption"; else echo "FAIL companion $q: the drawing is not first in the station Connect the app, or lacks:$miss"; fail=1; fi
  case $q in en/*) t='How the phone, the radio and the mesh connect';; *) t='Så hänger telefonen, radion och nätet ihop';; esac
  if named "$page" companion "$t"; then echo "ok   companion $q: the drawing has its name for a screen reader"; else echo "FAIL companion $q: the drawing has no name for a screen reader"; fail=1; fi
  n=$(echo "$page" | grep -o '<figure class="diagram diagram-companion">' | wc -l)
  if [ "$n" = 1 ]; then echo "ok   companion $q: the drawing is there once"; else echo "FAIL companion $q: $n companion drawings, expected 1"; fail=1; fi
done
# The channel tables (UX-SV-50): each sits in a named region in the tab order, so a keyboard can scroll it on a
# phone, and the two on a shared page have different names (axe: scrollable-region-focusable, landmark-unique).
for q in guider/kanaler en/guides/channels guider/companion en/guides/companion guider/forsta-meddelandet en/guides/first-message; do
  page=$(tr '\n' ' ' < "$P/$q/index.html")
  case $q in en/*) n1='Table: Channel, Region, Used for'; n2='Table: Channel, Region, Used for, your county';; *) n1='Tabell: Kanal, Region, Används till'; n2='Tabell: Kanal, Region, Används till, ditt län';; esac
  t=$(echo "$page" | grep -o '<table class=channels-table>' | wc -l)
  w1=$(echo "$page" | grep -o "<div class=table-wrap tabindex=0 role=region aria-label=\"$n1\"><table class=channels-table><thead><tr>\(<th>\(<a class=gloss [^>]*>\)\?[^<]*\(</a>\)\?</th>\)*</tr></thead><tbody>" | wc -l)
  w2=$(echo "$page" | grep -o "<div class=table-wrap tabindex=0 role=region aria-label=\"$n2\"><table class=channels-table><thead><tr>\(<th>\(<a class=gloss [^>]*>\)\?[^<]*\(</a>\)\?</th>\)*</tr></thead><tbody data-r-channels>" | wc -l)
  if [ "$t" = 2 ] && [ "$w1" = 1 ] && [ "$w2" = 1 ]; then echo "ok   channel tables $q: both in a named, focusable region, with different names"; else echo "FAIL channel tables $q: $t tables, $w1 general and $w2 county in a named focusable region, expected 2, 1 and 1"; fail=1; fi
done
# The English counterparts of checks above that look at the Swedish page only (UX-SV-51). The ids are the same in
# both languages unless a page sets its own; the words are the English page's.
E=en/get-started/index.html
check $E '<ol class="path path-overview" aria-label="The way from beginner to expert"><li class=path-step>' "English path: the overview is an ordered list with its label"
check $E '<p class=path-title><a href=#bygg-natet>Build the network</a></p>' "English path: an overview station's title links its part of the page"
check $E '<h3 class=path-title id=get-a-radio>Get a radio</h3><p class=path-meta>From a few hundred kronor</p>' "English path: a step has its heading, its id and its fact"
check en/guides/get-hardware/index.html '<a href=/en/guides/solar-nodes/>[^<]*</a> <a href=/en/guides/get-hardware/repeater/>Choose a repeater</a>' "English hardware: the roof choice leads to solar nodes and to the repeaters"
check en/guides/get-hardware/index.html '<a href=/en/guides/get-hardware/antenna/>' "English hardware: the antenna choice leads to the antennas"
check en/guides/what-is-meshcore/index.html '<a href=/en/guides/get-hardware/>Get hardware</a>' "English what-is: the radio choice links the hardware guide"
check $E '<ul class="path path-choices" aria-label="Ways to build the network">' "English path: choices are an unordered list"
check $E '<p class=path-go><a href=/en/wizard/companion-snabb/>[^<]*</a> <a href=/en/guides/companion/>Set up a MeshCore companion</a></p>' "English path: a step links its tool first and a second way"
check $E '<a href=https://flasher.meshcore.io class=ext target=_blank rel=noopener>Open the web flasher</a>' "English path: an outside address taken from the site's params"
check $E '<a href=/en/guides/firmware-lou/>Firmware lou with remote control</a>' "English path: a link with its own words"
n=$(grep -o '<span class=path-icon><svg[^>]*><path d="[^"]*"' "$P/$E" | sort -u | wc -l); if [ "$n" = 11 ]; then echo "ok   English path: 11 different drawings"; else echo "FAIL English path: $n different drawings, expected 11"; fail=1; fi
check $E '<path d="M7 9h10a1 1 0 011 1v10a1 1 0 01-1 1H7a1 1 0 01-1-1V10a1 1 0 011-1zM9 9V3m.5 9.5h5v3h-5z"/></svg></span><div class=path-body><h3 class=path-title id=get-a-radio>' "English path: the radio's drawing is on the step that gets a radio"
if grep -q '&lt;ol\|&lt;ul\|&lt;li' "$P/$E"; then echo "FAIL English path: a list tag came out as text"; fail=1; else echo "ok   English path: no list tag as text"; fi
E=en/guides/quickstart-companion/index.html
check $E '<ol class="path path-steps path-guide" aria-label="Four steps to a companion"><li class=path-step>' "English quick start: the list opens with its label"
check $E '<h2 id=2-flasha-companion-firmware class=path-title>Flash companion firmware</h2>' "English quick start: a station keeps the shared id"
check $E '<li><a href=#2-flasha-companion-firmware>Flash companion firmware</a></li>' "English quick start: the stations stand in the page's contents list"
if tr '\n' ' ' < "$P/$E" | grep -q '<h2 id=4-set-up-the-radio class=path-title>Set up the radio</h2>.*<dl class=settings>.*</div></li></ol><h2 id=klart>'; then echo "ok   English quick start: the settings table stands inside its station"; else echo "FAIL English quick start: the settings table is not inside its station"; fail=1; fi
E=en/guides/quickstart-repeater/index.html
check $E '</div></li></ol><h2 id=nästa-steg>' "English quick start: the list is closed before the next heading"
check $E '<path d="M4 7h9m4 0h3M4 17h3m4 0h9M15 5v4M9 15v4"/></svg></span><div class=path-body><h2 id=3-ställ-in-den-med-guiden' "English quick start: the sliders are on the step that sets the repeater up"
E=en/guides/first-message/index.html
if tr '\n' ' ' < "$P/$E" | grep -q '<h2 id=3-testa-i-testkanalen class=path-title>.*diagram-test.*<h2 id=4-direktmeddelande-eller-kanal'; then echo "ok   English first message: the drawing stands in the station that tests"; else echo "FAIL English first message: the drawing is not in the station that tests"; fail=1; fi
n=$(grep -o '<circle class="dg-box dg-ok" cx="[0-9]*" cy="58"' "$P/$E" | wc -l); if [ "$n" = 3 ]; then echo "ok   English first message: three repeaters in the drawing"; else echo "FAIL English first message: $n repeaters in the drawing, expected 3"; fail=1; fi
if tr '\n' ' ' < "$P/$E" | grep -q '<h2 id=3-testa-i-testkanalen class=path-title>.*<table class=channels-table>.*<h2 id=4-direktmeddelande-eller-kanal'; then echo "ok   English first message: the channel table stands in the station that tests"; else echo "FAIL English first message: no channel table in the station that tests"; fail=1; fi
n=$(grep -o '<circle class="dg-dot" cx="[0-9]*" cy="164"' "$P/$E" | wc -l); if [ "$n" = 3 ]; then echo "ok   English first message: three replies on the time line"; else echo "FAIL English first message: $n replies on the time line, expected 3"; fail=1; fi
check $E 'None of these: <a href=/en/troubleshooting/>troubleshooting</a>' "English first message: no answer leads to troubleshooting"
E=en/guides/flash-firmware/index.html
check $E '<p class=path-go><a href=/en/guides/companion/>Set up a companion</a> <a href=https://flasher.meshcore.io class=ext target=_blank rel=noopener>Open the web flasher</a></p>' "English flash: the companion choice links its guide and the web flasher"
check $E '<a href=https://observer.gessaman.com/ class=ext target=_blank rel=noopener>Open the Observer flasher</a>' "English flash: the map choice links the Observer flasher"
# The picker opens in the page's language (UX-SV-52): the site sets it per language (languages.en.params.firmware).
check $E '<a href="https://sweden-mesh.github.io/firmware/?lang=en" class=ext target=_blank rel=noopener>Open the lou picker</a>' "English flash: the lou choice links the lou picker in English"
n=$(grep -rl 'sweden-mesh.github.io/firmware/?lang=sv' "$P/en" | wc -l); if [ "$n" = 0 ]; then echo "ok   picker: no English page links the Swedish picker"; else echo "FAIL picker: $n English pages link the Swedish picker"; fail=1; fi
n=$(grep -rl 'sweden-mesh.github.io/firmware/?lang=en' "$P" | grep -v "^$P/en/" | wc -l); if [ "$n" = 0 ]; then echo "ok   picker: no Swedish page links the English picker"; else echo "FAIL picker: $n Swedish pages link the English picker"; fail=1; fi
# Every link to the picker, whatever follows the address, names the page's language; one without ?lang= fails too.
for l in en sv; do
  if [ $l = en ]; then all=$(grep -rho 'sweden-mesh.github.io/firmware/[^ ">]*' "$P/en" || true); else all=$(grep -rho --exclude-dir=en 'sweden-mesh.github.io/firmware/[^ ">]*' "$P" || true); fi
  m=$(echo "$all" | grep -c "^sweden-mesh.github.io/firmware/?lang=$l" || true); bad=$(echo "$all" | grep -vc "^sweden-mesh.github.io/firmware/?lang=$l" || true)
  if [ "$m" -ge 20 ] && [ "$bad" = 0 ]; then echo "ok   picker: all $m picker links on the $l pages name $l"; else echo "FAIL picker: $m picker links on the $l pages name $l (expected at least 20), $bad do not"; fail=1; fi
done
if tr '\n' ' ' < "$P/$E" | grep -o '<h2 id=3-flasha class=path-title>.*<h2 id=4-efter-flashningen' | sed 's#</details>#\n#g' | grep -q '<details.*<table>'; then echo "ok   English flash: the two-file table is folded away inside the station that flashes"; else echo "FAIL English flash: the two-file table is not folded away in the station that flashes"; fail=1; fi
if tr '\n' ' ' < "$P/$E" | grep -q '<h2 id=4-efter-flashningen class=path-title>.*<dl class=settings>.*</div></li></ol><h2 id=om-något-krånglar>'; then echo "ok   English flash: the settings stand in the last station"; else echo "FAIL English flash: the settings are not in the last station"; fail=1; fi
# County front pages (§6.2.2): one per county without its own site, with its values at build time.
check kalmar/index.html "<title>MeshCore i Kalmar – karta" "county page: its own title"
# B-360: a page for an area that is not its own region, its aliases and params.redirects as 301s.
check oland/index.html '<li><a href=/kalmar/ data-lan-pick=08>Kalmar län</a>: region <code class=scope>se08</code>, testkanal <code class=nobreak>#test-se08</code></li>' "area page: the county's link, region and test channel"
if grep -q 'class=pager' "$P/oland/index.html"; then echo "FAIL area page: has a pager"; fail=1; else echo "ok   area page: no pager"; fi
check _redirects '/%C3%B6land/ /oland/ 301' "area page: an alias with åäö answers 301, percent-encoded"
check _redirects '/kalmar-l%C3%A4n/ /kalmar/ 301' "redirects: params.redirects answer 301"
check lan/index.html '<a href=/oland/>Öland</a>' "/lan/ links the area pages"
check kalmar/index.html "<h1>MeshCore i Kalmar län</h1>" "county page: the hero names the county"
check kalmar/index.html "<link rel=canonical href=https://national.example.org/kalmar/>" "county page: its own canonical URL"
check kalmar/index.html "data-iatas='\\[\"KLR\"\\]'" "county page: the stats and map read its map area"
check kalmar/index.html "<dt><code>#test-se08</code></dt>" "county page: the test channel is derived from the scope"
check kalmar/index.html '<p class=ch-ar><a href="https://sweden-mesh.github.io/firmware/?lang=sv#f=ar&amp;install=update"' "county page: the test channel's auto-reply footnote (B-301)"
check kalmar/index.html 'testa i den vanliga <code>#test</code>' "county page: without auto-reply repeaters, test in #test (B-302)"
check kalmar/index.html "<dt><code>#kalmar-exempel</code></dt>" "county page: the county's own channel is listed"
check kalmar/index.html "Skrivet av Exempelgruppen" "county page: the own paragraph is signed"
check kalmar/index.html "kontrollerades senast 2026-11-16" "county page: the checked date"
check kalmar/index.html "<p class=lan-checked>" "county page: the checked date in its own small style (B-308)"
check kalmar/index.html "<h2>I Kalmar</h2><p>Sidorna här gäller" "county page: the local pages' column opens with a sentence (B-307)"
check kalmar/index.html "<h2 id=grupper>Gemenskap</h2><p>Här finns de som använder MeshCore i Kalmar" "county page: the groups' column opens with a sentence (B-307)"
check kalmar/index.html "<span data-r=name>Kalmar län</span>" "county page: the footer names the county"
check kalmar/index.html '<ul class=hero-groups aria-label="Grupper i Kalmar län"><li><a class="button button-secondary ext" href=https://example.org/grupp target=_blank rel=noopener>Exempelgruppen</a></li><li><a class="button button-secondary ext" href=https://example.org/chat' "county page: the groups as buttons after Se kartan, in the file's order, community folded in"
check kalmar/index.html 'title=Exempelklubben>Klubben</a></li><li><a class="button button-secondary" href=#grupper>Fler grupper</a></li></ul>' "county page: more than 4 groups, the first 3 (the third by its short name) and Fler grupper"
check kalmar/index.html '<h2 id=grupper>Gemenskap</h2>' "county page: Fler grupper leads to the groups column"
if grep -q 'hero-groups' "$P/skåne/index.html"; then echo "FAIL county page: a group list without groups"; fail=1; else echo "ok   county page: no community, no button"; fi
if grep -rlE 'class=pager-(next|prev) href=[^ >]*/karta/' "$P" --include=index.html | grep -q .; then echo "FAIL pager: a page's next or previous is a map share address"; fail=1; else echo "ok   pager: no map share address in a pager"; fi
check index.html "<h2>Nätet i Sverige</h2>" "Sverige: the network column (B-318)"
# B-362: the new-repeaters page from data/new_repeaters.json: a section per county, the nearest town, a
# coastal node outside the simplified outline placed by its nearest town, the foreign one left out.
check nya-repeatrar/index.html 'SE08-Exempel-Slottet</strong> <span class=node-short>AA11BB</span><br><span class=muted>i Kalmar · först hörd 2026-11-18 · observatör · firmware 1.17.0 · Heltec V4</span>' "new repeaters: in a town, observer, firmware and hardware"
check nya-repeatrar/index.html '2 km NV om Drag · först hörd 2026-11-17 · firmware 1.14.0 eller senare' "new repeaters: distance and direction from the nearest town"
check nya-repeatrar/index.html 'Utan-plats</strong> <span class=node-short>CC33DD</span><br><span class=muted>Okänd · först hörd' "new repeaters: a node without a position in its county's list, position Okänd (B-363)"
check nya-repeatrar/index.html '<h2 id=lan-08>Kalmar län <span class=muted>(3)</span></h2>' "new repeaters: the county count includes the node without a position (B-363)"
if grep -q 'utan-position' "$P/nya-repeatrar/index.html"; then echo "FAIL new repeaters: a separate group for nodes without a position"; fail=1; else echo "ok   new repeaters: no Utan position group (B-363)"; fi
if grep -q 'DK-Utomlands' "$P/nya-repeatrar/index.html"; then echo "FAIL new repeaters: a foreign node listed"; fail=1; else echo "ok   new repeaters: a foreign node left out"; fi
check kalmar/index.html '<a href=/nya-repeatrar/#lan-08>Nya repeatrar i länet</a> <span class=muted>3 den senaste veckan</span>' "county page: Nya i länet with its count (B-362)"
check index.html '<li><a href=/nya-repeatrar/>Nya repeatrar</a></li>' "Sverige: links the new-repeaters page (B-362)"
check sitemap.xml '<loc>https://national.example.org/nya-repeatrar/</loc><lastmod>2026-11-19</lastmod>' "sitemap: the new-repeaters page dated by its data (B-362)"
# B-337: English under /en/ beside the unchanged Swedish pages.
check en/index.html "<html lang=en" "english: the front page in English"
check kalmar/index.html "<link rel=alternate hreflang=en href=https://national.example.org/en/kalmar/>" "english: hreflang en on a Swedish county page"
check en/kalmar/index.html "<link rel=alternate hreflang=x-default href=https://national.example.org/kalmar/>" "english: x-default is the Swedish page"
check kalmar/index.html "<a class=lang-switch href=/en/kalmar/ hreflang=en lang=en" "english: the language link goes to the same page"
check en/guides/companion/index.html "href=/en/guides/what-is-meshcore/" "english: a link written as a Swedish path goes to the English page"
check en/kalmar/index.html 'data-home=/en/' "english: the county script knows the English front page"
check _redirects "/en/skane/ /en/sk%C3%A5ne/ 301" "english: the address without åäö answers 301 in English too"
check sitemap.xml 'hreflang="en" href="https://national.example.org/en/guides/companion/"' "english: the sitemap pairs the languages"
if [ -e "$P/en/sitemap.xml" ] && grep -q "<sitemapindex" "$P/sitemap.xml"; then echo "FAIL english: /sitemap.xml became a sitemap index"; fail=1; else echo "ok   english: /sitemap.xml stays one urlset"; fi
check index.html "<h2>I Sverige</h2><p>Sidorna här gäller hela landet" "Sverige: the pages column (B-318)"
check index.html "<h2>Gemenskap</h2><p>Här finns de som använder MeshCore i hela landet" "Sverige: the community column with the counties' groups (B-318)"
check index.html "i nätet.</p><p>Hosta er egna lokala sida med <a href=https://github.com/sweden-mesh/meshcore-regional-template" "Sverige: the template paragraph between the community text and its links (B-345)"
check index.html "Rikschatten</a> <small>Nationell</small>" "Sverige: the national chats tagged Nationell (B-345)"
check index.html "<dt><code>#test-se</code></dt>" "Sverige: the channels card shows #test-se (B-316)"
check index.html "Repeatrar med lou-20 eller senare svarar på" "Sverige: #test-se answers test from lou-20, one test and no repeats"
if grep -q 'class=ch-ar' "$P/index.html"; then echo "FAIL Sverige: an auto-reply footnote on #test-se"; fail=1; else echo "ok   Sverige: no auto-reply footnote (B-316)"; fi
check skåne/index.html "Rikschatten" "county page: no groups, the national chats stand in"
check sitemap.xml "/sk%C3%A5ne/</loc>" "county page: in the sitemap, address with åäö"
if grep -qs "id=karta" "$P/jönköping/index.html" || [ -e "$P/jönköping/kom-igang" ]; then echo "FAIL county page: a county with its own site got a front page"; fail=1; else echo "ok   county page: none for a county with its own site"; fi
# The county's local pages (Q7.7), modelled on meshcore-jkp.se's four.
check kalmar/kom-igang/index.html "<h1>Kom igång med MeshCore i Kalmar</h1>" "local: Kom igång has the county's title"
check kalmar/kom-igang/index.html "Lägg till kanalerna</strong> <code class=nobreak>#kalmar-exempel</code> och <code class=nobreak>#test-se08</code>" "local: Kom igång lists the county's channels and test channel"
check kalmar/kom-igang/index.html "regionen (scope) <code class=scope>se08</code>" "local: a numeric scope (se08) is styled as a scope"
check kalmar/kom-igang/index.html "<strong>Exempelberget</strong>: högt läge mot havet" "local: Kom igång lists the wanted places"
check kalmar/kom-igang/index.html "SE08-Exempelberget" "local: the name example uses the prefix and the county's place"
check kalmar/kom-igang/index.html "namnger repeatrarna i länet så här: <code class=nobreak>SE-{kommun}-{plats}</code>, till exempel <code class=nobreak>SE-KAM-Exempelberget</code>" "local: a county's own naming format (naming) on Kom igång"
if tr '\n' ' ' < "$P/kalmar/kom-igang/index.html" | grep -q 'SE-KAM-Exempelberget.*SE08-Exempelberget'; then echo "ok   local: the county's own format comes before the national suggestion"; else echo "FAIL local: the county's own format comes before the national suggestion"; fail=1; fi
check kalmar/kom-igang/index.html "lägger också till regionen <code class=nobreak>se0880</code> (Kalmar kommun)" "local: a municipality region the group adds (regions_extra)"
check skåne/kom-igang/index.html "En repeater i länet heter <code class=nobreak>SE12-</code>" "local: no naming key, the national suggestion alone"
check kalmar/kom-igang/index.html "<dd><code class=scope>se08</code></dd>" "local: the settings box shows the county's scope"
check skåne/kom-igang/index.html "Ingen lista över platser finns för länet än" "local: no wanted places, the general advice"
check skåne/ingen-svar-pa-test/index.html "<h1>Ingen svarar på test i #test-se12</h1>" "local: the troubleshooting page names the test channel"
check skåne/ingen-svar-pa-test/index.html "#test-mmx" "local: the troubleshooting page names the old channel from the IATA"
check skåne/fragor/index.html "Var får jag hjälp i Skåne län?" "local: the county's questions"
check kalmar/index.html 'href=/kalmar/kom-igang/>Kom igång med MeshCore i Kalmar</a>' "local: the county page links its local pages"
check kalmar/fragor/index.html '<meta name=robots content="noindex, follow">' "local: the local pages are noindex, follow (SEO-SV-3)"
if grep -q "/kalmar/fragor/</loc>" "$P/sitemap.xml"; then echo "FAIL local: a local page in the sitemap (SEO-SV-3)"; fail=1; else echo "ok   local: the local pages are not in the sitemap (SEO-SV-3)"; fi
if grep -q 'name=robots' "$P/kalmar/index.html"; then echo "FAIL county page: noindex on the county front page"; fail=1; else echo "ok   county page: the front page stays indexable (SEO-SV-3)"; fi
# /lan/, the own-site page and the åäö-free addresses (Q7.1, Q7.2).
check lan/index.html 'href=/kalmar/ data-lan-pick=08>Kalmar län</a>' "lan: /lan/ links a county page"
check lan/index.html 'href=https://example.org/egen-sida/ class=ext target=_blank rel=noopener>Jönköpings län</a> <span class=muted>egen sida: example.org' "lan: /lan/ links an own site, marked"
check lan/index.html 'data-lan-pick=se>Sverige (hela landet)' "lan: /lan/ offers Sverige"
check guider/regioner/index.html 'class=lan-own data-own=06>' "own site: a shared page carries the county's link line (UX-SV-2)"
check guider/regioner/index.html '<style>html\[data-lan="06"\] .lan-own\[data-own="06"\]' "own site: the line is shown before paint by a rule on html[data-lan] (UX-SV-2)"
if [ -e "$P/jönköping/index.html" ]; then echo "FAIL own site: the county's address got a page (B-327: it redirects)"; fail=1; else echo "ok   own site: no page at the county's address"; fi
check _redirects '^/j%C3%B6nk%C3%B6ping/ https://example.org/egen-sida/ 302$' "redirects: an own-site county's address answers 302 to its site"
check _redirects '^/guider/fragor-och-ord/ /fragor/ 301$' "redirects: a page's alias answers 301 (SEO-SV-13)"
check _redirects '^/verktyg /wizard/ 301$' "redirects: the old Verktyg section answers 301 to Wizard (UX-SV-18)"
check _redirects '^/verktyg/solcell /wizard/solcell/ 301$' "redirects: the solar calculator's old address answers 301 (UX-SV-18)"
check _redirects '^/verktyg/solcell/metod /wizard/solcell/metod/ 301$' "redirects: and its method page"
check _redirects '^/verktyg/konfigkoll/ /wizard/konfigkoll/ 301$' "redirects: and the config check"
check _redirects '^/en/tools/ /en/wizard/ 301$' "redirects: the English Tools section too"
check _redirects '^/en/tools/solar /en/wizard/solar/ 301$' "redirects: the English calculator's old address"
check _redirects '^/en/wizard/solcell /en/wizard/solar/ 301$' "redirects: and its address before B-380"
check _redirects '^/en/tools/solar/method /en/wizard/solar/method/ 301$' "redirects: and the English method page"
check _redirects '^/en/tools/config-check/ /en/wizard/config-check/ 301$' "redirects: and the English config check"
check en/wizard/solar/index.html 'js/lan/wizard-county' "wizards: the English solar calculator at /en/wizard/solar/"
if grep -q '/verktyg/\|/en/tools/' "$P/sitemap.xml" "$P/en/sitemap.xml"; then echo "FAIL wizards: an old Verktyg address is in the sitemap (UX-SV-18: one section)"; fail=1; else echo "ok   wizards: no Verktyg address in the sitemap"; fi
check _redirects '^/jonkoping/\* https://example.org/egen-sida/ 302$' "redirects: and the address without åäö, and below it"
if grep -q "j%C3%B6nk" "$P/sitemap.xml"; then echo "FAIL own site: in the sitemap"; fail=1; else echo "ok   own site: not in the sitemap"; fi
check _redirects '^/skane/ /sk%C3%A5ne/ 301$' "redirects: the address without åäö answers 301"
check _redirects '^/skane/\* /sk%C3%A5ne/:splat 301$' "redirects: and its local pages"
if grep -q "^/kalmar/" "$P/_redirects"; then echo "FAIL redirects: a name without åäö redirects to itself"; fail=1; else echo "ok   redirects: none for a name without åäö"; fi
# The pre-paint county script (§6.2.3, §6.2.5); its behaviour is checked in a browser (Sprint 16 T-11).
check index.html 'localStorage.getItem("lan")' "prepaint: the script is in the head"
check index.html '<html [^>]*data-lan-page>' "prepaint: a shared page names no county"
check kalmar/index.html '<html [^>]*data-lan-page=08>' "prepaint: a county page names its county"
# The data island and the apply script (§6.2.2, §6.2.3); behaviour in tests/lan.test.mjs and a browser.
check guider/regioner/index.html '<script type=application/json id=lan-data>{"counties":\[' "island: every page carries the county data"
check guider/regioner/index.html 'src=/js/lan/apply' "island: and the apply script"
size=$(sed -n 's/.*id=lan-data>\([^<]*\)<\/script>.*/\1/p' "$P/index.html" | gzip -c | wc -c)
if [ "$size" -lt 10240 ]; then echo "ok   island: $size bytes gzipped, under 10 KB"; else echo "FAIL island: $size bytes gzipped, over 10 KB (move it to lan.json)"; fail=1; fi
# County values in the shared guides (G3): spans with a neutral form, and the "välj län" note.
check guider/regioner/index.html '<code><span data-r=scope data-pagefind-ignore>se-&lt;län></span></code>' "spans: a guide's scope is a span, neutral se-<län>"
check guider/regioner/index.html 'Trafik inom <span data-r=name>ditt län</span>' "spans: a guide's county name is a span, neutral ditt län"
check guider/forsta-meddelandet/index.html '<code data-r=test data-pagefind-ignore>#test-se-&lt;län></code>' "spans: the test channel is a span"
check guider/regioner/index.html '<p class=lan-note>.*<a href=/lan/ data-lan-open>Välj ditt län</a>' "spans: the page carries the välj län note"
if grep -q 'class=lan-note' "$P/guider/skaffa-hardvara/antenn/index.html"; then echo "FAIL spans: a page without county values got the note"; fail=1; else echo "ok   spans: no note on a page without county values"; fi
check guider/namnge-noden/index.html '<code><span data-r=prefix data-pagefind-ignore>SE-&lt;LÄN></span>-Plats</code>' "spans: the naming tip from the county's prefix"
check guider/companion/index.html '<code class=scope><span data-r=scope data-pagefind-ignore>se-&lt;län></span></code></dd></div><div><dt>IATA för observatörer</dt><dd><code><span data-r=iata data-pagefind-ignore>XXX</span></code>' "spans: the settings box's scope and map code"
check kalmar/index.html '<code class=scope>se08</code></dd></div><div><dt>IATA för observatörer</dt><dd><code>KLR</code>' "spans: a county page's settings box has its values in the HTML"
# A group's own Discord server stands after its name on the community page, and only where the group has one (CONTENT-SV-50).
check gemenskap/index.html 'rel=noopener>Exempelgruppen</a> (<a href=https://discord.example/exempelgruppen class=ext target=_blank rel=noopener aria-label="Discord, Exempelgruppen">Discord</a>)' "gemenskap: the Discord of the group after its name"
n=$(grep -o 'aria-label="Discord, ' "$P/gemenskap/index.html" | wc -l); if [ "$n" = 1 ]; then echo "ok   gemenskap: no Discord for a group without one"; else echo "FAIL gemenskap: $n group Discord links, expected 1"; fail=1; fi
check en/community/index.html 'rel=noopener>Exempelgruppen</a> (<a href=https://discord.example/exempelgruppen class=ext target=_blank rel=noopener aria-label="Discord, Exempelgruppen">Discord</a>)' "en/community: the Discord of the group after its name"
n=$(grep -o 'aria-label="Discord, ' "$P/en/community/index.html" | wc -l); if [ "$n" = 1 ]; then echo "ok   en/community: no Discord for a group without one"; else echo "FAIL en/community: $n group Discord links, expected 1"; fail=1; fi
# Channels, groups and contact from the county (G13, G14).
check guider/kanaler/index.html '<tbody data-r-channels><tr><td><code data-r=test data-pagefind-ignore>#test-se-&lt;län></code>' "channels: a guide's table holds the county's test channel row"
check index.html '<ul data-r-groups=list><li><a href=https://example.org/chat' "groups: the footer list takes the county's groups, national chats after"
check kalmar/index.html '<ul data-r-groups=list><li data-r-item><a href=https://example.org/grupp class=ext target=_blank rel=noopener>Exempelgruppen</a>' "groups: a county page's footer lists its group"
n=$(grep -o '<p class=footer-title>Gemenskap</p>.*</ul>' "$P/kalmar/index.html" | grep -o 'href=https://example.org/chat ' | wc -l)
if [ "$n" = "1" ]; then echo "ok   footer: a group with the same address as a chat link is listed once (B-317)"; else echo "FAIL footer: example.org/chat listed $n times"; fail=1; fi
check bli-nodvard/index.html '<span data-r-groups=inline><a href=https://example.org/chat' "contact: shared pages name the national chats until a county is chosen"
# Proposed scopes (P2) and the solar guide's reference (G17).
check guider/regioner/index.html '<p class=lan-proposal data-r-proposal hidden>Regionen <code><span data-r=scope data-pagefind-ignore>' "proposal: the page has the hidden proposal line"
if grep -q 'data-r-proposal' "$P/guider/flasha-firmware/index.html"; then echo "FAIL proposal: a general guide carries the proposal line (B-342)"; fail=1; else echo "ok   proposal: not on a general guide"; fi
check guider/solnoder/index.html 'Jönköping som referens' "solar: the tables are labelled as the Jönköping reference"
check guider/solnoder/index.html 'href=/wizard/solcell/>Solcells' "solar: and point to the calculator"
# The header's county button (M5): a link to /lan/ without JavaScript, labelled with the county.
if sed -n '/<header/,/<\/header>/p' "$P/index.html" | grep -q '<a class=lan-toggle href=/lan/ data-lan-open aria-label="Region: Välj region"'; then echo "ok   header: the county button links /lan/"; else echo "FAIL header: no county button"; fail=1; fi
check kalmar/index.html '<span data-r=label>Kalmar</span>' "header: a county page's button names the county"
# The county modal (M6) is drawn by script only: no dialog in the HTML; its behaviour is checked in a browser.
if grep -q '<dialog' "$P/guider/regioner/index.html"; then echo "FAIL modal: a dialog is in the HTML"; fail=1; else echo "ok   modal: not in the HTML (crawlers and no-JS never see it)"; fi
check guider/regioner/index.html 'src=/js/lan/modal' "modal: the script is loaded"
check lan/pages.json '{"06":"https://example.org/egen-sida/","08":"/kalmar/","12":"/sk%C3%A5ne/"}' "function: /lan/pages.json maps each county to its page, an own-site one to its site (B-327)"
# Wanted places (Q6.6): a county page shows its own; the Sverige map every county's, named.
check kalmar/index.html 'data-wanted=.*"name":"Exempelberget","note":"högt läge mot havet"' "wanted: a county page's map has its places"
check index.html 'data-wanted=.*"name":"Exempelberget","note":"Kalmar: högt läge mot havet"' "wanted: the Sverige map has every county's, with the county's name"
if grep -q 'data-wanted=' "$P/skåne/index.html"; then echo "FAIL wanted: a county without places got some"; fail=1; else echo "ok   wanted: a county without places has none"; fi
# Outside-county marks on a county's map (P3): the map carries the county and the polygon file, and a
# small national script marks the nodes outside it; the shared map bundle is unchanged.
check kalmar/index.html 'data-lan-scb=08 data-geo=/se-lan\.' "outside: a county page's map names its county and the polygons"
check kalmar/index.html 'src=/js/lan/map-county' "outside: and loads the marking script"
check kalmar/index.html 'id=stats [^>]*data-lan-scb=08 data-geo=/se-lan\.[^>]*data-out-text="+ {n} i grannlänen"' "outside: the Nätet card counts nodes outside the county apart (B-330)"
if grep -q 'id=stats [^>]*data-lan-scb' "$P/index.html"; then echo "FAIL outside: the Sverige card splits by county"; fail=1; else echo "ok   outside: the Sverige card counts everything"; fi
if grep -q 'map-county' "$P/index.html"; then echo "FAIL outside: the Sverige map marks counties"; fail=1; else echo "ok   outside: the Sverige map marks nothing"; fi
# MeshMapper (G18, Q5.2): a county's own map linked under its map; no coverage layer nationally.
check kalmar/index.html 'map-mm">[^<]*<a href=https://example.org/meshmapper/' "meshmapper: a county page links the county's MeshMapper map"
if grep -q 'data-coverage=' "$P/kalmar/index.html" "$P/index.html"; then echo "FAIL meshmapper: a coverage layer nationally"; fail=1; else echo "ok   meshmapper: no coverage layer nationally"; fi
# The wizards follow the county (G15, G16, Q4.1, Q4.2): the selector's slot, all county shapes and
# the national script before the wizard's own; the neighbour box is there, hidden, to be filled.
check wizard/repeater-snabb/index.html '<div class=lan-wizard data-lan-wizard data-geo=' "wizards: the county selector's slot"
# UX-SV-15: the selector's shape is in the page, so filling it by script moves nothing.
check wizard/repeater-snabb/index.html '<select id=lan-wizard-select><option value>' "wizards: the selector is drawn before the script"
check wizard/repeater-snabb/index.html '<script type=application/json id=lan-shapes>{"01":' "wizards: all county shapes for the neighbour box"
if tr -d '\n' < "$P/wizard/repeater-snabb/index.html" | grep -q 'js/lan/wizard-county[^>]*></script>.*js/wizard/quick'; then echo "ok   wizards: the national script runs before the wizard's"; else echo "FAIL wizards: the national script is not before the wizard's"; fail=1; fi
check wizard/repeater-snabb/index.html '<div class=wz-neighbours hidden data-areas=\[\]' "wizards: the neighbour box waits, empty and hidden"
check wizard/repeater-guidad/index.html 'js/lan/wizard-county' "wizards: the guided wizard too"
check wizard/solcell/index.html 'js/lan/wizard-county' "wizards: the solar calculator starts on the county"
check wizard/companion/index.html '<code class=scope><span data-r=scope data-pagefind-ignore>se-&lt;län></span></code>' "wizards: the companion steps name the county's scope"
# Descriptions and structured data (G22): every national page has its own description.
check kalmar/index.html '<meta name=description content="MeshCore i Kalmar län: länets region se08' "seo: a county page's own description"
check kalmar/kom-igang/index.html '<meta name=description content="Kom igång med MeshCore i Kalmar län' "seo: a local page's own description"
check lan/index.html '<meta name=description content="MeshCore i Sveriges 21 län' "seo: /lan/ has its description"
check index.html '"@type":"Organization"[^}]*"name":"MeshCore Exempellandet"' "seo: the Organization is the site"
check kalmar/fragor/index.html '"position":2},{"@type":"ListItem","item":"https://national.example.org/kalmar/fragor/"' "seo: a local page's BreadcrumbList passes through its county (SEO-SV-31)"
check kalmar/fragor/index.html '"item":"https://national.example.org/kalmar/","name":"MeshCore i Kalmar län","position":2' "seo: the county is the local page's second crumb (SEO-SV-31)"
# Plausible (G23, Q6.5): the chosen county travels as the custom property lan.
check kalmar/index.html '<a href=/guider/regioner/>MeshCore-regioner</a>' "county page: links to the region guide by its name"
check en/kalmar/index.html '<a href=/en/guides/regions/>MeshCore regions</a>' "county page: the same in English"
check guider/regioner/index.html '<li>Länens sidor: .*<a href=[^>]*/kalmar/>Kalmar</a>' "region guide: names the counties, linked (SEO-SV-58)"
check en/guides/regions/index.html '<li>County pages: .*<a href=[^>]*/en/kalmar/>Kalmar</a>' "region guide: the same in English"
check index.html 'plausible.init({endpoint:"/p/event",customProperties:function(){return{lan:document.documentElement.getAttribute("data-lan")||"se"}}})' "analytics: every event carries the county as lan"
# The footer's link (G25): the county-data guide instead of "start a site for your region".
check index.html '<a href=https://example.org/county-data class=ext target=_blank rel=noopener>Bidra med uppgifter om ditt län</a>' "footer: the county-data guide is linked"
if sed -n '/<footer/,/<\/footer>/p' "$P/index.html" | grep -q 'egen-regional-sida'; then echo "FAIL footer: still invites a site of one's own"; fail=1; else echo "ok   footer: no start-a-site link"; fi
# Privacy (P8): the stored county is named; "inga kakor" is gone.
check integritet/index.html 'Sidan använder <strong>en kaka</strong>, <code class=nobreak>lan</code>' "privacy: the county cookie and storage are named"
if grep -q 'inga kakor</strong>' "$P/integritet/index.html"; then echo "FAIL privacy: still says no cookies"; fail=1; else echo "ok   privacy: no claim of no cookies"; fi
# Every channel table on the site, whatever page it is on (county pages, the wizard, the card), sits in its named
# region in the tab order, and there are tables in both languages.
all=$(grep -rho '<table class=channels-table>' "$P" | wc -l); en=$(grep -rho '<table class=channels-table>' "$P/en" | wc -l)
ok=$(grep -rho '<div class=table-wrap tabindex=0 role=region aria-label="[^"][^"]*"><table class=channels-table>' "$P" | wc -l)
if [ "$all" = "$ok" ] && [ "$en" -ge 5 ] && [ "$all" -ge $((en + 5)) ]; then echo "ok   channel tables: all $all on the site ($en English) are in a named region a keyboard reaches"; else echo "FAIL channel tables: $ok of $all on the site are in a named focusable region ($en English)"; fail=1; fi
# The poster (CONTENT-SV-52): on all seven pages in each language, with its size, language and who made it.
for l in "kom-igang bli-nodvard markagare guider/vad-ar-meshcore guider/snabbstart-companion guider/snabbstart-forsta-meddelandet guider/snabbstart-repeater|Infoblad om MeshCore</a> (PDF, 2 kB).*Tack till SH1ZLA" \
         "EN|Information sheet about MeshCore</a> (PDF, 2 kB).*in Swedish.*Thanks to SH1ZLA"; do
  want=${l#*|}; pages=${l%%|*}
  [ "$pages" != EN ] || pages=$(cd "$P" && grep -rl 'class=infoblad' en --include=index.html | sed 's|/index.html||')
  n=0; for p in $pages; do if grep -q "<p class=infoblad>.*<a href=/infoblad/exempel.pdf hreflang=sv type=application/pdf>$want" "$P/$p/index.html"; then n=$((n + 1)); else echo "     not on $p"; fi; done
  if [ "$n" = 7 ]; then echo "ok   poster: linked from 7 pages (${want%%</a>*})"; else echo "FAIL poster: $n of 7 pages (${want%%</a>*})"; fail=1; fi
done
exit $fail
