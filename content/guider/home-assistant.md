---
title: "Se dina noders batteri i Home Assistant"
seoTitle: "Lou-repeatrar i Home Assistant: batteri och drifttid"
description: "Så får du batteri och status för dina egna repeatrar med lou-firmware in i Home Assistant, med integrationen meshcore-homeassistant."
weight: 62
group: repeater
date: 2026-12-25
lastmod: 2026-12-29
---

Har du egna repeatrar med [lou-firmware](../firmware-lou/) kan Home Assistant visa batterispänning,
drifttid och när de senast hördes. Varje nod blir en egen enhet, så du kan rita grafer och få en avisering
när batteriet är lågt.

Har repeatrarna vanlig firmware, eller vill du skicka meddelanden från Home Assistant? Då behöver du en egen radio:
[MeshCore i Home Assistant](../meshcore-home-assistant/).

## Det här behöver du

- **Home Assistant**, med administratörsrättigheter.
- **Minst en egen nod med lou** och fjärrstyrning påslagen, med din kommandonyckel. Batteriet kommer med
  från lou-21.
- **Nyckelfilen från mccontrol** och dess lösenfras. Du får den i [mccontrol](https://mccontrol.meshcoresverige.se/)
  under **Nyckel och backup**, **Spara säkerhetskopia**. [Så kom mccontrol till](https://louie.se/projects/mccontrol/)
  (på engelska).

> [!WARNING] Säkerhetskopiorna innehåller din nyckel
> Home Assistant sparar nyckeln öppnad i sina inställningar. Den som får tag i en säkerhetskopia av din Home
> Assistant kan styra dina noder. Förvara kopiorna lika säkert som nyckelfilen.

## Installera

**Home Assistant 2026.11 eller nyare:**

1. Gå till **Inställningar**, **Marketplace**. Första gången får du godkänna en varning och koppla ett GitHub-konto.
2. Välj **Lägg till från länk** (uppe till höger), klistra in `https://github.com/the-louie/meshcore-homeassistant`
   och lägg till.
3. Öppna integrationens sida: den ligger under fliken **Bläddra**, i gruppen **Ny**. Klicka på namnet.
4. Öppna menyn med tre prickar på den sidan (inte den i listan) och välj **Inkludera förhandsversioner** och sedan
   **Inkludera**. Det behövs så länge integrationen bara finns som testversion.
5. Välj **Installera**, kontrollera att versionen börjar med v0.3.0 och välj **Installera** igen. Den gula rutan om
   egen risk är normal för något som inte följer med Home Assistant.
6. Starta om Home Assistant.

**Home Assistant 2026.10 eller äldre**, med [HACS](https://hacs.xyz):

1. Öppna **HACS**, välj menyn med tre prickar och sedan **Custom repositories**.
2. Klistra in `https://github.com/the-louie/meshcore-homeassistant`, välj typen **Integration** och lägg till.
3. Sök upp **meshcore-homeassistant** i HACS, slå på **Show beta versions** för den och ladda ner.
4. Starta om Home Assistant.

## Lägg in nyckeln

1. Gå till **Inställningar**, **Enheter och tjänster**, **Lägg till integration** och välj
   **meshcore-homeassistant**.
2. Ladda upp nyckelfilen och skriv lösenfrasen.

En nod med wifi dyker upp inom några sekunder. En nod utan wifi hör av sig över meshen var 12:e till 23:e timme,
och en Observer med lou-21 eller senare måste höra den. Den syns så fort kommandoservern har fått ett sådant
meddelande, så vänta ett dygn innan du felsöker.

## Batteriet i procent

Procenten räknas ut från spänningen och är en uppskattning. Välj batterityp per nod under **Konfigurera**,
**Batterityp för en nod**: litiumjon (förvalt), LiFePO4 eller inget. För LiFePO4 är siffran bara ungefärlig mellan
90 och 20 %, eftersom spänningen knappt ändras däremellan. Titta på volten i stället.

Ett värde är lika gammalt som meddelandet det kom i. För en nod utan wifi kan det vara nästan ett dygn.

## Få en avisering vid lågt batteri

Byt ut enheterna mot dina egna:

```yaml {title="Automation"}
alias: Lågt batteri i repeatern
triggers:
  - trigger: numeric_state
    entity_id: sensor.min_repeater_batterispanning
    below: 3.5
actions:
  - action: notify.notify
    data:
      message: "Repeatern har {{ trigger.to_state.state }} V kvar."
```

## Styra noden

En nod med wifi får också knappar för att starta om, skicka en advert och läsa av batteriet direkt. Integrationen
skickar aldrig ett kommando av sig själv, bara när du trycker på en knapp eller när en automation du har skrivit
gör det.

En nod utan wifi får också knappar. Kommandot går då genom en av dina noder med wifi som har **Relay** på own
eller any, och varje tryck är en sändning på meshen.

## Om noden inte syns

- **Är nyckeln rätt?** Integrationen ser bara noder som är inställda på just den nyckel du laddade upp. Kontrollera
  med samma nyckel i mccontrol. Syns noden inte där heller sitter felet inte i Home Assistant.
- **Har noden nyligen bytt nyckel?** Meddelanden från tiden före bytet går inte att öppna med den nya. Vänta på
  nästa.
- **Saknar noden wifi?** Då måste en Observer med lou-21 eller senare höra den.
