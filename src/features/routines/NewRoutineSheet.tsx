import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { db } from '../../db/db';
import { createRoutine } from './routineStore';

export function NewRoutineSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  useEffect(() => {
    if (open) setName('');
  }, [open]);

  const create = async () => {
    const routine = await createRoutine(db, name);
    onClose();
    navigate(`/routines/${routine.id}`);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Neue Routine">
      <form
        className="space-y-3 px-2"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name, z. B. Chest/Back"
          aria-label="Name der Routine"
          className="h-12 w-full rounded-xl bg-zinc-800 px-3 outline-none focus:ring-2 focus:ring-accent"
        />
        <Button type="submit" className="w-full" disabled={!name.trim()}>
          Erstellen
        </Button>
      </form>
    </Sheet>
  );
}
