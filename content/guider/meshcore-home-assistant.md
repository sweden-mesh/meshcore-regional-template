---
title: "MeshCore i Home Assistant"
seoTitle: "MeshCore i Home Assistant: installera och få batterivarning"
description: "Koppla en MeshCore-radio till Home Assistant med USB, Bluetooth eller nätverk. Få en varning när repeaterns batteri är lågt och skicka meddelanden."
weight: 61
group: repeater
date: 2026-12-29
lastmod: 2026-12-29
---

Med en egen MeshCore-radio kan Home Assistant visa batteriet i dina repeatrar, varna innan det tar slut och skicka
meddelanden över meshen. Guiden gäller MeshCores egen integration, som fungerar med vanlig firmware. Version 3.0.10
är den vi har läst.

Kör dina repeatrar [lou-firmware](../firmware-lou/) finns en annan väg som inte behöver någon radio hemma:
[Se dina noders batteri i Home Assistant](../home-assistant/). De två kan köras samtidigt.

## Det här behöver du

- **Home Assistant 2025.6 eller nyare**, med administratörsrättigheter.
- **En radio med companion-firmware** som Home Assistant får ha för sig själv. En repeater går inte att ansluta direkt:
  den läses av över radio, genom din companion. Se [Välj och flasha firmware](../flasha-firmware/).
- **Ett GitHub-konto**, som Home Assistant vill koppla när du installerar något som inte följer med.

## Välj anslutning: USB, Bluetooth eller nätverk

| Anslutning | Passar när | Tänk på |
|---|---|---|
| USB | radion kan stå vid datorn som kör Home Assistant | radion ska ha companion-firmware för **USB** |
| Bluetooth | radion står nära, men utan kabel | datorn behöver en egen Bluetooth-adapter. En Bluetooth-proxy klarar inte parning med PIN |
| Nätverk (TCP) | radion står någon annanstans i huset | MeshCores färdiga filer för 1.19 har ingen companion med wifi, så du får bygga en själv eller använda en brygga |

**Välj USB om du kan.** Det är den enklaste vägen, och radion får ström på samma gång. Sitter antennen dåligt
där datorn står är en längre USB-kabel ofta en enklare lösning än Bluetooth.

## Installera integrationen (Marketplace eller HACS)

**Home Assistant 2026.11 eller nyare:**

1. Gå till **Inställningar**, **Marketplace**. Första gången får du godkänna en varning och koppla ditt GitHub-konto.
2. Välj **Lägg till från länk** (uppe till höger), klistra in `https://github.com/meshcore-dev/meshcore-ha` och lägg till.
   Du hittar den inte genom att söka. **MeshCore Chat**, som finns i listan, är något annat.
3. Öppna integrationens sida och välj **Installera**. Varningen om egen risk är normal för något som inte följer med Home
   Assistant.
4. Starta om Home Assistant.

