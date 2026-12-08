type Groupable = { supersetId?: string };

function withoutSuperset<T extends Groupable>(item: T): T {
  const copy = { ...item };
  delete copy.supersetId;
  return copy;
}

/**
 * Keeps superset groups valid: every group is a contiguous run of at least two items.
 * Single leftovers lose their id; a second separate run with an id already used gets a new id.
 */
export function normalizeSupersets<T extends Groupable>(items: T[], makeId: () => string): T[] {
  const result = items.map((i) => ({ ...i }));
  const seen = new Set<string>();
  let i = 0;
  while (i < result.length) {
    const id = result[i].supersetId;
    if (!id) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < result.length && result[j + 1].supersetId === id) j++;
    if (j === i) {
      result[i] = withoutSuperset(result[i]);
    } else if (seen.has(id)) {
      const fresh = makeId();
      for (let k = i; k <= j; k++) result[k].supersetId = fresh;
      seen.add(fresh);
    } else {
      seen.add(id);
    }
    i = j + 1;
  }
  return result;
}

export function linkWithNext<T extends Groupable>(items: T[], index: number, makeId: () => string): T[] {
  if (index < 0 || index >= items.length - 1) return items;
  const a = items[index].supersetId;
  const b = items[index + 1].supersetId;
  const id = a ?? b ?? makeId();
  const result = items.map((item, i) => {
    if (i === index || i === index + 1 || (b && item.supersetId === b)) return { ...item, supersetId: id };
    return item;
  });
  return normalizeSupersets(result, makeId);
}

export function unlinkFromSuperset<T extends Groupable>(items: T[], index: number, makeId: () => string): T[] {
  const result = items.map((item, i) => (i === index ? withoutSuperset(item) : item));
  return normalizeSupersets(result, makeId);
}

export function supersetPosition(items: Groupable[], index: number): 'single' | 'first' | 'middle' | 'last' {
  const id = items[index]?.supersetId;
  if (!id) return 'single';
  const prev = index > 0 && items[index - 1].supersetId === id;
  const next = index < items.length - 1 && items[index + 1].supersetId === id;
  if (prev && next) return 'middle';
  if (next) return 'first';
  if (prev) return 'last';
  return 'single';
}
