---
title: "Beacon 2.3"
description: "Beacon 2.3: the map server can read battery, temperature and sensors from repeaters through observers, and alert when a repeater goes quiet."
url: /en/news/beacon-2-3/
group: beacon
release: {product: beacon, version: "2.3.4"}
date: 2026-11-30
lastmod: 2026-11-30
checkedOn: 2026-11-30
---

Beacon is the server behind the live map: it reads what the observers report over MQTT and stores
nodes, packets and neighbours. Version 2.3.0 came out on 28 November 2026 and 2.3.4 on 30 November
[^rel] [^rel4]. Everything new is off until whoever runs the server turns it on, so what you see
depends on which Beacon you are looking at.

## What the version brings

- **Readings from repeaters.** An observer can ask the repeaters it hears directly for battery,
  temperature, uptime, noise floor and packet counters, and Beacon stores the answers [^poll].
  Beacon never talks to a repeater itself. Every question costs the repeater a transmission,
  which a solar node notices.
- **It needs a separate observer firmware**, the version marked `-poll` from
  [agessaman's flasher](https://observer.gessaman.com), and only on ESP32 boards with PSRAM. It is
  still in testing [^rel]. It is not part of lou-21.
- **Sensors.** If the repeater has extra sensors, humidity, pressure, air quality, voltage,
  current, power, distance, moisture and light come along too [^rel4]. A position is never read
  out.
- **Alerts** by email or push, if the server has accounts turned on: for example when a repeater
  has been quiet for 3 or 6 hours, or its readings have stopped for 3 to 48 hours [^rel] [^rel4].
- **Ask for readings.** A signed-in user can ask for a repeater to be polled, giving the
  repeater's guest password. The password is sealed separately for each observer given the job
  [^rel].

The BEACON Mobile app and the web page must be version 2.3.4 against a 2.3.4 server; older versions
are asked to update [^rel4].

## If you run a Beacon

The server can read a broker that forwards from other brokers and show where each packet came
from, broker connections can be given names, and `accounts.public_url` is gone (the address comes
from `DOMAIN`) [^rel4]. The upgrade runs a few database migrations that take seconds; see the
[upgrade notes](https://github.com/MeshCore-Beacon/beacon-docs/blob/main/docs/upgrading.md).
Setting up a Beacon for your county is covered in [Your own regional site](../../regional-site/).

## Sources

[^rel]: MeshCore-Beacon/beacon-server, [Beacon Server 2.3.0](https://github.com/MeshCore-Beacon/beacon-server/releases/tag/v2.3.0) (28 November 2026).
[^rel4]: MeshCore-Beacon/beacon-server, [v2.3.4](https://github.com/MeshCore-Beacon/beacon-server/releases/tag/v2.3.4) (30 November 2026), which sums up everything since 2.3.0.
[^poll]: MeshCore-Beacon/beacon-docs, [Repeater polling](https://github.com/MeshCore-Beacon/beacon-docs/blob/main/docs/repeater-polling.md).
