---
title: "Var finns källkoden och versionerna?"
category: louinstall
weight: 340
date: 2026-11-21
lastmod: 2026-12-29
---

Källkoden finns i ett repo per grundfirmware: [MeshCore-lou-core](https://github.com/sweden-mesh/MeshCore-lou-core) (utan wifi),
[MeshCore-lou-observer](https://github.com/sweden-mesh/MeshCore-lou-observer) och [MeshCore-lou-gdpr](https://github.com/sweden-mesh/MeshCore-lou-gdpr). Koden de delar och dokumentationen finns i
[lou-lib](https://github.com/sweden-mesh/lou-lib/tree/main/docs).

Versionerna finns i de två första från och med lou-24. De till och med lou-22 finns på
[github.com/sweden-mesh/MeshCore-lou](https://github.com/sweden-mesh/MeshCore-lou/releases). Varje version har en lista över alla
filer och vad som ändrats. Filnamnet säger vad filen är, till exempel
`...-esp32s3-v1.19.0-lou-24-asarrc-...`: kretsen, MeshCore-versionen, lou-versionen och varianten.

En ny version släpps högst en gång i månaden, så att nätet inte behöver flashas om i onödan.
