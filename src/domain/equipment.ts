export const EQUIPMENT = ['barbell', 'dumbbell', 'ezbar', 'cable', 'machine', 'bodyweight', 'other'] as const;

export type Equipment = (typeof EQUIPMENT)[number];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Langhantel',
  dumbbell: 'Kurzhantel',
  ezbar: 'SZ-Stange',
  cable: 'Kabel',
  machine: 'Maschine',
  bodyweight: 'Körpergewicht',
  other: 'Sonstiges',
};

export function isEquipment(value: unknown): value is Equipment {
  return typeof value === 'string' && (EQUIPMENT as readonly string[]).includes(value);
}
