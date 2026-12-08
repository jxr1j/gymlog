import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-white active:bg-accent-strong disabled:bg-zinc-700 disabled:text-zinc-400',
  secondary: 'bg-zinc-800 text-zinc-100 active:bg-zinc-700 disabled:text-zinc-500',
  danger: 'bg-red-600/15 text-red-400 active:bg-red-600/25',
  ghost: 'text-zinc-300 active:bg-zinc-800',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold ${VARIANTS[variant]} ${className}`}
    />
  );
}
