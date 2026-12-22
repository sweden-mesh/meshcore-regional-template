---
title: "Kom igång med MeshCore"
seoTitle: "Kom igång med MeshCore: guide för nybörjare"
description: "Så kan du komma igång med MeshCore som nybörjare: skaffa en radio, flasha firmware, anslut appen och skicka ditt första meddelande. Fem steg med länets värden."
date: 2026-11-18
lastmod: 2026-12-22
---

Som nybörjare behöver du tre saker: en LoRa-radio, MeshCore-firmware på den och appen i telefonen. Sedan är det
fem steg till ditt första meddelande, och inget av dem kräver lödning eller licens. Vill du bara
ha det kortaste: [Från noll till companion i handen](/guider/snabbstart-companion/) och [Skriv ditt
första meddelande](/guider/snabbstart-forsta-meddelandet/).

## 1. Förstå grunderna

MeshCore skickar korta textmeddelanden mellan radior, utan internet och utan mobilnät. Din radio
(en *companion*) pratar med telefonen, och repeatrar för meddelandet vidare.

Läs [Vad är MeshCore?](/guider/vad-ar-meshcore/). Efter det vet du vad en companion och en
repeater gör, och vilken av dem du ska börja med (nästan alltid en companion).

## 2. Skaffa en radio

Enklast är en färdig enhet med låda och batteri, för 868 MHz. Den kostar från några hundra
kronor. Kontrollera i [webbflashern]({{< param "firmware.flasher" >}}) att modellen finns där
innan du köper.

Se [Välj en companion](/guider/skaffa-hardvara/companion/).

## 3. Flasha companion-firmware

Koppla radion till datorn med en USB-kabel, öppna webbflashern i Chrome eller Edge, välj din modell
och **Bluetooth Companion** om du ska använda telefonen. Starta flashningen och låt kabeln sitta.
Det har fungerat när flashern säger att den är klar och radion har startat om.

Se [Flasha firmware](/guider/flasha-firmware/).

## 4. Anslut appen och ställ in radion

Slå på Bluetooth, öppna MeshCore-appen och välj radion i listan. Frågar appen efter en PIN-kod står
den på radions skärm, annars är den ofta `123456`. När appen visar kontakter, kanaler och
meddelanden är du ansluten. Fyll sedan i värdena nedan i appens radioinställningar och spara. De
gäller i hela landet; regionen (scope) beror på ditt län.

Steg för steg, med namn och position: [Sätt upp en MeshCore companion](/guider/companion/).

{{< settings >}}

## 5. Skicka ditt första meddelande

Skicka en flood-advert, så att andra ser dig. Lägg sedan till testkanalen {{< testchannel >}} och skriv
`test`; repeatrar med auto-svar svarar med vem som hörde dig. Svaren kommer utspridda under några
minuter, så skriv inte `test` igen medan du väntar. Efter en stund fylls kontaktlistan med
repeatrarna din radio hör.

Se [Första meddelandet](/guider/forsta-meddelandet/).

## Om något krånglar

- Appen hittar inte radion: [Appen kan inte ansluta till radion](/felsokning/appen-ansluter-inte/).
- Kontaktlistan är tom: [Radion hör inga repeatrar](/felsokning/hor-inga-repeatrar/).
- Ingen svarar på `test`: [Meddelanden skickas men kommer aldrig fram](/felsokning/meddelanden-kommer-inte-fram/).

> [!TIP]- Vill du bygga nätet i stället?
> En repeater högt upp gör nätet större för alla omkring dig. Börja med [Välj en
> repeater](/guider/skaffa-hardvara/repeater/) och sätt sedan upp din [MeshCore-repeater](/guider/repeater/), eller
> [bli nodvärd](/bli-nodvard/) om du har en bra plats men ingen radio.
