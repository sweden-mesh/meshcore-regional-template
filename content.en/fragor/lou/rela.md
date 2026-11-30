---
title: "Can a repeater with Wi-Fi pass commands on to one without?"
url: /en/faq/lou/relay/
category: loufjarr
weight: 255
date: 2026-11-30
lastmod: 2026-11-30
---

Yes, from lou-20. One of your Observer repeaters with remote control can be a relay: it takes your
command over the internet, sends it over radio to one of your repeaters without Wi-Fi and sends the
answer back. The relay cannot read the command or the answer, and never runs what it passes on
itself.

The relay is on from the start, for its owner only, and is turned off with `set relay off`. It
sends one command at a time and has a fixed airtime budget, so a command may go unanswered for a
while. Wait a few minutes and send it again.

How the relay works, and its budget, is in [The relay](../../guider/firmware-lou/#reläet).
