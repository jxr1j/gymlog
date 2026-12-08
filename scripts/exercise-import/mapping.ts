/**
 * Filters and maps exercises from free-exercise-db (Unlicense / public domain)
 * onto GymLog's muscle groups and equipment.
 */
import type { Equipment } from '../../src/domain/equipment.ts';
import type { MuscleGroup } from '../../src/domain/muscles.ts';
import type { SeedExercise } from '../../src/db/types.ts';

export interface SourceExercise {
  id: string;
  name: string;
  force: 'push' | 'pull' | 'static' | null;
  level: string;
  mechanic: string | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  category: string;
}

const CATEGORIES = new Set(['strength', 'powerlifting']);

const EQUIPMENT_MAP: Record<string, Equipment> = {
  barbell: 'barbell',
  dumbbell: 'dumbbell',
  'e-z curl bar': 'ezbar',
  cable: 'cable',
  machine: 'machine',
  'body only': 'bodyweight',
};

/** Exercises listed with equipment "other"/none that belong in a gym library. */
const OTHER_WHITELIST: Record<string, Equipment> = {
  'Dips - Chest Version': 'bodyweight',
  'Hyperextensions (Back Extensions)': 'bodyweight',
  'Inverted Row': 'bodyweight',
  'Weighted Pull Ups': 'bodyweight',
  'Trap Bar Deadlift': 'barbell',
  'Decline Push-Up': 'bodyweight',
  'Ab Roller': 'other',
  'Knee/Hip Raise On Parallel Bars': 'bodyweight',
  'Front Plate Raise': 'other',
  'Weighted Bench Dip': 'bodyweight',
  'Wrist Roller': 'other',
  'Bodyweight Walking Lunge': 'bodyweight',
};

/** Keywords marking exotic or non-gym variants. */
const EXOTIC =
  /\b(bands?|chains?|sled|bosu|exercise ball|kettlebells?|jump|sprints?|kipping|clean|snatch|jerk|jammer|plate movers|speed|isometric|neck|cocoons|spider crawl|iron cross|spell caster|around the worlds|power partials|car drivers|anti-gravity|bradford|guillotine|board press|pin presses|jefferson|landmine 180)/i;

/** Exotics and near-duplicates removed by name (compared normalized). */
const EXCLUDED_NAMES = [
  // body only
  'Body Tricep Press', 'Body-Up', 'Bottoms Up', 'Clock Push-Up', 'Frog Sit-Ups', 'Gorilla Chin/Crunch',
  'Janda Sit-Up', 'Push Up to Side Plank', 'Pushups (Close and Wide Hand Positions)', 'Single-Arm Push-Up',
  'Step-up with Knee Raise', 'Close-Grip Push-Up off of a Dumbbell', 'Incline Push-Up Reverse Grip',
  'Incline Push-Up Close-Grip', 'Incline Push-Up Wide', 'Incline Push-Up Medium',
  'Hyperextensions With No Hyperextension Bench', 'Elbow to Knee', 'Butt-Ups', 'Hanging Pike',
  'Wide-Grip Rear Pull-Up', 'Seated Flat Bench Leg Pull-In', 'Oblique Crunches - On The Floor',
  'Crunch - Hands Overhead', 'Standing Towel Triceps Extension',
  // machine
  'Chair Squat', 'Smith Machine Pistol Squat', 'Smith Machine Behind the Back Shrug',
  'Calf-Machine Shoulder Shrug', 'Smith Machine Reverse Calf Raises', 'Smith Machine One-Arm Upright Row',
  'Smith Machine Leg Press', 'Smith Machine Hip Raise',
  // dumbbell
  'Dumbbell Lying Pronation', 'Dumbbell Lying Supination', 'Cuban Press', 'Incline Dumbbell Flyes - With A Twist',
  'Side Laterals to Front Raise', 'Standing Dumbbell Straight-Arm Front Delt Raise Above Head', 'Dumbbell Raise',
  'Single Dumbbell Raise', 'Alternating Deltoid Raise', 'Dumbbell Incline Shoulder Raise',
  'Lying Supine Dumbbell Curl', 'Flexor Incline Dumbbell Curls', 'Calf Raise On A Dumbbell',
  'See-Saw Press (Alternating Side Press)', 'Dumbbell Squat To A Bench', 'Reverse Flyes With External Rotation',
  'Standing Inner-Biceps Curl', 'Incline Inner Biceps Curl', 'Seated Dumbbell Inner Biceps Curl',
  'Dumbbell Tricep Extension -Pronated Grip', 'One Arm Pronated Dumbbell Triceps Extension',
  'One Arm Supinated Dumbbell Triceps Extension', 'Seated One-Arm Dumbbell Palms-Down Wrist Curl',
  'Seated One-Arm Dumbbell Palms-Up Wrist Curl', 'Standing One-Arm Dumbbell Curl Over Incline Bench',
  'Bent Over Dumbbell Rear Delt Raise With Head On Bench', 'Dumbbell Lying One-Arm Rear Lateral Raise',
  'Standing Bent-Over One-Arm Dumbbell Triceps Extension', 'Seated Bent-Over One-Arm Dumbbell Triceps Extension',
  // cable
  'Cable Judo Flip', 'Kneeling Cable Crunch With Alternating Oblique Twists', 'Lying Close-Grip Bar Curl On High Pulley',
  'One-Arm High-Pulley Cable Side Bends', 'Cable Russian Twists', 'Cable Incline Pushdown', 'Cable Deadlifts',
  'Lying Cable Curl', 'Pallof Press With Rotation', 'Standing Cable Lift', 'Full Range-Of-Motion Lat Pulldown',
  'Kneeling Single-Arm High Pulley Row', 'Cable Incline Triceps Extension',
  // barbell
  'Barbell Incline Shoulder Raise', 'Barbell Rollout from Bench', 'Barbell Side Split Squat',
  'Decline Close-Grip Bench To Skull Crusher', 'Finger Curls', 'Front Raise And Pullover', 'Good Morning off Pins',
  'Hanging Bar Good Morning', 'Kneeling Squat', 'One Leg Barbell Squat', 'One-Arm Side Deadlift',
  'Seated Barbell Twist', 'Seated Close-Grip Concentration Barbell Curl', 'Smith Incline Shoulder Raise',
  'Standing Palms-Up Barbell Behind The Back Wrist Curl', 'Wrist Rotations with Straight Bar',
  'Barbell Squat To A Bench', 'Front Barbell Squat To A Bench', 'Bench Press - Powerlifting',
  'Straight Raises on Incline Bench', 'Wide-Grip Decline Barbell Pullover', 'Stiff Leg Barbell Good Morning',
  'Seated Good Mornings', 'One Arm Floor Press', 'Reverse Triceps Bench Press', 'One-Arm Long Bar Row',
  'Lying High Bench Barbell Curl', 'Straight Bar Bench Mid Rows', 'Rocking Standing Calf Raise',
  // e-z curl bar
  'Bodyweight Flyes',
];

