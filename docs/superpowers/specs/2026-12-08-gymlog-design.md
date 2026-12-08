# GymLog – Design

Stand: 2026-12-08 · Vom Nutzer freigegeben (Plan im Chat, „OK“) ·
Erweiterung Ernährung & Körpergewicht freigegeben (Etappen N1–N4, siehe unten)

## Zweck und Warum

Persönliches Trainingslog fürs Smartphone, das im Gym mit einer Hand bedient wird.
Kernfunktionen wie Hevy Pro (Routinen, Live-Workout mit Vorher-Werten, Rekorde,
Fortschrittsgraphen pro Muskelgruppe), aber ohne Ballast. Daten gehören dem Nutzer
und bleiben auf dem Gerät. Erweitert um Ernährung (Kalorien und Makros mit
Barcode-Scanner) und Körpergewicht, damit Training, Essen und Gewicht an einem Ort
zusammenkommen.

## Ziele

- Schnell und übersichtlich: grosse Touch-Ziele (min. 48 px), dunkles Design,
  wichtige Aktionen im Daumenbereich (unten).
- Voll offline, installierbar (iOS und Android), keine Anmeldung, kein Backend.
- Verlässliche Zahlen: Volumen, harte Sätze pro Muskelgruppe, geschätztes 1RM,
  Rekorde – mit Tests abgesichert.

## Nicht-Ziele / Anti-Ziele

Social Feed, Follower, Teilen, Accounts, KI-Coach, Abzeichen, Werbung.
Keine Übungsbilder/-videos (App-Grösse, Offline). Bei der Ernährung bewusst nicht:
Körpermasse (Umfänge), Fortschrittsfotos, Wasser-Tracker, unterschiedliche Ziele für
Trainings- und Ruhetage, Mikronährstoffe.
Ein Fehlschlag wäre: Datenverlust, ein Workout-Screen, der mehr als einen Tipp pro
Satz braucht, oder Zahlen, die nicht nachvollziehbar sind.

## Rahmenbedingungen

- React + TypeScript + Vite, Tailwind CSS, Dexie (IndexedDB), Recharts,
  vite-plugin-pwa (Workbox). Tests mit Vitest.
- UI-Sprache Deutsch (Schweizer Schreibweise, „ss“), Übungsnamen Englisch, Einheit kg.
- Deployment: GitHub Pages aus `jxr1j/gymlog`, Basis-Pfad `/gymlog/`, HashRouter
  (keine 404-Probleme bei Deep Links).
- iOS: keine Vibration, keine Hintergrundausführung, kein lokaler Push ohne Server.
  Deshalb: Wake Lock während des Workouts, Timer zeitstempelbasiert, Ton per
  Web Audio (nach erster Berührung freigeschaltet), Vibration wo verfügbar.
- Datensicherheit: `navigator.storage.persist()` beim Start anfragen; Backup-Hinweis,
  wenn das letzte Backup älter als 14 Tage ist (nur wenn Workouts existieren).

## Ansätze

1. **Ein Dokument pro Workout (gewählt):** Workout mit verschachtelten Übungen und
   Sätzen in einer Tabelle, Multi-Entry-Index `exerciseIds` für „letztes Mal“.
   Einfach zu speichern, fortzusetzen, zu exportieren. Auswertungen laufen im
   Speicher – bei einigen tausend Workouts problemlos.
2. Normalisierte Tabellen (workouts / workoutExercises / sets): flexiblere Abfragen,
   aber mehr Transaktionslogik, schwerer zu exportieren. Für eine lokale
   Ein-Personen-App unnötig.
3. Zustand in `localStorage`: zu klein und unsicher für Jahre an Daten.

## Datenmodell (Dexie, DB `gymlog`)

| Tabelle | Schlüssel/Indizes | Inhalt |
|---|---|---|
| `exercises` | `id, name, equipment, *primary` | `Exercise` |
| `routines` | `id, name, updatedAt` | `Routine` |
| `workouts` | `id, startedAt, status, routineId, *exerciseIds` | `Workout` |
| `kv` | `key` | Einstellungen, Split, Timer, Seed-Version, Profil, Ernährungsziele |
| `foods` (v2) | `id, name, barcode` | `Food`: Name, Marke, Barcode, Werte pro 100 g, Portionen, Favorit |
| `mealTemplates` (v2) | `id, name` | Standardmahlzeit: Liste von Lebensmittel + Menge |
| `foodEntries` (v2) | `id, date, foodId, createdAt` | Eintrag mit Mahlzeit, Menge und Kopie der Nährwerte |
| `days` (v2) | `date` | `{ date, complete }` – „Tag vollständig erfasst“ |
| `weights` (v2) | `date` | `{ date, kg, updatedAt }` – eine Messung pro Tag |

