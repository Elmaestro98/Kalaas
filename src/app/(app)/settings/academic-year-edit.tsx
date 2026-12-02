"use client";

import { useActionState, useEffect, useRef } from "react";
import { modifierAnneeAcademique, type EtatAnnee } from "./actions";
import Field, { classeChamp, idDescription } from "@/components/ui/field";

const etatInitial: EtatAnnee = { erreurs: {}, erreurGenerale: null, succes: false };

type AcademicYearEditProps = {
  id: string;
  libelle: string;
  dateDebut: string; // AAAA-MM-JJ
  dateFin: string;
};

// Petit formulaire dépliable pour corriger le libellé ou les dates d'une année
export default function AcademicYearEdit({ id, libelle, dateDebut, dateFin }: AcademicYearEditProps) {
  const [etat, envoyer, enCours] = useActionState(modifierAnneeAcademique.bind(null, id), etatInitial);
  const details = useRef<HTMLDetailsElement>(null);
  const erreurs = etat.erreurs;

  // Après un enregistrement réussi, on referme le formulaire
  useEffect(() => {
    if (etat.succes && details.current) details.current.open = false;
  }, [etat]);

  return (
    <details ref={details} className="w-full">
      <summary className="cursor-pointer text-sm font-semibold text-ink-muted hover:text-ink">Modifier</summary>
      <form action={envoyer} className="mt-3 space-y-3 rounded-md bg-surface-100 p-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id={`libelle-${id}`} label="Année" required error={erreurs.libelle}>
            <input
              id={`libelle-${id}`}
              name="libelle"
              required
              defaultValue={libelle}
              aria-invalid={!!erreurs.libelle || undefined}
              aria-describedby={idDescription(`libelle-${id}`, erreurs.libelle)}
              className={classeChamp(erreurs.libelle)}
            />
          </Field>
          <Field id={`dateDebut-${id}`} label="Début" required error={erreurs.dateDebut}>
            <input
              id={`dateDebut-${id}`}
              name="dateDebut"
              type="date"
              required
              defaultValue={dateDebut}
              className={classeChamp(erreurs.dateDebut)}
            />
          </Field>
          <Field id={`dateFin-${id}`} label="Fin" required error={erreurs.dateFin}>
            <input
              id={`dateFin-${id}`}
              name="dateFin"
              type="date"
              required
              defaultValue={dateFin}
              className={classeChamp(erreurs.dateFin)}
            />
          </Field>
        </div>
        <p className="text-xs text-ink-muted">Les sessions déjà ouvertes gardent leurs propres dates.</p>
        {etat.erreurGenerale && (
          <p role="alert" className="text-sm text-danger">
            {etat.erreurGenerale}
          </p>
        )}
        <button
          type="submit"
          disabled={enCours}
          className="h-10 cursor-pointer rounded-md bg-action px-4 text-sm font-medium text-on-action hover:bg-action-hover disabled:cursor-wait disabled:opacity-60"
        >
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </button>
      </form>
    </details>
  );
}
