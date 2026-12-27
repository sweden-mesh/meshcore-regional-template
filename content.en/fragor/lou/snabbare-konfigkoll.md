---
title: "Why is the config check over the mesh faster with lou?"
url: /en/faq/lou/faster-config-check/
category: lougrunder
weight: 45
date: 2026-12-29
lastmod: 2026-12-29
---

From lou-24 the repeater answers with all its settings at once. Ordinary MeshCore has no such command, so
there the config check asks for one setting at a time.

| | Ordinary MeshCore | lou-24 and later |
|---|---|---|
| Questions over the radio | 14 | 2, or a few more when there are many settings |
| Time on the air, without the login | about 19 seconds | about 6 seconds |

The times are the config check's own estimate for a repeater your companion reaches directly. We
measured 5.9 seconds for a quick check of a test repeater with lou-24.

Every question and every answer can get lost on the way. With fewer transmissions there are fewer that can
fail, and the others on the mesh get more room.

The check is the same in both cases, and a repeater with ordinary MeshCore can be checked just as well. It
only takes longer. With a USB cable it is quick whatever the firmware.

A few small boards, and the Station G2 and G3 without Observer, have a lou file without this command, because it does not fit. The config check then
asks as usual. The [firmware selector]({{< param "firmware.picker" >}}) shows what the file for your board
leaves out, and it is where you get lou. A repeater with Wi-Fi that already runs lou is updated with
`ota update`.
