---
title: "Wardriving"
seoTitle: "Wardriving with MeshCore and MeshMapper"
description: "Wardriving in MeshCore: drive or walk with your companion and the MeshMapper app, and the map shows where the mesh really reaches. What you need, how to start and how points are counted."
url: /en/guides/wardriving/
weight: 111
group: start
date: 2026-12-20
lastmod: 2026-12-20
---

**Wardriving** means driving or walking around with your companion and the MeshMapper app, which
sends short pings and notes which repeaters answer, and where you were. That becomes a map of where
the mesh really reaches, not just where the repeaters stand.[^mm]

## Why it helps

- **Repeater owners** see how far their repeater is heard, and where it is empty.
- **Newcomers** see whether they have coverage at home before they buy a radio.
- Everyone sees where a new repeater would help most.

The map for Sweden is at [swe.meshmapper.net](https://swe.meshmapper.net/). Each dot is a ping:
green if you were heard and heard an answer, other colours if it went one way only or not at all.

## What you need

- A **companion** with MeshCore, preferably firmware 1.14 or newer.
- The **MeshMapper** app for Android or iPhone.
- **Location** on in the phone. On iPhone, "Always" is needed for the app to ping with the screen
  off.

An **account** on the [MeshMapper portal](https://portal.meshmapper.net/?mode=register) is optional
but nice to have. There you link your radio to the account, choose the name shown on the
leaderboards and see your own drives and points. The account also gives a personal API key, if you
want to fetch your profile or the region's leaderboard with your own scripts.[^account]

## Getting started

1. **Disconnect the MeshCore app.** The radio takes one Bluetooth connection at a time.
2. Open MeshMapper, go to the **Connect** tab and choose your radio. The app adds the channel
   `#wardriving` to the radio if it is missing.
3. On the map tab, say whether you have an **external or built-in antenna**.
4. Choose **Hybrid**, the mode the app itself recommends, and start driving. Tap the button again to
   stop. If you stand still for 30 minutes the app stops by itself.

Just want to try: tap **Send Ping** once and see which repeaters answer within five seconds.

## The leaderboards

MeshMapper has leaderboards per region and one for the whole world. You get a point per ping, and a
little more for a square someone has recently covered, when the app saved the ping for later. There
are lists for the last seven days, for all time and for most new squares (300 metres). The lists
are updated once a day. With an account you choose the name shown there yourself. Points from a
newly linked radio move to the account at the next update.

## Mind the airtime

Every ping is a transmission that every radio nearby hears. So:

- Leave **Smart Pinging** on. It skips squares covered recently.
- Use **Hybrid** or **Passive** rather than the older Active mode.
- The region's administrators decide how many may ping at once. When the slots are full you can
  still drive in Passive mode.

[^mm]: Facts about the app from the MeshMapper wiki: [overview](https://wiki.meshmapper.net/app_overview),
    [getting started](https://wiki.meshmapper.net/app_getting_started/),
    [modes](https://wiki.meshmapper.net/app_wardriving_modes/) and
    [leaderboards](https://wiki.meshmapper.net/leaderboards), read 2026-12-06.
[^account]: About the account and the API key: [the portal](https://wiki.meshmapper.net/portal/) and
    [personal API keys](https://wiki.meshmapper.net/personal-api-keys/), read 2026-12-20.
