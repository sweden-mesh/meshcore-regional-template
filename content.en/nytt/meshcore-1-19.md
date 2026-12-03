---
title: "MeshCore 1.19"
description: "MeshCore 1.19 (December 3, 2026) for Sweden: a read-only password for repeaters, new GPS commands, fixes for acknowledgements and admins, and two new boards."
url: /en/news/meshcore-1-19/
date: 2026-12-03
lastmod: 2026-12-03
group: meshcore
release: {product: meshcore, version: "1.19.0"}
checkedFirmware: "1.19"
checkedOn: 2026-12-03
---

MeshCore 1.19 came out on December 3, 2026, for companion, repeater and room server [^rel]. Update
from the [web flasher]({{< param "firmware.flasher" >}}); see [Choose and flash
firmware](../../guider/flasha-firmware/). Nothing in this version changes how regions work.

## If you have a repeater {#för-dig-med-en-repeater}

- **A read-only password.** `set ro.password <password>` gives a third password, beside the admin's
  and the guest's. Whoever logs in with it can read all telemetry but change nothing [^blog] [^cli].
  The login is not saved in the repeater: if you change the password, the right ends at the next
  restart. An empty password, the default, turns read-only logins off.
- **An admin could be overwritten** when the client list was full of admins. That is fixed [^blog].
- **Acknowledgements sent by flood** could stop a retry along the path. That is fixed [^blog].
- **New GPS commands** for boards with GPS: `gps period <time>` turns the receiver on at intervals
  instead of all the time, `gps once` gets a position now, and `gps fix` shows the last one [^cli].
  This saves power on a [solar node](../../guider/solnoder/). Type the commands in the
  [USB console](../../guider/usb-konsol/).
- **GPS time and date are checked** before the clock is set from them [^blog].

## If you have a companion {#för-dig-med-en-companion}

- **Coordinates are shown only once the GPS has a position** [^blog].
- **A telemetry subscription can follow a node that moves**, using its GPS [^blog].
- **On boards with a screen:** a clock with the date on small screens (128 × 64), and the joystick
  can be locked with a double press on the menu button [^blog].

## If you have a room server {#för-dig-med-en-room-server}

- **The room can post by itself.** `room.post <text>` adds a post with the room server as its
  author [^cli].

## New boards {#nya-kort}

Waveshare ESP32-C3 Zero and Heltec MeshPocket V2 [^blog]. The version also has fixes for the Xiao
ESP32-S3 with the Wio radio (the USB port), Heltec T096 and ThinkNode M1 and M6.

## lou {#lou}

lou-20, and lou-21 which is in testing now, are built on MeshCore 1.18. See [lou-20](../lou-20/).

## Sources {#källor}

[^rel]: MeshCore, [the releases on GitHub](https://github.com/meshcore-dev/MeshCore/releases): repeater, companion and room server v1.19.0.
[^blog]: MeshCore, [Release v1.19.0](https://blog.meshcore.io/2026/12/03/release-1-19-0), December 3, 2026.
[^cli]: MeshCore, [CLI commands](https://github.com/meshcore-dev/MeshCore/blob/repeater-v1.19.0/docs/cli_commands.md), version 1.19.0.
