---
title: "Get started with MeshCore"
seoTitle: "Get started with MeshCore: a guide for beginners"
description: "How to get started with MeshCore as a beginner: get a radio, flash firmware, connect the app and send your first message. Five steps with your county's values."
url: /en/get-started/
date: 2026-11-18
lastmod: 2026-12-27
---

You need three things: a LoRa radio, MeshCore firmware on it and the app on your phone. No soldering
and no license.

{{< path kind="overview" label="The way from beginner to expert" >}}
{{< step icon="message" title="Your first message" href="#forsta-meddelandet" >}}
Five steps, then you talk over radio from your phone.
{{< /step >}}
{{< step icon="mast" title="Build the network" href="#bygg-natet" >}}
A repeater of your own makes the network bigger where you live.
{{< /step >}}
{{< step icon="sliders" title="Measure and manage" href="#mat-och-styr" >}}
See the network on the map and look after your nodes from a distance.
{{< /step >}}
{{< /path >}}

## To your first message {#forsta-meddelandet}

{{< path label="Five steps to your first message" >}}
{{< step icon="book" title="Learn the basics" meta="6 minutes to read" page="guider/vad-ar-meshcore" >}}
MeshCore sends short text messages between radios, without internet or mobile network. Your
radio, a *companion*, talks to your phone. Repeaters pass the message on.
{{< /step >}}
{{< step icon="radio" title="Get a radio" meta="From a few hundred kronor" page="guider/hardvara-companion" page2="guider/skaffa-hardvara" >}}
The easiest is a finished device with an enclosure and a battery, for 868 MHz. Check that the web
flasher lists the model before you buy.
{{< /step >}}
{{< step icon="download" title="Flash firmware" page="guider/flasha-firmware" href2="param:firmware.flasher" cta2="Open the web flasher" >}}
Connect the radio to the computer with USB and open the web flasher in Chrome or Edge. Choose your
model and **Bluetooth Companion**. It is done when the flasher says so and the radio has restarted.
{{< /step >}}
{{< step icon="phone" title="Connect the app" page="wizard/companion-snabb" else="guider/companion" page2="guider/companion" >}}
Turn on Bluetooth and choose the radio in the MeshCore app. The PIN is on the radio's screen,
otherwise it is often `123456`. Then fill in [the values below](#varden).
{{< /step >}}
{{< step icon="message" title="Send your first message" page="guider/forsta-meddelandet" >}}
Send a flood advert, so that others can see you. Add your county's test channel and write `test`.
The replies come spread out over a few minutes, so don't write again while you wait.
{{< /step >}}
{{< /path >}}

### The values you fill in {#varden}

{{< settings >}}

Test channel: {{< testchannel >}}

Trouble? [Troubleshooting](/felsokning/) starts with tools that look for the fault for you.

## Build the network {#bygg-natet}

A repeater high up makes the network bigger for everyone around you.

{{< path kind="choices" label="Ways to build the network" >}}
{{< step icon="mast" title="A repeater in the window" page="guider/snabbstart-repeater" page2="wizard/repeater-snabb" >}}
The simplest repeater is one more radio, in a window high up.
{{< /step >}}
{{< step icon="pin" title="Check the site first" page="guider/kolla-platsen" >}}
Measure how well the site is heard before you mount anything there.
{{< /step >}}
{{< step icon="sun" title="With no mains power" page="wizard/solcell" page2="guider/solnoder" >}}
A solar panel and a battery that last the winter where you live.
{{< /step >}}
{{< step icon="home" title="A good site but no radio" page="bli-nodvard" >}}
Let somebody else's repeater sit at your place.
{{< /step >}}
{{< /path >}}

{{< infoblad >}}

## Measure and manage {#mat-och-styr}

{{< path kind="choices" label="Ways to measure and manage" >}}
{{< step icon="checklist" title="Check the settings" page="wizard/konfigkoll" >}}
The tool reads the node, shows what differs and mends it with one button.
{{< /step >}}
{{< step icon="pin" title="Show up on the map" page="guider/visa-pa-kartan" >}}
An observer reports what it hears, so that the network shows on the map.
{{< /step >}}
{{< step icon="sliders" title="Look after the nodes from a distance" page="guider/firmware-lou" cta="Firmware lou with remote control" page2="guider/fjarradministration" >}}
Change settings without climbing up to the repeater.
{{< /step >}}
{{< step icon="home" title="The battery in Home Assistant" page="guider/home-assistant" cta="Guide for Home Assistant" page2="guider/meshcore-home-assistant" >}}
Get a warning before a node runs out.
{{< /step >}}
{{< /path >}}
