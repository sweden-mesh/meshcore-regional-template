---
title: "Välj och flasha firmware"
description: "Flasha MeshCore från webbläsaren: standardfirmware från den officiella webbflashern för companion och repeater, Observer för kartan, och om något krånglar."
weight: 18
group: start
source:
  title: "Sätt upp en egen MeshCore Companion"
  url: "https://meshat.se/meshcore/satt-upp-egen-companion/"
  license: "CC BY 4.0"
  changes: "Flashningsdelen omskriven som egen guide; val av firmware via firmwareväljaren; filer och adresser för ESP32; felsökning tillagd."
date: 2026-11-12
lastmod: 2026-12-29
checkedFirmware: "1.18"
checkedOn: 2026-11-18
---

Att *flasha* är att installera programvaran (firmware) i radion. Samma radio kan bli companion,
repeater eller room server beroende på vilken firmware du väljer, och du kan alltid flasha om den.
Vilken radio du ska välja står i [Skaffa hårdvara](../skaffa-hardvara/).

## Det här behöver du

- Radion och en **USB-kabel som klarar data**. Många kablar laddar bara; byt kabel om datorn
  inte hittar radion.
- En dator med **Chrome eller Edge**, eller **Firefox 151 eller senare**. Flashningen sker via Web
  Serial, som de webbläsarna har. Safari har det inte, och stödet i mobiler varierar.

## Välj firmware {#1-välj-firmware}

Börja med MeshCore-projektets egen firmware. Den räcker för de flesta. Välj efter vad radion ska
bli:

