import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const HOUR = 60 * 60 * 1000;

/** Shown when a new app version is downloaded; reloading is the user's choice so a running workout is never interrupted. */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => void registration.update(), HOUR);
    },
  });

  if (!needRefresh) return null;
  return (
    <div className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-900 py-2 pr-2 pl-4 shadow-xl shadow-black/50">
      <p className="flex-1 text-sm">Neue Version verfügbar</p>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="flex min-h-11 items-center gap-2 rounded-xl bg-accent px-3 text-sm font-semibold text-white"
      >
        <RefreshCw size={16} /> Neu laden
      </button>
      <button type="button" onClick={() => setNeedRefresh(false)} aria-label="Später" className="flex size-11 items-center justify-center text-zinc-400">
        <X size={18} />
      </button>
    </div>
  );
}
