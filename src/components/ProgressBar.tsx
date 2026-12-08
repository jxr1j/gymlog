import { formatNumber } from '../lib/format';

/** Eaten vs. target. Above the target the bar turns amber and the text says so. */
export function ProgressBar({
  label,
  value,
  target,
  unit,
  size = 'md',
  showText = true,
}: {
  label: string;
  value: number;
  target?: number;
  unit: string;
  size?: 'lg' | 'md' | 'sm';
  /** false: bar only (the numbers are shown elsewhere) */
  showText?: boolean;
}) {
  const v = Math.round(value);
  const t = target !== undefined ? Math.round(target) : undefined;
  const ratio = t ? Math.min(1, v / t) : 0;
  const over = t !== undefined && v > t;
  const height = size === 'lg' ? 'h-3' : size === 'md' ? 'h-2.5' : 'h-2';
  return (
    <div>
      {showText && (
        <div className={size === 'sm' ? '' : 'flex items-baseline justify-between gap-2'}>
          <span className={size === 'sm' ? 'block text-sm text-zinc-400' : 'font-medium text-zinc-200'}>{label}</span>
          <span className={`block whitespace-nowrap tabular-nums ${size === 'sm' ? 'text-sm text-zinc-300' : 'text-zinc-200'}`}>
            <span className="font-semibold">{formatNumber(v)}</span>
            {t !== undefined && <span className="text-zinc-500"> / {formatNumber(t)}</span>} {unit}
          </span>
        </div>
      )}
      <div
        className={`${showText ? 'mt-1.5' : ''} overflow-hidden rounded-full bg-zinc-800 ${height}`}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={t ?? 0}
        aria-valuenow={v}
      >
        {t !== undefined && <div className={`h-full rounded-full ${over ? 'bg-amber-400' : 'bg-accent'}`} style={{ width: `${ratio * 100}%` }} />}
      </div>
    </div>
  );
}