Schema-Version 2 fügt nur Tabellen hinzu; bestehende Tabellen und Daten bleiben
unverändert (Migrationstest mit echten v1-Daten). Tage sind lokale Datums-Strings
`YYYY-MM-DD`. Einträge speichern Name und Nährwerte als Kopie, damit spätere
Änderungen oder das Löschen eines Lebensmittels alte Tage nicht verändern.

```ts
type MuscleGroup = 'chest' | 'lats' | 'upperBack' | 'frontDelts' | 'sideDelts' | 'rearDelts'
  | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'quads' | 'hamstrings' | 'glutes'
  | 'calves' | 'lowerBack';
type Equipment = 'barbell' | 'dumbbell' | 'ezbar' | 'cable' | 'machine' | 'bodyweight' | 'other';

interface Exercise {
  id: string;               // 'fedb:<quell-id>' | 'x:<slug>' (Ergänzung) | 'c:<uuid>' (eigene)
  name: string; equipment: Equipment;
  primary: MuscleGroup[]; secondary: MuscleGroup[];
  custom: boolean;          // vom Nutzer angelegt
  edited?: boolean;         // eingebaute Übung vom Nutzer geändert → nicht mehr überschreiben
  note?: string;            // bleibende Notiz (z. B. Sitzeinstellung), Etappe 3
  restSec?: number;         // Pausenzeit für diese Übung, Etappe 3
}
interface RoutineExercise { id: string; exerciseId: string; sets: number;
  repsMin?: number; repsMax?: number; supersetId?: string }
interface Routine { id: string; name: string; exercises: RoutineExercise[]; updatedAt: number }

type SetType = 'warmup' | 'normal' | 'drop' | 'failure';
interface WorkoutSet { id: string; type: SetType; weight: number | null; reps: number | null;
  rpe?: number | null; done: boolean; doneAt?: number }
interface WorkoutExercise { id: string; exerciseId: string; supersetId?: string; sets: WorkoutSet[] }
interface Workout { id: string; name: string; routineId?: string; status: 'active' | 'done';
  startedAt: number; endedAt?: number; exercises: WorkoutExercise[]; exerciseIds: string[] }
```

`kv`-Einträge: `settings` (`defaultRestSec` 120, `weightStep` 2.5, `sound` true,
`vibrate` true, `lastBackupAt`), `split` (`routineIds: string[]`, `nextIndex: number`),
`restTimer` (`endsAt`, `durationSec`), `seedVersion`, `profile` (`heightCm`,
`birthDate`, `sex`, `activity`), `nutritionGoals` (`goal`, `deltas`, `proteinPerKg`,
`fatPercent`, `needSource`, `overrides`).

## Übungsbibliothek (Etappe 1)

- Quelle: free-exercise-db (Unlicense = gemeinfrei), gepinnt auf Commit
  `1932bd844ae839ec2d9bcdc95be43f49636ee0d4`. Ein Skript erzeugt
  `src/data/exercises.json` (eingecheckt); die App bündelt nur dieses Ergebnis.
- Filter: Kategorie `strength`/`powerlifting`; Equipment Langhantel, Kurzhantel,
  SZ-Stange, Kabel, Maschine, Körpergewicht; dazu eine Positivliste aus
  `other` (Dips, Back Extension, Inverted Row, Trap Bar Deadlift …). Entfernt per
  Stichwort (Bänder, Ketten, Schlitten, Ball, Sprünge, Olympia-Lifts, Nacken …) und
  per Namensliste (Exoten, Dubletten).
- Muskel-Mapping: chest→Brust, lats→Rücken (Lat), middle back + traps→Oberer
  Rücken/Trapez, lower back→Unterer Rücken, abdominals→Bauch, abductors→Gesäss,
  adductors→Quadrizeps, neck→entfällt. `shoulders` wird aufgeteilt:
  Name enthält rear/face pull/reverse fly/pull apart/external rotation/bent-over raise
  → hinten; lateral/upright row/scaption → seitlich; sonst nach Kraftrichtung:
  pull → hinten, push → vorne. Primär schlägt sekundär (keine Doppelnennung).
