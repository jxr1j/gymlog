import { Trash2 } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

const ACTION = 88;

/** Row that reveals a delete button when swiped to the left; a tap opens it. */
export function SwipeRow({ children, onTap, onDelete, deleteLabel = 'Löschen' }: { children: ReactNode; onTap: () => void; onDelete: () => void; deleteLabel?: string }) {
  const [offset, setOffset] = useState(0);
  const start = useRef<{ x: number; y: number; base: number; dragging: boolean } | null>(null);
  const moved = useRef(false);

  return (
    <div className="relative overflow-hidden">
      <button
        type="button"
        onClick={onDelete}
        tabIndex={offset ? 0 : -1}
        aria-hidden={!offset}
        className="absolute inset-y-0 right-0 flex items-center justify-center gap-1 bg-red-600 text-sm font-semibold text-white"
        style={{ width: ACTION }}
      >
        <Trash2 size={18} /> {deleteLabel}
      </button>
      <div
        className="relative bg-zinc-900 transition-transform duration-150 ease-out"
        style={{ transform: `translateX(${offset}px)`, touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY, base: offset, dragging: false };
          moved.current = false;
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (!s.dragging) {
            if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
            s.dragging = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }
          moved.current = true;
          setOffset(Math.max(-ACTION * 1.3, Math.min(0, s.base + dx)));
        }}
        onPointerUp={() => {
          const s = start.current;
          start.current = null;
          if (s?.dragging) setOffset((o) => (o < -ACTION / 2 ? -ACTION : 0));
        }}
        onPointerCancel={() => {
          start.current = null;
          setOffset((o) => (o < -ACTION / 2 ? -ACTION : 0));
        }}
      >
        <button
          type="button"
          className="block w-full text-left active:bg-zinc-800"
          onClick={() => {
            if (moved.current) return;
            if (offset) setOffset(0);
            else onTap();
          }}
        >
          {children}
        </button>
      </div>
    </div>
  );
}
