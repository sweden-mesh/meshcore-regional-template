---
title: "See your nodes' battery in Home Assistant"
seoTitle: "Lou repeaters in Home Assistant: battery and uptime"
description: "How to get the battery and state of your own repeaters with lou firmware into Home Assistant, with the meshcore-homeassistant integration."
url: /en/guides/home-assistant/
weight: 62
group: repeater
date: 2026-12-25
lastmod: 2026-12-29
---

If you have repeaters of your own with [lou firmware](../firmware-lou/), Home Assistant can show their battery
voltage, uptime and when they were last heard. Each node becomes a device, so you can draw graphs and get a
notification when a battery is low.

Do your repeaters run standard firmware, or do you want to send messages from Home Assistant? Then you need a radio of
your own: [MeshCore in Home Assistant](../meshcore-home-assistant/).

## What you need

- **Home Assistant**, with administrator rights.
- **At least one node of your own with lou** and remote control switched on, with your command key. The battery is
  included from lou-21.
- **The key file from mccontrol** and its passphrase. You get it in
  [mccontrol](https://mccontrol.meshcoresverige.se/) under **Key and backup**, **Save backup file**.
  [How mccontrol came about](https://louie.se/projects/mccontrol/).

> [!WARNING] Your backups contain your key
> Home Assistant keeps the opened key in its settings. Anyone who gets hold of a Home Assistant backup of yours can
> command your nodes. Keep the backups as safe as the key file.

## Install

**Home Assistant 2026.11 or newer:**

1. Go to **Settings**, **Marketplace**. The first time, you have to accept a warning and connect a GitHub account.
2. Choose **Add from link** (top right), paste `https://github.com/the-louie/meshcore-homeassistant` and select **Add**.
3. Open the integration's page: it is on the **Browse** tab, in the group **New**. Click its name.
4. Open the three-dot menu on that page (not the one in the list), select **Include pre-releases** and then
   **Include**. This is needed as long as only test versions exist.
5. Select **Install**, check that the version starts with v0.3.0, and select **Install** again. The yellow box about
   your own risk is normal for something that does not come with Home Assistant.
6. Restart Home Assistant.

**Home Assistant 2026.10 or older**, with [HACS](https://hacs.xyz):

1. Open **HACS**, choose the menu with three dots and then **Custom repositories**.
2. Paste `https://github.com/the-louie/meshcore-homeassistant`, choose the type **Integration** and add it.
3. Find **meshcore-homeassistant** in HACS, turn on **Show beta versions** for it and download it.
4. Restart Home Assistant.

## Add your key

1. Go to **Settings**, **Devices & services**, **Add integration** and pick **meshcore-homeassistant**.
2. Upload the key file and type the passphrase.

A node with Wi-Fi appears within seconds. A node without Wi-Fi reports over the mesh every 12 to 23 hours, and an
Observer with lou-21 or later has to hear it. It appears as soon as the command server has received such a message,
so give it a day before you start looking for faults.

## The battery percentage

The percentage is worked out from the voltage and is an estimate. Choose the battery type of each node under
**Configure**, **Battery type of a node**: Li-ion (the default), LiFePO4 or none. For LiFePO4 the figure is only
rough between 90 and 20 %, since the voltage hardly changes in between. Look at the volts instead.

A reading is as old as the message it came in. For a node without Wi-Fi that can be almost a day.

## Get a notification when the battery is low

Replace the entity with your own:

```yaml {title="Automation"}
alias: Low battery in the repeater
triggers:
  - trigger: numeric_state
    entity_id: sensor.my_repeater_battery_voltage
    below: 3.5
actions:
  - action: notify.notify
    data:
      message: "The repeater is down to {{ trigger.to_state.state }} V."
```

## Command the node

A node with Wi-Fi also gets buttons to restart it, send an advert and read the battery at once. The integration never
sends a command on its own, only when you press a button or when an automation you wrote does.

A node without Wi-Fi gets buttons too. The command then goes through one of your nodes with Wi-Fi that has **Relay**
set to own or any, and each press is one transmission on the mesh.

## If a node does not appear

- **Is it the right key?** The integration only sees nodes that are set to the key you uploaded. Check with the same
  key in mccontrol. If the node is missing there too, the fault is not in Home Assistant.
- **Did the node change key recently?** Messages from before the change cannot be opened with the new key. Wait for
  the next one.
- **Does the node lack Wi-Fi?** Then an Observer with lou-21 or later has to hear it.
