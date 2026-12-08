export function ComingSoon({ stage, children }: { stage: number; children: string }) {
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-zinc-700 p-6 text-center">
      <p className="text-zinc-300">{children}</p>
      <p className="mt-1 text-sm text-zinc-500">Kommt in Etappe {stage}</p>
    </div>
  );
}
