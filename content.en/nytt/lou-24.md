---
title: "lou-24"
description: "lou-24 (29 December 2026): the clock holds after 48 days, lou's settings are saved more safely and the config check over the mesh is faster."
url: /en/news/lou-24/
group: lou
date: 2026-12-29
lastmod: 2026-12-29
checkedOn: 2026-12-29
---

lou-24 came out on 29 December 2026 [^core] [^obs]. lou is firmware from sweden-mesh that adds auto-reply
and remote control to MeshCore; see [The lou firmware](../../guider/firmware-lou/). It is built on
MeshCore 1.19, as lou-22 was. There was no release of lou-23, only test versions.

## Faults that are mended

- **The clock on boards with nRF52** jumped 28 hours ahead every 48.5 days. With lou-21 and lou-22 the
  repeater also restarted by itself then, and its clock had to be set. If you have one of those within easy reach: update.
- **A node that has lost its clock** could set its owner's other nodes up to an hour wrong.
- **A power cut** in the middle of a change could cost the node lou's settings, such as the owner's key and auto-reply.
  They are now written beside the old ones and read back before they are used. The name, the radio settings and the list of regions are saved as in
  ordinary MeshCore.
  **One fault remains on radios with nRF52,** the same as in ordinary MeshCore: a power cut in the middle of a save can in rare
  cases erase both the settings and the key. lou-25, planned for early January, mends it. Such a radio that is hard to reach can wait for that.
- **A companion with a GPS** switched it off at every start.
- **Wi-Fi names with å, ä and ö** work in both of the usual encodings.

## Known fault in lou-24

- **An old advert that is sent again can set a repeater's clock back.** This is new in lou-24. It happens when somebody shares
  your Observer repeater from an app, and that repeater has a time server. Your repeaters without Wi-Fi that hear it, and have remote control with the
  same command key, then take the old time. The clock comes right at a later live advert from such an Observer repeater, which can take some days.
  `set clock.mesh off` on the repeaters without Wi-Fi prevents it, but they then don't get the right time this way either. lou-25 mends it.

## New

- **`get config`** answers with all the main settings at once, never a password. That is why
  [the config check over the mesh is faster](../../fragor/lou/#snabbare-konfigkoll).
  A few small boards, and the Station G2 and G3 without Observer, do not have it.
- **Updating over the internet takes less memory.** The node is off the mesh for about a minute, at most six.
  If it loses Wi-Fi, the download goes on when it is back.
- **Several files for seven small boards.** On the Xiao C3, Tenstar C3, Wio-E5, Wio-E5 mini, RAK3172 and Tiny Relay
  not everything fits in one file. Now you can choose which features you want, and the
  [firmware picker]({{< param "firmware.picker" >}}) shows what each file lacks. On a solar node: `asar` and `asrc` for the Wio-E5, Wio-E5 mini,
  RAK3172 and Tiny Relay do not power off at a low battery voltage. Take one of the other files.

## How to update

- **A repeater with Wi-Fi and `ota.auto on`** takes lou-24 by itself at its next check.
- **With `ota.auto off`:** type `ota check`, then `ota update` in the console.
- **If the memory runs out,** `ota update` answers `OTA task spawn failed` or `manifest HTTP -1`. It can happen on boards without
  PSRAM that have two MQTT connections, because the old version does the download. Then flash by cable.
- **Boards without Wi-Fi, and companions,** are flashed. Get the file from the [firmware picker]({{< param "firmware.picker" >}}).
- **From the test version lou-23rc** you must flash by cable, since it cannot update itself. This does not apply to lou-23rc2.

The files are now in two repositories, one for boards without Wi-Fi and companions and one for Observer. A node that
updates over the internet finds its way there by itself.

## Sources

[^core]: sweden-mesh, [lou-24 for boards without Wi-Fi and companions](https://github.com/sweden-mesh/MeshCore-lou-core/releases/tag/v1.19.0-lou-24), 29 December 2026.
[^obs]: sweden-mesh, [lou-24 for Observer](https://github.com/sweden-mesh/MeshCore-lou-observer/releases/tag/v1.19.0-lou-24), 29 December 2026.
