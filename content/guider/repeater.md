---
title: "Sätt upp en MeshCore-repeater"
seoTitle: "MeshCore-repeater: sätt upp din egen"
description: "MeshCore-repeater i Sverige: plats, flashning, radioinställningar, namn, region, duty cycle och lösenord, fördröjningar, test före montering och en checklista."
weight: 50
group: repeater
source:
  title: "Sätt upp en egen MeshCore-repeater"
  url: "https://meshat.se/meshcore/satt-upp-egen-repeater/"
  license: "CC BY 4.0"
  changes: "Omskriven och förkortad; radio och region från sidans inställningar; grundvärdena och tabellen över sändfördröjningar återgivna med källa; test och checklista omskrivna."
date: 2026-11-12
lastmod: 2026-12-28
checkedFirmware: "1.18"
checkedOn: 2026-11-18
---

Så sätter du upp en MeshCore-repeater: välj en hög plats med fri sikt, flasha repeater-firmware,
ställ in radio, namn, region och lösenord med kommandon, och testa att den hörs innan du monterar.
En **repeater** tar emot trafik och sänder den vidare, och varje välplacerad repeater gör att fler i
{{< region "name" >}} når varandra. Hur repeatrar, companions och observatörer hänger ihop står i
[Vad är MeshCore?](../vad-ar-meshcore/), och orden i [ordlistan för MeshCore](../ordlista/).

Hellre ett formulär? Använd [snabbguiden](../../wizard/repeater-snabb/) eller [den guidade
wizarden](../../wizard/repeater-guidad/), som skickar kommandona åt dig.

> [!CAUTION] Antennen först
> Skruva fast antennen innan radion får ström. En LoRa-radio som sänder utan antenn kan gå sönder.

## Det här behöver du

