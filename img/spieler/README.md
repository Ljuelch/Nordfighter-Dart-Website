# Spielerbilder

Lege hier pro Spieler ein Bild ab. Der Dateiname ist die **Spielernummer** (Passnummer aus 3kDarts),
die auch auf der Website in der Spieler-Card steht (z. B. `#378618`).

- Erlaubte Endungen: `.jpg`, `.jpeg`, `.png`, `.webp` (klein oder GROSS, z. B. `.JPG`)
- Beispiel: `378618.jpg`
- Bildausschnitt: die Mitte des Fotos, leicht nach oben versetzt (Gesicht mittig im Bild ist ideal)
- Empfohlen: 800 × 1067 px (Hochformat 3:4), max. ~200 KB. Auf dem Mac z. B.: `sips -Z 1067 -s formatOptions 82 BILD.JPG`
- Spieler ohne Bild bekommen automatisch das Personen-Icon

## Spitzname + Fakt

Alles in **`spieler.json`** hier im Ordner. Pro Spieler ein Eintrag, Schlüssel ist die Spielernummer:

```json
"378618": {
  "name": "Leonardo Jülch",
  "spitzname": "Leo",
  "fakt": "Checkt immer 32"
}
```

- `spitzname`: wird groß in Rot angezeigt (Anführungszeichen kommen automatisch)
- `fakt`: kurzer Fakt, 2–3 Wörter
- `name`: nur zur Orientierung, wird nicht angezeigt (der Name kommt aus 3kDarts)
- Leere Felder (`""`) werden einfach nicht angezeigt
- Neuer Spieler: einen weiteren Eintrag mit seiner Nummer hinzufügen (Komma zwischen den Einträgen nicht vergessen)

## Aktuelle Spieler (Stand: 2026 - 2. Halbjahr)

| Nummer | Name | Mannschaft | Dateiname |
|---|---|---|---|
| 125532 | André Kindermann | 1. Mannschaft | `125532.jpg` |
| 127151 | Björn Pagel | 2. Mannschaft | `127151.jpg` |
| 125035 | Boris Bollert | 1. Mannschaft, 2. Mannschaft | `125035.jpg` |
| 125594 | Christian Helms | 2. Mannschaft | `125594.jpg` |
| 126132 | Christian Sauer | 2. Mannschaft | `126132.jpg` |
| 127137 | Christofer Bache | 1. Mannschaft, 2. Mannschaft | `127137.jpg` |
| 369730 | Clemens Steinicke | 1. Mannschaft, 2. Mannschaft | `369730.jpg` |
| 126245 | Jessica Hoppe | 2. Mannschaft | `126245.jpg` |
| 378618 | Leonardo Jülch | 1. Mannschaft, 2. Mannschaft | `378618.jpg` |
| 126264 | Matthias Thiede | 1. Mannschaft, 2. Mannschaft | `126264.jpg` |
| 378731 | Noel Leinert | 1. Mannschaft, 2. Mannschaft | `378731.jpg` |
| 124516 | Uwe Sauer | 2. Mannschaft | `124516.jpg` |

Neue Spieler: Die Nummer steht in der Spieler-Card auf der Website hinter dem `#`.
