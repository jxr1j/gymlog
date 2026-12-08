import { ArrowRight, TrendingDown, TrendingUp } from 'lucide-react';

const LABELS = { up: 'steigend', down: 'fallend', flat: 'stabil' } as const;

export function TrendIcon({ trend, withLabel = false }: { trend: 'up' | 'down' | 'flat' | null; withLabel?: boolean }) {
  if (!trend) return null;
  const Icon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : ArrowRight;
  return (
    <span className="inline-flex items-center gap-1 text-zinc-300" title={`Trend: ${LABELS[trend]}`}>
      <Icon size={18} aria-hidden />
      <span className={withLabel ? 'text-sm' : 'sr-only'}>{LABELS[trend]}</span>
    </span>
  );
}
