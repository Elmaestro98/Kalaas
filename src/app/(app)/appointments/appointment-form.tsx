"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { creerRendezVous } from "./actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import Field, { classeChamp } from "@/components/ui/field";
import { TYPES_RDV } from "@/lib/secretariat";


// Ajout d'un rendez-vous ; le formulaire se vide après chaque ajout réussi
export default function AppointmentForm({ membres, jour }: { membres: { id: string; nom: string }[]; jour: string }) {
  const [etat, envoyer, enCours] = useActionState(creerRendezVous, ETAT_ACTION_INITIAL);

  return (
    <form action={envoyer} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field id="rdv-date" label="Date" required>
          <input id="rdv-date" name="date" type="date" required defaultValue={jour} className={classeChamp()} />
        </Field>
        <Field id="rdv-heure" label="Heure" required>
          <input id="rdv-heure" name="heure" type="time" required defaultValue="09:00" step={300} className={classeChamp()} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field id="rdv-type" label="Avec">
          <select id="rdv-type" name="type" defaultValue="PARENT" className={classeChamp()}>
            {TYPES_RDV.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field id="rdv-duree" label="Durée">
          <select id="rdv-duree" name="dureeMinutes" defaultValue="30" className={classeChamp()}>
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} min` : `${m / 60} h${m % 60 ? " 30" : ""}`}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field id="rdv-personne" label="Personne reçue" required>
        <input id="rdv-personne" name="personne" required maxLength={120} placeholder="Ex. M. Diop (père d'Awa)" className={classeChamp()} />
      </Field>
      <Field id="rdv-tel" label="Téléphone" hint="Pour lui envoyer un rappel WhatsApp">
        <input id="rdv-tel" name="telephone" inputMode="tel" maxLength={30} placeholder="77 123 45 67" className={classeChamp()} />
      </Field>
      <Field id="rdv-objet" label="Objet" required>
        <input id="rdv-objet" name="objet" required maxLength={200} placeholder="Ex. Inscription en Licence 1" className={classeChamp()} />
      </Field>
      <Field id="rdv-recu" label="Reçu par">
        <select id="rdv-recu" name="recuParId" defaultValue="" className={classeChamp()}>
          <option value="">À définir</option>
          {membres.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nom}
            </option>
          ))}
        </select>
      </Field>
      <Field id="rdv-note" label="Note">
        <input id="rdv-note" name="note" maxLength={500} className={classeChamp()} />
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
        Ajouter le rendez-vous
      </button>
    </form>
  );
}
