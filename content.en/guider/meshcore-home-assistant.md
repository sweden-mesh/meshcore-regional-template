---
title: "MeshCore in Home Assistant"
seoTitle: "MeshCore in Home Assistant: install it and get a battery alert"
description: "Connect a MeshCore radio to Home Assistant over USB, Bluetooth or the network. Get an alert when a repeater's battery is low, and send messages."
url: /en/guides/meshcore-home-assistant/
weight: 61
group: repeater
date: 2026-12-29
lastmod: 2026-12-29
---

With a MeshCore radio of your own, Home Assistant can show the battery of your repeaters, warn you before it runs out and
send messages over the mesh. This guide is about MeshCore's own integration, which works with standard firmware. Version
3.0.10 is the one we have read.

If your repeaters run [lou firmware](../firmware-lou/), there is another way that needs no radio at home:
[See your nodes' battery in Home Assistant](../home-assistant/). You can use both at the same time.

## What you need

- **Home Assistant 2025.6 or newer**, with administrator rights.
- **A radio with companion firmware** that Home Assistant can have to itself. You can't connect a repeater directly:
  it is read over the radio, through your companion. See [Choose and flash firmware](../flasha-firmware/).
- **A GitHub account**, which Home Assistant asks you to connect when you install something that does not come with it.

## Choose a connection: USB, Bluetooth or network

| Connection | Suits you when | Keep in mind |
|---|---|---|
| USB | the radio can stand by the computer that runs Home Assistant | the radio needs companion firmware for **USB** |
| Bluetooth | the radio is close, but without a cable | the computer needs a Bluetooth adapter of its own. A Bluetooth proxy can't handle pairing with a PIN |
| Network (TCP) | the radio is somewhere else in the house | MeshCore's ready-made files for 1.19 have no companion with Wi-Fi, so you have to build one yourself or use a bridge |

**Choose USB if you can.** It is the simplest way, and it powers the radio too. If the antenna is badly placed where the
computer stands, a longer USB cable is often easier than Bluetooth.

## Install the integration (Marketplace or HACS)

**Home Assistant 2026.11 or newer:**

1. Go to **Settings**, **Marketplace**. The first time, you have to accept a warning and connect your GitHub account.
2. Choose **Add from link** (top right), paste `https://github.com/meshcore-dev/meshcore-ha` and add it.
   You won't find it by searching. **MeshCore Chat**, which is in the list, is something else.
3. Open the integration's page and select **Install**. The warning about your own risk is normal for something that does
   not come with Home Assistant.
4. Restart Home Assistant.

**Home Assistant 2026.10 or older**, with [HACS](https://hacs.xyz):

1. Open **HACS**, choose the menu with three dots and then **Custom repositories**.
2. Paste `https://github.com/meshcore-dev/meshcore-ha`, choose the type **Integration** and add it.
3. Search for **MeshCore** and select **Download**.
4. Restart Home Assistant.

## Connect the radio

1. Go to **Settings**, **Devices & services**, **Add integration** and pick **MeshCore**.
2. Choose `usb`, `ble` or `tcp` under **Connection Type**.
3. Fill in the form:
   - **USB:** the path to the radio, for example `/dev/ttyUSB0` or `/dev/ttyACM0`. Leave the speed at 115200.
   - **Bluetooth:** pick the radio in the list. If the list is empty, type the address.
   - **TCP:** the address and the port. The port is 5000 unless you have changed it.
4. Open the device and check that **Node Status** is **Online**. Compare **Frequency**, **Bandwidth** and
   **Spreading Factor** with [the Swedish settings](../radioinstallningar/).

## Add a repeater

The repeater has to be among the contacts in your companion. It is not enough that Home Assistant has heard it.

1. Go to **Settings**, **Tools** (called **Developer tools** before), **Actions**, switch to YAML mode and fetch the
   repeater as a contact. Replace
   `a1b2c3a1b2c3` with the first 12 characters of the repeater's public key:

   ```yaml {title="Action"}
   action: meshcore.execute_command
   data:
     command: "add_contact a1b2c3a1b2c3"
   ```

2. Go to **Settings**, **Devices & services**, **MeshCore**, **Configure** and choose **Add Repeater Station**.
3. Pick the repeater. Try an empty password first: a repeater without a guest password lets you in as a guest, and a guest
   may read the battery and state. Otherwise type the guest password. You don't need the administrator password for this, and
   Home Assistant stores what you type.
4. Leave **Telemetry Refresh Rate** at 7200 seconds.

Home Assistant now asks the repeater for its state every two hours.

> [!IMPORTANT] Every question uses everyone's airtime
> With a known path, each repeater on the way sends the question once. Without one it becomes a flood, which every repeater
> that hears it passes on. The integration holds itself back, but two hours is plenty for a battery. It is possible to ask
> every five minutes. Don't. Leave **Enable Telemetry Polling** and **Enable Neighbor Entities** off if you don't use them.

## Get an alert when the repeater's battery is low

The voltage is called `sensor.meshcore_<key>_bat_<name>`, where the key is the first 10 characters of the repeater's public
key. Look it up on the repeater's device in Home Assistant and replace it in the example:

```yaml {title="Automation"}
alias: Low battery in the repeater
triggers:
  - trigger: numeric_state
    entity_id: sensor.meshcore_a1b2c3a1b2_bat_my_repeater
    below: 3.6
    for: "00:10:00"
conditions:
  - condition: template
    value_template: >
      {{ this.attributes.last_triggered is none
         or now() - this.attributes.last_triggered > timedelta(hours=24) }}
actions:
  - action: notify.send_message
    target:
      entity_id: notify.my_phone
    data:
      title: Low battery
      message: "The repeater is down to {{ trigger.to_state.state }} V."
```

Replace `notify.my_phone` with your phone. It is in the list once the Home Assistant app is installed. The condition
gives you at most one alert a day. Without it you get a new one every time the repeater has been away and comes back with a
low battery.

**Go by the volts, not the percentage.** The integration works out the percentage as a straight line from 3.0 to 4.2 V, and
a lithium-ion battery does not drain like that. At 3.69 V it shows 57 %. By the discharge curve we use ourselves, about 10 %
is left. The limit of 3.6 V is for lithium-ion. A LiFePO4 battery is lower even when it is full and needs a limit of its own.

A repeater that goes silent may also have run out of battery. It is a good idea to add an alert for that:

```yaml {title="Automation"}
alias: The repeater does not answer
triggers:
  - trigger: state
    entity_id: binary_sensor.meshcore_a1b2c3a1b2_online_my_repeater
    to: "off"
    for:
      minutes: 10
actions:
  - action: notify.send_message
    target:
      entity_id: notify.my_phone
    data:
      title: The repeater does not answer
      message: "It has not answered for at least five hours."
```

If you have several repeaters with lou firmware, you can read and control them with mccontrol, without asking over the radio
every time. [How mccontrol came about](https://louie.se/projects/mccontrol/).

## Show the nodes on a dashboard

Home Assistant's own cards go a long way. Open a dashboard, choose the pencil, add a card of the type **Manual** and paste
this. Replace the key and the name, as in the alert above:

```yaml {title="Card"}
type: entities
title: My repeater
entities:
  - entity: binary_sensor.meshcore_a1b2c3a1b2_online_my_repeater
    name: Answers
  - entity: sensor.meshcore_a1b2c3a1b2_bat_my_repeater
    name: Battery
  - entity: sensor.meshcore_a1b2c3a1b2_uptime_my_repeater
    name: Uptime
```

To see how the voltage falls and rises over the day, add a card of the type `history-graph` with the same battery sensor.
The integration's documentation also has
[ready-made cards for messages and a map](https://meshcore-dev.github.io/meshcore-ha/docs/ha/dashboard/overview).

> [!WARNING] Update cards that others have made
> A node's name is sent over the radio, and anyone can choose it. In `meshcore-card` before version 0.3.3, a name could run
> code in Home Assistant as soon as someone opened a dashboard with the card
> ([CVE-2026-45323](https://github.com/jpettitt/meshcore-card/security/advisories/GHSA-5vrg-xpcj-xppc), fixed in May 2026).
> If you use that card, or another panel that shows the nodes' names, make sure you have the latest version.

## Send and receive messages

A message to a channel. You see the channel's number in the list **MeshCore Channel**:

```yaml {title="Action"}
action: meshcore.send_channel_message
data:
  channel_idx: 2
  message: "The garage door is open"
```

A direct message to a contact:

```yaml {title="Action"}
action: meshcore.send_message
data:
  pubkey_prefix: a1b2c3a1b2c3
  message: "The garage door is open"
```

The message can be at most 160 bytes. In a channel the radio's name counts too, and å, ä and ö take two bytes each.

Every message that comes in becomes the event `meshcore_message`. You also get it for what you send yourself, so filter that
out, or an automation can end up answering itself:

```yaml {title="Automation"}
alias: Show messages from the mesh
triggers:
  - trigger: event
    event_type: meshcore_message
conditions:
  - condition: template
    value_template: "{{ not (trigger.event.data.outgoing | default(false)) }}"
actions:
  - action: persistent_notification.create
    data:
      title: MeshCore
      message: >-
        {{ trigger.event.data.sender_name | default('Unknown', true) }}:
        {{ trigger.event.data.message }}
mode: queued
```

> [!WARNING] Don't let automations write on Public
> Everyone on the mesh gets what you send there, and every message takes airtime. Use a [private channel](../kanaler/) for
> what your house has to say. Never let a message from an open channel unlock or start anything: anyone can write there, under
> any name.

### Add a channel

A free slot shows as `(unused)` in the list **MeshCore Channel**. Choose a free slot and run this action, with the channel's
number and name. The quotation marks are needed, otherwise YAML reads everything after `#` as a comment:

```yaml {title="Action"}
action: meshcore.execute_command
data:
  command: "set_channel 1 #mychannel"
```

Anyone who knows the name can read a channel whose name starts with `#`. A private channel gets a name without `#` and a
secret of 32 characters (0–9 and a–f) last in the command. Create the secret with `openssl rand -hex 16` and give it only to those
who should take part. **If you leave the secret out, the channel is not private.** Leave slot 0 alone: that is Public.

### Send an advert

An *advert* tells others that your radio exists. You send it with the same action:

```yaml {title="Action"}
action: meshcore.execute_command
data:
  command: "send_advert"
```

This reaches only those who hear your radio directly. With `send_advert true` the repeaters pass it on through the mesh, and
that costs everyone airtime. Do it when you have set up the radio or changed its name, not on a schedule.

## Do you need MQTT?

No. Nothing in this guide needs MQTT: the integration talks directly to the radio and does not use Home Assistant's MQTT
integration. It can pass on what the radio hears to one or more MQTT servers, but only once you add one yourself
under **Manage MQTT Brokers**.

## Common errors

### `Failed to connect`

The radio did not answer within 10 seconds. Check the cable, the path and that the radio has firmware for that very
connection: a companion for Bluetooth does not answer on USB.

### Bluetooth finds the radio but does not connect

If the connection goes through a Bluetooth proxy, the PIN does not work. Use an adapter in the computer, or change to USB.

### `Contact not found` when you add the repeater

Home Assistant has heard the repeater, but it is not a contact in your companion. Run `add_contact` as above.

### `Failed to log in to repeater`

The password is wrong, or the repeater did not hear you or you did not hear it. Try the same login from the app.

### The repeater's values are unavailable

After a restart they are, until the repeater has answered. Otherwise it has not answered for six hours. After five days
without an answer the integration stops asking, until it hears the repeater again or you save it again under **Manage Monitored
Devices**.

### `Mesh traffic … lane is empty`

You have sent more questions or messages than the integration allows. Wait for as long as the message says, and ask less often.

### The phone gets no messages from the same radio

Home Assistant fetches them first. Turn off **Retrieve queued incoming messages** under **Global Settings**, or give Home
Assistant a radio of its own.

### Hundreds of new devices for nodes you don't know

Choose **Data only** under **Contact Discovery Mode** in **Global Settings**.

### Upgrading from version 2

Take a backup of Home Assistant first. You can't go back to 2.x without it. Then change **Mesh Traffic Policy** to
**Governed**, which is kinder to the mesh. Old installations otherwise keep the older rule.

## Read more

- [The integration's own documentation](https://meshcore-dev.github.io/meshcore-ha/)
- [Getting started with MeshCore](https://louie.se/experiments/gets-started-with-meshcore/), louie.se
- [About MeshCore Sweden](https://louie.se/projects/meshcore-sverige/), louie.se
