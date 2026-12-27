# Plastic Peloton

Turn-based tactiekspel met plastic speelgoedsoldaatjes in een kinderkamer, gemaakt met three.js.

**[Speel het spel](https://claude.ai/artifact/CyJ3vkiviS8bCP9iAcmdCR)**

Twee legers van acht soldaatjes met elk een eigen rol, drie slagvelden, tegen de computer of met z'n tweeën op één scherm.

## Zelf draaien

Er is geen bouwstap. Serveer de map met een webserver en open het adres in je browser:

```
python3 -m http.server 8000
```

## Bestanden

- `js/data.js`: rollen, kleuren en slagvelden
- `js/rules.js`: spelregels, zonder three.js
- `js/ai.js`: de computertegenstander
- `js/main.js`: bediening en animatie
- `js/room.js`, `js/models.js`, `js/fx.js`: kamer, licht, speelgoed en effecten
- `js/render.js`: nabewerking van het beeld
- `lib/`: three.js 0.187.0 (MIT, zie `lib/THREE-LICENSE.txt`)
- `tools/`: hulpscripts waarmee de modellen zijn gemaakt en potjes zijn gesimuleerd. De paden erin horen bij de oorspronkelijke werkmap en moet je aanpassen.

## Bronnen

Een deel van de voorwerpen, de hout- en stoftexturen en het omgevingslicht komt van [Poly Haven](https://polyhaven.com) (CC0). De soldaatjes en het overige speelgoed zijn voor dit spel gemaakt.
