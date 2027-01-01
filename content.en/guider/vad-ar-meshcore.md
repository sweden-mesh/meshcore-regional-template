---
title: "What is MeshCore?"
seoTitle: "What is MeshCore? A guide for Sweden"
description: "What MeshCore is: a LoRa mesh of small radios that works without internet or a mobile network, what it can be used for and how a message finds its way."
url: /en/guides/what-is-meshcore/
weight: 10
group: start
source:
  title: "Vad är MeshCore?"
  url: "https://meshat.se/meshcore/meshcore-info/"
  license: "CC BY 4.0"
  changes: "Rewritten and shortened for the regional sites; the observer role, flooding and paths added; the map links replaced by the map on the home page."
date: 2026-11-12
lastmod: 2026-12-27
checkedFirmware: "1.18"
checkedOn: 2026-11-18
---

MeshCore sends text messages between small LoRa radios. The messages go from radio to radio,
with no cell network, Wi-Fi or internet. When many radios work together to pass the traffic on,
they form a **mesh network**, and each radio in the mesh is called a **node**.

## Works without internet or a mobile network {#fungerar-utan-internet-och-mobilnät}

MeshCore needs neither internet nor a mobile network. The phone is only a screen and keyboard for
your radio, over Bluetooth.

Internet is only needed for things outside the mesh: the map on this site, the app's map tiles and
observers that send what they hear to a server over [MQTT](../visa-pa-kartan/).

## What can you use it for? {#vad-kan-du-använda-det-till}

- Send messages where your phone has no coverage: in the forest, on the lake or in the countryside.
- Talk to others nearby in a shared channel for your county.
- Have a backup when the power and the cell network go down; see [MeshCore when the power and
  cell network go down](../nar-natet-gar-ner/).
- Build the mesh together with others, with repeaters in high places.

## The roles of the nodes {#nodernas-roller}

The same kind of radio takes different roles depending on the firmware it runs.

{{< diagram "roles" >}}

Companion
: Your personal radio, connected to the app. It does **not** pass on other people's traffic.

Repeater
: Passes traffic on, so that messages reach farther. Does the most good high up with a clear view.

Observer
: A repeater that also reports what it hears over the internet. That is how the map on the
  [home page](/) knows which nodes exist.

Room server
: Stores posts in a shared room, like a bulletin board, so that you can catch up. See
  [Room server](../room-server/).

Every node has a name that others see; see how to [name the node](../namnge-noden/). The terms
used here, such as *advert*, *flood* and *path*, are explained in [the glossary](../ordlista/).

## How a message finds its way {#så-tar-sig-ett-meddelande-fram}

A message is sent as a **packet**. The first time, it is often sent as a *flood*: every
repeater that hears the packet sends it on once, until it has reached as far as it can. Each
repeater that passes it on adds itself to the packet's **path**.

{{< flow >}}

When the recipient replies, the reply can be sent *direct* along the path that worked, instead of
being flooded across the whole mesh again. That saves airtime, and airtime is what is expensive in a
LoRa mesh: only one node at a time can transmit on the same frequency.

> [!NOTE]- Exactly how
> - A direct message is flooded the first time. The recipient's acknowledgment comes back with the
>   list of repeaters along the path, and the next message goes direct along it [^faq].
> - Channel messages are always flooded, since they have no single recipient [^faq].
> - Packets can go up to 64 hops. Each repeater is written into the path with 1, 2 or 3 bytes of its
>   key; with 2 bytes the limit is 32 hops and with 3 bytes 21 hops, but there is less risk of two
>   repeaters being mixed up [^faq].

The mesh in {{< region "name" >}} uses the region (scope) `{{< region "scope" >}}`, which keeps
local traffic local. More on that in [Regions](../regioner/).

## What it does not do {#vad-det-inte-gör}

