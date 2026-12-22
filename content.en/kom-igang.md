---
title: "Get started with MeshCore"
seoTitle: "Get started with MeshCore: a guide for beginners"
description: "How to get started with MeshCore as a beginner: get a radio, flash firmware, connect the app and send your first message. Five steps with your county's values."
url: /en/get-started/
date: 2026-11-18
lastmod: 2026-12-22
---

As a beginner you need three things: a LoRa radio, MeshCore firmware on it and the app on your phone. Then it is
five steps to your first message, and none of them needs soldering or a license. If you just want
the shortest route: [From zero to a companion in your hand](/guider/snabbstart-companion/) and [Write your
first message](/guider/snabbstart-forsta-meddelandet/).

## 1. Learn the basics {#1-förstå-grunderna}

MeshCore sends short text messages between radios, with no internet and no mobile network. Your radio
(a *companion*) talks to your phone, and repeaters pass the message on.

Read [What is MeshCore?](/guider/vad-ar-meshcore/). After that you know what a companion and a
repeater do, and which one to start with (nearly always a companion).

## 2. Get a radio {#2-skaffa-en-radio}

The easiest is a finished device with an enclosure and a battery, for 868 MHz. It costs from a few hundred
kronor. Check in the [web flasher]({{< param "firmware.flasher" >}}) that the model is listed
before you buy.

See [Choose a companion](/guider/skaffa-hardvara/companion/).

## 3. Flash companion firmware {#3-flasha-companion-firmware}

Connect the radio to the computer with a USB cable, open the web flasher in Chrome or Edge, choose
your model and **Bluetooth Companion** if you will use your phone. Start flashing and leave the cable
in. It has worked when the flasher says it is done and the radio has restarted.

See [Flash firmware](/guider/flasha-firmware/).

## 4. Connect the app and set up the radio {#4-anslut-appen-och-ställ-in-radion}

Turn on Bluetooth, open the MeshCore app and choose the radio in the list. If the app asks for a PIN,
it is on the radio's screen, otherwise it is often `123456`. When the app shows contacts, channels and
messages you are connected. Then fill in the values below in the app's radio settings and save. They
apply across the whole country; the region (scope) depends on your county.

Step by step, with name and position: [Set up a MeshCore companion](/guider/companion/).

{{< settings >}}

## 5. Send your first message {#5-skicka-ditt-första-meddelande}

Send a flood advert, so that others can see you. Then add the test channel {{< testchannel >}} and write
`test`; repeaters with auto-reply answer with who heard you. The replies come spread out over a few
minutes, so don't write `test` again while you wait. After a while the contact list fills with the
repeaters your radio hears.

See [First message](/guider/forsta-meddelandet/).

## If something goes wrong {#om-något-krånglar}

- The app can't find the radio: [The app won't connect to the radio](/felsokning/appen-ansluter-inte/).
- The contact list is empty: [My radio doesn't hear any repeaters](/felsokning/hor-inga-repeatrar/).
- No one answers `test`: [Messages are sent but never arrive](/felsokning/meddelanden-kommer-inte-fram/).

> [!TIP]- Would you rather build the network?
> A repeater high up makes the network bigger for everyone around you. Start with [Choose a
> repeater](/guider/skaffa-hardvara/repeater/), then set up your [MeshCore repeater](/guider/repeater/), or
> [host a node](/bli-nodvard/) if you have a good site but no radio.
