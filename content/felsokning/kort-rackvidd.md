---
title: "Räckvidden är mycket kortare än väntat"
description: "Når radion bara några hundra meter? Oftast är det placeringen, antennen eller kroppen runt radion. Så kontrollerar och förbättrar du räckvidden."
category: radio
weight: 20
date: 2026-11-13
lastmod: 2026-12-22
---

## Troliga orsaker

1. **Placeringen.** Höjd betyder mest: en antenn på marken eller inomhus når en bråkdel av vad
   den gör på taket.
2. **Antennen**: fel band, dålig kontakt i kontakten, eller en liten medföljande antenn.
3. **Kroppen och omgivningen**: en radio i fickan eller bakom metall tappar mycket.
4. Sändeffekten är låg inställd.
5. **Mottagarförstärkningen är av**, till exempel efter en uppgradering till firmware 1.14.1 utan att
   flashminnet raderades. Radion hör då svaga signaler sämre.

## Kontrollera

```sh {title="Konsol"}
get tx
get radio
get radio.rxgain
```

## Åtgärda

1. Flytta antennen högre och fritt från väggar och metall.
2. Byt till en antenn för 868 MHz med bra kontakt; skruva åt kontakten för hand.
3. Kontrollera sändeffekten med `get tx`. Höj den bara om radion är byggd för det, och aldrig
   över vad bandet tillåter (500 mW ERP på 869,4–869,65 MHz).
4. Svarar `get radio.rxgain` `off`: skicka `set radio.rxgain on`, utom på Station G2 och G3, där
   den ska vara av. Svarar radion `Error: unsupported` har den ingen förstärkning att slå på. Se
   [Mottagarförstärkning](../../guider/repeater/#mottagarförstärkning).

## Så vet du att det fungerar

Fler grannar i `neighbors`, och bättre SNR på dem du redan hörde. `get radio.rxgain` svarar `on`.
