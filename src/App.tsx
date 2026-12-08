import { HashRouter, Route, Routes } from 'react-router';
import { TabBar } from './components/TabBar';
import { UpdateBanner } from './components/UpdateBanner';
import { ExerciseDetailPage } from './features/exercises/ExerciseDetailPage';
import { ExerciseFormPage } from './features/exercises/ExerciseFormPage';
import { ExerciseListPage } from './features/exercises/ExerciseListPage';
import { HistoryPage } from './pages/HistoryPage';
import { ProgressPage } from './pages/ProgressPage';
import { SettingsPage } from './pages/SettingsPage';
import { TrainingPage } from './pages/TrainingPage';

export default function App() {
  return (
    <HashRouter>
      <div className="flex h-dvh flex-col">
        <UpdateBanner />
        <main className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <Routes>
            <Route path="/" element={<TrainingPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/exercises" element={<ExerciseListPage />} />
            <Route path="/exercises/new" element={<ExerciseFormPage />} />
            <Route path="/exercises/:id" element={<ExerciseDetailPage />} />
            <Route path="/exercises/:id/edit" element={<ExerciseFormPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<TrainingPage />} />
          </Routes>
        </main>
        <TabBar />
      </div>
    </HashRouter>
  );
}
