# Daily Fit

Persönliche Fitness- und Ernährungs-App als Web-App (PWA) fürs iPhone.

- Morgen-Check-in mit Gewicht und Fortschrittsfoto
- Ernährungstagebuch mit Barcodescanner (Open Food Facts), eigenen Produkten und Basis-Lebensmitteln
- Krafttraining mit eigenen Übungen, Trainings, Satz-für-Satz-Logging, Pausentimer und Rekorden
- Dehnroutinen mit animierten Strichfiguren, Timer und Sprachansage
- Läufe manuell oder per GPX-Import mit Karte und Kilometer-Splits
- Ziele für Gewicht, Kraft, Laufen und Routine, Fortschrittsdiagramme, Foto-Vergleich und Zeitraffer
- Alle Daten bleiben lokal auf dem Gerät, Backup als Datei

## Entwickeln

```bash
npm install
npm run dev      # lokaler Server
npm run build    # Produktions-Build nach dist/
```

## Veröffentlichen

Jeder Push auf `main` baut die App über GitHub Actions und veröffentlicht sie auf GitHub Pages
(Einstellungen → Pages → Source: „GitHub Actions").

Produktdaten: Open Food Facts (ODbL). Karten: © OpenStreetMap-Mitwirkende.
