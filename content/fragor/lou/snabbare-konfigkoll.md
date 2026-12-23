---
title: "Varför går Konfigkollen över meshen fortare med lou?"
category: lougrunder
weight: 45
date: 2026-12-26
lastmod: 2026-12-26
---

Från lou-24 svarar repeatern med alla inställningar på en gång. Vanlig MeshCore har inget sådant
kommando, så där frågar Konfigkollen efter en inställning i taget.

| | Vanlig MeshCore | lou-24 och senare |
|---|---|---|
| Frågor över radio | 14 | 2, eller några till när inställningarna är många |
| Sändningstid, inloggningen inräknad | omkring 19 sekunder | omkring 6 sekunder |

Tiderna är Konfigkollens egen beräkning för en repeater som din companion når direkt. En
snabbkoll av en testrepeater med lou-24 mätte vi till 5,9 sekunder.

Varje fråga och varje svar kan försvinna på vägen. Med färre sändningar är det färre som kan gå fel, och
de andra i nätet får mer plats.

Kontrollen är densamma i båda fallen, och en repeater med vanlig MeshCore går lika bra att kolla. Det tar
bara längre tid. Med en USB-kabel går det fort oavsett firmware.

Några små kort har en lou-fil utan det här kommandot, för att det inte får plats. Då frågar Konfigkollen
som vanligt. [Firmwareväljaren]({{< param "firmware.picker" >}}) visar vad filen till ditt kort saknar.
Där hämtar du också lou. En repeater med wifi som redan har lou uppdaterar du med `ota update`.
