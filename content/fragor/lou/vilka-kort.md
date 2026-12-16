---
title: "Vilka kort finns lou för?"
category: lougrunder
weight: 50
date: 2026-11-21
lastmod: 2026-12-17
---

I lou-22:

| Grund | Kort | Fil |
|---|---|---|
| Observer-repeater (kort med wifi, ESP32) | 33 | `asarrc` |
| Vanlig MeshCore-repeater | 98 | `asarrc`; de fyra STM32WLE5-korten `asar` och `asrc` |
| Companion | 90 | en fil med Bluetooth och USB |

lou byggs för repeatrar och companions, inte för room server eller sensorer.
[Firmwareväljaren]({{< param "firmware.picker" >}}) visar vad som finns för just ditt kort.

Från lou-20 finns fjärrstyrning också för korten utan wifi. De fyra STM32WLE5-korten (Wio-E5,
Wio-E5 mini, RAK3172, Tiny Relay) har ingen fil med allt, eftersom den inte får plats i kortets minne.
Wio-E5 mini får bara `asar`. LilyGo T-Lora V2.1-1.6, Station G2 och Station G3 får ingen
lou-companion av samma skäl.
