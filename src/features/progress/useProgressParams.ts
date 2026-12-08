import { useSearchParams } from 'react-router';
import { isPeriod, type Period } from '../../lib/period';
import { isMetric, type Metric } from './progressData';

/** Metric and period live in the URL so they survive navigating to details and back. */
export function useProgressParams() {
  const [params, setParams] = useSearchParams();
  const m = params.get('metric');
  const p = params.get('period');
  const metric: Metric = isMetric(m) ? m : 'sets';
  const period: Period = isPeriod(p) ? p : '3m';
  const set = (next: { metric?: Metric; period?: Period }) =>
    setParams({ metric: next.metric ?? metric, period: next.period ?? period }, { replace: true });
  return { metric, period, set, query: `metric=${metric}&period=${period}` };
}