- Kleine Ergänzungsliste gängiger Gym-Übungen, die fehlen (z. B. Lateral Raise
  Machine, Hip Thrust Machine, Assisted Pull-Up), und wenige Umbenennungen.
- Suche: alle Wörter der Eingabe müssen vorkommen (Name, Equipment- und
  Muskel-Bezeichnung, Gross-/Kleinschreibung und Bindestriche egal).
  Filter Muskelgruppe (primär) und Equipment. Eigene Übungen anlegen/bearbeiten;
  eingebaute Übungen dürfen ebenfalls bearbeitet werden (Mapping korrigieren).
  Löschen nur bei eigenen, unbenutzten Übungen.
- Seeding: beim Start, wenn `seedVersion` abweicht: fehlende Übungen anlegen,
  unveränderte (`!edited`) aktualisieren.

## Routinen und Split (Etappe 2)

- Routine: Name, Übungen (Reihenfolge per Drag & Drop mit Touch-Griff),
  Ziel-Sätze, Ziel-Wdh. (fest oder Bereich), Supersatz = gemeinsame `supersetId`.
- Split = Liste von Routinen + `nextIndex`. Startscreen zeigt „Nächstes Workout:
  <Routine>“ mit grossem Start-Button, darunter „Überspringen“ und „Andere wählen“.
- Rotation: Workout beendet mit Routine an Position `nextIndex` → `nextIndex+1`.
  Manuell eine andere Split-Routine gestartet und beendet → `nextIndex` = deren
  Position + 1. Überspringen → `nextIndex+1`. Immer modulo Länge.

## Laufendes Workout (Etappe 3)

- Ein aktives Workout (`status: 'active'`) wird bei jeder Änderung gespeichert;
  beim App-Start erscheint es direkt bzw. als Leiste „Workout läuft – fortsetzen“.
- Satzzeile: Typ-Badge (tippen wechselt W/1/D/F), Vorher-Wert, kg, Wdh., Haken.
  Vorher-Werte: Satz gleicher Position im letzten abgeschlossenen Workout mit
  dieser Übung (antippen übernimmt sie). Beim Start werden kg/Wdh. mit den
  Vorher-Werten vorbefüllt; Ziel-Wdh. erscheinen nur als Platzhalter. Ein
  abgehakter Satz überträgt sein Gewicht in die folgenden leeren Sätze gleichen
  Typs. Haken ohne Wdh. springt ins Wdh.-Feld. RPE optional (Satz-Menü).
  `WorkoutExercise` übernimmt `repsMin/repsMax` aus der Routine.
- Pausentimer startet nach Haken (Pausenzeit der Übung, sonst Standard). Bei
  Supersätzen erst nach der letzten Übung der Runde. ±15 s, Überspringen.
  Ende: Ton + Vibration (wo möglich). Zustand in `kv.restTimer`.
- Übungen hinzufügen, entfernen, tauschen; bleibende Notiz pro Übung.
- Kopf: Dauer, Gesamtvolumen, „Beenden“. Zusammenfassung: Dauer, Volumen,
  Sätze, neue Rekorde. Leere/nicht abgehakte Sätze werden beim Beenden verworfen;
  Beenden setzt mindestens einen abgehakten Satz voraus, sonst nur Verwerfen.
- Routinen-Editor speichert automatisch (kein Speichern-Button).

## Rechenregeln (mit Tests)

- Zählbarer Satz: `done`, Typ ≠ `warmup`, `reps > 0`.
- Satzvolumen: `weight × reps` (`weight` leer → 0). Workout-Volumen: Summe
  zählbarer Sätze (Aufwärmen zählt nicht).
- Muskelgruppen-Gewichtung: primär 1, sekundär 0,5 (Sätze und Volumen gleich).
- e1RM (Epley): `reps < 1` oder `weight ≤ 0` → 0; `reps = 1` → `weight`;
  sonst `weight × (1 + reps / 30)`.
- Woche: Montag 00:00 Ortszeit.
- Rekorde (nur zählbare Sätze, nur wenn die Übung schon in einem früheren Workout
  vorkam – die erste Einheit setzt die Basis): schwerstes Gewicht, bestes e1RM,
  meiste Wdh. bei genau diesem Gewicht. Vergleich gegen alle früheren Workouts
  **und** frühere Sätze im selben Workout.
