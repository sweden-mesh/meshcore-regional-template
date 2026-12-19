---
title: "What is remote control?"
url: /en/faq/lou/what-remote-control-is/
category: loufjarr
weight: 210
date: 2026-11-21
lastmod: 2026-12-19
---

A way for the owner to read and change settings on their repeater without travelling to it. You
send commands with the tool mccontrol, [in the browser](https://mccontrol.meshcoresverige.se) or as
a [program](https://github.com/sweden-mesh/mccontrol-cli). They travel over the internet to the
repeater's Wi-Fi, or over radio to a repeater without Wi-Fi.

You can [try mccontrol with invented nodes](https://mccontrol.meshcoresverige.se/?demo=1) with no key
and no repeater of your own. Nothing is sent.

It is built so that a setting can be changed on a repeater that sits in a mast. How to turn it on
is in [Special firmware lou](../../guider/firmware-lou/).

Something does not work? Under **Setup** in mccontrol, the **Debug report** tab makes a report to
send with your question. It shows what the browser knows about each node, the relay's own verdicts,
the latest commands and a log. Keys appear only as a short code that cannot be turned back into the
key, and passwords, Wi-Fi names and positions are hidden. The log is kept sealed with your key, and
mccontrol never sends it. Read the report before you send it.
