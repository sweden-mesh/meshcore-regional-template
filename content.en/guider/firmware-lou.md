---
title: "lou custom firmware with remote control and auto-reply"
seoTitle: "lou custom MeshCore firmware with auto-reply"
description: "What sweden-mesh's lou firmware is, which variants exist (auto-reply, Observer, remote control) and how to choose the right one."
url: /en/guides/firmware-lou/
weight: 45
group: repeater
date: 2026-11-12
lastmod: 2026-12-17
---

Besides the MeshCore project's own firmware there is lou: firmware for repeaters and companions built by [sweden-mesh](https://github.com/sweden-mesh/MeshCore-lou) for the
Swedish meshes. It is based on MeshCore and adds features that help the mesh measure itself.
Everything else works as in ordinary MeshCore, and nodes with and without lou talk to each other as
usual.

The latest released version is `v1.19.0-lou-22`, built on MeshCore 1.19.0.

## The variants {#varianterna}

From lou-22 everything is in one file per board, `asarrc`. Each part is off until a setting switches
it on. The four STM32WLE5 boards get `asar` and `asrc` instead, as not everything fits.

Auto-scope (`as`)
: The repeater tells companions nearby which region to use. Set it once with
  `region client-default <name>`. See [Regions](../regioner/).

Auto-reply (`ar`)
: The repeater answers `test` in the county's test channel with a signal report: who heard it, how
  strongly, and the path there. The replies come with a delay so that they do not collide. This is
  how the mesh can measure which parts reach each other. The channel follows the node's region, for
  example `#test-{{< region "scope" >}}`.

Observer
: The repeater reports what it hears to the map over Wi-Fi (see
  [The map and observers](../visa-pa-kartan/)). Based on agessaman's Observer firmware, it can
  update itself over the network (OTA), with updates signed by sweden-mesh.

Remote control (`rc`)
: The owner can change settings on their repeater without going there, through the command server
  `{{< param "backend.host" >}}`, or over the mesh for boards without Wi-Fi. The commands are signed with the owner's own key, and the repeater
  checks the signature before it does anything. Some commands, such as keys and erasing, can never
  be sent remotely.

| File | Contents |
|---|---|
| Plain repeater (`asarrc`) | MeshCore 1.19.0 with auto-scope, auto-reply and remote control over the mesh, for almost all repeater boards |
| Observer repeater (`asarrc`) | the same, plus reports to the map and OTA |
| Companion | lou for companions (from lou-22), see below |

