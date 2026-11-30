---
title: "Beacon 2.3"
description: "Beacon 2.3 på svenska: kartservern kan läsa batteri, temperatur och sensorer från repeatrar genom observatörer, och larma när en repeater tystnar."
group: beacon
release: {product: beacon, version: "2.3.4"}
date: 2026-11-30
lastmod: 2026-11-30
checkedOn: 2026-11-30
---

Beacon är servern bakom livekartan: den läser vad observatörerna rapporterar över MQTT och sparar
noder, paket och grannar. Version 2.3.0 kom den 28 november 2026 och 2.3.4 den 30 november
[^rel] [^rel4]. Allt nytt är avstängt tills den som driver servern slår på det, så vad du ser beror
på vilken Beacon du tittar i.

## Det här finns i versionen

- **Mätvärden från repeatrar.** En observatör kan fråga repeatrarna den hör direkt om batteri,
  temperatur, drifttid, brusnivå och paketräknare, och Beacon sparar svaren [^poll]. Beacon pratar
  aldrig själv med en repeater. Varje fråga kostar repeatern en sändning, vilket märks på en
  solcellsnod.
- **Det kräver en särskild observatörsfirmware**, versionen märkt `-poll` från
  [agessamans flashverktyg](https://observer.gessaman.com), och bara på ESP32-kort med PSRAM. Den
  är fortfarande under test [^rel]. Den kommer inte i lou-21.
- **Sensorer.** Har repeatern extra sensorer kommer även luftfuktighet, lufttryck, luftkvalitet,
  spänning, ström, effekt, avstånd, fukt och ljus med [^rel4]. Position läses aldrig ut.
- **Larm** per e-post eller push, om servern har konton påslagna: till exempel när en repeater
  har varit tyst i 3 eller 6 timmar, eller när dess mätvärden har slutat komma i 3 till 48 timmar
  [^rel] [^rel4].
- **Be om mätvärden.** Den som är inloggad kan be om att en repeater ska frågas, och lämnar då
  repeaterns gästlösenord. Lösenordet förseglas separat för varje observatör som får uppdraget
  [^rel].

Appen BEACON Mobile och webbsidan måste vara version 2.3.4 mot en server med 2.3.4; äldre
versioner ombeds uppdatera [^rel4].

## För dig som driver en Beacon

Servern kan läsa en broker som vidarebefordrar från andra brokrar och visa varifrån varje paket
kom, brokeranslutningarna kan få egna namn, och `accounts.public_url` är borttagen (adressen tas
från `DOMAIN`) [^rel4]. Uppgraderingen kör några databasmigreringar som tar sekunder; se
[uppgraderingsanvisningen](https://github.com/MeshCore-Beacon/beacon-docs/blob/main/docs/upgrading.md).
Hur du sätter upp en egen Beacon för ditt län står i [Egen regional sida](../../egen-regional-sida/).

## Källor

[^rel]: MeshCore-Beacon/beacon-server, [Beacon Server 2.3.0](https://github.com/MeshCore-Beacon/beacon-server/releases/tag/v2.3.0) (28 november 2026).
[^rel4]: MeshCore-Beacon/beacon-server, [v2.3.4](https://github.com/MeshCore-Beacon/beacon-server/releases/tag/v2.3.4) (30 november 2026), som sammanfattar allt sedan 2.3.0.
[^poll]: MeshCore-Beacon/beacon-docs, [Repeater polling](https://github.com/MeshCore-Beacon/beacon-docs/blob/main/docs/repeater-polling.md).
