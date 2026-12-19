---
title: "lou-22"
description: "lou-22 (16 december 2026) på svenska: MeshCore 1.19, repeatrar som talar om vilken region companions ska använda, en fil per kort och en lou-companion."
group: lou
date: 2026-12-17
lastmod: 2026-12-19
checkedOn: 2026-12-17
---

lou-22 kom den 16 december 2026 [^rel]. lou är firmware från sweden-mesh som lägger till
auto-svar och fjärrstyrning i MeshCore; se [Specialfirmware lou](../../guider/firmware-lou/).
lou-22 bygger på MeshCore 1.19 och har tre nyheter.

## Repeatern talar om vilken region som gäller

Ställ in regionen en gång på repeatern med `region client-default se`. Använd hela landets `se`,
inte länets region: med länets region stannar svaren på direktmeddelanden vid länsgränsen. Länet
är kvar som repeaterns `region home`. Repeatern svarar då
companions som frågar, och skickar en kort signal var 10:e minut (`region beacon <minuter>`,
5 till 1440, 0 = av). Hör den redan två signaler för samma region under en period hoppar den över
sin tur, så ett tätt område får inte mer trafik. En repeater utan inställning skickar inget nytt.

En companion med lou-22 lär sig regionen från repeatrarna runt omkring, också när du är på resande
fot. Det är på från början, om du inte själv har valt en standardregion i appen. Mer om regioner:
[Repeatern talar om regionen](../../guider/regioner/#repeatern-talar-om-regionen-lou-22).

## En fil per kort

Auto-scope, auto-svar och fjärrstyrning finns nu i en och samma fil, `asarrc`. Varje del är av tills
en inställning slår på den. Wio-E5, RAK3172 och Tiny Relay får `asar` och `asrc` i stället, och
Wio-E5 mini bara `asar`, eftersom allt inte får plats.

## En companion med lou

För första gången finns lou för companions, med Bluetooth och USB i samma fil. Den talar samma
protokoll som vanlig MeshCore, så alla appar fungerar. Utöver regionen ovan:

- meddelanden som väntar sparas när länken bryts och när den stängs av;
- den stänger av sig vid låg batterispänning (3,30 V) och varnar från 3,50 V;
- ett larm i `#sos` med position och batteri, bara när du själv skickar det med `sos`.

Tre kort får ingen lou-companion eftersom den inte får plats: LilyGo T-Lora V2.1-1.6, Station G2 och
Station G3.

## Så uppdaterar du

- **En repeater med `ota.auto on`** tar lou-22 själv vid nästa kontroll.
- **Med `ota.auto off`:** skriv `ota check` och sedan `ota update` i konsolen.
- **En companion** flashas med kabel. Hämta filen i [firmwareväljaren]({{< param "firmware.picker" >}}).
  Flashar du en companion över en repeater försvinner repeaterns egna inställningar: skriv upp dem först.

Strömsparläget är inte mätt än. Låt `power` vara av om du inte testar det.

## Källor

[^rel]: sweden-mesh, [v1.19.0-lou-22 på GitHub](https://github.com/sweden-mesh/MeshCore-lou/releases/tag/v1.19.0-lou-22) (på engelska), 16 december 2026.
