"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { ajouterTache } from "../actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import { classeChamp } from "@/components/ui/field";

// Ajout rapide d'une tâche : intitulé, responsable, échéance
export default function TaskForm({ projetId, membres }: { projetId: string; membres: { id: string; nom: string }[] }) {
  const [etat, envoyer, enCours] = useActionState(ajouterTache, ETAT_ACTION_INITIAL);

  return (
    // Le formulaire se vide de lui-même après chaque ajout réussi (action de formulaire React)
    <form action={envoyer} className="grid gap-2 sm:grid-cols-[1fr_11rem_10rem_auto]">
      <input type="hidden" name="projetId" value={projetId} />
      <label htmlFor="intitule" className="sr-only">
        Nouvelle tâche
      </label>
      <input id="intitule" name="intitule" required maxLength={200} placeholder="Nouvelle tâche…" className={classeChamp()} />
      <select name="responsableId" aria-label="Responsable de la tâche" defaultValue="" className={classeChamp()}>
        <option value="">Sans responsable</option>
        {membres.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nom}
          </option>
        ))}
      </select>
      <input name="echeance" type="date" aria-label="Échéance" className={classeChamp()} />
      <button
        type="submit"
        disabled={enCours}
        className="flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-action px-4 text-sm font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
      >
        <Plus size={16} aria-hidden="true" />
        Ajouter
      </button>
      {etat.erreur && (
        <p role="alert" className="text-sm text-danger sm:col-span-4">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}
