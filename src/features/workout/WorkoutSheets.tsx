import { ArrowDown, ArrowUp, Link2, Replace, StickyNote, Timer, Trash2, Unlink, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { Sheet, SheetOption } from '../../components/Sheet';
import type { SetType, WorkoutSet } from '../../db/types';
import { formatSeconds, formatWeight } from '../../lib/format';
import { SET_TYPE_LABELS } from './setLabels';

const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
const SET_TYPES: SetType[] = ['warmup', 'normal', 'drop', 'failure'];
export const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

export function SetSheet({
  set,
  title,
  onClose,
  onChange,
  onDelete,
}: {
  set?: WorkoutSet;
  title: string;
  onClose: () => void;
  onChange: (patch: Partial<WorkoutSet>) => void;
  onDelete: () => void;
}) {
  return (
    <Sheet open={!!set} onClose={onClose} title={title}>
      {set && (
        <>
          {SET_TYPES.map((t) => (
            <SheetOption key={t} selected={set.type === t} onClick={() => onChange({ type: t })}>
              {SET_TYPE_LABELS[t]}
            </SheetOption>
          ))}
          <p className="px-3 pt-4 pb-2 text-sm font-medium text-zinc-400">RPE (optional)</p>
          <div className="flex flex-wrap gap-2 px-2">
            <Chip selected={!set.rpe} onClick={() => onChange({ rpe: null })}>
              –
            </Chip>
            {RPE_VALUES.map((r) => (
              <Chip key={r} selected={set.rpe === r} onClick={() => onChange({ rpe: r })}>
                {formatWeight(r)}
              </Chip>
            ))}
          </div>
          <div className="mt-4 grid gap-2 px-2">
            <Button variant="danger" onClick={onDelete}>
              <Trash2 size={18} /> Satz löschen
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Fertig
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}

export function ExerciseMenuSheet({
  open,
  title,
  canMoveUp,
  canMoveDown,
  canLink,
  inSuperset,
  onClose,
  onAction,
}: {
  open: boolean;
  title?: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canLink: boolean;
  inSuperset: boolean;
  onClose: () => void;
  onAction: (action: 'note' | 'rest' | 'swap' | 'link' | 'unlink' | 'up' | 'down' | 'remove') => void;
}) {
  const icon = 'mr-3 shrink-0 text-zinc-400';
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <SheetOption onClick={() => onAction('note')}>
        <StickyNote size={20} className={icon} /> Notiz
      </SheetOption>
      <SheetOption onClick={() => onAction('rest')}>
        <Timer size={20} className={icon} /> Pausenzeit
      </SheetOption>
      <SheetOption onClick={() => onAction('swap')}>
        <Replace size={20} className={icon} /> Übung tauschen
      </SheetOption>
      {canLink && (
        <SheetOption onClick={() => onAction('link')}>
          <Link2 size={20} className={icon} /> Supersatz mit nächster Übung
        </SheetOption>
      )}
      {inSuperset && (
        <SheetOption onClick={() => onAction('unlink')}>
          <Unlink size={20} className={icon} /> Aus Supersatz lösen
        </SheetOption>
      )}
      {canMoveUp && (
        <SheetOption onClick={() => onAction('up')}>
          <ArrowUp size={20} className={icon} /> Nach oben
        </SheetOption>
      )}
      {canMoveDown && (
        <SheetOption onClick={() => onAction('down')}>
          <ArrowDown size={20} className={icon} /> Nach unten
        </SheetOption>
      )}
      <SheetOption onClick={() => onAction('remove')}>
        <X size={20} className="mr-3 shrink-0 text-red-400" /> <span className="text-red-400">Übung entfernen</span>
      </SheetOption>
    </Sheet>
  );
}

export function NoteSheet({
  open,
  title,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  title?: string;
  initial: string;
  onClose: () => void;
  onSave: (note: string) => void;
}) {
  const [text, setText] = useState(initial);
  useEffect(() => {
    if (open) setText(initial);
  }, [open, initial]);
  return (
    <Sheet open={open} onClose={onClose} title={title ? `Notiz · ${title}` : 'Notiz'}>
      <div className="space-y-3 px-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="z. B. Sitz auf Stufe 4, Griff eng"
          className="w-full rounded-xl bg-zinc-800 p-3 outline-none focus:ring-2 focus:ring-accent"
        />
        <p className="text-sm text-zinc-500">Die Notiz gehört zur Übung und erscheint bei jedem Workout wieder.</p>
        <Button className="w-full" onClick={() => onSave(text)}>
          Speichern
        </Button>
      </div>
    </Sheet>
  );
}

export function RestSheet({
  open,
  title,
  current,
  defaultSec,
  isCustom,
  onClose,
  onPick,
}: {
  open: boolean;
  title?: string;
  current: number;
  defaultSec: number;
  isCustom: boolean;
  onClose: () => void;
  onPick: (sec: number | undefined) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title ? `Pausenzeit · ${title}` : 'Pausenzeit'}>
      <SheetOption selected={!isCustom} onClick={() => onPick(undefined)}>
        Standard ({formatSeconds(defaultSec)})
      </SheetOption>
      <div className="grid grid-cols-3 gap-2 px-2 pt-2">
        {REST_OPTIONS.map((sec) => (
          <Chip key={sec} selected={isCustom && current === sec} onClick={() => onPick(sec)}>
            {sec === 0 ? 'Aus' : formatSeconds(sec)}
          </Chip>
        ))}
      </div>
    </Sheet>
  );
}

export function TextSheet({
  open,
  title,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  initial: string;
  onClose: () => void;
  onSave: (text: string) => void;
}) {
  const [text, setText] = useState(initial);
  useEffect(() => {
    if (open) setText(initial);
  }, [open, initial]);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <form
        className="space-y-3 px-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onSave(text.trim());
        }}
      >
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={title}
          className="h-12 w-full rounded-xl bg-zinc-800 px-3 outline-none focus:ring-2 focus:ring-accent"
        />
        <Button type="submit" className="w-full" disabled={!text.trim()}>
          Speichern
        </Button>
      </form>
    </Sheet>
  );
}
