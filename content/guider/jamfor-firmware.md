---
title: "Jämför firmware för MeshCore"
seoTitle: "Jämför MeshCore-firmware: lou, Observer, EasySkyMesh"
description: "Vad skiljer MeshCores egen firmware, lou, Observer, EasySkyMesh och ZephCore åt? En tabell med strömsparläge, uppdatering, rapporter till kartan och fjärrstyrning."
weight: 46
group: repeater
wideTables: true
stickyNames: true
date: 2026-12-24
lastmod: 2026-12-25
---

Alla fem fungerar i samma nät. Är du osäker, ta MeshCores egen: den finns för fler än hundra
kortvarianter, och de andra bygger på den eller följer den.

Välj något annat när du behöver just det:

- **Repeater på sol eller batteri:** EasySkyMesh låter både processorn och radion sova från början.
- **Repeater med wifi som rapporterar till kartan:** Observer eller lou.
- **Styra repeatern på distans med egen nyckel, eller svara på `test`:** lou.

Tabellen gäller repeatrar om inget annat står. Den bygger på projektens egen dokumentation och
källkod, läst den 24 och 25 december 2026. För lou-24 gäller den testversionen lou-24rc95. Vi har inte provkört alla. Vi som skriver här gör också lou.

{{< firmware-table >}}

## Bra att veta innan du byter

- **ZephCore:** inställningarna följer inte med när du byter till eller från MeshCore. Skriv upp dem först.
- **EasySkyMesh:** uppgraderar du från en äldre version slår du själv på strömsparläget. På vissa
  ESP32-kort slutar USB-porten svara när repeatern sover.
- **lou:** fyra små STM32-kort får inte plats med allt, se [varianterna](../firmware-lou/#varianterna).
  Strömsparläget för radion är av från början.
- **GPS på RAK4631:** i MeshCores och lous vanliga filer har GPS-modulen RAK12501 ström även när den vilar.
- **Observer:** nästan bara för kort med wifi, och wifi drar mycket mer än radion. Den passar där det finns el.

## Fler

- [openHop Repeater](https://github.com/openhop-dev/openhop_repeater) är en repeater för Raspberry Pi
  och andra Linuxdatorer, med webbsida för inställningar och statistik.
- [wadamesh](https://github.com/ALLFATHER-BV/wadamesh) är för companions med pekskärm, som T-Deck,
  med karta och chatt direkt på enheten.
- [jhueberts MeshCore](https://github.com/jhuebert/MeshCore) är en repeaterversion med bland annat
  filterregler och uppdatering över meshen.

## Hämta

[MeshCore](https://flasher.meshcore.io) · [lou]({{< param "firmware.picker" >}}) ·
[Observer](https://observer.gessaman.com) · [EasySkyMesh](https://easyskymesh.com) ·
[ZephCore](https://zephcore.meshcore.dev)

Ser du ett fel i tabellen? [Skriv ett ärende på GitHub](https://github.com/sweden-mesh/meshcore-regional-template/issues).
