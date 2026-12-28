---
title: "Your first message"
seoTitle: "Your first MeshCore message"
description: "Send your first MeshCore message: contacts, direct messages and channels, acknowledgments, where to test, and why silence is usually normal."
url: /en/guides/first-message/
weight: 22
group: start
date: 2026-11-16
lastmod: 2026-12-27
---

First send an advert, so others can see you. Then type `test` on the test channel. Your radio
should be flashed, the app connected and the radio settings right (if not: [Get started with a
companion](../companion/)).

{{< path-open label="Five steps to a message that arrives" >}}

{{< step-open icon="mast" title="Send an advert" id="1-skicka-en-advert" >}}

An *advert* is a short packet in which your radio says it exists, with its name and, if you want,
its position. Others see you only once they have heard it.

- **Zero hop**: heard only by those who reach your radio directly.
- **Flood**: passed on by the repeaters and reaches the whole mesh.

Send a **flood advert the first time the radio starts, and every time you change its name**. Not
more often: every flood takes airtime from everyone.

{{< step-close >}}

{{< step-open icon="book" title="See who you hear" id="2-kontakter" >}}

The nodes your radio has heard end up in the app's contact list, and the list grows by itself. If
you hear no one at all after a while: [I can't hear any
repeaters](../../felsokning/hor-inga-repeatrar/).

{{< step-close >}}

{{< step-open icon="message" title="Test in the test channel" id="3-testa-i-testkanalen" >}}

1. Add the test channel {{< testchannel >}} in the app, with the `#` first in its name.
2. Type `test` and send it.
3. Wait a few minutes, and do not type `test` again meanwhile.

{{< diagram "test" >}}

Repeaters with [auto-reply](../firmware-lou/) answer with who heard you and how strongly. If your
region has none, use the common `#test`. Never test in the chat channels: a test interrupts the
conversation there.

{{< channels >}}

{{< step-close >}}

{{< step-open icon="phone" title="Write to someone" id="4-direktmeddelande-eller-kanal" >}}

Direct message
: Only the recipient can read it. The app shows an acknowledgment when it has arrived, and tries
  again if none comes.

Channel
: No acknowledgment. The app can show that a repeater passed your message on, but not how far it
  got.

The first message to a new contact takes longer: the radio does not know the path yet and sends it
as a flood. After the first reply the next one goes straight.

{{< step-close >}}

{{< step-open icon="checklist" title="When no one answers" id="5-när-ingen-svarar" >}}

Silence rarely means something is wrong, and does not prove that the message did not arrive.

- You just sent one: wait a few minutes.
- No repeater with auto-reply is in range: test in the common `#test`.
- You hear others but get no replies: [I hear others, but they don't hear
  me](../../felsokning/hor-andra-men-inte-mig/).
- None of these: [troubleshooting](../../felsokning/) starts with tools that look for the fault for
  you.

{{< step-close >}}

{{< path-close >}}

> [!TIP] Say hello
> Once the test works, write something in the region's chat channel and say roughly where you are,
> a town or an area, never an address. Then others can see that the mesh reaches there.

## Next steps {#nästa-steg}

- [Airtime is shared](../etikett/): habits that make the mesh work for everyone
- [Channels in MeshCore](../kanaler/): public, hashtag and private channels
- [Messages don't arrive](../../felsokning/meddelanden-kommer-inte-fram/): when it does not
  work
