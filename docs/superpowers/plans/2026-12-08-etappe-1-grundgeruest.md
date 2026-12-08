# Etappe 1: Grundgerüst, PWA, Datenmodell, Übungsbibliothek – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Installierbare Offline-PWA auf GitHub Pages mit vollständigem Datenmodell und durchsuchbarer, filterbarer Übungsbibliothek inkl. eigener Übungen.

**Architecture:** Vite-SPA mit HashRouter und Tab-Leiste unten. Dexie-DB als einzige Datenquelle, UI liest per `useLiveQuery`. Übungsdaten werden einmalig per Node-Skript aus der free-exercise-db gefiltert/gemappt und als JSON gebündelt, beim Start in die DB geseedet.

**Tech Stack:** React 19, TypeScript, Vite 8, Tailwind 4 (`@tailwindcss/vite`), Dexie 4 + dexie-react-hooks, react-router (HashRouter), vite-plugin-pwa, lucide-react, Vitest + fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-08-gymlog-design.md`

## Global Constraints

- Basis-Pfad `/gymlog/`; alle Asset-Pfade relativ dazu.
- UI-Texte Deutsch mit „ss“ statt „ß“; Übungsnamen Englisch; Einheit kg.
- Touch-Ziele min. 48 px; Eingabefelder min. 16 px Schrift (kein iOS-Zoom).
- Dunkles Design als Standard (Hintergrund zinc-950).
- Keine Laufzeit-Netzwerkzugriffe; alles muss offline aus dem Precache laufen.

## Review Focus

- Suche mit Sonderzeichen/Bindestrichen („pull-up“, „pullup“, „Lat pulldown“) → findet die Übung trotzdem (Test in Task 4).
- Eigene Übung mit gleichem Namen wie eine eingebaute → Hinweis, kein stilles Duplikat (Test in Task 4).
- App-Update mit neuer Seed-Version → vom Nutzer bearbeitete eingebaute Übungen bleiben unverändert (Test in Task 3).
- Erster Start offline nach Installation / Neuladen ohne Netz → App lädt (Prüfung in Task 5).
- Deep Link / Neuladen auf `#/exercises/<id>` auf GitHub Pages → kein 404 (HashRouter, Prüfung in Task 5).

---

### Task 1: Projektgerüst und App-Shell

**Files:** `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/index.css`, `src/App.tsx`, `src/components/TabBar.tsx`, `src/components/Page.tsx`, `src/pages/{TrainingPage,HistoryPage,ProgressPage}.tsx`

**Interfaces:**
- Produces: `<Page title actions? children>` (Kopf + Scrollbereich), Routen `/`, `/history`, `/progress`, `/exercises`, `/exercises/new`, `/exercises/:id`, `/exercises/:id/edit`, `/settings`.

- [ ] Vite + React + TS anlegen, Tailwind 4 einbinden, `base: '/gymlog/'`, Vitest (`environment: node`, include `src/**/*.test.ts`, `scripts/**/*.test.ts`).
- [ ] `index.html`: `lang="de"`, `viewport-fit=cover`, `apple-mobile-web-app-capable`, `theme-color #09090b`.
- [ ] App-Shell: Tab-Leiste (Training, Verlauf, Fortschritt, Übungen) mit Safe-Area-Padding; Platzhalterseiten mit Hinweis „kommt in Etappe N“.
- [ ] Prüfen: `npm run build` ohne Fehler. Commit.

### Task 2: Domänen-Konstanten und DB-Schema

**Files:** `src/domain/muscles.ts`, `src/domain/equipment.ts`, `src/db/types.ts`, `src/db/db.ts`

**Interfaces:**
- Produces: `MUSCLE_GROUPS: MuscleGroup[]` (Reihenfolge wie Spec), `MUSCLE_LABELS: Record<MuscleGroup,string>`, `EQUIPMENT: Equipment[]`, `EQUIPMENT_LABELS`, alle Typen aus der Spec, `class GymDB extends Dexie` mit Tabellen `exercises, routines, workouts, kv`, `db: GymDB`, `newId(): string`.

- [ ] Typen und Labels exakt wie Spec (Labels: Brust, Rücken (Lat), Oberer Rücken/Trapez, Schultern vorne, Schultern seitlich, Schultern hinten, Bizeps, Trizeps, Unterarme, Bauch, Quadrizeps, Beinbizeps, Gesäss, Waden, Unterer Rücken; Equipment: Langhantel, Kurzhantel, SZ-Stange, Kabel, Maschine, Körpergewicht, Sonstiges).
- [ ] Schema Version 1 mit Indizes aus der Spec. Commit.

### Task 3: Import-Skript und Seeding

