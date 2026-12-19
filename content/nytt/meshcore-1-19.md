---
title: "MeshCore 1.19"
description: "MeshCore 1.19 (3 december 2026) på svenska: ett läslösenord för repeatrar, nya GPS-kommandon, rättningar för kvittenser och administratörer, och två nya kort."
date: 2026-12-03
lastmod: 2026-12-19
group: meshcore
release: {product: meshcore, version: "1.19.0"}
checkedFirmware: "1.19"
checkedOn: 2026-12-03
---

MeshCore 1.19 kom den 3 december 2026, för companion, repeater och room server [^rel]. Uppdatera
från [webbflashern]({{< param "firmware.flasher" >}}); se [Välj och flasha
firmware](../../guider/flasha-firmware/). Inget i versionen ändrar hur regionerna fungerar.

## För dig med en repeater

- **Ett läslösenord.** `set ro.password <lösenord>` ger ett tredje lösenord, bredvid
  administratörens och gästens. Den som loggar in med det får läsa alla mätvärden men inte ändra
  något [^blog] [^cli]. Inloggningen sparas inte i repeatern: byter du lösenordet upphör rätten vid
  nästa omstart. Tomt lösenord, som är standard, stänger av läsinloggningen.
- **En administratör kunde skrivas över** när listan över klienter var full av administratörer.
  Det är rättat [^blog].
- **Kvittenser som gick med flood** kunde hindra ett nytt försök längs vägen. Det är rättat
  [^blog].
- **Nya GPS-kommandon** för kort med GPS: `gps period <tid>` slår på mottagaren med jämna
  mellanrum i stället för hela tiden, `gps once` hämtar en position nu, och `gps fix` visar den
  senaste [^cli]. Det sparar ström på en [solnod](../../guider/solnoder/). Kommandona skrivs i
  [USB-konsolen](../../guider/usb-konsol/).
- **GPS-tid och datum kontrolleras** innan klockan ställs efter dem [^blog].

## För dig med en companion

- **Koordinater visas först när GPS:en har en position** [^blog].
- **En prenumeration på mätvärden kan följa en nod som rör sig**, med hjälp av dess GPS [^blog].
- **På kort med skärm:** en klocka med datum på små skärmar (128 × 64), och joysticken går att
  låsa med ett dubbeltryck på menyknappen [^blog].

## För dig med en room server

- **Rummet kan skriva själv.** `room.post <text>` lägger ett inlägg med room servern som
  avsändare [^cli].

## Nya kort

Waveshare ESP32-C3 Zero och Heltec MeshPocket V2 [^blog]. Versionen har också rättningar för Xiao
ESP32-S3 med Wio-radio (USB-porten), Heltec T096 och ThinkNode M1 och M6.

## lou

lou-22, som kom den 16 december 2026, bygger på MeshCore 1.19.0. Se [lou-22](../lou-22/).

## Källor

[^rel]: MeshCore, [versionerna på GitHub](https://github.com/meshcore-dev/MeshCore/releases): repeater-, companion- och room server-v1.19.0.
[^blog]: MeshCore, [Release v1.19.0](https://blog.meshcore.io/2026/12/03/release-1-19-0), 3 december 2026.
[^cli]: MeshCore, [CLI commands](https://github.com/meshcore-dev/MeshCore/blob/repeater-v1.19.0/docs/cli_commands.md), version 1.19.0.
