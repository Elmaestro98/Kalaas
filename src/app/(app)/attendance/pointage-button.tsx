"use client";

import { useActionState } from "react";
import { CheckCheck } from "lucide-react";
import { confirmerCoursAssure, type EtatPointage } from "./pointage-actions";

const etatInitial: EtatPointage = { erreur: null, succes: null };

export default function PointageButton({
  creneauId,
  date,
  pointe,
  annule,
}: {
  creneauId: string;
  date: string;
  pointe: boolean;
  annule: boolean;
}) {
  const [etat, action, enCours] = useActionState(confirmerCoursAssure, etatInitial);

  if (pointe) {
    return <span className="rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success">Cours pointé</span>;
  }
  if (annule) {
    return <span className="rounded-full bg-danger-soft px-3 py-1 text-xs font-semibold text-danger">Pointage annulé · voir la direction</span>;
  }

  return (
    <div className="grid gap-1">
      <form action={action}>
        <input type="hidden" name="creneauId" value={creneauId} />
        <input type="hidden" name="date" value={date} />
        <button
          type="submit"
          disabled={enCours}
          className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-success/40 bg-success-soft px-4 text-sm font-semibold text-success hover:border-success disabled:cursor-wait disabled:opacity-60 sm:w-auto"
        >
          <CheckCheck size={16} aria-hidden="true" />
          {enCours ? "Confirmation…" : "Confirmer le cours assuré"}
        </button>
      </form>
      {etat.erreur && <p role="alert" className="text-xs text-danger">{etat.erreur}</p>}
      {etat.succes && <p role="status" className="text-xs text-success">{etat.succes}</p>}
    </div>
  );
}
