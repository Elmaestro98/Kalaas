"use client";

import { useActionState, useState } from "react";
import { refuserDepense } from "./actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import { classeChamp } from "@/components/ui/field";

// Refus d'une demande de dépense : le motif est obligatoire (il reste visible pour la personne qui l'a saisie)
export default function RefuseExpense({ depenseId }: { depenseId: string }) {
  const [etat, envoyer, enCours] = useActionState(refuserDepense, ETAT_ACTION_INITIAL);
  const [ouvert, setOuvert] = useState(false);

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="inline-flex h-9 cursor-pointer items-center rounded-md border border-danger/40 px-3 text-sm font-medium text-danger hover:bg-danger-soft"
      >
        Refuser
      </button>
    );
  }

  return (
    <form action={envoyer} className="flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={depenseId} />
      <label htmlFor={`refus-${depenseId}`} className="sr-only">
        Motif du refus
      </label>
      <input
        id={`refus-${depenseId}`}
        name="motif"
        required
        minLength={3}
        maxLength={200}
        placeholder="Motif du refus (ex. budget insuffisant, devis à revoir)"
        className={`${classeChamp(etat.erreur ?? undefined)} min-w-56 flex-1`}
      />
      <button
        type="submit"
        disabled={enCours}
        className="h-11 cursor-pointer rounded-md bg-danger px-4 text-sm font-medium text-on-danger disabled:opacity-60"
      >
        Confirmer le refus
      </button>
      <button type="button" onClick={() => setOuvert(false)} className="h-11 cursor-pointer px-2 text-sm text-ink-muted">
        Annuler
      </button>
      {etat.erreur && (
        <p role="alert" className="w-full text-sm text-danger">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}
