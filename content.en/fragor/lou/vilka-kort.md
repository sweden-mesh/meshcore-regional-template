---
title: "Which boards is lou available for?"
url: /en/faq/lou/which-boards/
category: lougrunder
weight: 50
date: 2026-11-21
lastmod: 2026-12-17
---

In lou-22:

| Base | Boards | File |
|---|---|---|
| Observer repeater (boards with Wi-Fi, ESP32) | 33 | `asarrc` |
| Ordinary MeshCore repeater | 98 | `asarrc`; the four STM32WLE5 boards `asar` and `asrc` |
| Companion | 90 | one file with Bluetooth and USB |

lou is built for repeaters and companions, not for room servers or sensors.
[The firmware picker]({{< param "firmware.picker" >}}) shows what exists for your board.

From lou-20 remote control also exists for the boards without Wi-Fi. The four STM32WLE5 boards
(Wio-E5, Wio-E5 mini, RAK3172, Tiny Relay) have no file with everything, because it does not fit the
board's flash. Wio-E5 mini gets `asar` only. LilyGo T-Lora V2.1-1.6, Station G2 and Station G3 get
no lou companion for the same reason.