**Files:** `scripts/exercise-import/mapping.ts`, `scripts/exercise-import/mapping.test.ts`, `scripts/build-exercises.ts`, `src/data/exercises.json`, `src/data/SOURCE.md`, `src/db/seed.ts`, `src/db/seed.test.ts`

**Interfaces:**
- Produces: `mapExercise(src: SourceExercise): SeedExercise | null`, `buildSeed(src: SourceExercise[]): SeedExercise[]` (sortiert, ohne Dubletten), `SEED_VERSION: number`, `seedExercises(db: GymDB, seed: SeedExercise[], version: number): Promise<void>`, `initDb(): Promise<void>` (Seed + `navigator.storage.persist()` falls vorhanden).

- [ ] Failing tests `mapping.test.ts`:
  - Bench Press (chest, sec. shoulders+triceps, push) → primary `['chest']`, secondary `['frontDelts','triceps']`.
  - „Side Lateral Raise“ (shoulders) → `['sideDelts']`; „Face Pull“ → `['rearDelts']`; „Seated Cable Rows“ sec. shoulders (pull) → enthält `rearDelts`.
  - „Barbell Shoulder Press“ → `['frontDelts']`; traps/middle back → `upperBack`, ohne Duplikat.
  - Kategorie `stretching`, Equipment `kettlebells`, Name mit „Bands“, primary `neck` → `null`.
  - `other`-Positivliste: „Dips - Chest Version“ → Equipment `bodyweight`.
  - `buildSeed`: keine doppelten Namen, Muskel nie gleichzeitig primär und sekundär.
- [ ] Implementieren, Tests grün. Skript lädt gepinnte Quelle, schreibt `src/data/exercises.json`; Ergebnis sichten (Anzahl ~350–450, Stichproben).
- [ ] Failing tests `seed.test.ts` (fake-indexeddb): leere DB → alle angelegt; zweiter Lauf gleiche Version → nichts überschrieben; neue Version → unbearbeitete aktualisiert, `edited: true` bleibt, eigene bleiben.
- [ ] Implementieren, Tests grün. Commit.

### Task 4: Übungsbibliothek

**Files:** `src/features/exercises/search.ts`, `src/features/exercises/search.test.ts`, `src/features/exercises/ExerciseBrowser.tsx`, `src/features/exercises/ExerciseListPage.tsx`, `src/features/exercises/ExerciseDetailPage.tsx`, `src/features/exercises/ExerciseFormPage.tsx`, `src/components/{Sheet,Chip}.tsx`

**Interfaces:**
- Produces: `normalize(s: string): string`, `filterExercises(list: Exercise[], q: {text: string; muscle?: MuscleGroup; equipment?: Equipment}): Exercise[]`, `findDuplicateName(list: Exercise[], name: string, ignoreId?: string): Exercise | undefined`, `<ExerciseBrowser onSelect(ex)>` (wiederverwendbar für Etappe 2/3).

- [ ] Failing tests `search.test.ts`: „pullup“, „pull-up“ und „PULL UP“ finden „Pull-Up“; „lat pull“ findet „Wide-Grip Lat Pulldown“; „brust“ findet Brust-Übungen; Muskelfilter nur primär; Equipment-Filter; `findDuplicateName(' bench press (barbell) ')` findet „Bench Press (Barbell)“.
- [ ] Implementieren, Tests grün.
- [ ] UI: Liste mit Suchfeld oben, zwei Filter-Buttons (Bottom-Sheet), Trefferanzahl; Detailseite (Equipment, Muskeln, „Bearbeiten“, „Löschen“ für eigene, unbenutzte); Formular (Name, Equipment, primär/sekundär als Chips, Validierung: Name Pflicht, min. 1 primär, Duplikat-Hinweis); eingebaute bearbeiten setzt `edited: true`. FAB „+“.
- [ ] Mit Playwright (iPhone-Emulation) durchklicken, Screenshot prüfen. Commit.

### Task 5: PWA und Deployment

**Files:** `vite.config.ts`, `public/icon.svg`, `public/*.png`, `src/components/UpdateBanner.tsx`, `.github/workflows/deploy.yml`, `README.md`

- [ ] vite-plugin-pwa (`registerType: 'prompt'`), Manifest (GymLog, `display: standalone`, `lang: de`, Farben #09090b), Icons 192/512/maskable/apple-touch 180, Precache aller Assets inkl. Fonts/JSON.
- [ ] Update-Banner „Neue Version – Neu laden“.
- [ ] Prüfen: `npm run build && npm run preview`, Playwright: laden, Netz aus, neu laden → App läuft; `#/exercises/<id>` direkt laden → Detailseite.
- [ ] Workflow: Push auf `main` → `npm ci`, `npm test`, `npm run build`, Pages-Deploy. README mit Installationsanleitung (iOS: Teilen → Zum Home-Bildschirm; Android: Installieren). Commit, Push.