- **En radio** som kan köra repeater-firmware: se [Välj repeater-hårdvara](../skaffa-hardvara/repeater/).
- **En antenn för 868 MHz**, gjord för att sitta ute: se [Antenner](../skaffa-hardvara/antenn/).
- **Ström:** nätström, eller solpanel och batteri för vintern: se [Ström till en
  repeater](../skaffa-hardvara/repeater/#ström-till-en-repeater) och [Solnoder](../solnoder/).
- **Montering:** en fast plats högt upp, väderskyddad om den står ute: se [Låda och
  montering](../skaffa-hardvara/repeater/#låda-och-montering).

{{< path-open label="Sju steg till en repeater som hörs" >}}

{{< step-open icon="pin" title="Välj plats" id="1-välj-plats" >}}

Platsen betyder mer än sändeffekten. En bra repeaterplats har:

- **höjd och fri sikt**, gärna över hustak och trädtoppar,
- **stabil ström**: nätström, eller solpanel och batteri dimensionerat för vintern,
- **fast montering**, väderskyddad om den står ute.

Antennen sitter högst upp. Vilken du väljer och hur kabeln dras står i [antenn till
repeatern](../skaffa-hardvara/antenn/#antenn-till-en-repeater).

Fri sikt är mer än en linje: radiovågorna behöver ett område runt linjen som är fritt från hinder,
och det är brett på långa avstånd. Se [Antenner](../skaffa-hardvara/antenn/#fri-sikt-är-mer-än-en-linje).

{{< diagram "fresnel" >}}

Vill du se ungefär hur långt en plats når innan du klättrar, se [Kolla platsen med MeshMapper](../kolla-platsen/).

{{< region-photo "mount" >}}

En repeater ska stå still. Nätets vägar bygger på att repeatrarna inte flyttar sig, så en
repeater i en bil gör mer skada än nytta.

> [!TIP] Prova innan du klättrar
> Ställ in och testa repeatern där du lätt når den. Montera den i masten först när du sett att
> meddelanden kommer fram.

{{< step-close >}}

{{< step-open icon="download" title="Flasha repeater-firmware" id="2-flasha-repeater-firmware" >}}

Följ [Välj och flasha firmware](../flasha-firmware/#repeater) och välj **Repeater** i den officiella
webbflashern. Vill du att repeatern också ska synas på kartan och rapportera trafik, välj en
*Observer*-firmware; den behöver wifi. Bygger du själv: [Bygg en repeater](../bygg-en-repeater/).

{{< step-close >}}

{{< step-open icon="sliders" title="Inställningar: radio, namn, region och lösenord" id="3-ställ-in-med-kommandon" >}}

Kommandona skrivs ett i taget i en seriell konsol, till exempel *Console* i
[MeshCore Flasher]({{< param "firmware.flasher" >}}), med radion ansluten via USB. Vänta på
svar efter varje kommando.

> [!WARNING] Standardvärdena räcker inte
> En nyflashad repeater sänder upp till 50 procent av tiden och har kodningshastigheten CR 5, medan
> nätet använder {{< param "radio.cr" >}} [^cli]. Ställ in allt nedan, även om radion verkar fungera.

### Radio

Samma inställningar som alla andra i {{< region "name" >}} (varför de är just de här: [MeshCore-inställningar
i Sverige](../radioinstallningar/)):

{{< settings >}}

```text {title="Radioinställningar"}
set radio {{< param "radio.freq" >}},{{< param "radio.bw" >}},{{< param "radio.sf" >}},{{< param "radio.cr" >}}
```

```text {title="Sändeffekt (exempel; kontrollera vad din radio och antenn klarar)"}
set tx 22
```

### Namn och position

Namnet syns för alla när repeatern skickar adverts. Använd ortnamnet eller platsen, så att
andra förstår var den står, och håll det inom 23 byte så att positionen får plats i samma
advert.

```text {title="Namn"}
set name SE-EXEMPEL-Plats
```

```text {title="Position (decimalgrader)"}
set lat 57.7826
set lon 14.1618
```

En repeaters position är bra att dela: den står still och den visar var nätet når.

### Kontaktuppgift

En kort text om hur man når dig som äger repeatern, till exempel din e-post eller ditt
Discord-namn på [sweden-mesh Discord](https://discord.gg/RkfWGgFHG8). Den är valfri, och du väljer själv vad som står där.

```text {title="Kontaktuppgift"}
set owner.info Discord: ditt-namn
```

> [!NOTE]- Hur lång texten får vara och vem som kan läsa den
> Texten får vara högst 119 byte, och ett `|` blir en ny rad [^cli]. Den skickas inte i adverts.
> Den som når repeatern direkt kan fråga efter den utan att logga in, och får då repeaterns namn och
> texten [^own]. `get owner.info` visar texten. Kommandot finns från firmware 1.12.

### Region

Repeatern behöver regionerna för Europa, hela Sverige och länet, med länet som hemregion och
`se` som standardregion (repeater-firmware 1.16 eller senare). Hur och varför står i
[Regioner](../regioner/):

```text {title="Regioner"}
set flood.max.unscoped 16
region allowf *
region def eu|* europe|eu se {{< region "scope" >}}
region home {{< region "scope" >}}
region default se
region save
```

Har repeatern [lou-22](../firmware-lou/) (`asarrc`), lägg också till `region client-default se`,
så talar den om regionen för companions i närheten. Se [Repeatern talar om
regionen](../regioner/#repeatern-talar-om-regionen-lou-22).

### Duty cycle

Duty cycle begränsar hur stor del av tiden radion får sända. I bandet 869,4–869,65 MHz, där
869,618 MHz ligger, är kravet högst 10 procent av tiden, om radion inte använder LBT-teknik (lyssna
innan den sänder). Det gäller i hela EU, i Sverige genom [PTSFS 2025:1](https://pts.se/contentassets/b05c8a7d01a64783aafc6a19e1b78590/ptsfs-2025-1-foreskrifter-om-undantag-fran-tillstandsplikt-for-anvandning-av-vissa-radiosandare.pdf) § 146.
MeshCore räknar med 10 procent.
Det gäller varje sändare, även en repeater. **10 är taket, inte ett mål: sätt den aldrig högre.**

> [!NOTE]- Varför gränsen också skyddar nätet
> Medan en repeater sänder kan grannarna som hör den inte sända själva, och sänder två samtidigt
> krockar paketen. En repeater som sänder för mycket dränker repeatrarna runt sig, och deras trafik
> når inte fram.

```text {title="Duty cycle"}
set dutycycle 10
```

### Väg-id

Väg-id (path hash) är de byte av repeaterns nyckel som skrivs in i ett pakets väg. Firmwarens
standard är 1 byte, och det räcker inte: med så korta id delar många repeatrar samma id och
förväxlas med varandra [^faq]. **Använd 3 byte.** 2 byte är det minsta du bör ställa in, och 1 byte
ska du inte lämna kvar.

```text {title="Väg-id: 3 byte"}
set path.hash.mode 2
```

> [!NOTE]- Vad lägena betyder
> `path.hash.mode` gäller repeaterns egna adverts: 0 ger 1 byte, 1 ger 2 byte och 2 ger 3 byte
> [^cli]. Längre id ger färre hopp i en väg, 64, 32 respektive 21, och i praktiken når ingen den
> gränsen [^faq]. Repeatrar med firmware 1.14 eller senare skickar vidare alla storlekar.

### Slingskydd

En repeater med trasig eller ändrad firmware kan sända vidare ett paket som redan har gått förbi.
Då går paketet runt i en slinga, upp till 64 hopp, och blir en paketstorm som tar sändningstid
från alla [^cli]. Slingskyddet slänger ett flood-paket när repeaterns eget id redan står i
paketets väg. **Använd `moderate`.**

```text {title="Slingskydd"}
set loop.detect moderate
```

> [!NOTE]- Lägena, och varför moderate
> Lägena är `off`, `minimal`, `moderate` och `strict`. Hur många gånger repeaterns id får stå i
> vägen innan paketet slängs beror på väg-id:ts storlek [^cli]:
>
> | Läge | 1 byte | 2 byte | 3 byte |
> | --- | --- | --- | --- |
> | `minimal` | 4 | 2 | 1 |
> | `moderate` | 2 | 1 | 1 |
> | `strict` | 1 | 1 | 1 |
>
> `moderate` är en bedömning, inget uppmätt värde. Med väg-id på 1 byte kan `strict` slänga
> riktiga paket när en annan repeater på vägen har samma id, och `minimal` låter paketet gå fyra
> varv. Med 3 byte gör alla tre lägena samma sak. Kommandot finns från firmware 1.14, med `off` som
> standard. Från 1.18 är `minimal` standard, men bara på en ny installation [^src]: en uppgraderad
> repeater står ofta kvar på `off`. `get loop.detect` visar läget.

### Mottagarförstärkning

Radiochippet kan ta emot med förstärkt känslighet (*boosted gain*). Då hör repeatern svagare
signaler. **Slå på den.**

```text {title="Mottagarförstärkning"}
set radio.rxgain on
```

> [!NOTE]- Vilka radior och versioner som har den
> Kommandot finns från firmware 1.14.1, med `on` som standard [^cli]. I 1.14.1 låg inställningen på
> en plats i inställningsfilen som äldre firmware lämnade tom, så en repeater som uppgraderades till
> 1.14.1 utan att flashminnet raderades fick den av. Från 1.15 ligger den sist i filen, och en
> uppgraderad repeater får standardvärdet igen [^rx]. Har du stängt av den själv står den kvar på
> `off`. `get radio.rxgain` visar läget.
>
> Radiochippen SX1262, SX1268 och LR1110 har förstärkningen. En radio utan den, till exempel med
> SX1276, svarar `Error: unsupported` eller `unknown config`. Det är inget fel: där finns inget att
> slå på. Station G2 och G3 är undantaget. Där vill tillverkaren ha den av, och firmwaren byggs
> med `off` [^g2].

### Lösenord

Administratörslösenordet är `password` från början [^cli]. Byt det, annars kan vem som helst
nära radion ändra den.

```text {title="Nytt administratörslösenord"}
password ditt-langa-losenord
```

Starta om när allt är inställt, eller efter finjusteringen i nästa steg:

```text {title="Starta om"}
reboot
```

{{< step-close >}}

{{< step-open icon="radio" title="Finjustera" id="4-finjustera" >}}

Det här är frivilligt, men gör nytta där det finns många repeatrar.

> [!NOTE]- Sändfördröjning: txdelay och direct.txdelay
> När flera repeatrar hör samma paket väntar var och en en slumpad stund innan den sänder vidare,
> så att de inte krockar. `txdelay` (flood-trafik, standard 0,5) och `direct.txdelay` (direkt
> trafik, standard 0,3) styr hur lång den stunden kan bli; högre värden ger färre krockar men
> långsammare trafik [^cli]. Räkna grannarna med `neighbors` och börja här [^meshat]:
>
> | Repeatergrannar | `txdelay` | `direct.txdelay` |
> | --- | --- | --- |
> | 0–1 | 0.3 | 0.1 |
> | 2–4 | 0.5 | 0.3 |
> | 5–9 | 1.0 | 0.5 |
> | 10–14 | 1.5 | 1.0 |
> | 15 eller fler | 2.0 | 2.0 |
>
> ```text {title="Exempel: 5–9 grannar"}
> set txdelay 1.0
> set direct.txdelay 0.5
> ```

> [!NOTE]- Grundvärden: agc.reset.interval, multi.acks och rxdelay
> meshat.se föreslår de här tre som grund [^meshat]:
>
> - `set agc.reset.interval 500`: återställer mottagarens förstärkning med jämna mellanrum, i
>   sekunder (standard 0, av) [^cli].
> - `set multi.acks 1`: slår på stöd för flera kvittenser (standard 0) [^cli].
> - `set rxdelay 0`: stänger av den experimentella fördröjningen för svagt mottagna flood-paket
>   (standard 0) [^cli].

> [!NOTE]- Hur ofta repeatern berättar att den finns
> En repeater skickar en flood-advert var 47:e timme som standard, enligt CLI-referensen;
> MeshCores FAQ säger var 12:e timme [^cli] [^faq]. Värdet ändras med
> `set flood.advert.interval <timmar>` (3–168). Den lokala adverten utan hopp ska vara av,
> `set advert.interval 0`, som är firmwarens standard enligt CLI-referensen [^cli].

{{< step-close >}}

{{< step-open icon="mast" title="Kontrollera att den hörs" id="5-kontrollera-att-den-hörs" >}}

1. Vänta några minuter efter omstarten. Repeatern skickar då en advert.
2. Lista de repeatrar den har hört:

   ```text {title="Grannar"}
   neighbors
   ```

3. Titta på kartan på [startsidan](/). Har en observatör hört repeatern syns den där inom en
   stund, med länkar till grannarna.

{{< step-close >}}

{{< step-open icon="message" title="Testa innan du monterar" id="6-testa-innan-du-monterar" >}}

Gör det här med repeatern på bordet, eller där du lätt når den.

1. Ställ två companions med samma värden som repeatern, och ställ dem så långt isär att de inte
   hör varandra direkt.
2. Låt repeatern stå mittemellan.
3. Skicka en advert från båda companions.
4. Kontrollera att de ser varandra i kontaktlistan, med repeatern på vägen.
5. Skicka ett direktmeddelande och vänta på kvittot.
6. Skriv `test` i länets testkanal {{< testchannel >}}, och se att din repeater finns bland dem
   som hörde det.

{{< step-close >}}

{{< step-open icon="checklist" title="Checklista" id="7-checklista" >}}

[Konfigkollen](https://meshcoresverige.se/wizard/konfigkoll/) läser repeaterns inställningar över USB och visar vad som avviker från riktlinjerna. Gå annars igenom listan för hand.

> [!NOTE]- Checklistan
> - Rätt firmware för radion, och uppdaterad
> - Antennen sitter i, innan ström
> - Radioinställningarna med `set radio`
> - Namn och position
> - `set owner.info`: kontaktuppgift, om du vill
> - `set path.hash.mode 2`: väg-id på 3 byte
> - `set loop.detect moderate`: slingskydd
> - `set radio.rxgain on`: mottagarförstärkning
> - `set dutycycle 10`
> - Nytt administratörslösenord
> - Regionerna, sparade med `region save`
> - Ström och låda klarar platsen och vintern
> - Testad, och syns på kartan

{{< step-close >}}

{{< path-close >}}

## Om något krånglar

[Radion hör inga repeatrar](../../felsokning/hor-inga-repeatrar/), [Repeatern syns inte på kartan](../../felsokning/repeater-syns-inte-pa-kartan/) och [Kommandot region def ger fel](../../felsokning/region-def-fungerar-inte/). Fler problem och lösningar finns i [Felsökning](../../felsokning/).

## Nästa steg

- [Administrera repeatern från appen](../fjarradministration/): ändra inställningar när den sitter
  uppe, utan USB-kabel
- [Regioner](../regioner/): vad regionerna gör med trafiken
- Kartan på [startsidan](/): se din repeater och vilka den når

## Källor

[^cli]: MeshCore, [CLI-referensen](https://github.com/meshcore-dev/MeshCore/blob/main/docs/cli_commands.md): `set radio`, `set dutycycle`, `password`, `txdelay`, `direct.txdelay`, `path.hash.mode`, `agc.reset.interval`, `multi.acks`, `rxdelay`, `flood.advert.interval`, `advert.interval`, `loop.detect`, `radio.rxgain`, `owner.info`.
[^own]: MeshCore, [repeaterns källkod](https://github.com/meshcore-dev/MeshCore/blob/main/examples/simple_repeater/MyMesh.cpp): `ANON_REQ_TYPE_OWNER` svarar utan inloggning med repeaterns namn och `owner.info`.
[^rx]: MeshCore, [CommonCLI.cpp](https://github.com/meshcore-dev/MeshCore/blob/main/src/helpers/CommonCLI.cpp): `rx_boosted_gain` flyttad från byte 79 till slutet av inställningsfilen i 1.15, så att en uppgradering behåller standardvärdet.
[^g2]: MeshCore, [Station G2:s byggfil](https://github.com/meshcore-dev/MeshCore/blob/main/variants/station_g2/platformio.ini): `SX126X_RX_BOOSTED_GAIN=0`, "Must be OFF for the Station G2"; samma för Station G3.
[^src]: MeshCore, [repeaterns källkod](https://github.com/meshcore-dev/MeshCore/blob/main/examples/simple_repeater/MyMesh.cpp): `loop.detect` är `minimal` för nya installationer från 1.18.
[^faq]: MeshCore, [FAQ](https://github.com/meshcore-dev/MeshCore/blob/main/docs/faq.md): väg-id och hopp, flood-adverts.
[^meshat]: meshat.se, [Sätt upp en egen MeshCore-repeater](https://meshat.se/meshcore/satt-upp-egen-repeater/), steg 5 (CC BY 4.0).
