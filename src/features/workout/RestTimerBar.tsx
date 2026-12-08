import { SkipForward } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { db } from '../../db/db';
import { useNow } from '../../hooks/useNow';
import { playAlarm } from '../../lib/alarm';
import { formatSeconds } from '../../lib/format';
import { useSettings } from '../settings/settingsStore';
import { adjustRest, clearRest, useRestTimer } from './restTimer';

/** Global rest timer bar; fires the alarm when time is up (only if it ended just now). */
export function RestTimerBar({ safeBottom }: { safeBottom: boolean }) {
  const timer = useRestTimer();
  const settings = useSettings();
  const now = useNow(250, !!timer);
  const alerted = useRef<number | null>(null);
  // clamp: `now` can be a frame stale right after the timer starts
  const remainingMs = timer ? Math.min(timer.endsAt - now, timer.durationSec * 1000) : 0;

  useEffect(() => {
    if (!timer || remainingMs > 0) return;
    if (alerted.current !== timer.endsAt && now - timer.endsAt < 5000) {
      alerted.current = timer.endsAt;
      playAlarm(settings);
    }
    void clearRest(db);
  }, [timer, remainingMs, now, settings]);

  if (!timer || remainingMs <= 0) return null;
  const progress = Math.min(1, Math.max(0, remainingMs / (timer.durationSec * 1000)));
  const btn = 'flex h-11 min-w-14 items-center justify-center rounded-xl bg-zinc-800 px-3 text-sm font-semibold text-zinc-100 active:bg-zinc-700';

  return (
    <div className={`relative border-t border-zinc-800 bg-zinc-900 ${safeBottom ? 'pb-safe' : ''}`} role="timer" aria-label="Pausentimer">
      <div className="absolute inset-x-0 top-0 h-1 bg-zinc-800">
        <div className="h-full bg-accent transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="flex items-center gap-2 px-4 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium tracking-wide text-zinc-400 uppercase">Pause</p>
          <p className="text-2xl leading-none font-bold tabular-nums">{formatSeconds(Math.ceil(remainingMs / 1000))}</p>
        </div>
        <button type="button" className={btn} onClick={() => void adjustRest(db, -15)} aria-label="15 Sekunden weniger">
          −15
        </button>
        <button type="button" className={btn} onClick={() => void adjustRest(db, 15)} aria-label="15 Sekunden mehr">
          +15
        </button>
        <button type="button" className={`${btn} text-zinc-300`} onClick={() => void clearRest(db)} aria-label="Pause überspringen">
          <SkipForward size={20} />
        </button>
      </div>
    </div>
  );
}
