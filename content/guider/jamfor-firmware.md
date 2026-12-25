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
källkod, läst den 24 december 2026. Vi har inte provkört alla. Vi som skriver här gör också lou.

|  | MeshCore | lou | Observer | EasySkyMesh | ZephCore |
|---|---|---|---|---|---|
| **Version** | 1.19.0, 3 december 2026 | lou-22, 16 december 2026 | 1.19.0.3 | PowerSaving 19, 17 december 2026 | 1.19.1, 16 december 2026 |
| **Bygger på** | – | MeshCore 1.19.0 och Observer | MeshCore 1.19.0 | MeshCore 1.19 | Egen kod på Zephyr som följer MeshCore |
| **Typer av noder** | Repeater, companion, room server. Sensor bygger du själv | Repeater, companion | Repeater, room server. Companion finns som tidig testversion | Repeater, companion, room server, sensor | Repeater, companion. Room server, sensor och en som länkar ihop två nät bygger du själv |
| **Kort** | nRF52, ESP32, RP2040, STM32 | 99 kortvarianter för repeater, 90 för companion | 32 ESP32-kort med wifi, och 2 testkort med bara Ethernet | nRF52, ESP32, RP2040, STM32 | 40 kort, mest nRF52 och ESP32 |
| **Processorn sover mellan paketen** | Ja, `powersaving on` | Som MeshCore, men inte i filerna med Observer | Nej | Ja, på nRF52 och ESP32. På från början vid ny installation | Ja, på från början på de kort som klarar det |
| **Radion sover mellan lyssningarna** | Nej | Nej | Nej | Ja, på från början vid ny installation | Ja, `set rxduty 1`. Av från början |
| **GPS:en vilar mellan mätningarna** | Ja, om du ställer in det, till exempel `gps period 1d`. Annars är den på hela tiden när du har slagit på den. Av från början | Som MeshCore | Som MeshCore | Ja, den vaknar en gång om dygnet när du har slagit på den, vid ny installation. Av från början | Ja, den vaknar varannan dag. På från början |
| **Lågt batteri** | Heltec RC52, T1 och Tower V2 samt Muzi Base väntar med att starta tills batteriet har laddats. Inget för andra kort | Slutar skicka vidare vid 3,40 V, börjar igen vid 3,70 V. På från början | Inget eget | Slutar skicka vidare vid en gräns du väljer. Av från början | Inget eget för repeatrar |
| **Uppdatera utan kabel** | På plats, med Bluetooth eller kortets eget wifi | Som MeshCore. Med wifi också över internet, av sig själv om du vill | På plats med wifi, eller över internet med `ota update` | Som MeshCore | På plats, med Bluetooth eller kortets eget wifi |
| **Rapporterar till kartan** | Nej | Ja, i filerna med Observer | Ja, till upp till 6 servrar | Nej | Ja, på ESP32, men du måste bygga filen själv |
| **Svarar på `test`** | Nej | Ja, `set autoreply on` | Nej | Nej | Nej |
| **Styra på distans** | Inloggning över meshen | Dessutom kommandon signerade med din nyckel, över internet eller meshen | Dessutom en webbsida på ditt eget nät | Inloggning över meshen | Inloggning över meshen |
| **Talar själv om vilken region companions ska använda** | Nej, svarar bara på frågan vilka regioner den har | Ja | Som MeshCore | Som MeshCore | Som MeshCore |
| **Egna regler för vad som skickas vidare** | Regioner och hoppgräns | Dessutom upp till 8 filterregler | Som MeshCore | Dessutom filterregler i två uppsättningar | Dessutom ett filter mot frågor som aldrig får svar |

## Bra att veta innan du byter

- **ZephCore:** inställningarna följer inte med när du byter till eller från MeshCore. Skriv upp dem först.
- **EasySkyMesh:** uppgraderar du från en äldre version slår du själv på strömsparläget. På vissa
  ESP32-kort slutar USB-porten svara när repeatern sover.
- **lou:** fyra små STM32-kort får inte plats med allt, se [varianterna](../firmware-lou/#varianterna).
  Strömsparläget för radion finns inte i lou-22.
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
