---
title: "Vad är fjärrstyrningen?"
category: loufjarr
weight: 210
date: 2026-11-21
lastmod: 2026-12-19
---

Ett sätt för ägaren att läsa och ändra inställningar på sin repeater utan att åka dit. Du skickar
kommandon med verktyget mccontrol, [i webbläsaren](https://mccontrol.meshcoresverige.se) eller som
[program](https://github.com/sweden-mesh/mccontrol-cli). De går över internet till repeaterns wifi,
eller över radio till en repeater utan wifi.

Du kan [prova mccontrol med påhittade noder](https://mccontrol.meshcoresverige.se/?demo=1) utan
nyckel och utan egen repeater. Inget skickas.

Det är byggt för att en inställning ska kunna ändras på en repeater som sitter i en mast. Hur du
slår på det står i [Specialfirmware lou](../../guider/firmware-lou/).

Fungerar något inte? Under **Inställningar** i mccontrol, fliken **Felsökningsrapport**, gör du en
rapport att skicka med din fråga. Den visar vad webbläsaren vet om varje nod, reläets egna beslut,
de senaste kommandona och en logg. Nycklar syns bara som en kort kod som inte går att räkna tillbaka
till nyckeln, och lösenord, wifi-namn och positioner döljs. Loggen sparas förseglad med din nyckel,
och mccontrol skickar den aldrig. Läs rapporten innan du skickar den.
