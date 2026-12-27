---
title: "Which boards is lou available for?"
url: /en/faq/lou/which-boards/
category: lougrunder
weight: 50
date: 2026-11-21
lastmod: 2026-12-23
---

In lou-24:

| Base | Boards | File |
|---|---|---|
| Observer repeater (boards with Wi-Fi, ESP32) | 34 | `asarrc` |
| Ordinary MeshCore repeater | 98 | `asarrc`; on seven boards several files with different combinations |
| Companion | 90 | one file with Bluetooth and USB |

lou is built for repeaters and companions, not for room servers or sensors.
[The firmware picker]({{< param "firmware.picker" >}}) shows what exists for your board.

From lou-20 remote control also exists for the boards without Wi-Fi, except the Wio-E5 mini. The four STM32WLE5 boards
(Wio-E5, Wio-E5 mini, RAK3172, Tiny Relay) have no file with everything, because it does not fit the
board's flash. The same goes for three ESP32-C3 boards: Xiao C3, and Tenstar C3 with SX1262 or SX1268.
From lou-24 these seven boards get several files with different combinations of features. LilyGo T-Lora
V2.1-1.6, Station G2 and Station G3 get no lou companion for the same reason.
