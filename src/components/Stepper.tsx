import { Minus, Plus } from 'lucide-react';

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const btn = 'flex size-11 items-center justify-center rounded-lg bg-zinc-800 text-zinc-200 active:bg-zinc-700 disabled:opacity-30';
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`${label} verringern`}>
        <Minus size={18} />
      </button>
      <span className="w-8 text-center text-lg font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`${label} erhöhen`}>
        <Plus size={18} />
      </button>
    </div>
  );
}
