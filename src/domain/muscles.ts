export const MUSCLE_GROUPS = [
  'chest',
  'lats',
  'upperBack',
  'frontDelts',
  'sideDelts',
  'rearDelts',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'lowerBack',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: 'Brust',
  lats: 'Rücken (Lat)',
  upperBack: 'Oberer Rücken/Trapez',
  frontDelts: 'Schultern vorne',
  sideDelts: 'Schultern seitlich',
  rearDelts: 'Schultern hinten',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  forearms: 'Unterarme',
  abs: 'Bauch',
  quads: 'Quadrizeps',
  hamstrings: 'Beinbizeps',
  glutes: 'Gesäss',
  calves: 'Waden',
  lowerBack: 'Unterer Rücken',
};

export function isMuscleGroup(value: unknown): value is MuscleGroup {
  return typeof value === 'string' && (MUSCLE_GROUPS as readonly string[]).includes(value);
}
