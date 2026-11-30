---
title: "Kan någon annan läsa mina kommandon?"
category: loufjarr
weight: 240
date: 2026-11-21
lastmod: 2026-11-30
---

Nej. I lou-20 finns ingen region kvar i fjärrstyrningen och inget kommando till alla samtidigt.
Allt är krypterat till ägaren, och servern kan inte se vilka repeatrar som har samma ägare. Går
kommandot via ett [relä](../../guider/firmware-lou/#reläet) kan inte heller reläet läsa det.

I lou-18 och äldre var ett kommando till en enskild repeater, och svaret på det, krypterat mellan
dig och repeatern. Servern såg vilken repeater kommandot gällde och vilken region den hörde till,
men inte vad det stod. Ett kommando till alla repeatrar i en region var signerat men gick att läsa.
