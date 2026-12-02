"use client";

import { useActionState } from "react";
import Link from "next/link";
import { modifierApprenant, type ChampApprenant, type EtatApprenant } from "../student-actions";
import Field, { classeChamp, idDescription } from "@/components/ui/field";

const etatInitial: EtatApprenant = { erreurs: {}, erreurGenerale: null };

export type ApprenantModifiable = Record<ChampApprenant, string> & { id: string };

type StudentEditFormProps = {
  apprenant: ApprenantModifiable;
  parentContact: boolean; // école : le téléphone de contact est celui du parent
};

export default function StudentEditForm({ apprenant: a, parentContact }: StudentEditFormProps) {
  const [etat, envoyer, enCours] = useActionState(modifierApprenant.bind(null, a.id), etatInitial);
  const erreurs = etat.erreurs;

  // Champ texte simple, avec erreur et accessibilité
  function Texte({
    champ,
    label,
    required,
    type = "text",
    hint,
    maxLength,
  }: {
    champ: ChampApprenant;
    label: string;
    required?: boolean;
    type?: string;
    hint?: string;
    maxLength?: number;
  }) {
    return (
      <Field id={champ} label={label} required={required} hint={hint} error={erreurs[champ]}>
        <input
          id={champ}
          name={champ}
          type={type}
          required={required}
          maxLength={maxLength}
          defaultValue={a[champ]}
          inputMode={type === "tel" ? "tel" : undefined}
          aria-invalid={!!erreurs[champ] || undefined}
          aria-describedby={idDescription(champ, erreurs[champ], hint)}
          className={classeChamp(erreurs[champ])}
        />
      </Field>
    );
  }

  return (
    <form action={envoyer} className="space-y-8">
      <section className="space-y-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Identité</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {Texte({ champ: "prenom", label: "Prénom", required: true, maxLength: 60 })}
          {Texte({ champ: "nom", label: "Nom", required: true, maxLength: 60 })}
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          {Texte({ champ: "dateNaissance", label: "Date de naissance", type: "date" })}
          {Texte({ champ: "lieuNaissance", label: "Lieu de naissance", maxLength: 80 })}
          <Field id="sexe" label="Sexe" error={erreurs.sexe}>
            <select id="sexe" name="sexe" defaultValue={a.sexe} className={classeChamp(erreurs.sexe)}>
              <option value="">—</option>
              <option value="F">Féminin</option>
              <option value="M">Masculin</option>
            </select>
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {Texte({ champ: "pieceIdentite", label: "Pièce d'identité", maxLength: 40 })}
          {Texte({ champ: "diplomeAcces", label: "Diplôme d'accès", hint: "Ex. Bac S2 2025", maxLength: 80 })}
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Contacts</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {Texte({
            champ: "telephone",
            label: parentContact ? "Téléphone de contact (parent)" : "Téléphone WhatsApp",
            required: true,
            type: "tel",
            hint: "Reçus et relances sont envoyés à ce numéro",
          })}
          {Texte({ champ: "email", label: "E-mail", type: "email", maxLength: 120 })}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {Texte({ champ: "tuteurNom", label: parentContact ? "Nom du parent" : "Tuteur (facultatif)", maxLength: 80 })}
          {Texte({ champ: "tuteurTelephone", label: parentContact ? "Téléphone du parent" : "Téléphone du tuteur", type: "tel" })}
        </div>
      </section>

      {etat.erreurGenerale && (
        <p role="alert" className="rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">
          {etat.erreurGenerale}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-end">
        <Link
          href={`/students/${a.id}`}
          className="flex h-12 items-center justify-center rounded-md border border-border px-5 font-medium text-ink hover:bg-surface-100"
        >
          Annuler
        </Link>
        <button
          type="submit"
          disabled={enCours}
          className="h-12 cursor-pointer rounded-md bg-action px-6 font-medium text-on-action hover:bg-action-hover disabled:cursor-wait disabled:opacity-60"
        >
          {enCours ? "Enregistrement…" : "Enregistrer les modifications"}
        </button>
      </div>
    </form>
  );
}
