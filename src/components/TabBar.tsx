import { CalendarDays, Dumbbell, ListChecks, TrendingUp, Utensils, type LucideIcon } from 'lucide-react';
import { NavLink } from 'react-router';

const TABS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Training', icon: Dumbbell, end: true },
  { to: '/nutrition', label: 'Ernährung', icon: Utensils },
  { to: '/history', label: 'Verlauf', icon: CalendarDays },
  { to: '/progress', label: 'Fortschritt', icon: TrendingUp },
  { to: '/exercises', label: 'Übungen', icon: ListChecks },
];

export function TabBar() {
  return (
    <nav className="pb-safe border-t border-zinc-800 bg-zinc-950">
      <ul className="flex">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${
                  isActive ? 'text-accent' : 'text-zinc-500 active:text-zinc-300'
                }`
              }
            >
              <Icon size={24} strokeWidth={2} aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
