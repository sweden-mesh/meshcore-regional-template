---
title: "Can a repeater with Wi-Fi pass commands on to one without?"
url: /en/faq/lou/relay/
category: loufjarr
weight: 255
date: 2026-11-30
lastmod: 2026-12-19
---

Yes, from lou-20. An Observer repeater with remote control can be a relay: it takes your command
over the internet, sends it over radio to your repeater without Wi-Fi and sends the answer back. The relay cannot read the command or the answer, and never runs what it passes on
itself.

From lou-21 the relay passes on commands for anyone from the start (`any`): its owner's and, within
a cap, other owners'. So someone else's Observer can carry your commands too. `set relay own` makes
it pass on its owner's only, and `set relay off` turns it off. It
sends one command at a time and has a fixed airtime budget, so a command may go unanswered for a
while. Wait a few minutes and send it again.

How the relay works, and its budget, is in [The relay](../../guider/firmware-lou/#reläet).
