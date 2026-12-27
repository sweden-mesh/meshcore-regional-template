---
title: "Where are the source code and the releases?"
url: /en/faq/lou/source/
category: louinstall
weight: 340
date: 2026-11-21
lastmod: 2026-12-29
---

The source code is in one repository per base firmware: [MeshCore-lou-core](https://github.com/sweden-mesh/MeshCore-lou-core) (without Wi-Fi),
[MeshCore-lou-observer](https://github.com/sweden-mesh/MeshCore-lou-observer) and [MeshCore-lou-gdpr](https://github.com/sweden-mesh/MeshCore-lou-gdpr). The code they share and the documentation are in
[lou-lib](https://github.com/sweden-mesh/lou-lib/tree/main/docs).

The releases are in the first two from lou-24 on. Those up to lou-22 are at
[github.com/sweden-mesh/MeshCore-lou](https://github.com/sweden-mesh/MeshCore-lou/releases). Every release lists all its files and
what changed. The file name says what the file is, for example
`...-esp32s3-v1.19.0-lou-24-asarrc-...`: the chip, the MeshCore version, the lou version and the
variant.

A new version is released at most once a month, so that the mesh does not have to be re-flashed
needlessly.
