"use client";

import { useActionState } from "react";
import Link from "next/link";
import { modifierSession, type EtatSession } from "../../actions";
import Field, { classeChamp, idDescription } from "@/components/ui/field";

const etatInitial: EtatSession = { erreurs: {}, erreurGenerale: null };

export type SessionModifiable = {
  id: string;
  nom: string;
  dateDebut: string; // AAAA-MM-JJ
  dateFin: string;
  horaires: string;
  capacite: number | null;
  formateurId: string;
};

type SessionEditFormProps = {
  session: SessionModifiable;
  formateurs: { id: string; nom: string }[];
  libelleFormateur: string;
};

export default function SessionEditForm({ session: s, formateurs, libelleFormateur }: SessionEditFormProps) {
  const [etat, envoyer, enCours] = useActionState(modifierSession.bind(null, s.id), etatInitial);
  const erreurs = etat.erreurs;

  return (
    <form action={envoyer} className="space-y-5">
      <Field id="nom" label="Nom" required error={erreurs.nom}>
        <input
          id="nom"
          name="nom"
          required
          maxLength={80}
          defaultValue={s.nom}
          aria-invalid={!!erreurs.nom || undefined}
          aria-describedby={idDescription("nom", erreurs.nom)}
          className={classeChamp(erreurs.nom)}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="dateDebut" label="Début" required error={erreurs.dateDebut}>
          <input
            id="dateDebut"
            name="dateDebut"
            type="date"
            required
            defaultValue={s.dateDebut}
            aria-invalid={!!erreurs.dateDebut || undefined}
            aria-describedby={idDescription("dateDebut", erreurs.dateDebut)}
            className={classeChamp(erreurs.dateDebut)}
          />
        </Field>
        <Field id="dateFin" label="Fin" required error={erreurs.dateFin}>
          <input
            id="dateFin"
            name="dateFin"
            type="date"
            required
            defaultValue={s.dateFin}
            aria-invalid={!!erreurs.dateFin || undefined}
            aria-describedby={idDescription("dateFin", erreurs.dateFin)}
            className={classeChamp(erreurs.dateFin)}
          />
        </Field>
      </div>

      <Field id="horaires" label="Horaires" hint="Ex. Lun–Ven · 18h–20h" error={erreurs.horaires}>
        <input
          id="horaires"
          name="horaires"
          maxLength={80}
          defaultValue={s.horaires}
          aria-invalid={!!erreurs.horaires || undefined}
          aria-describedby={idDescription("horaires", erreurs.horaires, "Ex. Lun–Ven · 18h–20h")}
          className={classeChamp(erreurs.horaires)}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="formateurId" label={libelleFormateur} error={erreurs.formateurId}>
          <select
            id="formateurId"
            name="formateurId"
            defaultValue={s.formateurId}
            aria-invalid={!!erreurs.formateurId || undefined}
            aria-describedby={idDescription("formateurId", erreurs.formateurId)}
            className={classeChamp(erreurs.formateurId)}
          >
            <option value="">À définir</option>
            {formateurs.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nom}
              </option>
            ))}
          </select>
        </Field>
        <Field id="capacite" label="Capacité" hint="Laisser vide si pas de limite" error={erreurs.capacite}>
          <input
            id="capacite"
            name="capacite"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            defaultValue={s.capacite ?? ""}
            aria-invalid={!!erreurs.capacite || undefined}
            aria-describedby={idDescription("capacite", erreurs.capacite, "Laisser vide si pas de limite")}
            className={classeChamp(erreurs.capacite)}
          />
        </Field>
      </div>

      {etat.erreurGenerale && (
        <p role="alert" className="rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">
          {etat.erreurGenerale}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-end">
        <Link
          href="/courses"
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
