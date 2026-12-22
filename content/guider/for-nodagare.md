---
title: "Verktyg för dig som har en nod"
seoTitle: "Verktyg för MeshCore-nodägare"
description: "Kartan, MeshMapper, livetrafiken, firmware, fjärrstyrning, solcellskalkylatorn, platstestet och USB-konsolen: vad varje verktyg är till för."
weight: 90
group: repeater
date: 2026-11-18
lastmod: 2026-12-22
---
Har du en repeater eller en observatör är det här verktygen som hjälper dig. Under varje rubrik står
vad verktyget gör och när du har nytta av det.

## Kartan

[Kartan på startsidan](/#karta) visar noderna som observatörerna har hört och länkarna mellan dem.
Där ser du om din nod syns och vilka den hör. Syns den inte: [Din repeater på
kartan](../visa-pa-kartan/).

## MeshMapper

[MeshMapper](https://swe.meshmapper.net/) visar var nätet faktiskt når. Folk kör, cyklar eller går
runt med appen och sin companion och pingar nätet på vägen (wardriving), och varje lyckad ping blir en
punkt på kartan. Så ser du om en ny repeater har gjort skillnad, och var det fortfarande är tyst. Hur
du bidrar står i MeshMappers [Getting started](https://wiki.meshmapper.net/app_getting_started/) (på
engelska).

## Livetrafiken

Under kartan visar ”Senaste paket” trafiken när den hörs. Klicka på ett paket för att se vilka noder
det gick genom. Bra när du vill veta om din repeater för vidare trafik.

## Firmware

[Välj och flasha firmware](../flasha-firmware/) går igenom MeshCores egen firmware och hur den
installeras. Vill du ha auto-svar på test eller fjärrstyrning finns [Specialfirmware
lou](../firmware-lou/), som fungerar ihop med vanlig MeshCore.

## Fjärrstyrning

Ändra inställningar på repeatern utan att åka dit. Det kräver lou-firmware med fjärrstyrning;
[guidad installation](/wizard/repeater-guidad/) slår på den, och [Specialfirmware
lou](../firmware-lou/) förklarar hur den fungerar. En repeater utan wifi kan styras genom en av dina
Observer-repeatrar, ett [relä](../firmware-lou/#reläet).

## Ställ in en repeater

[Snabbkonfigurationen](/wizard/repeater-snabb/) och den [guidade installationen](/wizard/repeater-guidad/)
ställer in en repeater från webbläsaren över USB, med regionens värden ifyllda. Snabbt om du vet vad
du vill, guidat om du vill veta varför. Båda har ett fält för din
[kontaktuppgift](../repeater/#kontaktuppgift), så att andra kan höra av sig om repeatern.

## Kolla din repeaters inställningar med Stafett

Har du admin-lösenordet till en repeater kan du kolla den från telefonen med
[Stafett](https://github.com/sweden-mesh/stafett), appen för Android. Appen är på engelska, så
knapparna står här som i appen.

1. Öppna **Settings**, fäll ut **Advanced** och slå på **Show repeaters**. Då får appen fliken
   **Repeaters**.
2. Öppna fliken **Repeaters** och tryck på din repeater. Tryck **Log in as owner**, skriv repeaterns
   admin-lösenord och tryck **Log in**.
3. Under **National guidelines** jämför appen repeaterns inställningar med de nationella
   riktlinjerna. Tryck **Fix** på det som avviker, eller **Fix all faults** för alla fel på en gång.

Samma kontroll finns i [Konfigkollen](https://meshcoresverige.se/wizard/konfigkoll/) på meshcoresverige.se,
från webbläsaren. Den fungerar med både repeatrar och companions: en repeater ansluts med USB, en
companion med USB eller Bluetooth.

## Räkna på solcell

[Solcellskalkylatorn](/wizard/solcell/) räknar ut hur stor panel och hur stort batteri en repeater
behöver för att klara vintern där du bor. Använd den innan du köper. Den och länkar till fler verktyg
finns under [Wizard](/wizard/).

## Testa en plats

[Bli nodvärd: testa din plats](/wizard/nodvard/) hjälper dig se om en plats passar för en repeater,
innan du sätter upp den.

## USB-konsolen

I [USB-konsolen](../usb-konsol/) skriver du kommandon direkt till noden. För det som guiderna inte
gör.

## En egen broker

[En egen broker](../egen-broker/) är för en region som vill ta emot sina repeatrars data och
kommandon på en egen server. De flesta behöver den inte.
