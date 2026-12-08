import { supersetPosition } from './supersets';

const COLORS = [
  { border: 'border-l-amber-400', text: 'text-amber-300' },
  { border: 'border-l-fuchsia-400', text: 'text-fuchsia-300' },
  { border: 'border-l-emerald-400', text: 'text-emerald-300' },
  { border: 'border-l-sky-400', text: 'text-sky-300' },
];

/** Colour and label for an item in a list with superset groups. */
export function supersetStyle(items: { supersetId?: string }[], index: number) {
  const id = items[index]?.supersetId;
  if (!id) return null;
  const order = [...new Set(items.map((i) => i.supersetId).filter(Boolean))];
  const color = COLORS[order.indexOf(id) % COLORS.length];
  const position = supersetPosition(items, index);
  return { ...color, position, label: `Supersatz ${String.fromCharCode(65 + order.indexOf(id))}` };
}
