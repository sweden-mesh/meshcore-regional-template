---
title: "Specialfirmware lou med fjärrstyrning och autosvar"
seoTitle: "Specialfirmware lou med autosvar"
description: "Vad sweden-mesh:s lou-firmware är, vilka varianter som finns (auto-svar, Observer, fjärrstyrning) och hur du väljer rätt."
weight: 45
group: repeater
date: 2026-11-12
lastmod: 2026-12-29
---

Utöver MeshCore-projektets egen firmware finns lou: firmware för repeatrar och companions som byggs av
[sweden-mesh](https://github.com/sweden-mesh) för de svenska näten. Den bygger på
MeshCore och lägger till funktioner som hjälper nätet att mäta sig självt. Allt annat fungerar som
i vanlig MeshCore, och noder med och utan lou pratar med varandra som vanligt. Hur lou skiljer sig från
andra firmware ser du i [Jämför firmware](../jamfor-firmware/).

Den senaste släppta versionen är `v1.19.0-lou-24`, byggd på MeshCore 1.19.0.

## Varianterna

Från lou-22 finns allt i en fil per kort, `asarrc`. Varje del är avstängd tills en inställning slår
på den. På sju kort får allt inte plats: Xiao C3, Tenstar C3 (SX1262 och SX1268), Wio-E5, Wio-E5 mini,
RAK3172 och Tiny Relay. Från lou-24 har de flera filer med olika kombinationer, och
firmwareväljaren visar vilka det är.

Auto-scope (`as`)
: Repeatern talar om för companions i närheten vilken region de ska använda. Du ställer in den en
  gång med `region client-default se`: hela landets region, inte länets. Se
  [Repeatern talar om regionen](../regioner/#repeatern-talar-om-regionen-lou-22).

Auto-svar (`ar`)
: Repeatern svarar på `test` i länets testkanal med en signalrapport: vem som hörde, hur starkt
  och vägen dit. Svaren kommer med fördröjning, så att de inte krockar. Det är så nätet kan mäta
  vilka delar som når varandra. Kanalen följer nodens region, till exempel `#test-{{< region "scope" >}}`.

Observer
: Repeatern rapporterar vad den hör till kartan via wifi (se
  [MeshCore till MQTT och kartan](../visa-pa-kartan/)). Bygger på agessamans Observer-firmware och
  kan uppdatera sig själv över nätet (OTA), med uppdateringar signerade av sweden-mesh.

Fjärrstyrning (`rc`)
: Ägaren kan ändra inställningar på sin repeater utan att åka dit, genom kommandoservern
  `{{< param "backend.host" >}}`, eller över meshen för kort utan wifi. Kommandona är signerade med ägarens egen nyckel, och repeatern
  kontrollerar signaturen innan den gör något. Vissa kommandon, till exempel nycklar och radering,
  går aldrig att skicka på distans.

| Fil | Innehåll |
|---|---|
| Vanlig repeater (`asarrc`) | MeshCore 1.19.0 med auto-scope, auto-svar och fjärrstyrning över meshen, för nästan alla repeaterkort |
| Observer-repeater (`asarrc`) | samma, plus rapporter till kartan och OTA |
| Companion | lou för companions (från lou-22), se nedan |

Vill du se hur fjärrstyrningen ser ut innan du flashar något? [Prova mccontrol med påhittade
noder](https://mccontrol.meshcoresverige.se/?demo=1). Du behöver ingen nyckel, och inget skickas.

## Välj och installera

Gå till [firmwareväljaren]({{< param "firmware.picker" >}}) och välj typ av nod, ditt kort,
grundfirmware (Utan wifi, Observer eller Observer-gdpr) och funktioner. Väljaren visar bara det som finns för
kortet och säger varför resten inte går. Du får en fil och instruktioner för just den. Väljer du inga extra funktioner leder den
dig till MeshCores egen flasher. Själva flashningen beskrivs i
[Flasha firmware](../flasha-firmware/).

Efter flashningen visar väljaren de kommandon som behövs, till exempel:

```text {title="Slå på auto-svar"}
set autoreply on
```

Auto-svaret använder nodens region, så ställ in den först (se [Regioner](../regioner/)).

Den första nyckeln sätter du från USB-konsolen, eller som inloggad administratör från appen. Nyckeln
byts med `rekey`, signerat med den nuvarande nyckeln. Att ta bort den kräver USB.

Raderna nedan gäller lou-20 och senare. I lou-18 och äldre heter de `set mqtt.cmd.pubkey` och `set mqtt.cmd on`.
Repeaterguiderna under [Wizard](../../wizard/) kan skicka dem åt dig.

{{< region-control >}}

## Fjärrstyrning utan wifi

Filen `asarrc` för vanliga repeaterkort (nRF52, RP2040, STM32 och ESP32 utan Observer) tar emot
signerade kommandon över meshen, och på korten där allt inte får plats gör filerna med `rc` i namnet det. Wio-E5 mini har ingen sådan fil. I lou-20 och lou-21 hette
filerna `rc` och `arrc`.

Något måste föra kommandona vidare över radio. Det kan vara en Observer-repeater med fjärrstyrning
inom radioräckhåll i samma mesh. Den för dina kommandon vidare och kallas relä. Det kan vara en av
dina egna eller någon annans, se [Reläet](#reläet). Det kan också vara din egen companion.

```text {title="Slå på fjärrstyrning över meshen"}
set cmd.pubkey <din publika nyckel>
set cmd on
```

`get cmd` svarar sedan `mesh only`.

Från lou-21 hör noden av sig själv. Har den en kommandonyckel, `set cmd on` och en hemregion eller
standardregion, skickar den ett signerat meddelande 5 till 60 sekunder efter start och sedan var 12:e
eller 23:e timme. Observer-repeatrar som hör det lämnar det till kommandoservern, och
[mccontrol](https://mccontrol.meshcoresverige.se) hittar dina noder där när du låser upp nyckeln.
**Uppdatera alla** i nodlistan läser det direkt, i stället för vid nästa genomsökning varje timme.

Reläet för vidare ett kommando i taget, och noden svarar inom en egen sändningsbudget. Ett kommando
kan därför bli utan svar. Vänta några minuter och skicka det igen.

Kort utan wifi uppdateras med USB eller Bluetooth, inte över meshen.

## Reläet

Ett relä är en Observer-repeater med fjärrstyrning (`asarrc`, i lou-20 och lou-21 `rc` eller
`arrc`). Den tar emot ett kommando över internet och sänder det över radio till en repeater som inte
har wifi eller vars wifi ligger nere. Svaret skickar reläet tillbaka till dig. Kommandot och svaret
är krypterade mellan dig och den repeater kommandot gäller, så reläet kan inte läsa dem. Reläet
kör aldrig själv något av det den för vidare.

Från lou-21 för reläet från början vidare kommandon för alla (`any`): ägarens egna, och andra
ägares inom ett tak. Ägaren behåller hälften av dagens floods. Varje annan ägare får högst 10 floods
om dagen (`set relay.guest <antal>`, 0 till 100), och varje mål högst 10 om dagen från andra ägare.
En nod som var inställd på `own` i lou-20 går över till `any` vid första starten. Vill du att reläet
bara ska föra vidare dina egna kommandon, skriv `set relay own` igen:

```text {title="Reläet för alla, bara för ägaren, eller av"}
set relay any
set relay own
set relay off
get relay
```

Så kan någon annans Observer föra dina kommandon till din nod utan wifi, och din Observer andras.
Reläet kan ändå inte läsa dem. mccontrol använder en separat gästnyckel när kommandot går via någon
annans relä, så reläet kan inte koppla det till dig.

`get relay` visar läget, hur många kommandon reläet har fört vidare och hur mycket sändningstid som
är kvar. Inställningen går också att ändra med fjärrstyrning.

Varje kommando som reläet sänder kostar sändningstid, och skickas det som flood får alla repeatrar
som hör det sända det vidare. Därför har reläet en fast budget som inte går att ändra:

- **Sändningstid:** 5 % av en kvart (45 sekunder, ungefär 26 kommandon), sedan 1 % av nästa kvart
  (9 sekunder), sedan 5 % igen.
- **Flood:** ett i minuten under de första 15 minuterna, sedan ett var femte minut, högst 100 om
  dagen, och högst två i timmen som går utanför reläets hemregion.
- **Ett i taget:** reläet väntar upp till två minuter på svaret. Ett kommando som kommer under
  tiden får svaret att reläet är upptaget.

Når kommandot fram direkt till en repeater som reläet hör, utan flood, kostar det bara en sändning.

## Nytt i lou-20

lou-20 gör fjärrstyrningen enklare och mer privat:

- **Ingen region behövs.** Repeatern nås på sin egen nyckel, oavsett region och karta.
- **Krypterat till ägaren.** Varje kommando är krypterat till just den repeatern, och svaret går
  krypterat tillbaka. Ingen annan på servern kan läsa dem.
- **Repeatern hör av sig.** Ungefär var 15:e minut, och strax efter att den anslutit, skickar den
  ett krypterat livstecken till ägaren. Det är så ägarens verktyg hittar sina repeatrar. Intervallet
  ändras med `set alive.interval`.
- **Över meshen också krypterat.** Ett kommando som skickas via en annan nods radio kan inte läsas
  av den som för det vidare.
- **Fjärrstyrning på kort utan wifi.** Vanliga repeaterkort tar signerade kommandon över meshen, se
  [Fjärrstyrning utan wifi](#fjärrstyrning-utan-wifi).
- **Reläet.** En Observer-repeater med fjärrstyrning för ägarens kommandon vidare över radio till
  ägarens andra repeatrar och skickar tillbaka svaren utan att läsa dem, se [Reläet](#reläet).
- **Auto-svar också i `#test-se`.** Repeatern svarar på `test` i hela landets testkanal. Svaren
  kostar sändningstid i hela landet: skicka ett `test`, vänta två minuter och upprepa det inte.
- **Nya kommandonamn.** `set cmd on` i stället för `set mqtt.cmd on`, och `set cmd.pubkey` i stället
  för `set mqtt.cmd.pubkey`. De gamla namnen finns inte kvar. Dina inställningar följer med.

lou-21 tog bort det äldre sättet att styra repeatrar, så att bara det nya finns kvar. Det gjorde
också att reläet för vidare andra ägares kommandon (se [Reläet](#reläet)) och att en nod utan wifi
hör av sig själv (se [Fjärrstyrning utan wifi](#fjärrstyrning-utan-wifi)).

## Nytt i lou-22

lou-22 kom den 16 december 2026 och bygger på MeshCore 1.19.0.

- **Auto-scope.** Repeatern talar om vilken region companions ska använda, och en companion med lou
  lär sig den, också på resande fot.
- **En fil per kort, `asarrc`.** De gamla filerna `ar`, `rc` och `arrc` leder till den. Wio-E5,
  RAK3172 och Tiny Relay får `asar` och `asrc`, Wio-E5 mini bara `asar`.
- **lou för companions.** Bluetooth och USB i samma fil, och alla appar fungerar. Den sparar
  väntande meddelanden, stänger av sig vid låg batterispänning och kan skicka ett larm i `#sos`.
  Tre kort får ingen lou-companion, eftersom den inte får plats: LilyGo T-Lora V2.1-1.6, Station G2
  och Station G3.

En repeater med `ota.auto on` tar lou-22 själv. En companion flashas med kabel.

## Nytt i lou-24

lou-24 kom den 29 december 2026 och bygger på MeshCore 1.19.0.

- **Klockan håller.** Kort med nRF52 hoppade 28 timmar fram var 48,5:e dag, och med lou-21 och lou-22 startade
  repeatrarna dessutom om sig själva då. En nod som tappat klockan ställer inte längre ägarens andra noder fel.
- **Lous inställningar sparas säkrare.** De skrivs bredvid de gamla och läses tillbaka innan de tas i bruk. På radior med
  nRF52 kan ett strömavbrott mitt i en sparning ändå i sällsynta fall radera inställningarna och nyckeln, som i vanlig
  MeshCore. Det rättas i lou-25.
- **Uppdatering över nätet går på mindre minne.** Noden är borta från nätet i ungefär en minut medan den hämtar.
- **`get config`** svarar med alla huvudinställningar på en gång. Därför går
  [Konfigkollen över meshen fortare](../../fragor/lou/#snabbare-konfigkoll).
- **Flera filer på sju små kort,** så att du kan välja vilka funktioner som ska få plats.

En repeater med wifi och `ota.auto on` tar lou-24 själv. Andra uppdaterar du med `ota update` eller flashar med kabel.
Mer om versionen, och vad som kan gå fel på vägen, står i [Nytt: lou-24](../../nytt/lou-24/).

## Bra att veta

Korta svar på det folk brukar undra finns i [Frågor om lou-firmwaren](../../fragor/lou/).

- **Det är tillägg, inte ändringar.** lou ändrar inte MeshCores standardinställningar; funktionerna
  är avstängda tills du slår på dem.
- **Blandade versioner fungerar.** Nätet klarar att vissa noder har lou och andra inte; en nod
  utan auto-svar svarar bara inte på `test`.
- **Källkod och dokumentation** finns i ett repo per grundfirmware: [MeshCore-lou-core](https://github.com/sweden-mesh/MeshCore-lou-core) (utan wifi),
  [MeshCore-lou-observer](https://github.com/sweden-mesh/MeshCore-lou-observer) och [MeshCore-lou-gdpr](https://github.com/sweden-mesh/MeshCore-lou-gdpr). Koden de delar och dokumentationen finns i
  [lou-lib](https://github.com/sweden-mesh/lou-lib/tree/main/docs). Versionerna, med en lista över varje fil och vad den innehåller,
  finns i vart och ett av de två första. De till och med lou-22 finns på
  [github.com/sweden-mesh/MeshCore-lou](https://github.com/sweden-mesh/MeshCore-lou/releases). Filerna hämtar du
  i [firmwareväljaren]({{< param "firmware.picker" >}}), där du väljer grundfirmware: Utan wifi, Observer
  eller Observer-gdpr.
- **Om något krånglar:** [Auto-svaret svarar inte i länets testkanal](../../felsokning/auto-svar-legacy/) och [Firmwareväljaren erbjuder inte den senaste versionen](../../felsokning/firmwarevaljaren-gammal-version/).