/** Friendlier names for common staples. */
const RENAMES: Record<string, string> = {
  'Barbell Bench Press - Medium Grip': 'Bench Press (Barbell)',
  'Barbell Incline Bench Press - Medium Grip': 'Incline Bench Press (Barbell)',
  Pullups: 'Pull-Up',
  Pushups: 'Push-Up',
  Crunches: 'Crunch',
  'Leg Extensions': 'Leg Extension',
  'Lying Leg Curls': 'Lying Leg Curl',
  Butterfly: 'Butterfly (Pec Deck)',
  'Reverse Machine Flyes': 'Reverse Pec Deck',
  'Thigh Abductor': 'Hip Abduction (Machine)',
  'Thigh Adductor': 'Hip Adduction (Machine)',
  'Hyperextensions (Back Extensions)': 'Back Extension',
  'Air Bike': 'Bicycle Crunch',
  'Butt Lift (Bridge)': 'Glute Bridge',
  'Seated Cable Rows': 'Seated Cable Row',
  'Weighted Pull Ups': 'Weighted Pull-Up',
  'Dumbbell Lunges': 'Dumbbell Lunge',
};

/** Corrected muscle mapping where the source data is off. */
const MUSCLE_OVERRIDES: Record<string, Pick<SeedExercise, 'primary' | 'secondary'>> = {
  'Barbell Deadlift': { primary: ['glutes', 'hamstrings', 'lowerBack'], secondary: ['quads', 'upperBack', 'forearms'] },
  'Deficit Deadlift': { primary: ['glutes', 'hamstrings', 'lowerBack'], secondary: ['quads', 'upperBack', 'forearms'] },
};