- Kraftindex einer Muskelgruppe im Zeitraum: die bis zu 3 Übungen mit dieser
  Muskelgruppe als primär, die im Zeitraum am häufigsten (Anzahl Workouts) mit
  Gewicht trainiert wurden; pro Woche bestes e1RM je Übung, relativ zum ersten
  Wochenwert der Übung im Zeitraum (= 100 %), gemittelt über die Übungen mit
  Daten in der Woche.
- Trend-Pfeil: Mittel der letzten 4 abgeschlossenen Wochen vs. der 4 davor;
  ±10 % Schwelle; unabhängig vom gewählten Zeitraum.
- Zeitraum beginnt frühestens in der Woche des ersten Workouts; „Ø pro Woche“
  mittelt über abgeschlossene Wochen (die laufende Woche zählt nicht).

## Fortschritt, Verlauf, Daten (Etappen 4–5)

- Übersicht: Karte pro Muskelgruppe mit Mini-Graph + Trend, Umschalter
  Sätze/Volumen/Kraft, Zeitraum 1M/3M/1J/Alles. Tippen → Detail-Graph.
- Pro Übung: bestes Gewicht, e1RM, Volumen über Zeit, Rekordliste, Historie.
- Verlauf: Liste + Monatskalender; Workout ansehen, bearbeiten (gleicher Editor
  ohne Timer), löschen.
- Export JSON (`{app:'gymlog', format:2, exportedAt, exercises, routines,
  workouts, settings, split, nutrition}`; Übungen nur eigene und vom Nutzer geänderte bzw.
  mit Notiz/Pausenzeit; `nutrition` = Profil, Ziele, Lebensmittel, Standardmahlzeiten,
  Einträge, Tage, Gewichte) und Import (ersetzt nach Bestätigung alles, Validierung
  mit deutschen Fehlermeldungen, danach wird die Bibliothek neu ergänzt). Ältere
  Sicherungen (Format 1, ohne `nutrition`) ersetzen nur die Trainingsdaten; Ernährung,
  Gewicht und Profil bleiben erhalten, der Bestätigungsdialog sagt das.
  CSV: eine Zeile pro abgeschlossenem Satz, `;`-getrennt, Dezimalkomma, BOM.
  Auf Handys über das Teilen-Menü (iOS: „In Dateien sichern“), sonst Download.
- Backup-Erinnerung auf dem Startscreen, wenn die letzte Sicherung > 14 Tage her
  ist (oder nie), „Später“ pausiert sie 7 Tage.
- Einstellungen: Standard-Pause, Gewichtsschritt (1 / 1,25 / 2,5 / 5 kg), Ton,
  Vibration, Signal testen, Daten (Export/Import/CSV), Info.

## Ernährung und Körpergewicht (Etappen N1–N4)

Navigation: Tabs Training · Ernährung · Verlauf · Fortschritt · Übungen. Körpergewicht
unter Fortschritt („Training | Körper“), Profil & Ziele in den Einstellungen (auch über
das Ziel-Symbol im Ernährungs-Tab). Startscreen: Karte „Ernährung heute“ unter
„Nächstes Workout“.

Rechenregeln (mit Tests):

- **Grundumsatz** (Mifflin-St Jeor): Mann 10·kg + 6,25·cm − 5·Alter + 5, Frau … − 161.
  Alter aus dem Geburtsdatum. **Gesamtbedarf** = Grundumsatz × Aktivitätsfaktor
  (Sitzend 1,2 · Leicht 1,375 · Mässig 1,55 · Sehr 1,725 · Extrem 1,9).
- **Gewicht für Berechnungen:** Trendgewicht (Ø der Messungen der letzten 7 Tage),
  sonst die letzte Messung.
- **Kalorienziel** = Bedarf + Zielanpassung (Aufbau +300, Halten ±0, Definieren −500,
  je anpassbar). Nie unter dem Grundumsatz: begrenzen und Hinweis zeigen (gilt auch
  für ein manuelles Ziel).
- **Makros:** Protein 2,0 g/kg (1,6–2,4), Fett 25 % der Kalorien (20–35 %),
  Kohlenhydrate = Rest (Protein/KH 4 kcal/g, Fett 9 kcal/g); unter 0 → 0 mit Hinweis.
  Jedes Ziel lässt sich manuell festlegen. Ziele rechnen bei jeder Änderung von
  Gewicht, Profil oder Zielen live neu.
- **Gewichtsverlauf:** Messpunkte hell, Ø 7 Tage als Linie; Zeitraum 1M/3M/1J/Alles.
  Veränderung pro Woche = Steigung des Trendgewichts über 4 Wochen. Empfehlung:
  Aufbau +0,2 bis +0,4 kg/Woche, Halten ±0,2, Definieren −0,5 bis −1 % des
  Körpergewichts pro Woche.
