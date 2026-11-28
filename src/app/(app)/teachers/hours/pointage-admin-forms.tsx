"use client";

import { useActionState } from "react";
import { annulerPointage, corrigerPointage, type EtatCorrectionPointage } from "./actions";

const etatInitial: EtatCorrectionPointage = { erreur: null, succes: null };

export function RegulariserPointageForm({
  creneauId,
  date,
}: {
  creneauId: string;
  date: string;
}) {
  const [etat, action, enCours] = useActionState(corrigerPointage, etatInitial);

  return (
    <form action={action} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
      <input type="hidden" name="creneauId" value={creneauId} />
      <input type="hidden" name="date" value={date} />
      <label className="sr-only" htmlFor={`motif-${creneauId}-${date}`}>Motif de régularisation</label>
      <input
        id={`motif-${creneauId}-${date}`}
        name="motif"
        required
        minLength={5}
        maxLength={200}
        placeholder="Motif obligatoire (5 à 200 caractères)"
        className="h-10 min-w-0 rounded-md border border-border bg-surface-100 px-3 text-sm text-ink placeholder:text-ink-muted"
      />
      <button
        type="submit"
        disabled={enCours}
        className="h-10 cursor-pointer rounded-md bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-60"
      >
        {enCours ? "Enregistrement…" : "Régulariser"}
      </button>
      {etat.erreur && <p role="alert" className="text-xs text-danger sm:col-span-2">{etat.erreur}</p>}
      {etat.succes && <p role="status" className="text-xs text-success sm:col-span-2">{etat.succes}</p>}
    </form>
  );
}

export function AnnulerPointageForm({ pointageId }: { pointageId: string }) {
  const [etat, action, enCours] = useActionState(annulerPointage, etatInitial);

  return (
    <form action={action} className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
      <input type="hidden" name="pointageId" value={pointageId} />
      <label className="sr-only" htmlFor={`annuler-${pointageId}`}>Motif d&apos;annulation</label>
      <input
        id={`annuler-${pointageId}`}
        name="motif"
        required
        minLength={5}
        maxLength={200}
        placeholder="Motif obligatoire pour annuler"
        className="h-9 min-w-0 rounded-md border border-border bg-surface-100 px-3 text-xs text-ink placeholder:text-ink-muted"
      />
      <button
        type="submit"
        disabled={enCours}
        className="h-9 cursor-pointer rounded-md border border-danger/40 px-3 text-xs font-medium text-danger hover:bg-danger-soft disabled:opacity-60"
      >
        {enCours ? "Annulation…" : "Annuler le pointage"}
      </button>
      {etat.erreur && <p role="alert" className="text-xs text-danger sm:col-span-2">{etat.erreur}</p>}
      {etat.succes && <p role="status" className="text-xs text-success sm:col-span-2">{etat.succes}</p>}
    </form>
  );
}
