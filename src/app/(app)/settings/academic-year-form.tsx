"use client";

import { useActionState, useState } from "react";
import { creerAnneeAcademique, type EtatAnnee } from "./actions";
import Field, { classeChamp, idDescription } from "@/components/ui/field";
import { libelleAnnee } from "@/lib/lmd";

const etatInitial: EtatAnnee = { erreurs: {}, erreurGenerale: null, succes: false };

type AcademicYearFormProps = {
  anneeProposee: number;
  anneeActuelle: number; // année de début de l'année scolaire en cours (ex. 2026 pour 2026-2027)
  existantes: number[]; // années de début déjà créées (exclues de la liste)
  premiereAnnee: boolean;
  scolaire: boolean; // école : « année scolaire »
};

const ANNEES_PASSEES = 15; // on peut reprendre l'historique jusqu'à 15 ans en arrière
const ANNEES_FUTURES = 2;

export default function AcademicYearForm({
  anneeProposee,
  anneeActuelle,
  existantes,
  premiereAnnee,
  scolaire,
}: AcademicYearFormProps) {
  const [etat, envoyer, enCours] = useActionState(creerAnneeAcademique, etatInitial);

  // Liste des années possibles, de la plus récente à la plus ancienne, sans celles déjà créées
  const choix: number[] = [];
  for (let a = anneeActuelle + ANNEES_FUTURES; a >= anneeActuelle - ANNEES_PASSEES; a--) {
    if (!existantes.includes(a)) choix.push(a);
  }
  const [debut, setDebut] = useState(choix.includes(anneeProposee) ? anneeProposee : (choix[0] ?? anneeProposee));
  const achevee = debut < anneeActuelle;
  const etiquette = (a: number) =>
    a < anneeActuelle ? "achevée" : a === anneeActuelle ? "en cours" : "à venir";

  const erreurs = etat.erreurs;

  return (
    <form action={envoyer} className="space-y-4 rounded-md bg-surface-100 p-4">
      <p className="text-sm font-semibold">Ajouter une année {scolaire ? "scolaire" : "académique"}</p>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="libelle" label="Année" required error={erreurs.libelle}>
          <select
            id="libelle"
            name="libelle"
            required
            value={libelleAnnee(debut)}
            onChange={(e) => setDebut(Number(e.target.value.slice(0, 4)))}
            aria-invalid={!!erreurs.libelle || undefined}
            aria-describedby={idDescription("libelle", erreurs.libelle)}
            className={classeChamp(erreurs.libelle)}
          >
            {choix.map((a) => (
              <option key={a} value={libelleAnnee(a)}>
                {libelleAnnee(a)} ({etiquette(a)})
              </option>
            ))}
          </select>
        </Field>
        <Field id="dateDebut" label="Début" required error={erreurs.dateDebut}>
          <input
            id="dateDebut"
            name="dateDebut"
            type="date"
            required
            key={`d-${debut}`}
            defaultValue={`${debut}-10-01`}
            className={classeChamp(erreurs.dateDebut)}
          />
        </Field>
        <Field id="dateFin" label="Fin" required error={erreurs.dateFin}>
          <input
            id="dateFin"
            name="dateFin"
            type="date"
            required
            key={`f-${debut}`}
            defaultValue={`${debut + 1}-07-31`}
            className={classeChamp(erreurs.dateFin)}
          />
        </Field>
      </div>

      {achevee ? (
        <p className="rounded-sm bg-warning-soft px-3 py-2 text-xs text-warning">
          Année achevée : elle sert à garder l&apos;historique (anciennes classes, paiements, notes). Elle ne peut pas
          être l&apos;année en cours.
        </p>
      ) : (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            key={`c-${debut}`}
            type="checkbox"
            name="enCours"
            defaultChecked={premiereAnnee && debut === anneeActuelle}
            className="size-4 accent-navy-900"
          />
          C&apos;est l&apos;année en cours
        </label>
      )}

      {etat.erreurGenerale && (
        <p role="alert" className="text-sm text-danger">
          {etat.erreurGenerale}
        </p>
      )}

      <button
        type="submit"
        disabled={enCours}
        className="h-11 cursor-pointer rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
      >
        {enCours ? "Enregistrement…" : "Ajouter l'année"}
      </button>
    </form>
  );
}
