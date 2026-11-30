---
title: "Kan en repeater med wifi föra kommandon vidare till en utan?"
category: loufjarr
weight: 255
date: 2026-11-30
lastmod: 2026-11-30
---

Ja, från lou-20. En av dina Observer-repeatrar med fjärrstyrning kan vara relä: den tar emot ditt
kommando över internet, sänder det över radio till en av dina repeatrar utan wifi och skickar
tillbaka svaret. Reläet kan inte läsa kommandot eller svaret och kör aldrig själv det den för
vidare.

Reläet är på från början, bara för ägaren, och stängs av med `set relay off`. Det sänder ett
kommando i taget och har en fast sändningsbudget, så ett kommando kan bli utan svar en stund.
Vänta några minuter och skicka igen.

Hur reläet fungerar, och budgeten, står i [Reläet](../../guider/firmware-lou/#reläet).