**Home Assistant 2026.10 eller äldre**, med [HACS](https://hacs.xyz):

1. Öppna **HACS**, välj menyn med tre prickar och sedan **Custom repositories**.
2. Klistra in `https://github.com/meshcore-dev/meshcore-ha`, välj typen **Integration** och lägg till.
3. Sök efter **MeshCore** och välj **Download**.
4. Starta om Home Assistant.

## Anslut radion

Integrationen finns inte på svenska, så menyerna i den är på engelska.

1. Gå till **Inställningar**, **Enheter och tjänster**, **Lägg till integration** och välj **MeshCore**.
2. Välj `usb`, `ble` eller `tcp` under **Connection Type**.
3. Fyll i formuläret:
   - **USB:** sökvägen till radion, till exempel `/dev/ttyUSB0` eller `/dev/ttyACM0`. Låt hastigheten stå på 115200.
   - **Bluetooth:** välj radion i listan. Är listan tom får du skriva in adressen.
   - **TCP:** adressen och porten. Porten är 5000 om du inte har ändrat den.
4. Öppna enheten och kontrollera att **Node Status** är **Online**. Jämför **Frequency**, **Bandwidth** och
   **Spreading Factor** med [de svenska inställningarna](../radioinstallningar/).

## Lägg till en repeater

Repeatern måste finnas bland kontakterna i din companion. Att Home Assistant har hört den räcker inte.

1. Gå till **Inställningar**, **Verktyg** (hette tidigare **Utvecklarverktyg**), **Åtgärder**, växla till **YAML-läge**
   och hämta repeatern som kontakt. Tryck sedan på **Utför åtgärd**. Byt ut
   `a1b2c3a1b2c3` mot de första 12 tecknen i repeaterns publika nyckel:

   ```yaml {title="Åtgärd"}
   action: meshcore.execute_command
   data:
     command: "add_contact a1b2c3a1b2c3"
   ```

2. Gå till **Inställningar**, **Enheter och tjänster**, **MeshCore**, **Konfigurera** och välj **Add Repeater Station**.
3. Välj repeatern. Prova först med tomt lösenord: en repeater utan gästlösenord släpper in dig som gäst, och en gäst får
   läsa batteri och status. Annars skriver du gästlösenordet. Administratörslösenordet behövs inte för det här, och Home
   Assistant sparar det du skriver.
4. Låt **Telemetry Refresh Rate** stå på 7200 sekunder.

Nu frågar Home Assistant repeatern om dess status varannan timme.

> [!IMPORTANT] Varje fråga använder allas sändtid
> Med en känd väg sänds frågan en gång av varje repeater på vägen. Utan känd väg blir den en flood, som alla repeatrar
> som hör den skickar vidare. Integrationen håller igen sig själv, men två timmar räcker gott för ett batteri. Det går
> att fråga var femte minut. Gör inte det. Låt **Enable Telemetry Polling** och **Enable Neighbor Entities** vara av
> om du inte använder dem.

## Få en varning när repeaterns batteri är lågt

Spänningen heter `sensor.meshcore_<nyckel>_bat_<namn>`, där nyckeln är de första 10 tecknen i repeaterns publika nyckel.
Leta upp den på repeaterns enhet i Home Assistant och byt ut den i exemplet:

```yaml {title="Automation"}
alias: Lågt batteri i repeatern
triggers:
  - trigger: numeric_state
    entity_id: sensor.meshcore_a1b2c3a1b2_bat_min_repeater
    below: 3.6
    for: "00:10:00"
conditions:
  - condition: template
    value_template: >
      {{ this.attributes.last_triggered is none
         or now() - this.attributes.last_triggered > timedelta(hours=24) }}
actions:
  - action: notify.send_message
    target:
      entity_id: notify.min_telefon
    data:
      title: Lågt batteri
      message: "Repeatern har {{ trigger.to_state.state }} V kvar."
```

Byt `notify.min_telefon` mot din telefon. Den finns i listan när Home Assistant-appen är installerad. Villkoret
gör att du får högst en varning per dygn. Utan det kommer en ny varje gång repeatern varit borta och kommit tillbaka med
lågt batteri.

**Gå på volten, inte på procenten.** Integrationen räknar procenten som en rak linje från 3,0 till 4,2 V, och så töms inte
ett litiumjonbatteri. Vid 3,69 V visar den 57 %. Med den urladdningskurva vi själva använder är det ungefär 10 % kvar.
Gränsen 3,6 V gäller litiumjon. Ett LiFePO4-batteri ligger lägre även när det är fullt och behöver en egen gräns.

En repeater som tystnar kan också ha slut på batteri. Lägg gärna till en varning för det:

```yaml {title="Automation"}
alias: Repeatern svarar inte
triggers:
  - trigger: state
    entity_id: binary_sensor.meshcore_a1b2c3a1b2_online_min_repeater
    to: "off"
    for:
      minutes: 10
actions:
  - action: notify.send_message
    target:
      entity_id: notify.min_telefon
    data:
      title: Repeatern svarar inte
      message: "Den har inte svarat på minst fem timmar."
```

Har du flera repeatrar med lou-firmware kan du läsa av och styra dem med mccontrol, utan att fråga över radio varje gång.
[Så kom mccontrol till](https://louie.se/projects/mccontrol/) (på engelska).

## Visa noderna på en dashboard

Home Assistants egna kort räcker långt. Öppna en dashboard (kontrollpanel), välj pennan, tryck på **Lägg till
kort**, välj **Manuell** och klistra in det här. Byt ut nyckeln och namnet, som i varningen ovan:

```yaml {title="Kort"}
type: entities
title: Min repeater
entities:
  - entity: binary_sensor.meshcore_a1b2c3a1b2_online_min_repeater
    name: Svarar
  - entity: sensor.meshcore_a1b2c3a1b2_bat_min_repeater
    name: Batteri
  - entity: sensor.meshcore_a1b2c3a1b2_uptime_min_repeater
    name: Drifttid
```

Vill du se hur spänningen sjunker och stiger över dygnet lägger du till ett kort av typen `history-graph` med samma
batterisensor. Integrationens dokumentation har också
[färdiga kort för meddelanden och karta](https://meshcore-dev.github.io/meshcore-ha/docs/ha/dashboard/overview).

> [!WARNING] Uppdatera kort som andra har gjort
> En nods namn skickas över radio, och vem som helst kan välja det. I `meshcore-card` före version 0.3.3 kunde ett namn
> köra kod i Home Assistant så fort någon öppnade en dashboard med kortet
> ([CVE-2026-45323](https://github.com/jpettitt/meshcore-card/security/advisories/GHSA-5vrg-xpcj-xppc), rättat i maj 2026).
> Använder du det kortet, eller en annan panel som visar nodernas namn, se till att du har den senaste versionen.

## Skicka och ta emot meddelanden

Ett meddelande till en kanal. Kanalens nummer ser du i listan **MeshCore Channel**:

```yaml {title="Åtgärd"}
action: meshcore.send_channel_message
data:
  channel_idx: 2
  message: "Garageporten står öppen"
```

Ett direktmeddelande till en kontakt:

```yaml {title="Åtgärd"}
action: meshcore.send_message
data:
  pubkey_prefix: a1b2c3a1b2c3
  message: "Garageporten står öppen"
```

Meddelandet får vara högst 160 byte. I en kanal räknas även radions namn in, och å, ä och ö tar två byte var.

Varje meddelande som kommer in blir händelsen `meshcore_message`. Den kommer också för det du själv skickar, så sortera
bort det, annars kan en automation svara sig själv:

```yaml {title="Automation"}
alias: Visa meddelanden från meshen
triggers:
  - trigger: event
    event_type: meshcore_message
conditions:
  - condition: template
    value_template: "{{ not (trigger.event.data.outgoing | default(false)) }}"
actions:
  - action: persistent_notification.create
    data:
      title: MeshCore
      message: >-
        {{ trigger.event.data.sender_name | default('Okänd', true) }}:
        {{ trigger.event.data.message }}
mode: queued
```

> [!WARNING] Låt inte automationer skriva på Public
> Alla i nätet får det du skickar där, och varje meddelande tar sändtid. Använd en
> [privat kanal](../kanaler/) för det ditt hus har att säga. Låt aldrig ett meddelande från en öppen kanal låsa upp eller
> starta något: vem som helst kan skriva där, under vilket namn som helst.

### Lägg till en kanal

En ledig plats visas som `(unused)` i listan **MeshCore Channel**. Välj en ledig plats och kör den här åtgärden, med kanalens
nummer och namn. Citattecknen måste vara med, annars läser YAML allt efter `#` som en kommentar:

```yaml {title="Åtgärd"}
action: meshcore.execute_command
data:
  command: "set_channel 1 #minkanal"
```

En kanal vars namn börjar med `#` kan alla som känner till namnet läsa. En privat kanal får ett namn utan `#` och en
hemlighet på 32 tecken (0–9 och a–f) sist i kommandot. Skapa den med `openssl rand -hex 16` och ge den bara till dem som ska vara med.
**Utelämnar du hemligheten blir kanalen inte privat.** Rör inte plats 0: där ligger Public.

### Skicka en advert

En *advert* talar om för andra att din radio finns. Den skickas med samma åtgärd:

```yaml {title="Åtgärd"}
action: meshcore.execute_command
data:
  command: "send_advert"
```

Så når den bara dem som hör din radio direkt. Med `send_advert true` skickar repeatrarna den vidare genom nätet, och det
kostar sändtid för alla. Gör det när du har satt upp radion eller bytt namn på den, inte på schema.

## Behöver du MQTT?

Nej. Inget i den här guiden behöver MQTT: integrationen talar direkt med radion och använder inte Home Assistants
MQTT-integration. Den kan däremot skicka vidare det radion hör till en eller flera MQTT-servrar, och gör det först när du
själv lägger till en under **Manage MQTT Brokers**.

## Vanliga fel

### `Failed to connect`

Radion svarade inte inom 10 sekunder. Kontrollera kabeln, sökvägen och att radion har firmware
för just den anslutningen: en companion för Bluetooth svarar inte på USB.

### Bluetooth hittar radion men ansluter inte

Går anslutningen genom en Bluetooth-proxy fungerar inte PIN-koden. Använd en
adapter i datorn, eller byt till USB.

### `Contact not found` när du lägger till repeatern

Home Assistant har hört repeatern, men den finns inte som kontakt i
din companion. Kör `add_contact` enligt ovan.

### `Failed to log in to repeater`

Fel lösenord, eller så hördes repeatern inte. Testa samma inloggning från appen.

### Repeaterns värden är otillgängliga

Efter en omstart är de det tills repeatern har svarat. Annars har den inte svarat på
sex timmar. Efter fem dygn utan svar slutar integrationen fråga, tills den hör repeatern igen eller du sparar om den under
**Manage Monitored Devices**.

### `Mesh traffic … lane is empty`

Du har skickat fler frågor eller meddelanden än integrationen tillåter. Vänta så länge
som meddelandet säger, och fråga mer sällan.

### Telefonen får inga meddelanden från samma radio

Home Assistant hämtar dem först. Stäng av **Retrieve queued incoming
messages** under **Global Settings**, eller ge Home Assistant en egen radio.

### Hundratals nya enheter för noder du inte känner

Välj **Data only** under **Contact Discovery Mode** i
**Global Settings**.

### Uppgradering från version 2

Ta en säkerhetskopia av Home Assistant först. Det går inte att gå tillbaka till 2.x utan den.
Byt sedan **Mesh Traffic Policy** till **Governed**, som är snällare mot nätet. Gamla installationer behåller annars den
äldre regeln.

## Läs mer

- [Integrationens egen dokumentation](https://meshcore-dev.github.io/meshcore-ha/) (på engelska)
- [Att komma igång med MeshCore](https://louie.se/experiments/gets-started-with-meshcore/), louie.se (på engelska)
- [Om MeshCore Sverige](https://louie.se/projects/meshcore-sverige/), louie.se (på engelska)
