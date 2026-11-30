---
title: "Can anyone else read my commands?"
url: /en/faq/lou/can-anyone-read/
category: loufjarr
weight: 240
date: 2026-11-21
lastmod: 2026-11-30
---

No. In lou-20 no region is left in remote control and there is no command to all at once.
Everything is encrypted to the owner, and the server cannot see which repeaters have the same
owner. When the command goes through a [relay](../../guider/firmware-lou/#reläet), the relay cannot
read it either.

In lou-18 and older a command to a single repeater, and its answer, was encrypted between you and
the repeater. The server saw which repeater the command was for and which region it belonged to,
but not what it said. A command to every repeater in a region was signed but readable.
