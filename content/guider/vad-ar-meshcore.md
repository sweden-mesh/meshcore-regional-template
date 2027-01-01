---
title: "Vad är MeshCore?"
seoTitle: "Vad är MeshCore? En guide på svenska"
description: "Vad MeshCore är, på svenska: ett LoRa-mesh av små radior som fungerar utan internet och mobilnät, vad det kan användas till och hur ett meddelande tar sig fram."
weight: 10
group: start
source:
  title: "Vad är MeshCore?"
  url: "https://meshat.se/meshcore/meshcore-info/"
  license: "CC BY 4.0"
  changes: "Omskriven och förkortad för regionala sidor; observatörsrollen, flooding och vägar tillagda; kartlänkarna ersatta av kartan på startsidan."
date: 2026-11-12
lastmod: 2026-12-27
checkedFirmware: "1.18"
checkedOn: 2026-11-18
---

MeshCore skickar textmeddelanden mellan små LoRa-radior. Meddelandena går från radio till
radio, utan mobilnät, wifi eller internet. När många radior hjälps åt att föra trafiken vidare
bildar de ett **meshnät**, och varje radio i nätet kallas en **nod**.

## Fungerar utan internet och mobilnät

MeshCore behöver varken internet eller mobilnät. Telefonen är bara skärm och tangentbord för din
radio, över Bluetooth.

Internet behövs bara för det som ligger utanför meshnätet: kartan på den här sidan, appens
kartbilder och observatörer som skickar det de hör till en server med
[MQTT](../visa-pa-kartan/).

## Vad kan du använda det till?

- Skicka meddelanden där mobilen saknar täckning, i skogen, på sjön eller på landet.
- Prata med andra i närheten i en gemensam kanal för ditt län.
- Ha en reserv när el och mobilnät går ner; se [MeshCore när el och mobilnät går
  ner](../nar-natet-gar-ner/).
- Bygga nätet tillsammans med andra, med repeatrar på höga platser.

## Nodernas roller

Samma sorts radio får olika roller beroende på vilken firmware den har.

{{< diagram "roles" >}}

Companion
: Din personliga radio, kopplad till appen. Den för **inte** vidare andras trafik.

Repeater
: För trafiken vidare, så att meddelanden når längre. Gör mest nytta högt upp med fri sikt.

Observatör
: En repeater som också rapporterar vad den hör över internet. Så vet kartan på
  [startsidan](/) vilka noder som finns.

Room server
: Sparar inlägg i ett gemensamt rum, som en anslagstavla, så att du kan läsa ikapp. Se
  [Room server](../room-server/).

Alla noder har ett namn som andra ser; se hur du ska [namnge noden](../namnge-noden/). Orden
som används här, som *advert*, *flooda* och *väg*, förklaras i [ordlistan](../ordlista/).

## Så tar sig ett meddelande fram

Ett meddelande skickas som ett **paket**. Första gången skickas det ofta som *flood*: varje
repeater som hör paketet sänder det vidare en gång, tills det har nått så långt det kan. Varje
repeater som för det vidare lägger till sig själv i paketets **väg** (path).

{{< flow >}}

När mottagaren svarar kan svaret skickas *direkt* längs den väg som fungerade, i stället för att
floodas över hela nätet igen. Det sparar sändningstid, och sändningstid är det som är dyrt i ett
LoRa-nät: bara en nod i taget kan sända på samma frekvens.

> [!NOTE]- Exakt hur
> - Ett direktmeddelande floodas första gången. Mottagarens kvitto kommer tillbaka med listan över
>   repeatrarna på vägen, och nästa meddelande går direkt längs den [^faq].
> - Kanalmeddelanden floodas alltid, eftersom de inte har en enda mottagare [^faq].
> - Paket kan gå upp till 64 hopp. Varje repeater skrivs in i vägen med 1, 2 eller 3 byte av sin
>   nyckel; med 2 byte blir gränsen 32 hopp och med 3 byte 21 hopp, men risken minskar att två
>   repeatrar förväxlas [^faq].

Nätet i {{< region "name" >}} använder regionen (scope) `{{< region "scope" >}}`, som håller
lokal trafik lokal. Mer om det i [Regioner](../regioner/).

## Vad det inte gör

