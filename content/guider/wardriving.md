---
title: "Wardriving"
seoTitle: "Wardriving med MeshCore och MeshMapper"
description: "Wardriving i MeshCore: åk eller gå med din companion och MeshMapper-appen, så visar kartan var nätet faktiskt når. Vad du behöver, hur du börjar och hur poängen räknas."
weight: 111
group: start
date: 2026-12-06
lastmod: 2026-12-20
---

**Wardriving** betyder att du åker eller går runt med din companion och appen MeshMapper, som
skickar korta pingar och noterar vilka repeatrar som svarar, och var du var. Ur det blir en karta
över var nätet faktiskt når, inte bara var repeatrarna står.[^mm]

## Varför det hjälper

- **Repeaterägare** ser hur långt deras repeater hörs, och var det är tomt.
- **Nya i nätet** ser om de har täckning hemma innan de köper en radio.
- Alla ser var en ny repeater skulle göra mest nytta.

Kartan för Sverige finns på [swe.meshmapper.net](https://swe.meshmapper.net/). Varje punkt är en
ping: grön om du både hördes och hörde svar, andra färger om det bara gick åt ena hållet eller
inte alls.

## Det här behöver du

- En **companion** med MeshCore, gärna firmware 1.14 eller nyare.
- Appen **MeshMapper** för Android eller iPhone.
- **Platstjänster** på i telefonen. På iPhone behövs "Alltid" om appen ska pinga med skärmen
  avstängd.

Ett **konto** på [MeshMapper-portalen](https://portal.meshmapper.net/?mode=register) är frivilligt
men trevligt att ha. Där länkar du din radio till kontot, väljer namnet som syns i topplistorna och
ser dina egna körningar och poäng. Kontot ger också en personlig API-nyckel, om du vill hämta din
profil eller regionens topplista med egna skript.[^konto]

## Kom igång

1. **Koppla från MeshCore-appen.** Radion tar bara en Bluetooth-anslutning åt gången.
2. Öppna MeshMapper, gå till fliken **Connect** och välj din radio. Appen lägger till kanalen
   `#wardriving` på radion om den saknas.
3. Ange på kartfliken om du har **extern eller inbyggd antenn**.
4. Välj **Hybrid**, det läge appen själv rekommenderar, och börja köra. Tryck på knappen igen för
   att sluta. Står du still i 30 minuter stannar appen av sig själv.

Vill du bara prova: tryck **Send Ping** en gång och se vilka repeatrar som svarar inom fem sekunder.

## Poängligan

MeshMapper har topplistor per region och en för hela världen. Du får en poäng per ping, och lite
mer för en ruta som någon nyligen redan täckt, när appen sparat pingen till senare. Det finns
listor för de senaste sju dagarna, för alla tider och för flest nya rutor (300 meter). Listorna
uppdateras en gång per dygn. Med ett konto väljer du själv namnet som syns där. Poäng från en
nyss länkad radio flyttas till kontot vid nästa uppdatering.

## Tänk på sändtiden

Varje ping är en sändning som alla radior i närheten hör. Därför:

- Låt **Smart Pinging** vara på. Den hoppar över rutor som redan täckts nyligen.
- Använd **Hybrid** eller **Passive** hellre än det äldre Active-läget.
- Regionens administratörer bestämmer hur många som får pinga samtidigt. Är platserna fulla kan du
  fortfarande köra i Passive-läge.

[^mm]: Fakta om appen från MeshMapper-wikin: [översikt](https://wiki.meshmapper.net/app_overview),
    [komma igång](https://wiki.meshmapper.net/app_getting_started/),
    [lägen](https://wiki.meshmapper.net/app_wardriving_modes/) och
    [topplistor](https://wiki.meshmapper.net/leaderboards), lästa 2026-12-06.
[^konto]: Om konto och API-nyckel: [portalen](https://wiki.meshmapper.net/portal/) och
    [personliga API-nycklar](https://wiki.meshmapper.net/personal-api-keys/), lästa 2026-12-20.
