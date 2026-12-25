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
documentation and source code, read on 24 December 2026. We have not run all of them. We who write
this also make lou.

|  | MeshCore | lou | Observer | EasySkyMesh | ZephCore |
|---|---|---|---|---|---|
| **Version** | 1.19.0, 3 December 2026 | lou-22, 16 December 2026 | 1.19.0.3 | PowerSaving 19, 17 December 2026 | 1.19.1, 16 December 2026 |
| **Built on** | – | MeshCore 1.19.0 and Observer | MeshCore 1.19.0 | MeshCore 1.19 | Its own code on Zephyr that follows MeshCore |
| **Kinds of nodes** | Repeater, companion, room server. Sensor you build yourself | Repeater, companion | Repeater, room server. Companion as an early test version | Repeater, companion, room server, sensor | Repeater, companion. Room server, sensor and one that joins two meshes you build yourself |
| **Boards** | nRF52, ESP32, RP2040, STM32 | 99 board variants for repeaters, 90 for companions | 32 ESP32 boards with Wi-Fi, and 2 test boards with Ethernet only | nRF52, ESP32, RP2040, STM32 | 40 boards, mostly nRF52 and ESP32 |
| **The processor sleeps between packets** | Yes, `powersaving on` | As MeshCore, but not in the files with Observer | No | Yes, on nRF52 and ESP32. On from the start in a new installation | Yes, on from the start on the boards that can |
| **The radio sleeps between listening windows** | No | No | No | Yes, on from the start in a new installation | Yes, `set rxduty 1`. Off from the start |
| **The GPS rests between fixes** | Yes, if you set it, for example `gps period 1d`. Otherwise it stays on all the time once you have switched it on. Off from the start | As MeshCore | As MeshCore | Yes, it wakes once a day when you have switched it on, in a new installation. Off from the start | Yes, it wakes every other day. On from the start |
| **Low battery** | The Heltec RC52, T1 and Tower V2 and the Muzi Base wait to start until the battery has charged. Nothing for other boards | Stops forwarding at 3.40 V, starts again at 3.70 V. On from the start | Nothing of its own | Stops forwarding at a limit you choose. Off from the start | Nothing of its own for repeaters |
| **Updating without a cable** | On site, by Bluetooth or the board's own Wi-Fi | As MeshCore. With Wi-Fi also over the internet, by itself if you want | On site by Wi-Fi, or over the internet with `ota update` | As MeshCore | On site, by Bluetooth or the board's own Wi-Fi |
| **Reports to the map** | No | Yes, in the files with Observer | Yes, to up to 6 servers | No | Yes, on ESP32, but you have to build the file yourself |
| **Answers `test`** | No | Yes, `set autoreply on` | No | No | No |
| **Remote control** | Login over the mesh | Also commands signed with your key, over the internet or the mesh | Also a web page on your own network | Login over the mesh | Login over the mesh |
| **Tells companions by itself which region to use** | No, only answers when asked which regions it has | Yes | As MeshCore | As MeshCore | As MeshCore |
| **Your own rules for what is forwarded** | Regions and a hop limit | Also up to 8 filter rules | As MeshCore | Also filter rules in two sets | Also a filter for requests that never get an answer |

## Good to know before you switch

- **ZephCore:** the settings do not follow when you switch to or from MeshCore. Write them down first.
- **EasySkyMesh:** if you upgrade from an older version, you switch power saving on yourself. On some
  ESP32 boards the USB port stops answering while the repeater sleeps.
- **lou:** four small STM32 boards do not have room for everything, see [the variants](../firmware-lou/#varianterna).
  Power saving for the radio is not in lou-22.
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
