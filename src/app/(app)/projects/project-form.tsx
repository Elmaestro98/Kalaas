"use client";

import { useActionState } from "react";
import { enregistrerProjet, type EtatProjet } from "./actions";
import Field, { classeChamp } from "@/components/ui/field";

export const STATUTS_PROJET = [
  ["A_LANCER", "À lancer"],
  ["EN_COURS", "En cours"],
  ["EN_PAUSE", "En pause"],
  ["TERMINE", "Terminé"],
] as const;

export type ValeursProjet = {
  id?: string;
  titre: string;
  objectif: string;
  responsableId: string;
  debut: string;
  fin: string;
  statut: string;
  avancement: number;
  budgetPrevu: number;
  budgetDepense: number;
};

const etatInitial: EtatProjet = { erreur: null };

export default function ProjectForm({
  valeurs,
  membres,
}: {
  valeurs?: ValeursProjet;
  membres: { id: string; nom: string; role: string }[];
}) {
  const [etat, envoyer, enCours] = useActionState(enregistrerProjet, etatInitial);
  // Après une erreur, on garde ce que la personne a saisi
  const v = (cle: keyof ValeursProjet, defaut = "") => etat.champs?.[cle] ?? String(valeurs?.[cle] ?? defaut);

  return (
    <form action={envoyer} className="space-y-5">
      {valeurs?.id && <input type="hidden" name="id" value={valeurs.id} />}

      <Field id="titre" label="Titre du projet" required>
        <input
          id="titre"
          name="titre"
          required
          maxLength={150}
          defaultValue={v("titre")}
          placeholder="Ex. Ouverture d'une Licence en logistique"
          className={classeChamp()}
        />
      </Field>

      <Field id="objectif" label="Objectif" hint="Ce que le projet doit apporter à l'établissement">
        <textarea id="objectif" name="objectif" rows={3} maxLength={2000} defaultValue={v("objectif")} className={`${classeChamp()} h-auto py-2`} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="responsableId" label="Responsable">
          <select id="responsableId" name="responsableId" defaultValue={v("responsableId")} className={classeChamp()}>
            <option value="">Personne pour l&apos;instant</option>
            {membres.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nom} · {m.role}
              </option>
            ))}
          </select>
        </Field>
        <Field id="statut" label="Statut" required>
          <select id="statut" name="statut" defaultValue={v("statut", "A_LANCER")} className={classeChamp()}>
            {STATUTS_PROJET.map(([valeur, label]) => (
              <option key={valeur} value={valeur}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="debut" label="Début">
          <input id="debut" name="debut" type="date" defaultValue={v("debut")} className={classeChamp()} />
        </Field>
        <Field id="fin" label="Fin prévue">
          <input id="fin" name="fin" type="date" defaultValue={v("fin")} className={classeChamp()} />
        </Field>
        <Field id="budgetPrevu" label="Budget prévu (FCFA)">
          <input id="budgetPrevu" name="budgetPrevu" inputMode="numeric" defaultValue={v("budgetPrevu", "0")} className={classeChamp()} />
        </Field>
        <Field id="budgetDepense" label="Dépenses hors Kalaas (FCFA)" hint="Les dépenses enregistrées dans Kalaas et rattachées au projet s'ajoutent toutes seules">
          <input id="budgetDepense" name="budgetDepense" inputMode="numeric" defaultValue={v("budgetDepense", "0")} className={classeChamp()} />
        </Field>
        <Field id="avancement" label="Avancement (%)" hint="Passé à 100 % automatiquement quand le projet est terminé">
          <input id="avancement" name="avancement" type="number" min={0} max={100} step={5} defaultValue={v("avancement", "0")} className={classeChamp()} />
        </Field>
      </div>

      {etat.erreur && (
        <p role="alert" className="rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">
          {etat.erreur}
        </p>
      )}

      <button
        type="submit"
        disabled={enCours}
        className="h-11 cursor-pointer rounded-md bg-action px-6 font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
      >
        {enCours ? "Enregistrement…" : valeurs?.id ? "Enregistrer le projet" : "Créer le projet"}
      </button>
    </form>
  );
}
