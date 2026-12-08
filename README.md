# GymLog

Schlankes Trainingslog fürs Smartphone: Routinen, Split-Rotation, Live-Workout mit
Vorher-Werten, Rekorde und Fortschritt pro Muskelgruppe. Alle Daten bleiben lokal im
Browser (IndexedDB) – kein Konto, kein Server, voll offline.

**App:** https://jxr1j.github.io/gymlog/

## Auf dem Handy installieren

- **iPhone (Safari):** Seite öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Seite öffnen → Menü ⋮ → „App installieren“.

Als installierte App bleiben die Daten zuverlässig gespeichert. Trotzdem regelmässig
ein Backup exportieren (Einstellungen, ab Etappe 5).

## Entwicklung

```bash
npm install
npm run dev        # Dev-Server
npm test           # Tests (Vitest)
npm run build      # Produktions-Build nach dist/
npm run exercises  # Übungsliste aus free-exercise-db neu erzeugen
```

Jeder Push auf `main` testet, baut und veröffentlicht die App per GitHub Actions auf
GitHub Pages (Repo-Einstellungen → Pages → Source: „GitHub Actions“).

## Übungsdaten

Basis ist die [free-exercise-db](https://github.com/yuhonas/free-exercise-db)
(Unlicense, gemeinfrei), gefiltert auf gym-relevante Übungen und auf eigene
Muskelgruppen gemappt. Details: `src/data/SOURCE.md`.