/** Common gym exercises missing from the source. */
export const EXTRAS: SeedExercise[] = [
  { id: 'x:lateral-raise-machine', name: 'Lateral Raise (Machine)', equipment: 'machine', primary: ['sideDelts'], secondary: [] },
  { id: 'x:cable-lateral-raise', name: 'Cable Lateral Raise', equipment: 'cable', primary: ['sideDelts'], secondary: [] },
  { id: 'x:hip-thrust-machine', name: 'Hip Thrust (Machine)', equipment: 'machine', primary: ['glutes'], secondary: ['hamstrings'] },
  {
    id: 'x:assisted-pull-up-machine',
    name: 'Assisted Pull-Up (Machine)',
    equipment: 'machine',
    primary: ['lats'],
    secondary: ['biceps', 'upperBack'],
  },
  {
    id: 'x:seated-row-machine',
    name: 'Seated Row (Machine)',
    equipment: 'machine',
    primary: ['upperBack', 'lats'],
    secondary: ['biceps', 'rearDelts'],
  },
  { id: 'x:lat-pulldown-machine', name: 'Lat Pulldown (Machine)', equipment: 'machine', primary: ['lats'], secondary: ['biceps', 'upperBack'] },
  {
    id: 'x:bulgarian-split-squat-dumbbell',
    name: 'Bulgarian Split Squat (Dumbbell)',
    equipment: 'dumbbell',
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings'],
  },
  { id: 'x:pendulum-squat-machine', name: 'Pendulum Squat (Machine)', equipment: 'machine', primary: ['quads'], secondary: ['glutes'] },
  {
    id: 'x:romanian-deadlift-dumbbell',
    name: 'Romanian Deadlift (Dumbbell)',
    equipment: 'dumbbell',
    primary: ['hamstrings'],
    secondary: ['glutes', 'lowerBack'],
  },
];

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const EXCLUDED = new Set(EXCLUDED_NAMES.map(normalizeName));

const REAR = /rear|face pull|reverse fly|reverse flye|reverse machine fly|pull apart|external rotation|back fly|bent[- ]over.*(raise|lateral|fly)/i;
const SIDE = /lateral|upright|scaption|deltoid raise|side raise/i;

function shoulderPart(name: string, force: SourceExercise['force']): MuscleGroup {
  if (/internal rotation/i.test(name)) return 'frontDelts';
  if (REAR.test(name)) return 'rearDelts';
  if (SIDE.test(name)) return 'sideDelts';
  return force === 'pull' ? 'rearDelts' : 'frontDelts';
}

function mapMuscle(muscle: string, src: SourceExercise): MuscleGroup | null {
  switch (muscle) {
    case 'chest':
      return 'chest';
    case 'lats':
      return 'lats';
    case 'middle back':
    case 'traps':
      return 'upperBack';
    case 'lower back':
      return 'lowerBack';
    case 'shoulders':
      return shoulderPart(src.name, src.force);
    case 'biceps':
      return 'biceps';
    case 'triceps':
      return 'triceps';
    case 'forearms':
      return 'forearms';
    case 'abdominals':
      return 'abs';
    case 'quadriceps':
    case 'adductors':
      return 'quads';
    case 'hamstrings':
      return 'hamstrings';
    case 'glutes':
    case 'abductors':
      return 'glutes';
    case 'calves':
      return 'calves';
    default:
      return null; // neck and anything unknown
  }
}

function mapMuscles(list: string[], src: SourceExercise, exclude: MuscleGroup[] = []): MuscleGroup[] {
  const out: MuscleGroup[] = [];
  for (const m of list) {
    const mapped = mapMuscle(m, src);
    if (mapped && !out.includes(mapped) && !exclude.includes(mapped)) out.push(mapped);
  }
  return out;
}

export function mapExercise(src: SourceExercise): SeedExercise | null {
  if (!CATEGORIES.has(src.category)) return null;
  const equipment = (src.equipment && EQUIPMENT_MAP[src.equipment]) ?? OTHER_WHITELIST[src.name];
  if (!equipment) return null;
  if (EXOTIC.test(src.name) || EXCLUDED.has(normalizeName(src.name))) return null;
  if (src.primaryMuscles.includes('neck')) return null;

  const override = MUSCLE_OVERRIDES[src.name];
  const primary = override ? [...override.primary] : mapMuscles(src.primaryMuscles, src);
  if (primary.length === 0) return null;
  // The source lists calves (and grip on squats) as secondary almost everywhere: noise for set counting.
  const noise: MuscleGroup[] = primary.includes('quads') ? ['calves', 'forearms'] : ['calves'];
  const secondary = override ? [...override.secondary] : mapMuscles(src.secondaryMuscles, src, [...primary, ...noise]);

  return {
    id: `fedb:${src.id}`,
    name: RENAMES[src.name] ?? src.name.replace(/\s+/g, ' ').trim(),
    equipment,
    primary,
    secondary,
  };
}

export function buildSeed(source: SourceExercise[]): SeedExercise[] {
  const seen = new Set<string>();
  const out: SeedExercise[] = [];
  const candidates = [...source.map(mapExercise), ...EXTRAS];
  for (const ex of candidates) {
    if (!ex) continue;
    const key = normalizeName(ex.name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(ex);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
