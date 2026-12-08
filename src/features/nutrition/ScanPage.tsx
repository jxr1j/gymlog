import { CameraOff, Loader2, RotateCcw, ScanBarcode, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import { Page } from '../../components/Page';
import { db } from '../../db/db';
import { useBack } from '../../hooks/useBack';
import { dayKey, isDayKey } from '../../lib/days';
import { MEALS } from '../../lib/nutrition';
import { findFoodByBarcode, setPendingPick } from './foodStore';
import { emptyDraft, isValidBarcode, lookupBarcode } from './openFoodFacts';
import type { FoodDraft } from './FoodFormPage';

type Phase =
  | { kind: 'starting' }
  | { kind: 'scanning' }
  | { kind: 'camera'; title: string; text: string }
  | { kind: 'looking'; code: string }
  | { kind: 'failed'; code: string; offline: boolean; text: string };

interface Controls {
  stop: () => void;
}

/** Turns getUserMedia / loader errors into a message the user can act on. */
export function cameraError(e: unknown): { title: string; text: string } {
  const name = (e as { name?: string } | null)?.name ?? '';
  const manual = 'Du kannst den Barcode auch unten eintippen.';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')
    return {
      title: 'Kein Zugriff auf die Kamera',
      text: `Erlaube den Kamerazugriff für GymLog. iPhone: Einstellungen › Apps › Safari › Kamera auf „Fragen“ oder „Erlauben“ stellen und die Seite neu laden. ${manual}`,
    };
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError')
    return { title: 'Keine Kamera gefunden', text: manual };
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError')
    return { title: 'Kamera nicht verfügbar', text: `Die Kamera wird vielleicht gerade von einer anderen App verwendet. ${manual}` };
  if (name === 'Unsupported' || name === 'NotSupportedError') return { title: 'Kamera nicht unterstützt', text: `Dieser Browser erlaubt hier keinen Kamerazugriff. ${manual}` };
  if (name === 'ChunkLoadError' || (e instanceof TypeError && /import|module/i.test(e.message)))
    return { title: 'Scanner nicht geladen', text: `Der Scanner konnte nicht geladen werden. Mit Internetverbindung erneut versuchen. ${manual}` };
  return { title: 'Kamera startet nicht', text: manual };
}

/** Camera barcode scanner: local foods first (offline), then Open Food Facts. */
export default function ScanPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const d = params.get('date');
  const date = isDayKey(d) ? d : dayKey();
  const m = params.get('meal');
  const meal = MEALS.some((x) => x.id === m) ? m! : 'snack';
  const back = useBack(`/nutrition/add?date=${date}&meal=${meal}`);

  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<Controls | null>(null);
  const doneRef = useRef(false);
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: 'starting' });
  const [manual, setManual] = useState('');
  const [manualError, setManualError] = useState('');

  const stopCamera = () => {
    doneRef.current = true;
    controlsRef.current?.stop();
    controlsRef.current = null;
  };

  const openForm = (draft: FoodDraft) =>
    navigate(`/nutrition/foods/new?date=${date}&meal=${meal}`, { replace: true, state: { draft } });

  const lookup = async (code: string) => {
    setPhase({ kind: 'looking', code });
    const known = await findFoodByBarcode(db, code);
    if (known) {
      // back to the add page, which opens the amount sheet for it
      setPendingPick(known.id);
      back();
      return;
    }
    const r = await lookupBarcode(code);
    if (r.kind === 'found') openForm(r.draft);
    else if (r.kind === 'notFound') openForm(emptyDraft(code, 'notFound'));
    else
      setPhase({
        kind: 'failed',
        code,
        offline: r.kind === 'offline',
        text: r.kind === 'offline' ? 'Das Produkt kann gerade nicht nachgeschlagen werden. Versuche es später nochmals oder erfasse die Werte selbst.' : r.message,
      });
  };

  const onCode = (code: string) => {
    stopCamera();
    navigator.vibrate?.(40);
    void lookup(code);
  };

  useEffect(() => {
    doneRef.current = false;
    let cancelled = false;
    setPhase({ kind: 'starting' });
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera api'), { name: 'Unsupported' });
        const [{ BrowserMultiFormatOneDReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ]);
        if (cancelled || !videoRef.current) return;
        const hints = new Map<unknown, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8]]]);
        const reader = new BrowserMultiFormatOneDReader(hints as Map<never, never>, { delayBetweenScanAttempts: 120 });
        const controls = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
          videoRef.current,
          (result) => {
            if (!result || doneRef.current || cancelled) return;
            const text = result.getText();
            if (isValidBarcode(text)) onCode(text);
          },
        );
        if (cancelled || doneRef.current) controls.stop();
        else {
          controlsRef.current = controls;
          setPhase({ kind: 'scanning' });
        }
      } catch (e) {
        if (!cancelled && !doneRef.current) setPhase({ kind: 'camera', ...cameraError(e) });
      }
    })();
    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
    // restarts only when the user asks to scan again
  }, [run]);

  const submitManual = () => {
    const code = manual.replace(/\D/g, '');
    if (!isValidBarcode(code)) {
      setManualError('Ungültiger Barcode. Bitte die 8 oder 13 Ziffern unter dem Strichcode prüfen.');
      return;
    }
    setManualError('');
    onCode(code);
  };

  const busy = phase.kind === 'looking';
  const cameraVisible = phase.kind === 'starting' || phase.kind === 'scanning';

  return (
    <Page title="Barcode scannen" back>
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black">
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          aria-label="Kamerabild"
          className={`absolute inset-0 size-full object-cover ${cameraVisible ? '' : 'opacity-0'}`}
        />
        {cameraVisible && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
            <div className="h-2/5 w-4/5 rounded-xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
          </div>
        )}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center" role="status" aria-live="polite">
          {phase.kind === 'starting' && <span className="text-sm text-zinc-300">Kamera wird gestartet …</span>}
          {phase.kind === 'looking' && (
            <>
              <Loader2 size={32} className="animate-spin text-accent" aria-hidden />
              <span>Suche Produkt {phase.code} …</span>
            </>
          )}
          {phase.kind === 'camera' && (
            <>
              <CameraOff size={32} className="text-zinc-400" aria-hidden />
              <span className="font-semibold">{phase.title}</span>
              <span className="text-sm text-zinc-400">{phase.text}</span>
            </>
          )}
          {phase.kind === 'failed' && (
            <>
              <WifiOff size={32} className="text-zinc-400" aria-hidden />
              <span className="font-semibold">{phase.offline ? 'Keine Internetverbindung' : 'Nachschlagen fehlgeschlagen'}</span>
              <span className="text-sm text-zinc-400">{phase.text}</span>
            </>
          )}
        </div>
      </div>

      {phase.kind === 'scanning' && (
        <p className="mt-3 text-center text-sm text-zinc-400">Barcode in den Rahmen halten. Er wird automatisch erkannt.</p>
      )}

      {phase.kind === 'failed' && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => void lookup(phase.code)}>
            <RotateCcw size={18} /> Nochmals
          </Button>
          <Button onClick={() => openForm(emptyDraft(phase.code, phase.offline ? 'offline' : 'error'))}>Selbst erfassen</Button>
        </div>
      )}
      {(phase.kind === 'failed' || phase.kind === 'camera') && (
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setRun((r) => r + 1)}>
          <ScanBarcode size={18} /> Erneut scannen
        </Button>
      )}

      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          submitManual();
        }}
      >
        <label htmlFor="manual-barcode" className="mb-2 block px-1 text-sm font-semibold tracking-wide text-zinc-400 uppercase">
          Barcode eintippen
        </label>
        <div className="flex gap-2">
          <input
            id="manual-barcode"
            value={manual}
            onChange={(e) => {
              setManual(e.target.value);
              setManualError('');
            }}
            inputMode="numeric"
            autoComplete="off"
            maxLength={16}
            placeholder="z. B. 7610000000000"
            aria-invalid={!!manualError}
            aria-describedby={manualError ? 'manual-barcode-error' : undefined}
            className="h-12 min-w-0 flex-1 rounded-xl bg-zinc-900 px-3 text-lg tabular-nums outline-none placeholder:text-zinc-600 focus:ring-2 focus:ring-accent"
          />
          <Button type="submit" variant="secondary" disabled={busy || !manual.trim()}>
            Suchen
          </Button>
        </div>
        {manualError && (
          <p id="manual-barcode-error" className="mt-2 px-1 text-sm text-red-400">
            {manualError}
          </p>
        )}
      </form>
      <p className="mt-6 px-1 text-xs text-zinc-500">
        Bekannte Barcodes findet GymLog ohne Internet. Neue Produkte werden bei Open Food Facts nachgeschlagen; dabei wird nur der Barcode übertragen.
      </p>
    </Page>
  );
}
