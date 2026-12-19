---
title: "Kan en repeater med wifi föra kommandon vidare till en utan?"
category: loufjarr
weight: 255
date: 2026-11-30
lastmod: 2026-12-19
---

Ja, från lou-20. En Observer-repeater med fjärrstyrning kan vara relä: den tar emot ditt kommando
över internet, sänder det över radio till din repeater utan wifi och skickar tillbaka svaret. Reläet kan inte läsa kommandot eller svaret och kör aldrig själv det den för
vidare.

Från lou-21 för reläet från början vidare kommandon för alla (`any`): ägarens egna och, inom ett
tak, andra ägares. Så kan också någon annans Observer föra dina kommandon vidare. `set relay own`
gör att det bara för vidare ägarens, och `set relay off` stänger av det. Det sänder ett
kommando i taget och har en fast sändningsbudget, så ett kommando kan bli utan svar en stund.
Vänta några minuter och skicka igen.

Hur reläet fungerar, och budgeten, står i [Reläet](../../guider/firmware-lou/#reläet).
