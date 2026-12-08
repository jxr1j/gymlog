# GymLog

Schlankes Trainingslog fürs Smartphone: Routinen, Split-Rotation, Live-Workout mit
Vorher-Werten, Rekorde und Fortschritt pro Muskelgruppe – dazu Kalorien und Makros mit
Barcode-Scanner und Körpergewicht mit Trend. Alle Daten bleiben lokal im Browser
(IndexedDB) – kein Konto, kein Server, voll offline.

**App:** https://jxr1j.github.io/gymlog/

## Auf dem Handy installieren

- **iPhone (Safari):** Seite öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Seite öffnen → Menü ⋮ → „App installieren“.

Als installierte App bleiben die Daten zuverlässig gespeichert. Trotzdem regelmässig
eine Sicherung exportieren: Training → ⚙︎ Einstellungen → „Sicherung exportieren“
(auf dem iPhone im Teilen-Menü „In Dateien sichern“ wählen). Die App erinnert daran,
wenn die letzte Sicherung über 14 Tage her ist.

## Funktionen

- **Übungen:** ~340 Gym-Übungen mit Primär-/Sekundärmuskeln, Suche, Filter, eigene Übungen.
- **Routinen & Split:** Übungen per Drag & Drop, Ziel-Sätze/-Wdh., Supersätze; Split als
  Rotation, Startscreen zeigt das nächste Workout (überspringen oder andere wählen).
- **Workout:** Vorher-Werte und Vorbefüllung, Satztypen (Aufwärmen, Drop, Versagen), RPE,
  Pausentimer mit Ton/Vibration und ±15 s, Übungen tauschen, Notizen, Rekorde direkt am Satz,
  Fortsetzen nach Neustart, Zusammenfassung.
- **Verlauf:** Liste und Kalender, Workouts nachträglich bearbeiten oder löschen.
- **Fortschritt:** pro Muskelgruppe harte Sätze, Volumen oder Kraftindex pro Woche mit Trend;
  pro Übung Gewicht, 1RM und Volumen über Zeit, Rekorde und Historie.
- **Ernährung:** Tagesansicht mit kcal, Protein, KH und Fett gegen das Ziel, vier
  Mahlzeiten, eigene Lebensmittel (pro 100 g, Portionen wie „1 Scoop = 30 g“),
  Zuletzt/Häufig/Favoriten, Standardmahlzeiten, Mahlzeit von gestern wiederholen oder
  von einem anderen Tag kopieren, „Tag vollständig erfasst“. Schnelleintrag ohne
  Lebensmittel (z. B. „Restaurant“: nur kcal, Makros optional).
- **Barcode-Scanner:** bekannte Produkte offline, neue über Open Food Facts (es wird nur
  der Barcode übertragen); Werte vor dem Speichern prüfen und ergänzen.
- **Ziele:** Grundumsatz (Mifflin-St Jeor) × Aktivität, Ziel Aufbau/Halten/Definieren,
  Makros aus g/kg Protein und Fettanteil, nie unter dem Grundumsatz; alles manuell
  überschreibbar. Optional adaptiver Bedarf aus Essen und Gewichtsverlauf
  (ab 14 vollständigen Tagen und 10 Wägungen in 28 Tagen).
- **Körpergewicht:** tägliche Messung, Graph mit Ø 7 Tage, Veränderung pro Woche mit
  Empfehlung fürs Ziel (Fortschritt → Körper).
- **Daten:** Sicherung als JSON (Export/Import, ältere Sicherungen ohne Ernährung lassen
  diese unangetastet), Training als CSV, Ernährung & Gewicht als CSV.

Erste Schritte Ernährung: Einstellungen → „Profil & Ziele“ (Grösse, Geburtsdatum,
Geschlecht, Aktivität, Gewicht). Für den Scanner fragt der Browser einmal nach der Kamera.

Hinweis iPhone: Der Pausen-Ton kommt nur, solange GymLog geöffnet ist (iOS stoppt Web-Apps
im Hintergrund); Vibration unterstützt Safari nicht. Während eines Workouts bleibt der
Bildschirm an.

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
