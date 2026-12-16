"use client";

import { useActionState } from "react";
import { enregistrerVisite } from "../actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import Field, { classeChamp } from "@/components/ui/field";
import { APPRECIATIONS } from "@/lib/pedagogie";

type Option = { id: string; nom: string };

// Compte rendu d'une visite de classe
export default function VisitForm({
  enseignants,
  sessions,
  matieres,
  jour,
}: {
  enseignants: Option[];
  sessions: Option[];
  matieres: Option[];
  jour: string;
}) {
  const [etat, envoyer, enCours] = useActionState(enregistrerVisite, ETAT_ACTION_INITIAL);

  return (
    <form action={envoyer} className="space-y-3">
      <Field id="visite-prof" label="Professeur" required>
        <select id="visite-prof" name="enseignantId" required defaultValue="" className={classeChamp()}>
          <option value="" disabled>
            Choisir…
          </option>
          {enseignants.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nom}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="visite-date" label="Date" required>
          <input id="visite-date" name="date" type="date" required defaultValue={jour} className={classeChamp()} />
        </Field>
        <Field id="visite-session" label="Session">
          <select id="visite-session" name="sessionId" defaultValue="" className={classeChamp()}>
            <option value="">—</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nom}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field id="visite-matiere" label="Matière">
        <select id="visite-matiere" name="matiereId" defaultValue="" className={classeChamp()}>
          <option value="">—</option>
          {matieres.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nom}
            </option>
          ))}
        </select>
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">
          Appréciation<span className="ml-0.5 text-danger" aria-hidden="true">*</span>
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {APPRECIATIONS.map(([v, l]) => (
            <label key={v} className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-100">
              <input type="radio" name="appreciation" value={v} required />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <Field id="visite-forts" label="Points forts">
        <textarea id="visite-forts" name="pointsForts" rows={3} maxLength={2000} className={`${classeChamp()} h-auto py-2`} />
      </Field>
      <Field id="visite-axes" label="Axes d'amélioration">
        <textarea id="visite-axes" name="axesAmelioration" rows={3} maxLength={2000} className={`${classeChamp()} h-auto py-2`} />
      </Field>
      {etat.erreur && (
        <p role="alert" className="rounded-sm bg-danger-soft px-3 py-2 text-sm text-danger">
          {etat.erreur}
        </p>
      )}
      <button
        type="submit"
        disabled={enCours}
        className="h-11 w-full cursor-pointer rounded-md bg-action px-4 font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
      >
        Enregistrer le compte rendu
      </button>
    </form>
  );
}
