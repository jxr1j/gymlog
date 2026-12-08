import { ComingSoon } from '../components/ComingSoon';
import { Page } from '../components/Page';

export function HistoryPage() {
  return (
    <Page title="Verlauf">
      <ComingSoon stage={4}>Vergangene Workouts und Kalender</ComingSoon>
    </Page>
  );
}
