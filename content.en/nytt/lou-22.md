---
title: "lou-22"
description: "lou-22 (16 December 2026): MeshCore 1.19, repeaters that tell companions which region to use, one file per board and a lou companion."
url: /en/news/lou-22/
group: lou
date: 2026-12-17
lastmod: 2026-12-19
checkedOn: 2026-12-17
---

lou-22 came out on 16 December 2026 [^rel]. lou is firmware from sweden-mesh that adds auto-reply
and remote control to MeshCore; see [The lou firmware](../../guider/firmware-lou/). lou-22 is built
on MeshCore 1.19 and brings three new things.

## The repeater tells companions which region to use

Set the region once on the repeater with `region client-default se`. Use the country's `se`, not
the county's region: with the county's region, replies to direct messages stop at the county border.
The county stays as the repeater's `region home`. The repeater then answers
companions that ask, and sends a short beacon every 10 minutes (`region beacon <minutes>`, 5 to
1440, 0 = off). When it already hears two beacons for the same region in an interval it skips its
turn, so a dense area carries no more traffic. A repeater with no setting sends nothing new.

A companion on lou-22 learns the region from the repeaters around it, also on the move. It is on
from the start unless you chose a default region in the app yourself. More on regions:
[The repeater tells the region](../../guider/regioner/#repeatern-talar-om-regionen-lou-22).

## One file per board

Auto-scope, auto-reply and remote control are now in one file, `asarrc`. Each part is off until a
setting switches it on. Wio-E5, RAK3172 and Tiny Relay get `asar` and `asrc` instead, and Wio-E5
mini `asar` only, as not everything fits.

## A lou companion

For the first time lou exists for companions, with Bluetooth and USB in one file. It speaks the stock
MeshCore protocol, so every app works with it. Besides the region above:

- waiting messages are kept across a dropped link and a power-off;
- it powers off at a low battery voltage (3.30 V) and warns from 3.50 V;
- an alarm on `#sos` with position and battery, sent only when you send it with `sos`.

Three boards get no lou companion because it does not fit: LilyGo T-Lora V2.1-1.6, Station G2 and
Station G3.

## How to update

- **A repeater with `ota.auto on`** takes lou-22 by itself at its next check.
- **With `ota.auto off`:** type `ota check`, then `ota update` in the console.
- **A companion** is flashed by cable. Get the file from the [firmware picker]({{< param "firmware.picker" >}}).
  Flashing a companion over a repeater drops the repeater's own settings: note them first.

Power saving has not been measured yet. Leave `power` off unless you are testing it.

## Sources

[^rel]: sweden-mesh, [v1.19.0-lou-22 on GitHub](https://github.com/sweden-mesh/MeshCore-lou/releases/tag/v1.19.0-lou-22), 16 December 2026.