- It sends only text, at most 160 bytes per message [^text]. Å, ä and ö take two bytes each.
- It cannot carry voice or pictures.
- It does not promise that a message gets through. The mesh is built by volunteers, and a path
  can be gone.
- Everyone shares the same airtime. A long conversation in a channel takes time from everyone in
  the region; see [Good manners on the mesh](../etikett/).

## Key facts {#fakta-i-korthet}

| What | Short answer |
| --- | --- |
| Band | 868 MHz, [the settings for Sweden](../radioinstallningar/) |
| License | not needed, see [the FAQ](../../fragor/#licens) |
| Hops | up to 64 repeaters along the way [^faq] |
| Message | at most 160 bytes, see [Channels](../kanaler/#hur-långt-kan-ett-meddelande-vara) [^text] |
| Encryption | direct messages and private channels, see [the FAQ](../../fragor/#kryptering) |
| Apps | Android, iOS, Windows, Mac and the web, see [Companion](../companion/) [^faq] |
| Cost | the radio; the app is free for messaging, see [Get hardware](../skaffa-hardvara/) |

> [!NOTE] Official information
> The MeshCore project's own website is [meshcore.io](https://meshcore.io), with
> [documentation](https://docs.meshcore.io/) and new releases. `meshcore.co.uk` is not the
> project's official site.

## MeshCore in Sweden {#meshcore-i-sverige}

Rules
: The band is free to use without a license, with limits on transmit power (at most 500 mW ERP
  on 869.4–869.65 MHz) and on transmit time (duty cycle). With the region's default settings you
  stay within them.

Cost
: A radio costs from a couple of hundred kronor to about a thousand for a finished device with a
  screen. The mesh has no subscriptions or fees.

In the news
: TV4 has reported on the mesh in Västerbotten, in [Bygger eget radionät](https://www.tv4.se/artikel/5Frw4pRToGwrcn8m6vdOaU/bygger-eget-radionaet-naesta-steg-i-den-digitala-preppingen) ("Building their own radio network", in Swedish).

## Range {#räckvidd}

Range depends more on height, antenna and terrain than on transmit power. From a mast or a tall
building a repeater reaches far; from a basement it barely reaches the neighbor. That is why a few
well-placed repeaters are worth more than many placed low. If your radio hears only one repeater,
that is usually normal: see [I only hear one repeater](../../felsokning/bara-en-repeater/).

## What you need {#det-här-behöver-du}

This is enough to send and receive. The repeaters in high places have been set up by others.

{{< path kind="choices" label="What you need, and where to go next" >}}
{{< step icon="radio" title="A radio" page="guider/skaffa-hardvara" >}}
A LoRa radio that MeshCore supports, and an antenna for the 868 MHz band.
{{< /step >}}
{{< step icon="download" title="Firmware" page="guider/flasha-firmware" >}}
MeshCore firmware on the radio. Installing it is called *flashing*.
{{< /step >}}
{{< step icon="phone" title="The app" page="guider/companion" >}}
The MeshCore app on your phone or computer, connected to the radio.
{{< /step >}}
{{< step icon="pin" title="The right region" page="guider/regioner" >}}
Which region to use here. The map on the [home page](/) shows the repeaters near you.
{{< /step >}}
{{< step icon="sliders" title="Or Meshtastic?" page="guider/meshcore-eller-meshtastic" >}}
Another system on the same radios, which does not talk to MeshCore.
{{< /step >}}
{{< /path >}}

{{< infoblad >}}

## Sources {#källor}

[^faq]: MeshCore, [FAQ](https://github.com/meshcore-dev/MeshCore/blob/main/docs/faq.md): hops and path ids, flood and direct, channels, apps and in-app purchases.
[^text]: MeshCore, [BaseChatMesh.h](https://github.com/meshcore-dev/MeshCore/blob/main/src/helpers/BaseChatMesh.h), `MAX_TEXT_LEN`; UTF-8 per [RFC 3629](https://www.rfc-editor.org/rfc/rfc3629).
