---
title: "Webbläsaren hittar ingen port"
description: "Listan med enheter är tom när du ska flasha MeshCore, eller radion syns inte i den: kabeln, webbläsaren, flashläget eller drivrutinen."
category: flasha
weight: 30
date: 2026-11-13
lastmod: 2026-12-23
---

## Troliga orsaker

1. **Kabeln laddar bara.** Många USB-kablar har inga dataledare.
2. **Webbläsaren saknar Web Serial.** Chrome och Edge på dator har det, och Firefox på dator från
   version 151. Safari har det inte.
3. **Radion är inte i flashläge**, eller en annan flik eller ett annat program har porten öppen.
4. På Windows: **drivrutin saknas** för kortets USB-krets (CP210x eller CH340 på äldre kort).

## Åtgärda

1. Byt till en kabel som du vet för över data, och prova en annan USB-port direkt i datorn.
2. Använd Chrome eller Edge på en dator, eller Firefox 151 eller senare.
3. Stäng andra flikar med flasher eller konsol, och program som kan ha porten öppen.
4. ESP32: håll in **BOOT**, tryck kort på **RST** och släpp **BOOT**. nRF52: dubbelklicka på
   **RST** så att radion syns som en USB-enhet.
5. Visar Enhetshanteraren en okänd enhet: installera drivrutinen för CP210x eller CH340 från
   tillverkaren.

## Så vet du att det fungerar

Radion syns i listan när du klickar på *Connect*, och försvinner när du drar ur kabeln.
