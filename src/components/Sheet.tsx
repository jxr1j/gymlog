import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Bottom sheet: content sits in thumb reach, tap on backdrop closes. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Schliessen" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="pb-safe relative max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-zinc-800 bg-zinc-900">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-zinc-700" />
        {title && <h2 className="px-4 pt-3 pb-2 text-lg font-semibold">{title}</h2>}
        <div className="px-2 pb-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function SheetOption({ selected, onClick, children }: { selected?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-12 w-full items-center rounded-xl px-3 text-left text-base ${
        selected ? 'bg-accent/15 font-semibold text-blue-300' : 'text-zinc-200 active:bg-zinc-800'
      }`}
    >
      {children}
    </button>
  );
}

export function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="px-2 pb-4 text-zinc-400">{message}</p>
      <div className="flex flex-col gap-2 px-2">
        <button
          type="button"
          onClick={onConfirm}
          className="min-h-12 rounded-xl bg-red-600 text-base font-semibold text-white active:bg-red-700"
        >
          {confirmLabel}
        </button>
        <button type="button" onClick={onClose} className="min-h-12 rounded-xl bg-zinc-800 text-base font-semibold active:bg-zinc-700">
          Abbrechen
        </button>
      </div>
    </Sheet>
  );
}
