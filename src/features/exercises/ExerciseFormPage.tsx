import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useBack } from '../../hooks/useBack';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { Page } from '../../components/Page';
import { db, newId } from '../../db/db';
import type { Equipment, Exercise, MuscleGroup } from '../../db/types';
import { EQUIPMENT, EQUIPMENT_LABELS } from '../../domain/equipment';
import { MUSCLE_GROUPS, MUSCLE_LABELS } from '../../domain/muscles';
import { findDuplicateName } from './search';
import { exercisePath, useExercises } from './useExercises';

export function ExerciseFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const existing = useLiveQuery(async () => (id ? ((await db.exercises.get(id)) ?? null) : null), [id]);

  if (existing === undefined) return <Page title="" back>{null}</Page>;
  if (id && existing === null) {
    return (
      <Page title="Übung" back>
        <p className="py-8 text-center text-zinc-400">Übung nicht gefunden.</p>
      </Page>
    );
  }
  return <ExerciseForm key={id ?? 'new'} existing={existing ?? undefined} initialName={params.get('name') ?? ''} />;
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function ExerciseForm({ existing, initialName }: { existing?: Exercise; initialName: string }) {
  const navigate = useNavigate();
  const goBack = useBack('/exercises');
  const all = useExercises();
  const [name, setName] = useState(existing?.name ?? initialName);
  const [equipment, setEquipment] = useState<Equipment | undefined>(existing?.equipment);
  const [primary, setPrimary] = useState<MuscleGroup[]>(existing?.primary ?? []);
  const [secondary, setSecondary] = useState<MuscleGroup[]>(existing?.secondary ?? []);
  const [submitted, setSubmitted] = useState(false);

  const duplicate = all && name.trim() ? findDuplicateName(all, name, existing?.id) : undefined;
  const errors = {
    name: !name.trim() ? 'Bitte einen Namen eingeben.' : duplicate ? `Gibt es schon: „${duplicate.name}“.` : undefined,
    equipment: !equipment ? 'Bitte Equipment wählen.' : undefined,
    primary: primary.length === 0 ? 'Mindestens eine primäre Muskelgruppe wählen.' : undefined,
  };
  const valid = !errors.name && !errors.equipment && !errors.primary;

  const save = async () => {
    setSubmitted(true);
    if (!valid || !equipment) return;
    const fields = {
      name: name.trim().replace(/\s+/g, ' '),
      equipment,
      primary: MUSCLE_GROUPS.filter((m) => primary.includes(m)),
      secondary: MUSCLE_GROUPS.filter((m) => secondary.includes(m) && !primary.includes(m)),
    };
    if (existing) {
      await db.exercises.update(existing.id, existing.custom ? fields : { ...fields, edited: true });
      goBack();
    } else {
      const created: Exercise = { id: `c:${newId()}`, ...fields, custom: true };
      await db.exercises.add(created);
      navigate(exercisePath(created.id), { replace: true });
    }
  };

  return (
    <Page title={existing ? 'Übung bearbeiten' : 'Neue Übung'} back>
      <form
        className="space-y-6 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {existing && !existing.custom && (
          <p className="rounded-xl bg-zinc-900 p-3 text-sm text-zinc-400">
            Eingebaute Übung: Deine Änderungen bleiben auch bei App-Updates erhalten.
          </p>
        )}
        <div>
          <label htmlFor="ex-name" className="text-sm font-medium text-zinc-400">
            Name (Englisch)
          </label>
          <input
            id="ex-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="z. B. Chest Press (Machine)"
            autoComplete="off"
            autoCapitalize="words"
            className="mt-1 h-12 w-full rounded-xl bg-zinc-900 px-3 text-zinc-100 outline-none placeholder:text-zinc-600 focus:ring-2 focus:ring-accent"
          />
          <FieldError show={submitted || !!duplicate} message={errors.name} />
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-zinc-400">Equipment</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {EQUIPMENT.map((e) => (
              <Chip key={e} selected={equipment === e} onClick={() => setEquipment(e)}>
                {EQUIPMENT_LABELS[e]}
              </Chip>
            ))}
          </div>
          <FieldError show={submitted} message={errors.equipment} />
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-zinc-400">Primäre Muskelgruppen</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {MUSCLE_GROUPS.map((m) => (
              <Chip
                key={m}
                selected={primary.includes(m)}
                onClick={() => {
                  setPrimary(toggle(primary, m));
                  setSecondary(secondary.filter((s) => s !== m));
                }}
              >
                {MUSCLE_LABELS[m]}
              </Chip>
            ))}
          </div>
          <FieldError show={submitted} message={errors.primary} />
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-zinc-400">Sekundäre Muskelgruppen (zählen halb)</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {MUSCLE_GROUPS.map((m) => (
              <Chip key={m} selected={secondary.includes(m)} disabled={primary.includes(m)} onClick={() => setSecondary(toggle(secondary, m))}>
                {MUSCLE_LABELS[m]}
              </Chip>
            ))}
          </div>
        </fieldset>

        <Button type="submit" className="w-full">
          Speichern
        </Button>
      </form>
    </Page>
  );
}

function FieldError({ show, message }: { show: boolean; message?: string }) {
  if (!show || !message) return null;
  return <p className="mt-1 text-sm text-red-400">{message}</p>;
}
