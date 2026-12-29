---
title: "lou custom firmware with remote control and auto-reply"
seoTitle: "lou custom MeshCore firmware with auto-reply"
description: "What sweden-mesh's lou firmware is, which variants exist (auto-reply, Observer, remote control) and how to choose the right one."
url: /en/guides/firmware-lou/
weight: 45
group: repeater
date: 2026-11-12
lastmod: 2026-12-29
---

Besides the MeshCore project's own firmware there is lou: firmware for repeaters and companions built by [sweden-mesh](https://github.com/sweden-mesh) for the
Swedish meshes. It is based on MeshCore and adds features that help the mesh measure itself.
Everything else works as in ordinary MeshCore, and nodes with and without lou talk to each other as
usual. How lou differs from other firmware is in [Compare firmware](../jamfor-firmware/).

The latest released version is `v1.19.0-lou-24`, built on MeshCore 1.19.0.

## The variants {#varianterna}

From lou-22 everything is in one file per board, `asarrc`. Each part is off until a setting switches
it on. On seven boards not everything fits: Xiao C3, Tenstar C3 (SX1262 and SX1268), Wio-E5, Wio-E5 mini,
RAK3172 and Tiny Relay. From lou-24 they have several files with different combinations, and the
firmware picker shows which.

Auto-scope (`as`)
: The repeater tells companions nearby which region to use. Set it once with
  `region client-default se`: the country's region, not the county's. See
  [The repeater tells the region](../regioner/#repeatern-talar-om-regionen-lou-22).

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

Go to the [firmware picker]({{< param "firmware.picker" >}}) and choose the type of node, your
board, the base firmware (Without Wi-Fi, Observer or Observer-gdpr) and the features. The picker offers only what
the board has, and says why the rest cannot be chosen. You get a file and instructions for exactly that. If you choose no extra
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

The `asarrc` file for ordinary repeater boards (nRF52, RP2040, STM32, and ESP32 without Observer)
takes signed commands over the mesh, and on the boards where not everything fits the files with `rc` in their name do. The Wio-E5 mini has no such file. In lou-20 and lou-21
the files were called `rc` and `arrc`.

Something has to pass the commands on over radio. It can be an Observer repeater with remote control
within radio reach in the same mesh. It passes your commands on and is called the relay. It can be
one of your own or someone else's, see [The relay](#reläet). It can also be your own companion radio.

```text {title="Turn on remote control over the mesh"}
set cmd.pubkey <your public key>
set cmd on
```

`get cmd` then answers `mesh only`.

From lou-21 the node announces itself. With a command key, `set cmd on` and a home or default
region, it sends a signed announcement 5 to 60 seconds after it starts, then every 12 or 23 hours.
Observer repeaters that hear it hand it to the command server, and
[mccontrol](https://mccontrol.meshcoresverige.se) finds your nodes there when you unlock your key.
**Refresh all** in the node list reads it at once, instead of at the next hourly scan.

The relay passes on one command at a time, and the node answers on an airtime budget of its own. So
a command may get no answer. Wait a few minutes and send it again.

Boards without Wi-Fi are updated by USB or Bluetooth, not over the mesh.

## The relay {#reläet}

A relay is an Observer repeater with remote control (`asarrc`, in lou-20 and lou-21 `rc` or
`arrc`). It takes a command over the internet and sends it over radio to a repeater without Wi-Fi
or whose Wi-Fi is down. It sends the answer back to you. The command and the answer are encrypted
between you and the repeater the command is for, so the relay cannot read them. The relay never
runs anything it passes on.

From lou-21 the relay passes on commands for anyone from the start (`any`): its owner's, and other
owners' within a cap. The owner keeps half of the day's floods. Each other owner gets at most 10
floods a day (`set relay.guest <count>`, 0 to 100), and each target at most 10 a day from other
owners. A node set to `own` in lou-20 changes to `any` at its first start. If you want the relay to
pass on only your own commands, type `set relay own` again:

```text {title="The relay for anyone, for its owner only, or off"}
set relay any
set relay own
set relay off
get relay
```

So someone else's Observer can carry your commands to your node without Wi-Fi, and yours can carry
theirs. The relay still cannot read them. mccontrol uses a separate guest key when a command goes
through someone else's relay, so the relay cannot link it to you.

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

lou-21 removed the older way of controlling repeaters, so that only the new one remains. It also
made the relay pass on other owners' commands (see [The relay](#reläet)) and a node without Wi-Fi
announce itself (see [Remote control without Wi-Fi](#fjärrstyrning-utan-wifi)).

## New in lou-22 {#nytt-i-lou-22}

lou-22 came out on 16 December 2026 and is built on MeshCore 1.19.0.

- **Auto-scope.** The repeater tells companions which region to use, and a lou companion learns it,
  also on the move.
- **One file per board, `asarrc`.** The old `ar`, `rc` and `arrc` files lead to it. Wio-E5,
  RAK3172 and Tiny Relay get `asar` and `asrc`, Wio-E5 mini `asar` only.
- **lou for companions.** Bluetooth and USB in one file, and every app works with it. It keeps
  waiting messages, powers off at a low battery voltage and can send an alarm on `#sos`. Three
  boards get no lou companion because it does not fit: LilyGo T-Lora V2.1-1.6, Station G2 and
  Station G3.

A repeater with `ota.auto on` takes lou-22 by itself. A companion is flashed by cable.

## New in lou-24 {#nytt-i-lou-24}

lou-24 came out on 29 December 2026 and is built on MeshCore 1.19.0.

- **The clock holds.** Boards with nRF52 jumped 28 hours ahead every 48.5 days, and with lou-21 and lou-22 the
  repeaters also restarted by themselves then. A node that has lost its clock no longer sets its owner's other nodes wrong.
- **lou's settings are saved more safely.** They are written beside the old ones and read back before they are used. On radios
  with nRF52 a power cut in the middle of a save can still, in rare cases, erase the settings and the key, as in ordinary
  MeshCore. lou-25 mends that.
- **Updating over the internet takes less memory.** The node is off the mesh for about a minute while it downloads.
- **`get config`** answers with all the main settings at once. That is why
  [the config check over the mesh is faster](../../fragor/lou/#snabbare-konfigkoll).
- **Several files for seven small boards,** so that you can choose which features get the room.

A repeater with Wi-Fi and `ota.auto on` takes lou-24 by itself. Update the others with `ota update`, or flash them by cable.
More about the version, and what can go wrong on the way, is in [News: lou-24](../../nytt/lou-24/).

## Good to know {#bra-att-veta}

Short answers to what people usually ask are in [Questions about the lou firmware](../../fragor/lou/).

- **It adds, it does not change.** lou does not change MeshCore's default settings; the features
  are off until you turn them on.
- **Mixed versions work.** The mesh copes with some nodes having lou and others not; a node without
  auto-reply simply does not answer `test`.
- **Source code and documentation** are in one repository per base firmware: [MeshCore-lou-core](https://github.com/sweden-mesh/MeshCore-lou-core)
  (without Wi-Fi), [MeshCore-lou-observer](https://github.com/sweden-mesh/MeshCore-lou-observer) and [MeshCore-lou-gdpr](https://github.com/sweden-mesh/MeshCore-lou-gdpr). The code they share and the
  documentation are in [lou-lib](https://github.com/sweden-mesh/lou-lib/tree/main/docs). The releases, with a list of every file and what it
  contains, are in each of the first two. Those up to lou-22 are at
  [github.com/sweden-mesh/MeshCore-lou](https://github.com/sweden-mesh/MeshCore-lou/releases). You download the
  files in the [firmware picker]({{< param "firmware.picker" >}}), where you choose the base firmware: Without
  Wi-Fi, Observer or Observer-gdpr.
- **If something goes wrong:** [Auto-reply doesn't answer in the county's test channel](../../felsokning/auto-svar-legacy/) and [The firmware picker doesn't offer the latest version](../../felsokning/firmwarevaljaren-gammal-version/).
