import { useEffect, useState, type FocusEvent } from 'react';
import { formatWeight, parseDecimal } from '../lib/format';

/**
 * Text input for numbers that accepts "82,5" while typing. Keeps its own text and only
 * replaces it when the value changes from outside.
 */
export function NumberField({
  value,
  onChange,
  decimal = false,
  placeholder,
  ariaLabel,
  className = '',
  max = 9999,
  onFocus,
  onBlur,
  dataKey,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  decimal?: boolean;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
  max?: number;
  onFocus?: () => void;
  onBlur?: () => void;
  dataKey?: string;
}) {
  const [text, setText] = useState(formatWeight(value));
  useEffect(() => {
    setText((t) => (parseDecimal(t) === (value ?? null) ? t : formatWeight(value)));
  }, [value]);

  return (
    <input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      enterKeyHint="done"
      autoComplete="off"
      aria-label={ariaLabel}
      data-field={dataKey}
      value={text}
      placeholder={placeholder}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        const el = e.currentTarget;
        setTimeout(() => el.select(), 0);
        onFocus?.();
      }}
      onBlur={() => {
        setText(formatWeight(value));
        onBlur?.();
      }}
      onChange={(e) => {
        const raw = decimal ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value.replace(/\D/g, '');
        setText(raw);
        const parsed = parseDecimal(raw);
        if (parsed === null) onChange(null);
        else if (parsed <= max) onChange(decimal ? Math.round(parsed * 1000) / 1000 : Math.round(parsed));
      }}
      className={`h-11 w-full min-w-0 rounded-lg bg-zinc-800 text-center font-semibold tabular-nums text-zinc-100 outline-none placeholder:font-normal placeholder:text-zinc-500 focus:ring-2 focus:ring-accent ${className}`}
    />
  );
}