Want to see what remote control looks like before you flash anything? [Try mccontrol with invented
nodes](https://mccontrol.meshcoresverige.se/?demo=1). You need no key, and nothing is sent.

## Choose and install {#välj-och-installera}

Go to the [firmware picker]({{< param "firmware.picker" >}}) and choose the type of node, the
features and your board. You get a file and instructions for exactly that. If you choose no extra
features, it sends you to MeshCore's own flasher. The flashing itself is described in
[Flash firmware](../flasha-firmware/).

After flashing, the picker shows the commands you need, for example:

```text {title="Turn on auto-reply"}
set autoreply on
```

Auto-reply uses the node's region, so set that first (see [Regions](../regioner/)).

Set the first key from the USB console, or as a logged-in admin from the app. Replace it with
`rekey`, signed by the current key. Clearing it needs USB.

The lines below apply to lou-20 and later. On lou-18 and older they are called `set mqtt.cmd.pubkey` and
`set mqtt.cmd on`. The repeater guides under [Wizards](../../wizard/) can send them for you.

{{< region-control >}}

## Remote control without Wi-Fi {#fjärrstyrning-utan-wifi}

From lou-20 the `rc` and `arrc` files for ordinary repeater boards (nRF52, RP2040, STM32, and ESP32
without Observer) take signed commands over the mesh.

Something has to pass the commands on over radio. It can be one of your own Observer repeaters with
remote control and the same command key, within radio reach in the same mesh. It passes your
commands on and is called the relay. It can also be your own companion radio.

```text {title="Turn on remote control over the mesh"}
set cmd.pubkey <your public key>
set cmd on
```

`get cmd` then answers `mesh only`.

In [mccontrol](https://mccontrol.meshcoresverige.se) such a node does not appear by itself. Add it
with its public key.

The relay passes on one command at a time, and the node answers on an airtime budget of its own. So
a command may get no answer. Wait a few minutes and send it again.

Boards without Wi-Fi are updated by USB or Bluetooth, not over the mesh.

## The relay {#reläet}

A relay is one of your Observer repeaters with remote control (`rc` or `arrc`). It takes a command
from you over the internet and sends it over radio to another of your repeaters, one without Wi-Fi
or whose Wi-Fi is down. It sends the answer back to you. The command and the answer are encrypted
between you and the repeater the command is for, so the relay cannot read them. The relay never
runs anything it passes on.

In lou-20 the relay is on from the start, but for its owner only: it passes on commands made with
the same command key as its own. Turn it off and on like this:

```text {title="The relay off or on"}
set relay off
set relay own
get relay
```

`get relay` shows the setting, how many commands the relay has passed on and how much airtime is
left. The setting can also be changed by remote control.

Every command the relay sends costs airtime, and when it goes out as a flood every repeater that
hears it sends it on. So the relay has a fixed budget that cannot be changed:

- **Airtime:** 5 % of a quarter of an hour (45 seconds, about 26 commands), then 1 % of the next
  quarter (9 seconds), then 5 % again.
- **Floods:** one a minute in the first 15 minutes, then one every five minutes, at most 100 a day,
  and at most two an hour that leave the relay's home region.
- **One at a time:** the relay waits up to two minutes for the answer. A command that arrives
  meanwhile is answered that the relay is busy.

A command sent direct to a repeater the relay hears, without a flood, costs one transmission only.

## New in lou-20 {#nytt-i-lou-20}

lou-20 makes remote control simpler and more private:

- **No region needed.** The repeater is reached by its own key, regardless of region and map.
- **Encrypted to the owner.** Each command is encrypted to that specific repeater, and the reply
  goes back encrypted. No one else on the server can read them.
- **The repeater checks in.** About every 15 minutes, and shortly after it has connected, it sends
  an encrypted sign of life to its owner. This is how the owner's tools find their repeaters. The
  interval is changed with `set alive.interval`.
- **Encrypted over the mesh too.** A command sent through another node's radio cannot be read by
  the node that passes it on.
- **Remote control on boards without Wi-Fi.** Ordinary repeater boards take signed commands over
  the mesh, see [Remote control without Wi-Fi](#fjärrstyrning-utan-wifi).
- **The relay.** An Observer repeater with remote control passes its owner's commands on over radio
  to the owner's other repeaters and returns their answers unread, see [The relay](#reläet).
- **Auto-reply in `#test-se` too.** The repeater answers `test` in the test channel for the whole
  country. Replies there cost the whole country airtime: send one `test`, wait two minutes, do not
  repeat it.
- **New command names.** `set cmd on` instead of `set mqtt.cmd on`, and `set cmd.pubkey` instead of
  `set mqtt.cmd.pubkey`. The old names are gone. Your settings carry over.

lou-21 removed the older way of controlling repeaters, so that only the new one remains.

## New in lou-22 {#nytt-i-lou-22}

lou-22 came out on 16 December 2026 and is built on MeshCore 1.19.0.

- **Auto-scope.** The repeater tells companions which region to use, and a lou companion learns it,
  also on the move.
- **One file per board, `asarrc`.** The old `ar`, `rc` and `arrc` files lead to it.
- **lou for companions.** Bluetooth and USB in one file, and every app works with it. It keeps
  waiting messages, powers off at a low battery voltage and can send an alarm on `#sos`. Three
  boards get no lou companion because it does not fit: LilyGo T-Lora V2.1-1.6, Station G2 and
  Station G3.

A repeater with `ota.auto on` takes lou-22 by itself. A companion is flashed by cable.

## Good to know {#bra-att-veta}

Short answers to what people usually ask are in [Questions about the lou firmware](../../fragor/lou/).

- **It adds, it does not change.** lou does not change MeshCore's default settings; the features
  are off until you turn them on.
- **Mixed versions work.** The mesh copes with some nodes having lou and others not; a node without
  auto-reply simply does not answer `test`.
- **Source code and versions** are at
  [github.com/sweden-mesh/MeshCore-lou](https://github.com/sweden-mesh/MeshCore-lou/releases),
  with a list of every file and what it contains.
- **If something goes wrong:** [Auto-reply doesn't answer in the county's test channel](../../felsokning/auto-svar-legacy/) and [The firmware picker doesn't offer the latest version](../../felsokning/firmwarevaljaren-gammal-version/).
