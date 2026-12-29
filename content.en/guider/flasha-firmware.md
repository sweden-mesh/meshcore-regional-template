---
title: "Choose and flash firmware"
description: "Flash MeshCore from your browser: stock firmware from the official web flasher for companion and repeater, Observer for the map, and what to do if it fails."
url: /en/guides/flash-firmware/
weight: 18
group: start
source:
  title: "Sätt upp en egen MeshCore Companion"
  url: "https://meshat.se/meshcore/satt-upp-egen-companion/"
  license: "CC BY 4.0"
  changes: "Flashing section rewritten as a guide of its own; firmware choice via the firmware picker; files and addresses for ESP32; troubleshooting added."
date: 2026-11-12
lastmod: 2026-12-29
checkedFirmware: "1.18"
checkedOn: 2026-11-18
---

To *flash* is to install the software (firmware) on the radio. The same radio can become a companion,
a repeater or a room server depending on the firmware you choose, and you can always flash it again.
Which radio to pick is covered in [Get hardware](../skaffa-hardvara/).

## What you need {#det-här-behöver-du}

- The radio and a **USB cable that carries data**. Many cables only charge; try another cable if
  the computer can't find the radio.
- A computer with **Chrome or Edge**, or **Firefox 151 or later**. Flashing uses Web Serial, which
  those browsers support. Safari doesn't, and support on phones varies.

## Choose firmware {#1-välj-firmware}

Start with the MeshCore project's own firmware. It is enough for most people. Choose by what the
radio will be:

{{< path kind="choices" label="Firmware by what the radio will be" >}}
{{< step icon="phone" title="Companion" page="guider/companion" cta="Set up a companion" href2="param:firmware.flasher" cta2="Open the web flasher" >}}
Your own radio, the one you pair with the app. Choose your model and **Bluetooth** if you will use
your phone, **USB** if the radio will be plugged into a computer.
{{< /step >}}
{{< step icon="mast" title="Repeater" page="guider/repeater" cta="Set up a repeater" href2="param:firmware.flasher" cta2="Open the web flasher" >}}
Choose your model and **Repeater**. There is no separate low-power firmware: on battery or solar
you turn on [power saving](../bygg-en-repeater/#spara-ström) afterwards.
{{< /step >}}
{{< step icon="pin" title="Repeater that shows on the map" page="guider/visa-pa-kartan" href2="https://observer.gessaman.com/" cta2="Open the Observer flasher" >}}
**Observer** firmware also reports what the repeater hears. It needs a board with Wi-Fi.
{{< /step >}}
{{< step icon="sliders" title="Special firmware lou" page="guider/firmware-lou" href2="param:firmware.picker" cta2="Open the lou picker" >}}
Repeater firmware for the Swedish meshes, with auto-reply to tests and remote control. You don't
need it to get started. In the picker, *Update* keeps settings and identity; *New install* erases
them.
{{< /step >}}
{{< /path >}}

> [!WARNING] The right model
> Firmware for the wrong model can leave the screen, radio or buttons not working. Check the
> model and version before you flash.

{{< path-open label="Three steps: connect, flash, set up" >}}

{{< step-open icon="radio" title="Connect the radio" id="2-anslut-radion" >}}

1. Connect the radio to the computer with the USB cable.
2. Click *Flash* or *Connect* in the flasher and choose the radio's port from the list.
3. If the browser finds no port: try another cable or USB port, and start the radio in
   *bootloader mode* (DFU) as the flasher describes. Often you hold down a button while plugging
   in the cable.

{{< step-close >}}

{{< step-open icon="download" title="Flash" id="3-flasha" >}}

Start flashing and wait until the flasher says it is done. Leave the cable plugged in, don't close
the tab and don't let the computer go to sleep.

Many radios restart on their own. If it stays in bootloader mode: press reset or unplug and
reconnect the power.

> [!CAUTION] Don't erase unless you need to
> *Erase flash* and *new install* erase the radio's settings and identity, so it becomes a new
> node to everyone else. Only use them when you want to start over from scratch.

> [!NOTE]- With another flasher (ESP32)
> Each version comes as two files. They are written to different addresses:
>
> | File | Address | Contains |
> | --- | --- | --- |
> | `…-merged.bin` | `0x0` | the whole flash: boot code, partition table and firmware |
> | `….bin` (without *merged*) | `0x10000` | the firmware only |
>
> If you are unsure: take `-merged.bin` and write it to `0x0`, without erasing. The settings sit
> further into the flash and are not overwritten.

> [!NOTE]- Without a browser, on a computer without a screen (ESP32)
> You can also flash from the command line, for example on a Raspberry Pi. Download the file that ends
> in `-merged.bin` on another computer and copy it over. Then install Espressif's own tool in a folder
> of its own:
>
> ```
> python3 -m venv flash
> flash/bin/pip install esptool
> ```
>
> Connect only one radio and write the file. The port is usually `/dev/ttyUSB0` or `/dev/ttyACM0`:
>
> ```
> flash/bin/esptool --port /dev/ttyUSB0 write-flash 0x0 the-file-merged.bin
> ```
>
> The command is for esptool 5. In older versions it is called `write_flash`. If `venv` is missing on the
> computer: run `sudo apt install python3-venv` first.

{{< step-close >}}

{{< step-open icon="checklist" title="After flashing" id="4-efter-flashningen" >}}

- **Companion:** open the MeshCore app and connect to the radio; see
  [Get started with a companion](../companion/#2-anslut-appen).
- **Repeater:** set its name, position and [region](../regioner/) before it goes up.

The radio settings for {{< region "name" >}} ([what they mean](../radioinstallningar/)):

{{< settings >}}

{{< step-close >}}

{{< path-close >}}

## If something goes wrong {#om-något-krånglar}

> [!NOTE]- The browser finds no port
> Switch to a cable that carries data, try another USB port and check that you are using
> Chrome, Edge or Firefox 151 or later. Start the radio in bootloader mode and try again.

> [!NOTE]- Flashing stopped halfway
> You can almost always flash again. Start the radio in bootloader mode and flash once more.

> [!NOTE]- The radio keeps restarting after flashing
> If you see `load:0x3c120020` followed by *Guru Meditation Error* in the USB console, the file
> without *merged* has been written to `0x0`, where the boot code belongs. Flash `-merged.bin` to
> `0x0`, without erasing. Your settings are kept.

> [!NOTE]- `ver` still shows the old version
> If the radio has been updated over the air (OTA) before, it boots from the other firmware slot in
> the flash. A file without *merged*, written to `0x10000`, then lands in the slot that isn't in use.
> Flash `-merged.bin` to `0x0`: it points the boot back to the new firmware. Also check that the
> firmware picker shows the latest version; it updates within an hour or so of a new release.

> [!NOTE]- The radio starts but doesn't show up on the mesh
> Check that the radio settings above are correct and that the region is right. A repeater shows
> on the map only after it has sent an *advert* and an observer has heard it.

More answers in Troubleshooting: [Flashing stopped and the radio seems dead](../../felsokning/flashningen-avbrots/), [The radio keeps restarting](../../felsokning/startar-om-efter-flashning/) and [The settings are gone after flashing](../../felsokning/installningar-borta/).