- **Adaptiver Bedarf** ≈ Ø Aufnahme − (Trendgewicht-Änderung pro Tag × 7700 kcal/kg),
  aus den letzten 28 Tagen, nur Tage mit „Tag vollständig erfasst“. Erst ab 14 solchen
  Tagen und 10 Wägungen im Fenster, vorher Fortschritt („Noch 6 Tage bis zur ersten
  Schätzung“). Geglättet: Mittel der Schätzungen der letzten 7 Tage, auf 10 kcal
  gerundet. In den Einstellungen neben dem Formelwert mit Erklärung; der Nutzer wählt,
  welcher Wert das Kalorienziel bestimmt (bis zur ersten Schätzung gilt die Formel).
- **Mengen:** in Gramm oder Portionen („1 Scoop = 30 g“); Umrechnung beim Wechsel.

Erfassen:

- Tagesansicht mit Datum vor/zurück, kcal gegessen/Ziel/übrig, Protein, KH, Fett;
  vier Mahlzeiten mit Zwischensummen; Eintrag antippen zum Ändern (Menge, Mahlzeit),
  nach links wischen zum Löschen. Mahlzeit wird nach Uhrzeit vorgewählt.
- Hinzufügen: Suche, „Zuletzt verwendet“, „Häufig verwendet“, Favoriten,
  Standardmahlzeiten (ein Tipp, danach Mengen änderbar), Mahlzeit von gestern
  wiederholen oder von einem anderen Tag kopieren. Bekanntes Lebensmittel in 3 Tipps
  (+, Lebensmittel, Eintragen – Menge wie beim letzten Mal vorbelegt).
- **Schnelleintrag** (Restaurant, Geburtstagskuchen): auf der Hinzufügen-Seite neben
  „Scannen“ und „Neu anlegen“, bei einer Suche ohne Treffer auch mit dem Suchtext als
  Bezeichnung. Felder: Bezeichnung (leer = „Schnelleintrag“), kcal (Pflicht), Protein,
  KH, Fett (leer = 0). Mahlzeit und Datum wie bei normalen Einträgen. In der Tagesansicht
  mit ⚡-Hinweis statt Grammangabe; Antippen öffnet die Werte, Wischen löscht. Zählt in
  allen Summen, nicht unter „Zuletzt/Häufig verwendet“; Wiederholen und Kopieren nehmen
  ihn mit. Beim Speichern als Standardmahlzeit wird er mit Hinweis weggelassen:
  Standardmahlzeiten bestehen aus Lebensmitteln, deren Werte zentral gepflegt werden;
  ein Schnelleintrag ist eine einmalige Schätzung – Wiederkehrendes gehört als
  Lebensmittel angelegt.
  Datenmodell: normaler `FoodEntry` mit `quick: true`, ohne `foodId`/`portion`;
  `per100` enthält die eingegebenen Summen, `grams` ist immer 100. So rechnen Summen,
  Startscreen-Karte, adaptiver Bedarf und CSV unverändert richtig. Keine neue Tabelle,
  keine Schema-Migration, Backup-Format bleibt 2 (Import prüft und normalisiert das Feld;
  Sicherungen ohne das Feld bleiben gültig).
- **Barcode-Scanner** (@zxing/browser, nur bei Bedarf geladen, EAN-13/EAN-8):
  zuerst lokal (offline), sonst Open Food Facts (`/api/v2/product/<barcode>.json`,
  nur der Barcode wird gesendet). Ergebnis als vorausgefülltes, editierbares Formular;
  beim Speichern wird das Produkt mit Barcode als eigenes Lebensmittel abgelegt.
  Fehlende Werte werden genannt und markiert; unbekanntes Produkt → leeres Formular mit
  Barcode. Klare Meldungen für fehlende Kameraberechtigung, keine Verbindung, nicht
  gefunden. Barcode lässt sich auch eintippen.
- CSV „Ernährung & Gewicht“: eine Zeile pro Tag mit Einträgen oder Messung:
  `Datum; kcal; Protein (g); KH (g); Fett (g); Vollständig; Gewicht (kg); Trendgewicht (kg)`.

## Dem Umsetzer überlassen

Konkrete Farbwerte und Komponentenaufteilung, Icon-Set (lucide-react),
Texte im Detail, Animationen (sparsam).
