"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { enregistrerCourrier } from "./actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import Field, { classeChamp } from "@/components/ui/field";

// Enregistrement d'un courrier arrivé ou envoyé ; le numéro d'ordre est attribué automatiquement
export default function MailForm({ membres, jour }: { membres: { id: string; nom: string }[]; jour: string }) {
  const [etat, envoyer, enCours] = useActionState(enregistrerCourrier, ETAT_ACTION_INITIAL);
  const [sens, setSens] = useState<"ARRIVEE" | "DEPART">("ARRIVEE");

  return (
    <form action={envoyer} className="space-y-3">
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Sens du courrier</legend>
        {(
          [
            ["ARRIVEE", "Arrivé"],
            ["DEPART", "Envoyé"],
          ] as const
        ).map(([v, l]) => (
          <label
            key={v}
            className={`flex h-10 cursor-pointer items-center justify-center rounded-md border text-sm font-medium has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-gold-100 ${
              sens === v ? "border-navy-900 bg-navy-900 text-white" : "border-border hover:bg-surface-100"
            }`}
          >
            <input type="radio" name="sens" value={v} checked={sens === v} onChange={() => setSens(v)} className="sr-only" />
            {l}
          </label>
        ))}
      </fieldset>
      <Field id="courrier-date" label={sens === "ARRIVEE" ? "Reçu le" : "Envoyé le"} required>
        <input id="courrier-date" name="date" type="date" required defaultValue={jour} className={classeChamp()} />
      </Field>
      <Field id="courrier-corresp" label={sens === "ARRIVEE" ? "Expéditeur" : "Destinataire"} required>
        <input id="courrier-corresp" name="correspondant" required maxLength={150} placeholder="Ex. Ministère de l'Enseignement supérieur" className={classeChamp()} />
      </Field>
      <Field id="courrier-objet" label="Objet" required>
        <input id="courrier-objet" name="objet" required maxLength={250} placeholder="Ex. Demande d'agrément" className={classeChamp()} />
      </Field>
      <Field id="courrier-transmis" label={sens === "ARRIVEE" ? "Transmis à" : "Suivi par"}>
        <select id="courrier-transmis" name="transmisAId" defaultValue="" className={classeChamp()}>
          <option value="">Personne pour l&apos;instant</option>
          {membres.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nom}
            </option>
          ))}
        </select>
      </Field>
      <Field id="courrier-note" label="Note">
        <input id="courrier-note" name="note" maxLength={500} className={classeChamp()} />
      </Field>
      {etat.erreur && (
        <p role="alert" className="rounded-sm bg-danger-soft px-3 py-2 text-sm text-danger">
          {etat.erreur}
        </p>
      )}
      <button
        type="submit"
        disabled={enCours}
        className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-action px-4 font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
      >
        <Plus size={18} aria-hidden="true" />
        Enregistrer le courrier
      </button>
    </form>
  );
}