{{< path kind="choices" label="Firmware efter vad radion ska bli" >}}
{{< step icon="phone" title="Companion" page="guider/companion" cta="Sätt upp en companion" href2="param:firmware.flasher" cta2="Öppna webbflashern" >}}
Din egen radio, den du parar med appen. Välj din modell och **Bluetooth** om du ska använda
telefonen, **USB** om radion ska sitta i datorn.
{{< /step >}}
{{< step icon="mast" title="Repeater" page="guider/repeater" cta="Sätt upp en repeater" href2="param:firmware.flasher" cta2="Öppna webbflashern" >}}
Välj din modell och **Repeater**. Någon separat strömsnål firmware finns inte: på batteri eller sol
slår du på [strömsparläget](../bygg-en-repeater/#spara-ström) efteråt.
{{< /step >}}
{{< step icon="pin" title="Repeater som syns på kartan" page="guider/visa-pa-kartan" href2="https://observer.gessaman.com/" cta2="Öppna Observer-flashern" >}}
**Observer**-firmware rapporterar också vad repeatern hör. Den behöver ett kort med wifi.
{{< /step >}}
{{< step icon="sliders" title="Specialfirmware lou" page="guider/firmware-lou" href2="param:firmware.picker" cta2="Öppna lou-väljaren" >}}
Repeaterfirmware för de svenska näten, med auto-svar på test och fjärrstyrning. Du behöver den inte
för att komma igång. I väljaren behåller *Uppdatera* inställningar och identitet; *Ny installation*
raderar dem.
{{< /step >}}
{{< /path >}}

> [!WARNING] Rätt modell
> Firmware för fel modell kan göra att skärm, radio eller knappar inte fungerar. Kontrollera
> modellen och versionen innan du flashar.

{{< path-open label="Tre steg: anslut, flasha, ställ in" >}}

{{< step-open icon="radio" title="Anslut radion" id="2-anslut-radion" >}}

1. Anslut radion till datorn med USB-kabeln.
2. Klicka på *Flash* eller *Connect* i flashern och välj radions port i listan.
3. Hittar webbläsaren ingen port: byt kabel eller USB-port, och starta radion i *bootloader-läge*
   (DFU) som flashern beskriver. Ofta håller man inne en knapp medan kabeln ansluts.

{{< step-close >}}

{{< step-open icon="download" title="Flasha" id="3-flasha" >}}

Starta flashningen och vänta tills flashern säger att den är klar. Låt kabeln sitta kvar, stäng
inte fliken och låt datorn inte somna.

Många radior startar om av sig själva. Står den kvar i bootloader-läge: tryck på reset eller
koppla ur och in strömmen.

> [!CAUTION] Radera inte i onödan
> *Erase flash* och *ny installation* raderar radions inställningar och identitet, så att den blir
> en ny nod för alla andra. Använd det bara när du vill börja om från början.

> [!NOTE]- Med en annan flasher (ESP32)
> Varje version finns som två filer. De ska skrivas till olika adresser:
>
> | Fil | Adress | Innehåller |
> | --- | --- | --- |
> | `…-merged.bin` | `0x0` | hela flashen: startkod, partitionstabell och firmware |
> | `….bin` (utan *merged*) | `0x10000` | bara firmwaren |
>
> Är du osäker: ta `-merged.bin` och skriv den till `0x0`, utan att radera. Inställningarna ligger
> längre in i flashen och skrivs inte över.

> [!NOTE]- Utan webbläsare, på en dator utan skärm (ESP32)
> Det går också från kommandoraden, till exempel på en Raspberry Pi. Ladda ner filen som slutar på
> `-merged.bin` på en annan dator och kopiera över den. Installera sedan Espressifs eget verktyg i en
> egen mapp:
>
> ```
> python3 -m venv flasha
> flasha/bin/pip install esptool
> ```
>
> Anslut bara en radio och skriv filen. Porten heter oftast `/dev/ttyUSB0` eller `/dev/ttyACM0`:
>
> ```
> flasha/bin/esptool --port /dev/ttyUSB0 write-flash 0x0 filen-merged.bin
> ```
>
> Kommandot gäller esptool 5. I äldre versioner heter det `write_flash`. Saknas `venv` på datorn: kör
> `sudo apt install python3-venv` först.

{{< step-close >}}

{{< step-open icon="checklist" title="Efter flashningen" id="4-efter-flashningen" >}}

- **Companion:** öppna MeshCore-appen och anslut till radion; se
  [Kom igång med en companion](../companion/#2-anslut-appen).
- **Repeater:** ställ in namn, position och [region](../regioner/) innan den sätts upp.

Radions inställningar för {{< region "name" >}} ([vad de betyder](../radioinstallningar/)):

{{< settings >}}

{{< step-close >}}

{{< path-close >}}

## Om något krånglar

> [!NOTE]- Webbläsaren hittar ingen port
> Byt till en kabel som klarar data, prova en annan USB-port och kontrollera att du använder
> Chrome, Edge eller Firefox 151 eller senare. Starta radion i bootloader-läge och försök igen.

> [!NOTE]- Flashningen avbröts halvvägs
> Det går nästan alltid att flasha igen. Starta radion i bootloader-läge och gör om flashningen.

> [!NOTE]- Radion startar om hela tiden efter flashningen
> Syns `load:0x3c120020` och sedan *Guru Meditation Error* i USB-konsolen har filen utan
> *merged* skrivits till `0x0`, där startkoden ska ligga. Flasha `-merged.bin` till `0x0`, utan
> att radera. Inställningarna finns kvar.

> [!NOTE]- `ver` visar fortfarande den gamla versionen
> Har radion uppdaterats trådlöst (OTA) tidigare startar den från den andra firmwareplatsen i
> flashen. En fil utan *merged*, skriven till `0x10000`, hamnar då på platsen som inte används.
> Flasha `-merged.bin` till `0x0`: den pekar om starten till den nya firmwaren. Kontrollera också
> att firmwareväljaren visar den senaste versionen; den uppdateras inom någon timme efter en ny
> version.

> [!NOTE]- Radion startar men syns inte i nätet
> Kontrollera att radioinställningarna ovan stämmer och att regionen är rätt. En repeater syns på
> kartan först när den skickat en *advert* och en observatör har hört den.

Fler svar i Felsökning: [Flashningen avbröts, och radion verkar död](../../felsokning/flashningen-avbrots/), [Radion startar om hela tiden](../../felsokning/startar-om-efter-flashning/) och [Inställningarna är borta efter flashningen](../../felsokning/installningar-borta/).
