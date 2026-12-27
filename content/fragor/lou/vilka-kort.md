---
title: "Vilka kort finns lou för?"
category: lougrunder
weight: 50
date: 2026-11-21
lastmod: 2026-12-23
---

I lou-24:

| Grund | Kort | Fil |
|---|---|---|
| Observer-repeater (kort med wifi, ESP32) | 34 | `asarrc` |
| Vanlig MeshCore-repeater | 98 | `asarrc`; på sju kort flera filer med olika kombinationer |
| Companion | 90 | en fil med Bluetooth och USB |

lou byggs för repeatrar och companions, inte för room server eller sensorer.
[Firmwareväljaren]({{< param "firmware.picker" >}}) visar vad som finns för just ditt kort.

Från lou-20 finns fjärrstyrning också för korten utan wifi, utom Wio-E5 mini. De fyra STM32WLE5-korten (Wio-E5,
Wio-E5 mini, RAK3172, Tiny Relay) har ingen fil med allt, eftersom den inte får plats i kortets minne.
Det gäller också tre ESP32-C3-kort: Xiao C3 och Tenstar C3 med SX1262 eller SX1268. Från lou-24 får de
sju korten flera filer med olika kombinationer av funktioner. LilyGo T-Lora V2.1-1.6, Station G2 och Station G3 får ingen
lou-companion av samma skäl.
