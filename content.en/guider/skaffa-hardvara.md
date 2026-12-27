---
title: "Get hardware"
seoTitle: "Which MeshCore radio should I buy?"
description: "Which MeshCore radio should you buy? Companion, repeater and antenna for 868 MHz, shops and prices in kronor, and the models compared side by side."
url: /en/guides/get-hardware/
weight: 14
group: start
date: 2026-11-12
lastmod: 2026-12-27
checkedFirmware: "1.18"
checkedOn: 2026-11-18
---

Buy a cheap LoRa board for 868 MHz: a companion if you want to send messages from your phone, a
repeater if you want the mesh to reach further. The same board can usually become either one
depending on the firmware you flash. [What is MeshCore?](../vad-ar-meshcore/) explains what a
companion and a repeater are, and the [glossary](../ordlista/) covers the other terms.

> [!WARNING] 868 MHz
> Always buy the **868 MHz** (EU) version. The same model is sold for 433 and 915 MHz, and those
> don't work on the mesh here. 915 MHz is also not allowed in the EU.

## Where will the radio be? {#var-ska-radion-vara}

{{< path kind="choices" label="Choose by where the radio will be" >}}
{{< step icon="phone" title="In your pocket" page="guider/hardvara-companion" cta="Choose a companion" >}}
The radio you carry with you and pair with the app. Start here if you just want to send messages.
Almost any board will do; a ready-made device has a case and a battery.
{{< /step >}}
{{< step icon="home" title="In the window" page="guider/hardvara-repeater" cta="Choose a repeater" >}}
A repeater on mains power, which stays in one place and passes traffic on. An ESP32 board has
Wi-Fi and can then also report to the map as an **observer**.
{{< /step >}}
{{< step icon="sun" title="On the roof with a solar panel" page="guider/solnoder" page2="guider/hardvara-repeater" cta2="Choose a repeater" >}}
A repeater on battery and solar. Choose a low-power nRF52 board, because there every milliamp counts.
{{< /step >}}
{{< step icon="mast" title="The antenna" page="guider/hardvara-antenn" >}}
The part that matters most for how far a repeater reaches.
{{< /step >}}
{{< /path >}}

The prices on these pages are what Swedish shops charged in November 2026, and they change. If no
price in kronor is given, we haven't seen the model in a Swedish shop. We take no commissions and
link to the manufacturers' own product pages, not to ads.

## Where to buy {#var-du-köper}

Pileup and Limmared
: Swedish shops with LoRa gear: [pileupdx.com](https://www.pileupdx.com/) and
  [butik.limmared.nu](https://butik.limmared.nu/). Swedish VAT and Swedish consumer warranty rights.

amazon.se
: Has many of the boards. Check the band in the listing; if it isn't stated, ask or choose another.
  The seller is often someone other than Amazon.

AliExpress
: Often cheapest, with longer delivery times. Choose 868 MHz in the variant. A return is more
  hassle than from a Swedish shop.

The manufacturers' own shops
: Seeed Studio, RAK, Heltec and LilyGO sell direct, often shipping from Asia.

## The models compared {#modellerna-i-jämförelse}

All the models below are in MeshCore's official web flasher [^flasher]. Transmit power is the
manufacturer's figure; a dash means the manufacturer doesn't state it, or that we haven't been
able to find it.

| Model | Chip | Transmit power | Battery and ruggedness |
| --- | --- | --- | --- |
| Heltec V3 | ESP32-S3 | 21 ± 1 dBm [^v3] | – |
| Heltec V4 | ESP32-S3 | 28 ± 1 dBm [^v4] | solar input 4.7–6 V [^v4] |
| Heltec T114 | nRF52840 | 21 ± 1 dBm [^t114] | – |
| RAK4631 (WisBlock, WisMesh) | nRF52840 | 22 dBm [^rak] | – |
| Seeed T1000-E | nRF52840 | – | 700 mAh, IP65 [^t1000e] |
| Seeed Wio Tracker L1 Pro | nRF52840 | – | 2,000 mAh, solar input 5 V [^l1] |
| LilyGO T-Deck | ESP32 [^flasher] | – | – |

| Model | Best for |
| --- | --- |
| Heltec V3, V4 | repeater on mains power, observer (Wi-Fi) |
| Heltec T114, RAK4631 | repeater on battery or solar, companion |
| Seeed T1000-E, Wio Tracker L1 Pro | pocket companion |
| LilyGO T-Deck | messaging without a phone, with a keyboard |

> [!WARNING] The Heltec V4 transmits stronger than the setting
> The board has a power amplifier after the radio chip: `set tx 22` gives about 28 dBm, over the
> limit with an ordinary antenna. MeshCore's FAQ gives 10 dBm in the app for 22 dBm out [^faq].
> Work out the value for your antenna in [MeshCore settings in Sweden](../radioinstallningar/#sändeffekt-och-antenn).

> [!NOTE]- ESP32 or nRF52?
> The ESP32 boards have Wi-Fi, which an observer needs to send what it hears to the map; see
> [The map and observers](../visa-pa-kartan/). The nRF52 boards have no Wi-Fi but are built for low
> power draw, going by the manufacturers' own figures: the Heltec T114 draws about 11 µA in deep
> sleep and about 9 mA active with GPS and screen off [^t114], and the RAK4631 2.0 µA in sleep [^rak].
> That is why people choose nRF52 for a solar repeater, where every milliampere counts; see
> [Solar nodes](../solnoder/). We haven't found a direct comparison of the two chip families in MeshCore.
>
> The T-Deck can also run MeshCore without a phone. That firmware is free, but deeper map zoom and
> remote administration are unlocked for 10 dollars per device [^faq].

## Next steps {#nästa-steg}

- [Choose and flash firmware](../flasha-firmware/) on the board.
- [Get started with a companion](../companion/), then [Your first message](../forsta-meddelandet/).
- [Build a repeater](../bygg-en-repeater/) and [Set up a repeater](../repeater/).

## Sources {#källor}

[^flasher]: MeshCore, [the web flasher's device list](https://flasher.meshcore.io/config.json), read November 18, 2026.
[^v3]: Heltec, [WiFi LoRa 32 V3](https://heltec.org/project/wifi-lora-32-v3/).
[^v4]: Heltec, [WiFi LoRa 32 V4](https://heltec.org/project/wifi-lora-32-v4/), 868 MHz.
[^t114]: Heltec, [Mesh Node T114](https://heltec.org/project/mesh-node-t114/).
[^rak]: RAKwireless, [RAK4631 datasheet](https://docs.rakwireless.com/product-categories/wisblock/rak4631/datasheet/).
[^t1000e]: Seeed Studio, [SenseCAP Card Tracker T1000-E](https://www.seeedstudio.com/SenseCAP-Card-Tracker-T1000-E-for-Meshtastic-p-5913.html).
[^l1]: Seeed Studio, [Wio Tracker L1 Pro](https://www.seeedstudio.com/Wio-Tracker-L1-Pro-p-6454.html).
[^faq]: MeshCore, [FAQ](https://github.com/meshcore-dev/MeshCore/blob/main/docs/faq.md), 4.9 and 7.7.
