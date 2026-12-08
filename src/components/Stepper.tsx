import { Minus, Plus } from 'lucide-react';

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  step = 1,
  format = String,
  width = 'w-8',
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  step?: number;
  format?: (v: number) => string;
  /** width class of the value */
  width?: string;
}) {
  const round = (v: number) => Math.round(v * 1000) / 1000;
  const btn = 'flex size-11 items-center justify-center rounded-lg bg-zinc-800 text-zinc-200 active:bg-zinc-700 disabled:opacity-30';
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(Math.max(min, round(value - step)))} disabled={value <= min} aria-label={`${label} verringern`}>
        <Minus size={18} />
      </button>
      <span className={`${width} text-center text-lg font-semibold tabular-nums`} aria-live="polite">
        {format(value)}
      </span>
      <button type="button" className={btn} onClick={() => onChange(Math.min(max, round(value + step)))} disabled={value >= max} aria-label={`${label} erhöhen`}>
        <Plus size={18} />
      </button>
    </div>
  );
}
