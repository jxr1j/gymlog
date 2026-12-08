# Etappe 2: Routinen und Split-Rotation – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Routinen anlegen (Übungen, Reihenfolge per Drag & Drop, Ziel-Sätze/-Wdh., Supersätze), Split als Rotation definieren, Startscreen mit „Nächstes Workout“ inkl. Starten, Überspringen und manueller Wahl.

**Architecture:** Reine Logik (Rotation, Supersatz-Gruppen, Workout aus Routine) in testbaren Modulen; DB-Operationen in kleinen Store-Funktionen mit Transaktionen; UI liest per `useLiveQuery`. Routinen speichern automatisch bei jeder Änderung (kein Datenverlust, wenn die App geschlossen wird). Ein gestartetes Workout ist ein `Workout` mit `status: 'active'`; der Erfassungs-Screen folgt in Etappe 3, hier nur Vorschau, Beenden, Verwerfen.

**Tech Stack:** wie Etappe 1, zusätzlich `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/modifiers`.

**Spec:** `docs/superpowers/specs/2026-12-08-gymlog-design.md`

## Global Constraints

- Wie Etappe 1 (Deutsch mit „ss“, Touch-Ziele ≥ 48 px, Eingaben ≥ 16 px, dunkel).
- Drag & Drop nur über einen Griff (☰), damit Scrollen auf dem Handy nicht ausgelöst wird.
- Eine Routine kommt im Split höchstens einmal vor.
- Es gibt höchstens ein aktives Workout.

## Review Focus

- Routine löschen, die im Split steht → verschwindet aus dem Split, „Nächstes Workout“ zeigt weiter die richtige Routine (Test in Task 1/2).
- Split umsortieren → das als „nächstes“ markierte Workout bleibt dasselbe (Test in Task 1).
- Übung aus der Mitte eines Supersatzes ziehen/entfernen → Gruppen bleiben zusammenhängend, Einzelreste verlieren die Markierung (Test in Task 1).
- Beenden ohne abgeschlossene Sätze → nichts wird gespeichert, Rotation bleibt (Test in Task 2).
- Starten, während ein Workout läuft → kein zweites aktives Workout (Test in Task 2).

---

### Task 1: Reine Logik – Rotation, Supersätze, Workout aus Routine

**Files:** `src/features/split/rotation.ts`, `src/features/split/rotation.test.ts`, `src/features/routines/supersets.ts`, `src/features/routines/supersets.test.ts`, `src/features/workout/createWorkout.ts`, `src/features/workout/createWorkout.test.ts`

**Interfaces (Produces):**
- `EMPTY_SPLIT: SplitConfig` (`{ routineIds: [], nextIndex: 0 }`)
- `nextRoutineId(split): string | undefined`, `skipNext(split): SplitConfig`, `advanceAfterWorkout(split, routineId?): SplitConfig`, `setNext(split, routineId): SplitConfig`, `addToSplit(split, routineId): SplitConfig`, `removeFromSplit(split, routineId): SplitConfig`, `reorderSplit(split, routineIds): SplitConfig`, `cleanSplit(split, existingIds: Set<string>): SplitConfig`
- `normalizeSupersets<T extends { supersetId?: string }>(items: T[], makeId: () => string): T[]`, `linkWithNext(items, index, makeId)`, `unlinkFromSuperset(items, index, makeId)`, `supersetPosition(items, index): 'single' | 'first' | 'middle' | 'last'`
- `createWorkoutFromRoutine(routine, now, makeId): Workout`, `createEmptyWorkout(now, makeId): Workout`, `uniqueExerciseIds(exercises): string[]`

- [ ] Tests Rotation: Split [A,B,C] next 0 → A; skip → B; nach C → A (Modulo); `advanceAfterWorkout(B)` bei next 0 → next 2 (C); Routine nicht im Split → unverändert; `removeFromSplit` vor dem Zeiger verschiebt ihn, sodass dieselbe Routine nächste bleibt; Entfernen der nächsten → die folgende wird nächste; letzte Routine entfernen → leer, next 0; `reorderSplit` behält nächste Routine; `cleanSplit` entfernt gelöschte IDs.
- [ ] Tests Supersätze: Verknüpfen 0+1 → gleiche ID; 0+1 dann 1+2 → eine Dreiergruppe; Lösen der mittleren Übung einer Dreiergruppe → Rest-Paar bleibt Gruppe? Nein: nach Lösen von Index 1 in [A,B,C] bleiben A und C getrennt (nicht benachbart) → beide ohne ID; nicht zusammenhängende Gruppe nach Umsortieren [A1,X,A2] → A1, A2 ohne ID; zwei getrennte Läufe gleicher ID mit je ≥ 2 → zweiter Lauf neue ID.
- [ ] Tests Workout: Routine mit 2 Übungen (3 und 2 Sätze, Supersatz) → 5 Sätze `normal`, leer, `done: false`, `supersetId` übernommen, `exerciseIds` eindeutig, `status: 'active'`, `routineId` und `name` gesetzt.
- [ ] Implementieren, Tests grün. Commit.

### Task 2: Store – Routinen, Split, aktives Workout

