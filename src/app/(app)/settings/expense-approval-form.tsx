"use client";

import { useActionState, useState } from "react";
import { modifierSeuilValidation, type EtatPlafond } from "./actions";
import MoneyInput from "@/components/ui/money-input";
import { classeChamp } from "@/components/ui/field";

const etatInitial: EtatPlafond = { erreur: null, succes: false };

// Seuil au-delà duquel une dépense doit être validée par le Directeur général (ou le Directeur)
export default function ExpenseApprovalForm({ seuilActuel, validateur }: { seuilActuel: number | null; validateur: string }) {
  const [etat, envoyer, enCours] = useActionState(modifierSeuilValidation, etatInitial);
  const [actif, setActif] = useState(seuilActuel !== null);
  const [montant, setMontant] = useState(seuilActuel ?? 200_000);

  return (
    <form action={envoyer} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="sr-only">Validation des grosses dépenses</legend>
        {[
          { valeur: false, label: "Pas de validation", aide: "Toute dépense saisie est comptée tout de suite." },
          {
            valeur: true,
            label: "Validation au-delà d'un montant",
            aide: `Au-delà, la dépense devient une demande, comptée seulement une fois validée par ${validateur}.`,
          },
        ].map((c) => (
          <label key={String(c.valeur)} className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 hover:bg-surface-100">
            <input
              type="radio"
              name="actif"
              value={c.valeur ? "oui" : "non"}
              checked={actif === c.valeur}
              onChange={() => setActif(c.valeur)}
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-medium">{c.label}</span>
              <span className="block text-xs text-ink-muted">{c.aide}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {actif && (
        <div className="max-w-xs space-y-1.5">
          <label htmlFor="seuilValidation" className="text-sm font-medium">
            Montant à partir duquel valider (FCFA)
          </label>
          <MoneyInput id="seuilValidation" name="montant" value={montant} onChange={setMontant} className={classeChamp(etat.erreur ?? undefined)} />
        </div>
      )}

      {etat.erreur && (
        <p role="alert" className="text-sm text-danger">
          {etat.erreur}
        </p>
      )}
      <button
        type="submit"
        disabled={enCours}
        className="h-11 cursor-pointer rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
      >
        {enCours ? "Enregistrement…" : "Enregistrer"}
      </button>
    </form>
  );
}
