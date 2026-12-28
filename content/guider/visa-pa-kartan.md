---
title: "MeshCore till MQTT och kartan, med en observer"
linkTitle: "MeshCore till MQTT och kartan"
seoTitle: "MeshCore till MQTT: så blir din nod en observer"
description: "Gör din nod till en MeshCore-observer: vad en observer (observatör) skickar till MQTT och kartan, tre sätt att göra det och IATA-koden för ditt län."
weight: 100
group: repeater
source:
  title: "MeshCore till MQTT"
  url: "https://meshat.se/mqtt/meshcore-till-mqtt/"
  license: "CC BY 4.0"
  changes: "Omskriven; tre sätt med egna steg; regionens IATA och förinställning från sidans parametrar; IATA-tabellen ur länsfilerna."
date: 2026-11-12
lastmod: 2026-12-28
checkedFirmware: "1.19"
checkedOn: 2026-12-22
---

Med **MQTT** skickar en MeshCore-nod det den hör vidare till en server över internet, och därifrån
får kartan sin data. En nod som gör det kallas **observer**, på svenska **observatör**: en repeater med Observer-firmware,
eller en dator vid en radio. Meshnätet fungerar likadant utan observatörer. **Din repeater
behöver inte vara observatör för att synas på kartan:** det räcker att en observatör hör dess
advert.

{{< diagram "observer" >}}

## Vad kartan visar

Kartan på [startsidan](/) visar repeatrar och trafik som observatörer har hört. Positionerna är de
som ägarna själva har angett i sina noder (`set lat`, `set lon`), och linjerna mellan repeatrar
visar att den ena har hört den andra. Det som ingen observatör hör syns inte, även om det fungerar.
Companions visas inte, för att skydda var folk bor.

Ju fler observatörer, desto mer av nätet syns, och desto lättare är det att se var det behövs fler
repeatrar.

## Vad en observatör skickar

- Varje paket den hör, med signalstyrka och tid.
- Text i Public och hashtag-kanaler, som alla som vet kanalens namn redan kan läsa [^cp].
- Inte innehållet i direktmeddelanden och privata kanaler: de förblir krypterade.
- En statusrapport var femte minut: modell, firmwareversion, radioinställningar, batterispänning
  och drifttid [^obs].

### Vart Observer-firmwaren skickar

Observer-firmwaren har sex platser för MQTT-servrar, `mqtt1` till `mqtt6`. Ett kort utan PSRAM kör
två av dem samtidigt, ett med PSRAM fem. Efter en ny installation är två platser redan på, och båda
pekar på en tjänst utanför den här sidan [^obs]:

| Plats | Från början | Skickar till |
| --- | --- | --- |
| `mqtt1` | `analyzer-us` | LetsMesh Analyzer i USA (`mqtt-us-v1.letsmesh.net`) |
| `mqtt2` | `analyzer-eu` | LetsMesh Analyzer i EU (`mqtt-eu-v1.letsmesh.net`) |
| `mqtt3` till `mqtt6` | `none` | ingenting |

Varje plats som är på får allt i listan ovan. Inget skickas förrän wifi och `mqtt.iata` är
inställda. Stegen nedan lägger kartans server i `mqtt1`, men **`mqtt2` fortsätter att rapportera
till LetsMesh i EU** tills du stänger av den. Det är inget fel, men det är en tjänst med egna regler
för vad den sparar och visar. Så ser och ändrar du platserna:

```text {title="Se och ändra platserna"}
get mqtt1.preset
get mqtt2.preset
set mqtt2.preset none
```

