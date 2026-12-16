"use client";

import { useActionState, useState } from "react";
import { ajouterSuivi } from "./actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import { classeChamp } from "@/components/ui/field";
import { TYPES_SUIVI } from "@/lib/pedagogie";

// « Noter un suivi » : ce qui a été fait pour l'étudiant (parent prévenu, convocation, entretien…)
export default function FollowUpForm({ apprenantId, typeParDefaut = "ABSENCES" }: { apprenantId: string; typeParDefaut?: string }) {
  const [etat, envoyer, enCours] = useActionState(ajouterSuivi, ETAT_ACTION_INITIAL);
  const [ouvert, setOuvert] = useState(false);

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="inline-flex h-9 cursor-pointer items-center rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-100"
      >
        Noter un suivi
      </button>
    );
  }

  return (
    <form action={envoyer} className="mt-2 flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="apprenantId" value={apprenantId} />
      <select name="type" defaultValue={typeParDefaut} aria-label="Type de suivi" className={`${classeChamp()} w-40`}>
        {TYPES_SUIVI.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <label htmlFor={`suivi-${apprenantId}`} className="sr-only">
        Action menée
      </label>
      <input
        id={`suivi-${apprenantId}`}
        name="note"
        required
        minLength={3}
        maxLength={500}
        placeholder="Ex. Parent prévenu, étudiant convoqué le 18/12"
        className={`${classeChamp(etat.erreur ?? undefined)} min-w-56 flex-1`}
      />
      <button
        type="submit"
        disabled={enCours}
        className="h-11 cursor-pointer rounded-md bg-action px-4 text-sm font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
      >
        Enregistrer
      </button>
      <button type="button" onClick={() => setOuvert(false)} className="h-11 cursor-pointer px-2 text-sm text-ink-muted">
        Fermer
      </button>
      {etat.erreur && (
        <p role="alert" className="w-full text-sm text-danger">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}
