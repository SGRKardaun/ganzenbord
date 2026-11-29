# Ganzenbord 🏰

Multiplayer ganzenbord voor het hele gezin: de tv of tablet is het speelbord en de telefoons zijn de toverstaf.

- **Bord:** open `bord3d.html` (3D, voor tablet/laptop/pc) of `bord.html` (2D, licht genoeg voor de browser van een smart-tv).
- **Spelers:** scannen de QR-code op het bord, kiezen of maken een profiel (met foto) en schudden hun telefoon om te gooien.
- **Speelduur:** Kort (2 dobbelstenen), Normaal (1 dobbelsteen) of Lang (1 dobbelsteen + toverkaarten).

## Lokaal testen

```
npm install      (eenmalig)
node tools/bouw.js   (na elke wijziging in js/ of css/)
node tools/serve.js
```

Open daarna http://localhost:7800/bord.html. Zonder Supabase-gegevens in `js/config.js` draait het spel in een **testmodus**: de telefoon-tabbladen moeten dan in dezelfde browser openstaan.

## Online (Supabase + GitHub Pages)

1. Voer `supabase/schema.sql` en daarna `supabase/fase3.sql` uit in het Supabase-project. Alles komt in een eigen schema `ganzenbord`, dat niet via de API bereikbaar is. Toegang loopt alleen via de `gz_*`-functies, die de gezinscode controleren.
2. Vul `SUPABASE_URL` en de publishable key in `js/config.js` in.
3. Zet de site online via GitHub Pages. Dat geeft automatisch HTTPS, en dat is nodig om te kunnen schudden op een iPhone.

## Borden

Een bord is een JSON-bestand in `borden/`. Het bevat:
- de vakken (type, naam, emoji, tekst);
- de toverkaarten;
- optioneel per vak een `afbeelding`.

Met een nieuw JSON-bestand heb je een nieuw thema.
