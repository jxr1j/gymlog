import { ComingSoon } from '../components/ComingSoon';
import { Page } from '../components/Page';

export function ProgressPage() {
  return (
    <Page title="Fortschritt">
      <ComingSoon stage={4}>Graphen pro Muskelgruppe und Übung</ComingSoon>
    </Page>
  );
}
