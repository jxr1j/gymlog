import type { ReactNode } from 'react';

export function Chip({
  selected,
  disabled,
  onClick,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
        selected
          ? 'border-accent bg-accent/15 text-blue-300'
          : 'border-zinc-700 bg-zinc-900 text-zinc-300 active:bg-zinc-800 disabled:opacity-35'
      }`}
    >
      {children}
    </button>
  );
}
