---
title: "lou-24"
description: "lou-24 (29 december 2026) på svenska: klockan håller efter 48 dagar, lous inställningar sparas säkrare och Konfigkollen går fortare över meshen."
group: lou
date: 2026-12-29
lastmod: 2026-12-29
checkedOn: 2026-12-29
---

lou-24 kom den 29 december 2026 [^core] [^obs]. lou är firmware från sweden-mesh som lägger till
auto-svar och fjärrstyrning i MeshCore, se [Specialfirmware lou](../../guider/firmware-lou/).
Den bygger på MeshCore 1.19, precis som lou-22. Någon lou-23 släpptes aldrig, den fanns bara som test.

## Fel som är rättade

- **Klockan på kort med nRF52** hoppade 28 timmar framåt var 48,5:e dag. Med lou-21 och lou-22 startade
  repeatern dessutom om sig själv då, och klockan måste ställas. Har du en sådan repeater som du når lätt: uppdatera.
- **En nod som har tappat klockan** kunde ställa ägarens andra noder upp till en timme fel.
- **Ett strömavbrott** mitt i en ändring kunde kosta noden lous inställningar, till exempel ägarens nyckel och auto-svaret. Nu skrivs
  de bredvid de gamla och läses tillbaka innan de tas i bruk. Namn, radioinställningar och
  regionlistan sparas som i vanlig MeshCore.
  **På radior med nRF52 finns ett fel kvar,** samma som i vanlig MeshCore: ett strömavbrott mitt i en sparning kan i sällsynta
  fall radera både inställningarna och nyckeln. Det rättas i lou-25, som är planerad till början av januari. En sådan radio som är svår att nå kan vänta på den.
- **En companion med GPS** stängde av GPS:en vid varje start.
- **Wifi-namn med å, ä och ö** fungerar i båda de vanliga kodningarna.

## Känt fel i lou-24

- **En gammal advert som skickas igen kan ställa tillbaka en repeaters klocka.** Felet är nytt i lou-24. Det händer om någon delar
  din Observer-repeater från en app, och repeatern har en tidsserver. Dina repeatrar utan wifi som hör den, och som har fjärrstyrning med samma
  nyckel, tar då den gamla tiden. Klockan blir rätt vid en senare ny advert från en sådan Observer-repeater, vilket kan ta några dagar. Med
  `set clock.mesh off` på repeatrarna utan wifi händer det inte, men då får de inte heller rätt tid på det sättet. Det rättas i lou-25.

## Nytt

- **`get config`** svarar med alla huvudinställningar på en gång, aldrig med lösenord. Därför går
  [Konfigkollen över meshen fortare](../../fragor/lou/#snabbare-konfigkoll).
  Några små kort och Station G2 och G3 utan Observer saknar det.
- **Uppdatering över nätet går på mindre minne.** Noden är borta från nätet i ungefär en minut, som mest sex.
  Tappar den wifi fortsätter hämtningen när det är tillbaka.
- **Flera filer på sju små kort.** På Xiao C3, Tenstar C3, Wio-E5, Wio-E5 mini, RAK3172 och Tiny Relay får
  allt inte plats i en fil. Nu kan du välja vilka funktioner du vill ha, och
  [firmwareväljaren]({{< param "firmware.picker" >}}) visar vad varje fil saknar. Går noden på sol: `asar` och `asrc` för Wio-E5,
  Wio-E5 mini, RAK3172 och Tiny Relay stänger inte av vid låg batterispänning. Ta en av de andra filerna.

## Så uppdaterar du

- **En repeater med wifi och `ota.auto on`** tar lou-24 själv vid nästa kontroll.
- **Med `ota.auto off`:** skriv `ota check` och sedan `ota update` i konsolen.
- **Räcker inte minnet** svarar `ota update` med `OTA task spawn failed` eller `manifest HTTP -1`. Det kan hända på kort utan
  PSRAM som har två MQTT-anslutningar, för det är den gamla versionen som hämtar. Flasha då med kabel.
- **Kort utan wifi och companions** flashas. Hämta filen i [firmwareväljaren]({{< param "firmware.picker" >}}).
- **Från testversionen lou-23rc** måste du flasha med kabel, den kan inte uppdatera sig själv. Det gäller inte lou-23rc2.

Filerna ligger nu i två repon, ett för kort utan wifi och companions och ett för Observer. En nod som uppdaterar sig
över nätet hittar dit själv.

## Källor

[^core]: sweden-mesh, [lou-24 för kort utan wifi och companions](https://github.com/sweden-mesh/MeshCore-lou-core/releases/tag/v1.19.0-lou-24) (på engelska), 29 december 2026.
[^obs]: sweden-mesh, [lou-24 för Observer](https://github.com/sweden-mesh/MeshCore-lou-observer/releases/tag/v1.19.0-lou-24) (på engelska), 29 december 2026.
