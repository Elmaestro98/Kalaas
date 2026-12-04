"use client";

import { useActionState, useState } from "react";
import { enregistrerTarifs } from "./actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import { classeChamp } from "@/components/ui/field";

const OFFRES = [
  ["ESSENTIEL", "Essentiel"],
  ["PRO", "Pro"],
  ["PREMIUM", "Premium"],
  ["CAMPUS", "Campus"],
] as const;

// Tarif mensuel de chaque offre Kalaas : sert au calcul du revenu (sauf client avec un prix négocié)
export default function TarifsForm({ tarifs }: { tarifs: Record<string, number> }) {
  const [etat, envoyer, enCours] = useActionState(enregistrerTarifs, ETAT_ACTION_INITIAL);
  const [envoye, setEnvoye] = useState(false);

  return (
    <form action={envoyer} onSubmit={() => setEnvoye(true)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-4">
        {OFFRES.map(([offre, label]) => (
          <label key={offre} className="space-y-1 text-sm">
            <span className="font-medium">{label}</span>
            <div className="flex items-center gap-2">
              <input
                name={offre}
                type="number"
                min={0}
                step={500}
                defaultValue={tarifs[offre] || ""}
                placeholder="0"
                className={classeChamp()}
              />
              <span className="text-xs whitespace-nowrap text-ink-muted">FCFA/mois</span>
            </div>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={enCours}
          className="h-10 cursor-pointer rounded-md bg-action px-4 text-sm font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
        >
          {enCours ? "Enregistrement…" : "Enregistrer les tarifs"}
        </button>
        {etat.erreur && (
          <p role="alert" className="text-sm text-danger">
            {etat.erreur}
          </p>
        )}
        {envoye && !enCours && !etat.erreur && <p className="text-sm text-success">Tarifs enregistrés.</p>}
      </div>
    </form>
  );
}
