# Vitrine unter der Dachschräge

Beleuchtete Vitrine für Retro-Konsolen im Kniestock, entworfen mit Claude (3D Builds).

- `docs/`: Webseite mit 3D-Modell, Bestellmaßen, Cutlist mit Schnittplan, Einkaufsliste und Anleitung, geeignet für GitHub Pages
- `docs/downloads/`: STEP, STL, DXF der Frontscheiben, Schablonen der Technikhaube
- `quelle/`: Quelldateien des Entwurfs (Partdown)
- `werkzeug/bauen.mjs`: erzeugt Modell, Daten und DXF der Webseite neu

## Lokal ansehen

```
python -m http.server 8080 --directory docs
```

Danach http://localhost:8080 öffnen. Ein Doppelklick auf `index.html` reicht nicht, weil der Browser das Modell dann nicht laden darf.

## Als Webseite veröffentlichen

Settings → Pages → Branch `main`, Ordner `/docs`. Mit einem kostenlosen Konto muss das Repository dafür öffentlich sein.

## Stand

Die Maße sind vorläufig. Vor dem Bestellen nachmessen und Pappschablonen testen. Die Belastbarkeit ist nur geschätzt. Vor dem Bauen sollte eine fachkundige Person den Entwurf prüfen.