- Det skickar bara text, högst 160 byte per meddelande [^text]. Å, ä och ö tar två byte var.
- Det klarar inte röst eller bilder.
- Det lovar inte att ett meddelande kommer fram. Nätet byggs av frivilliga, och en väg kan vara
  borta.
- Alla delar på samma sändningstid. Ett långt samtal i en kanal tar tid från alla i regionen; se
  [God sed i nätet](../etikett/).

## Fakta i korthet

| Vad | Kort svar |
| --- | --- |
| Band | 868 MHz, [inställningarna för Sverige](../radioinstallningar/) |
| Licens | behövs inte, se [frågorna](../../fragor/#licens) |
| Hopp | upp till 64 repeatrar på vägen [^faq] |
| Meddelande | högst 160 byte, se [Kanaler](../kanaler/#hur-långt-kan-ett-meddelande-vara) [^text] |
| Kryptering | direktmeddelanden och privata kanaler, se [frågorna](../../fragor/#kryptering) |
| Appar | Android, iOS, Windows, Mac och webben, se [Companion](../companion/) [^faq] |
| Kostnad | radion; appen är gratis för meddelanden, se [Skaffa hårdvara](../skaffa-hardvara/) |

> [!NOTE] Officiell information
> MeshCore-projektets egen webbplats är [meshcore.io](https://meshcore.io), med
> [dokumentation](https://docs.meshcore.io/) och nya versioner. `meshcore.co.uk` är inte
> projektets officiella sida.

## MeshCore i Sverige

Regler
: Bandet är fritt att använda utan licens, med gränser för sändeffekten (högst 500 mW ERP på
  869,4–869,65 MHz) och för sändningstiden (duty cycle). Med regionens standardinställningar
  håller du dig inom dem.

Kostnad
: En radio kostar från ett par hundra kronor till ungefär tusen för en färdig enhet med skärm.
  Nätet har inga abonnemang eller avgifter.

I nyheterna
: TV4 har berättat om nätet i Västerbotten, i [Bygger eget radionät](https://www.tv4.se/artikel/5Frw4pRToGwrcn8m6vdOaU/bygger-eget-radionaet-naesta-steg-i-den-digitala-preppingen).

## Räckvidd

Räckvidden avgörs mer av höjd, antenn och terräng än av sändeffekt. Från en mast eller ett
högt hus når en repeater långt; från en källare knappt grannen. Därför är några få välplacerade
repeatrar värda mer än många lågt placerade. Hör din radio bara en repeater är det oftast
normalt: se [Jag hör bara en repeater](../../felsokning/bara-en-repeater/).

## Det här behöver du

Det här räcker för att skicka och ta emot. Repeatrarna på höga platser har andra satt upp.

{{< path kind="choices" label="Det du behöver, och vart du går sedan" >}}
{{< step icon="radio" title="En radio" page="guider/skaffa-hardvara" >}}
En LoRa-radio som MeshCore stöder, och en antenn för 868 MHz-bandet.
{{< /step >}}
{{< step icon="download" title="Firmware" page="guider/flasha-firmware" >}}
MeshCore-firmware på radion. Att installera den kallas att *flasha*.
{{< /step >}}
{{< step icon="phone" title="Appen" page="guider/companion" >}}
MeshCore-appen i telefonen eller datorn, kopplad till radion.
{{< /step >}}
{{< step icon="pin" title="Rätt region" page="guider/regioner" >}}
Vilken region du ska använda här. Kartan på [startsidan](/) visar repeatrarna nära dig.
{{< /step >}}
{{< step icon="sliders" title="Eller Meshtastic?" page="guider/meshcore-eller-meshtastic" >}}
Ett annat system på samma radior, som inte pratar med MeshCore.
{{< /step >}}
{{< /path >}}

{{< infoblad >}}

## Källor

[^faq]: MeshCore, [FAQ](https://github.com/meshcore-dev/MeshCore/blob/main/docs/faq.md): hopp och väg-id, flood och direkt, kanaler, appar och köp i appen.
[^text]: MeshCore, [BaseChatMesh.h](https://github.com/meshcore-dev/MeshCore/blob/main/src/helpers/BaseChatMesh.h), `MAX_TEXT_LEN`; UTF-8 enligt [RFC 3629](https://www.rfc-editor.org/rfc/rfc3629).