`get mqtt.presets` listar de färdiga servrarna, `get mqtt2.diag` visar om platsen är ansluten,
och `set mqtt2.preset analyzer-eu` slår på den igen. [Konfigkollen](https://meshcoresverige.se/wizard/konfigkoll/)
visar också platserna. På lou-firmware med fjärrstyrning tar `set cmd on` plats 2 till
kommandoservern på ett kort utan PSRAM, om den står på `analyzer-eu` eller ingenting.

## Välj sätt

| Sätt | Radio | Behöver | Bäst när |
| --- | --- | --- | --- |
| [Observer-firmware](#1-observer-firmware) | repeater med ESP32 | wifi vid repeatern | repeatern står nära wifi |
| [Dator med repeater](#2-en-dator-med-repeatern-på-usb) | vilken repeater som helst | en dator eller Raspberry Pi, egen firmware | repeatern saknar wifi, till exempel nRF52 på sol |
| [Dator med companion](#3-en-dator-med-en-companion) | en companion | en dator eller Raspberry Pi | du vill rapportera utan repeater |

### 1. Observer-firmware (MQTT direkt från repeatern) {#1-observer-firmware}

1. Flasha Observer-firmware från [MeshCore Observer-projektets flasher](https://observer.gessaman.com/);
   se [Välj och flasha firmware](../flasha-firmware/#repeater). Den behöver ett kort med wifi.
2. Ställ in repeatern som vanligt, se [Sätt upp en repeater](../repeater/).
3. Skriv kommandona nedan i en seriell konsol, ett i taget.

```text {title="Wifi"}
set wifi.ssid ditt-natverk
set wifi.pwd ditt-wifi-losenord
```

```text {title="Regionens kod för kartan"}
set mqtt.iata {{< iata >}}
```

```text {title="Servern som kartan hämtar från"}
set mqtt1.preset {{< param "observer.preset" >}}
```

`{{< iata >}}` är koden kartan i {{< region "name" >}} filtrerar på; se [IATA-koden för ditt
län](#iata-koden-för-ditt-län).

```text {title="Valfritt: ingen rapport till LetsMesh i EU"}
set mqtt2.preset none
```

Se [Vart Observer-firmwaren skickar](#vart-observer-firmwaren-skickar).


### 2. En dator med repeatern på USB

[meshcoretomqtt](https://github.com/Cisien/meshcoretomqtt) läser paketen från en repeater som sitter
i en Raspberry Pi eller annan dator med USB, och skickar dem vidare [^m2mqtt].

1. Bygg och flasha repeatern med paketloggning påslagen (byggflaggan `MESH_PACKET_LOGGING=1`);
   den vanliga firmwaren från webbflashern har inte den [^m2mqtt].
2. Anslut repeatern till datorn med USB.
3. Installera meshcoretomqtt med projektets installationsskript och ange servern när det frågar.

### 3. En dator med en companion

[meshcore-packet-capture](https://github.com/agessaman/meshcore-packet-capture) gör samma sak med en
companion, över Bluetooth, USB eller TCP, och behöver ingen egen firmware [^pktcap].

1. Ställ in companion-radion med nätets värden, se [Kom igång med en companion](../companion/).
2. Installera meshcore-packet-capture på datorn med projektets installationsskript.
3. Välj hur den ska ansluta till radion, och ange servern.

{{< region-mqtt >}}

## Kontrollera

Efter några minuter ska repeatern ha en blå ring (observatör) på kartan på [startsidan](/), och
siffran för observatörer öka. Utan ring syns den redan, om en annan observatör hör den.

{{< meshmapper >}}

Syns den inte? Se [Repeatern syns inte på kartan](../../felsokning/repeater-syns-inte-pa-kartan/), [Observatören rapporterar inte till kartan](../../felsokning/observer-syns-inte/) och [Observatören tappar Wi-Fi gång på gång](../../felsokning/wifi-tappar/).

## IATA-koden för ditt län

Kartan sorterar observatörernas rapporter efter en kod med tre bokstäver, lånad från flygplatsernas
IATA-koder. Koden är inte samma sak som regionen: regionen styr vilka repeatrar som för trafiken
vidare, IATA-koden bara var rapporten hamnar.

{{< iata-table >}}

## Andra kartor

- [map.meshcore.io](https://map.meshcore.io): MeshCore-projektets officiella karta [^faq].
- [MeshMapper](https://swe.meshmapper.net/): var nätet faktiskt når, uppmätt av folk som kör, cyklar
  eller går med en radio; se [Verktyg för dig som har en nod](../for-nodagare/).
- [meshat.se](https://meshat.se/): kartor och en guide till fler sätt att rapportera,
  [MeshCore till MQTT](https://meshat.se/mqtt/meshcore-till-mqtt/).

Vill du ha en egen server för rapporterna: [En egen broker för regionen](../egen-broker/).

## Källor

[^cp]: MeshCore, [companion-protokollet](https://github.com/meshcore-dev/MeshCore/blob/main/docs/companion_protocol.md), kanaltyper.
[^m2mqtt]: [meshcoretomqtt](https://github.com/Cisien/meshcoretomqtt), README.
[^pktcap]: [meshcore-packet-capture](https://github.com/agessaman/meshcore-packet-capture), README.
[^obs]: MeshCore Observer, [källkoden](https://github.com/agessaman/MeshCore/tree/observer-firmware): `src/helpers/MQTTDefaults.h` (platsernas start), `MQTTPresets.h` (servrarna), `CommonCLI_Observer.cpp` (kommandona) och `MQTTPayloadBuilder.cpp` (statusrapporten), version 1.19.
[^faq]: MeshCore, [FAQ](https://github.com/meshcore-dev/MeshCore/blob/main/docs/faq.md), 1.2.
