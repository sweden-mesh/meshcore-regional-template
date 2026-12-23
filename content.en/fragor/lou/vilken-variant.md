---
title: "Which variant should I choose?"
url: /en/faq/lou/which-variant/
category: lougrunder
weight: 60
date: 2026-11-21
lastmod: 2026-12-23
---

The variant is in the file name and in what `ver` answers.

Almost every repeater takes `asarrc`, with auto-scope (`as`), auto-reply (`ar`) and remote control
(`rc`). Each part is off until you turn it on.

On a few boards not everything fits: Xiao C3, Tenstar C3, Wio-E5, Wio-E5 mini, RAK3172 and Tiny
Relay. From lou-24 there are several files with different combinations, for example `asar` for auto-scope
and auto-reply. Some of the files also lack smaller parts. Choose the board in [the firmware picker]({{< param "firmware.picker" >}}) and it
shows which features go together and what the file lacks. To change features later, you flash another file.

A repeater with Wi-Fi takes the Observer variant, so that it also shows on the map.
