import { lazy, Suspense } from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router';
import { TabBar } from './components/TabBar';
import { UpdateBanner } from './components/UpdateBanner';
import { ExerciseFormPage } from './features/exercises/ExerciseFormPage';
import { ExerciseListPage } from './features/exercises/ExerciseListPage';
import { HistoryEditPage } from './features/history/HistoryEditPage';
import { RoutineEditorPage } from './features/routines/RoutineEditorPage';
import { SplitEditorPage } from './features/split/SplitEditorPage';
import { ActiveWorkoutBar } from './features/workout/ActiveWorkoutBar';
import { RestTimerBar } from './features/workout/RestTimerBar';
import { ResumeActiveWorkout } from './features/workout/ResumeActiveWorkout';
import { SummaryPage } from './features/workout/SummaryPage';
import { WorkoutPage } from './features/workout/WorkoutPage';
import { SettingsPage } from './pages/SettingsPage';
import { TrainingPage } from './pages/TrainingPage';

// Chart-heavy screens load on demand so the workout screen starts fast.
const HistoryPage = lazy(() => import('./features/history/HistoryPage'));
const WorkoutDetailPage = lazy(() => import('./features/history/WorkoutDetailPage'));
const ProgressPage = lazy(() => import('./features/progress/ProgressPage'));
const MuscleDetailPage = lazy(() => import('./features/progress/MuscleDetailPage'));
const ExerciseDetailPage = lazy(() => import('./features/exercises/ExerciseDetailPage'));
const BodyPage = lazy(() => import('./features/body/BodyPage'));
const NutritionSettingsPage = lazy(() => import('./features/nutrition/NutritionSettingsPage'));
const NutritionPage = lazy(() => import('./features/nutrition/NutritionPage'));
const AddFoodPage = lazy(() => import('./features/nutrition/AddFoodPage'));
const FoodFormPage = lazy(() => import('./features/nutrition/FoodFormPage'));
const TemplateEditorPage = lazy(() => import('./features/nutrition/TemplateEditorPage'));
const ScanPage = lazy(() => import('./features/nutrition/ScanPage'));

const FOCUS_ROUTES = [/^\/workout$/, /^\/summary\//, /^\/history\/[^/]+\/edit$/];

function Layout() {
  const { pathname } = useLocation();
  const focus = FOCUS_ROUTES.some((r) => r.test(pathname));
  return (
    <div className="flex h-dvh flex-col">
      <UpdateBanner />
      <ResumeActiveWorkout />
      <main className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<TrainingPage />} />
            <Route path="/routines/:id" element={<RoutineEditorPage />} />
            <Route path="/split" element={<SplitEditorPage />} />
            <Route path="/workout" element={<WorkoutPage />} />
            <Route path="/summary/:id" element={<SummaryPage />} />
            <Route path="/nutrition" element={<NutritionPage />} />
            <Route path="/nutrition/add" element={<AddFoodPage />} />
            <Route path="/nutrition/scan" element={<ScanPage />} />
            <Route path="/nutrition/foods/new" element={<FoodFormPage />} />
            <Route path="/nutrition/foods/:id" element={<FoodFormPage />} />
            <Route path="/nutrition/templates/:id" element={<TemplateEditorPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/history/:id" element={<WorkoutDetailPage />} />
            <Route path="/history/:id/edit" element={<HistoryEditPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/progress/body" element={<BodyPage />} />
            <Route path="/progress/:muscle" element={<MuscleDetailPage />} />
            <Route path="/exercises" element={<ExerciseListPage />} />
            <Route path="/exercises/new" element={<ExerciseFormPage />} />
            <Route path="/exercises/:id" element={<ExerciseDetailPage />} />
            <Route path="/exercises/:id/edit" element={<ExerciseFormPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/nutrition" element={<NutritionSettingsPage />} />
            <Route path="*" element={<TrainingPage />} />
          </Routes>
        </Suspense>
      </main>
      <RestTimerBar safeBottom={focus} />
      {!focus && pathname !== '/' && <ActiveWorkoutBar />}
      {!focus && <TabBar />}
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Layout />
    </HashRouter>
  );
}
