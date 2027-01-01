---
title: "Kom igång med MeshCore"
seoTitle: "Kom igång med MeshCore: guide för nybörjare"
description: "Så kan du komma igång med MeshCore som nybörjare: skaffa en radio, flasha firmware, anslut appen och skicka ditt första meddelande. Fem steg med länets värden."
date: 2026-11-18
lastmod: 2026-12-27
---

Du behöver tre saker: en LoRa-radio, MeshCore-firmware på den och appen i telefonen. Ingen lödning
och ingen licens.

{{< path kind="overview" label="Vägen från nybörjare till expert" >}}
{{< step icon="message" title="Första meddelandet" href="#forsta-meddelandet" >}}
Fem steg, sedan pratar du över radio från telefonen.
{{< /step >}}
{{< step icon="mast" title="Bygg nätet" href="#bygg-natet" >}}
En egen repeater gör nätet större där du bor.
{{< /step >}}
{{< step icon="sliders" title="Mät och styr" href="#mat-och-styr" >}}
Se nätet på kartan och sköt dina noder på distans.
{{< /step >}}
{{< /path >}}

## Till ditt första meddelande {#forsta-meddelandet}

{{< path label="Fem steg till ditt första meddelande" >}}
{{< step icon="book" title="Förstå grunderna" meta="6 minuters läsning" page="guider/vad-ar-meshcore" >}}
MeshCore skickar korta textmeddelanden mellan radior, utan internet och mobilnät. Din radio, en
*companion*, pratar med telefonen. Repeatrar för meddelandet vidare.
{{< /step >}}
{{< step icon="radio" title="Skaffa en radio" meta="Från några hundra kronor" page="guider/hardvara-companion" page2="guider/skaffa-hardvara" >}}
Enklast är en färdig enhet med låda och batteri, för 868 MHz. Se i webbflashern att modellen finns
innan du köper.
{{< /step >}}
{{< step icon="download" title="Flasha firmware" page="guider/flasha-firmware" href2="param:firmware.flasher" cta2="Öppna webbflashern" >}}
Koppla radion till datorn med USB och öppna webbflashern i Chrome eller Edge. Välj din modell och
**Bluetooth Companion**. Det är klart när flashern säger det och radion har startat om.
{{< /step >}}
{{< step icon="phone" title="Anslut appen" page="wizard/companion-snabb" else="guider/companion" page2="guider/companion" >}}
Slå på Bluetooth och välj radion i MeshCore-appen. PIN-koden står på radions skärm, annars är den
ofta `123456`. Fyll sedan i [värdena här nedanför](#varden).
{{< /step >}}
{{< step icon="message" title="Skicka ditt första meddelande" page="guider/forsta-meddelandet" >}}
Skicka en flood-advert, så att andra ser dig. Lägg till länets testkanal och skriv `test`. Svaren
kommer utspridda under några minuter, så skriv inte igen medan du väntar.
{{< /step >}}
{{< /path >}}

### Värdena du fyller i {#varden}

{{< settings >}}

Testkanal: {{< testchannel >}}

Krånglar det? [Felsökningen](/felsokning/) börjar med verktyg som letar felet åt dig.

## Bygg nätet {#bygg-natet}

En repeater högt upp gör nätet större för alla omkring dig.

{{< path kind="choices" label="Sätt att bygga nätet" >}}
{{< step icon="mast" title="En repeater i fönstret" page="guider/snabbstart-repeater" page2="wizard/repeater-snabb" >}}
Den enklaste repeatern är en radio till, i ett fönster högt upp.
{{< /step >}}
{{< step icon="pin" title="Kolla platsen först" page="guider/kolla-platsen" >}}
Mät hur bra platsen hörs innan du monterar något där.
{{< /step >}}
{{< step icon="sun" title="Utan eluttag" page="wizard/solcell" page2="guider/solnoder" >}}
Solpanel och batteri som klarar vintern där du bor.
{{< /step >}}
{{< step icon="home" title="Bra plats men ingen radio" page="bli-nodvard" >}}
Låt någon annans repeater sitta hos dig.
{{< /step >}}
{{< /path >}}

{{< infoblad >}}

## Mät och styr {#mat-och-styr}

{{< path kind="choices" label="Sätt att mäta och styra" >}}
{{< step icon="checklist" title="Kontrollera inställningarna" page="wizard/konfigkoll" >}}
Verktyget läser av noden, visar vad som avviker och rättar det med en knapp.
{{< /step >}}
{{< step icon="pin" title="Syns på kartan" page="guider/visa-pa-kartan" >}}
En observatör rapporterar vad den hör, så att nätet syns på kartan.
{{< /step >}}
{{< step icon="sliders" title="Sköt noderna på distans" page="guider/firmware-lou" cta="Firmware lou med fjärrstyrning" page2="guider/fjarradministration" >}}
Ändra inställningar utan att klättra upp till repeatern.
{{< /step >}}
{{< step icon="home" title="Batteriet i Home Assistant" page="guider/home-assistant" cta="Guide för Home Assistant" page2="guider/meshcore-home-assistant" >}}
Få en varning innan en nod tar slut.
{{< /step >}}
{{< /path >}}
