---
title: "Compare firmware for MeshCore"
seoTitle: "Compare MeshCore firmware: lou, Observer, EasySkyMesh"
description: "How do MeshCore's own firmware, lou, Observer, EasySkyMesh and ZephCore differ? One table with power saving, updates, reports to the map and remote control."
url: /en/guides/compare-firmware/
weight: 46
group: repeater
wideTables: true
stickyNames: true
date: 2026-12-24
lastmod: 2026-12-25
---

All five work in the same mesh. If you are unsure, take MeshCore's own: it exists for more than a
hundred board variants, and the others build on it or follow it.

Choose another one when you need exactly this:

- **A repeater on solar or battery:** EasySkyMesh lets both the processor and the radio sleep from the start.
- **A repeater with Wi-Fi that reports to the map:** Observer or lou.
- **Controlling the repeater remotely with your own key, or answering `test`:** lou.

The table is about repeaters unless it says otherwise. It is based on the projects' own
documentation and source code, read on 24 and 25 December 2026. For lou-24 it covers the test version lou-24rc95. We have not run all of them. We who write
this also make lou.

{{< firmware-table >}}

## Good to know before you switch

- **ZephCore:** the settings do not follow when you switch to or from MeshCore. Write them down first.
- **EasySkyMesh:** if you upgrade from an older version, you switch power saving on yourself. On some
  ESP32 boards the USB port stops answering while the repeater sleeps.
- **lou:** four small STM32 boards do not have room for everything, see [the variants](../firmware-lou/#varianterna).
  Power saving for the radio is off from the start.
- **GPS on the RAK4631:** in MeshCore's and lou's standard files, the GPS module RAK12501 stays powered even when it rests.
- **Observer:** almost only for boards with Wi-Fi, and Wi-Fi draws much more than the radio. It suits a place with mains power.

## More

- [openHop Repeater](https://github.com/openhop-dev/openhop_repeater) is a repeater for the Raspberry Pi
  and other Linux computers, with a web page for settings and statistics.
- [wadamesh](https://github.com/ALLFATHER-BV/wadamesh) is for companions with a touch screen, such as the
  T-Deck, with map and chat on the device itself.
- [jhuebert's MeshCore](https://github.com/jhuebert/MeshCore) is a repeater version with filter rules and
  updates over the mesh, among other things.

## Download

[MeshCore](https://flasher.meshcore.io) · [lou]({{< param "firmware.picker" >}}) ·
[Observer](https://observer.gessaman.com) · [EasySkyMesh](https://easyskymesh.com) ·
[ZephCore](https://zephcore.meshcore.dev)

Is something in the table wrong? [Open an issue on GitHub](https://github.com/sweden-mesh/meshcore-regional-template/issues).