**Files:** `src/features/routines/routineStore.ts`, `src/features/split/splitStore.ts`, `src/features/workout/workoutStore.ts`, `src/features/workout/workoutStore.test.ts`, Hooks `src/features/split/useSplit.ts`, `src/features/workout/useActiveWorkout.ts`

**Interfaces (Produces):**
- `createRoutine(db, name): Promise<Routine>`, `saveRoutine(db, routine): Promise<void>` (setzt `updatedAt`), `deleteRoutine(db, id)` (entfernt auch aus Split)
- `getSplit(db): Promise<SplitConfig>`, `saveSplit(db, split)`
- `getActiveWorkout(db)`, `startWorkout(db, workout): Promise<Workout>` (liefert bestehendes aktives, falls vorhanden), `discardWorkout(db, id)`, `finishWorkout(db, id, now): Promise<Workout>` (verwirft nicht abgehakte Sätze und leere Übungen; ohne abgehakten Satz `NoCompletedSetsError`; setzt Rotation weiter)
- Hooks `useSplit(): SplitConfig | undefined` (bereinigt um gelöschte Routinen), `useActiveWorkout(): Workout | null | undefined`

- [ ] Tests (fake-indexeddb): Start zweimal → ein aktives; Finish mit B im Split [A,B,C] → next = C, `endedAt` gesetzt, nur abgehakte Sätze bleiben; Finish ohne abgehakten Satz → Fehler, Workout bleibt aktiv; Discard → gelöscht, Split unverändert; `deleteRoutine` entfernt aus Split.
- [ ] Implementieren, Tests grün. Commit.

### Task 3: UI – Routinen-Editor und Übungsauswahl

**Files:** `src/components/SortableList.tsx`, `src/components/Stepper.tsx`, `src/features/exercises/ExercisePicker.tsx`, `src/features/exercises/ExerciseBrowser.tsx` (Auswahl-Häkchen), `src/features/routines/RoutineEditorPage.tsx`, `src/features/routines/NewRoutineSheet.tsx`, `src/App.tsx`

- [ ] `SortableList<T extends {id}>`: dnd-kit, vertikal, Griff-Button mit `touch-action: none`, Pointer-Sensor mit kleiner Distanz.
- [ ] `ExercisePicker`: Vollbild, Suche/Filter wie Bibliothek, Mehrfachauswahl mit Häkchen, unten „N hinzufügen“; `single`-Modus für Etappe 3 (Tauschen).
- [ ] Editor `/routines/:id`: Name (speichert beim Tippen), Übungskarten mit Griff, Name, Sätze-Stepper (1–10), Wdh. von–bis (1–100, bis optional), Menü: „Supersatz mit nächster“, „Aus Supersatz lösen“, „Entfernen“. Supersatz-Gruppen farbig markiert. Neue Übungen: 3 Sätze, 8–12 Wdh. „Routine löschen“ unten mit Bestätigung. Jede Änderung speichert sofort.
- [ ] „Neue Routine“: Sheet mit Namensfeld → anlegen → Editor.
- [ ] Commit.

### Task 4: UI – Startscreen, Split-Editor, laufendes Workout (Vorschau)

**Files:** `src/pages/TrainingPage.tsx`, `src/features/split/SplitEditorPage.tsx`, `src/features/workout/WorkoutPage.tsx`, `src/features/workout/ActiveWorkoutBar.tsx`, `src/hooks/useNow.ts`, `src/lib/format.ts`, `src/lib/format.test.ts`, `src/App.tsx`

**Interfaces (Produces):** `formatDuration(ms): string` („0:05“, „12:34“, „1:02:03“), `formatReps(min?, max?): string` („8–12“, „10“, „–“), `useNow(intervalMs): number`.

- [ ] Tests `format.test.ts` für die genannten Beispiele.
- [ ] Startscreen: Karte „Nächstes Workout“ (Name, Anzahl Übungen, grosser Start-Button, „Überspringen“, „Andere wählen“ → Sheet mit allen Routinen + „Leeres Workout“). Ohne Split: Hinweis mit Link zum Split-Editor. Läuft ein Workout: Karte „Workout läuft“ mit Dauer und „Fortsetzen“. Darunter Routinenliste (Tippen → Editor, ▶ startet) und Split-Zusammenfassung „A → B → C“.
- [ ] Split-Editor `/split`: Reihenfolge per Griff, Entfernen, „Als nächstes“ per Tippen, „Routine hinzufügen“ (nur noch nicht enthaltene).
- [ ] `/workout`: Kopf mit Name und laufender Dauer, Übungsliste mit Ziel-Sätzen (Hinweis: Erfassung folgt in Etappe 3), „Beenden“ (ohne abgehakte Sätze: Hinweis + Verwerfen anbieten), „Verwerfen“ mit Bestätigung. Tab-Leiste auf `/workout` ausgeblendet; sonst Leiste „Workout läuft · Name · Dauer“ über der Tab-Leiste.
- [ ] Playwright (iPhone): Routinen anlegen, umsortieren, Supersatz, Split, Überspringen, Starten, App neu laden → Workout läuft weiter, Verwerfen. Screenshots prüfen. Commit, Push.
