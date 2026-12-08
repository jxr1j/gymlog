import { Minus, Plus } from 'lucide-react';
import { useEffect, useState, type PointerEvent } from 'react';
import { formatWeight } from '../../lib/format';

function useKeyboardOffset(): number {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setOffset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  return offset;
}

/** Bar above the keyboard while a weight field is focused: ± weight step without leaving the field. */
export function StepBar({ step, onStep, onDone }: { step: number; onStep: (delta: number) => void; onDone: () => void }) {
  const offset = useKeyboardOffset();
  const keep = (e: PointerEvent<HTMLButtonElement>) => e.preventDefault(); // keep focus in the input
  const btn = 'flex h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-zinc-800 font-semibold active:bg-zinc-700';
  return (
    <div className="fixed inset-x-0 z-40 flex gap-2 border-t border-zinc-800 bg-zinc-900 px-3 py-2" style={{ bottom: offset }}>
      <button type="button" className={btn} onPointerDown={keep} onClick={() => onStep(-step)} aria-label={`${formatWeight(step)} kg weniger`}>
        <Minus size={18} /> {formatWeight(step)}
      </button>
      <button type="button" className={btn} onPointerDown={keep} onClick={() => onStep(step)} aria-label={`${formatWeight(step)} kg mehr`}>
        <Plus size={18} /> {formatWeight(step)}
      </button>
      <button type="button" className="h-11 rounded-xl bg-accent px-4 font-semibold text-white" onPointerDown={keep} onClick={onDone}>
        Fertig
      </button>
    </div>
  );
}
