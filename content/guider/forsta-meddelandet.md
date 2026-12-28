---
title: "Första meddelandet"
seoTitle: "Ditt första MeshCore-meddelande"
description: "Skicka ditt första meddelande i MeshCore: kontakter, direktmeddelanden och kanaler, kvittenser, var du testar och varför tystnad oftast är normalt."
weight: 22
group: start
date: 2026-11-16
lastmod: 2026-12-27
---

Skicka först en advert, så att andra ser dig. Skriv sedan `test` i testkanalen. Radion ska vara
flashad, appen ansluten och radioinställningarna rätt (annars: [Kom igång med en
companion](../companion/)).

{{< path-open label="Fem steg till ett meddelande som kommer fram" >}}

{{< step-open icon="mast" title="Skicka en advert" id="1-skicka-en-advert" >}}

En *advert* är ett kort paket där din radio säger att den finns, med namn och, om du vill,
position. Andra ser dig först när de har hört den.

- **Nollhopp** (zero hop): hörs bara av dem som når din radio direkt.
- **Flood**: förs vidare av repeatrarna och når hela nätet.

Skicka en **flood-advert första gången radion startar, och varje gång du byter namn**. Inte
oftare: varje flood tar sändningstid för alla.

{{< step-close >}}

{{< step-open icon="book" title="Se vilka du hör" id="2-kontakter" >}}

Noderna som din radio har hört hamnar i appens kontaktlista, och listan växer av sig själv. Hörs
ingen alls efter en stund: [Jag hör inga repeatrar](../../felsokning/hor-inga-repeatrar/).

{{< step-close >}}

{{< step-open icon="message" title="Testa i testkanalen" id="3-testa-i-testkanalen" >}}

1. Lägg till testkanalen {{< testchannel >}} i appen, med `#` först i namnet.
2. Skriv `test` och skicka.
3. Vänta några minuter, och skriv inte `test` igen under tiden.

{{< diagram "test" >}}

Repeatrar med [auto-svar](../firmware-lou/) svarar med vem som hörde dig och hur starkt. Har
regionen inga sådana, använd den vanliga `#test`. Testa aldrig i chattkanalerna: där avbryter ett
test samtalet.

{{< channels >}}

{{< step-close >}}

{{< step-open icon="phone" title="Skriv till någon" id="4-direktmeddelande-eller-kanal" >}}

Direktmeddelande
: Bara mottagaren kan läsa det. Appen visar en kvittens när det har kommit fram, och försöker
  igen om ingen kommer.

Kanal
: Ingen kvittens. Appen kan visa att en repeater sände ditt meddelande vidare, men inte hur långt
  det kom.

Det första meddelandet till en ny kontakt tar längre tid: radion vet inte vägen än och skickar det
som flood. Efter första svaret går nästa direkt.

{{< step-close >}}

{{< step-open icon="checklist" title="När ingen svarar" id="5-när-ingen-svarar" >}}

Tystnad betyder sällan att något är fel, och bevisar inte att meddelandet inte kom fram.

- Du skickade nyss: vänta några minuter.
- Ingen repeater med auto-svar finns inom räckhåll: testa i den vanliga `#test`.
- Du hör andra men får inga svar: [Jag hör andra, men de hör inte
  mig](../../felsokning/hor-andra-men-inte-mig/).
- Inget av det: [felsökningen](../../felsokning/) börjar med verktyg som letar felet åt dig.

{{< step-close >}}

{{< path-close >}}

> [!TIP] Säg hej
> När testet fungerar: skriv något i regionens chattkanal och berätta ungefär var du finns, en ort
> eller ett område, aldrig en adress. Då ser andra att nätet når dit.

## Nästa steg

- [Sändningstid är gemensam](../etikett/): vanor som gör att nätet fungerar för alla
- [Kanaler i MeshCore](../kanaler/): publika, hashtag- och privata kanaler
- [Meddelanden kommer inte fram](../../felsokning/meddelanden-kommer-inte-fram/): när det inte
  fungerar
