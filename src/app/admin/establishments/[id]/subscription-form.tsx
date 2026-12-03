"use client";

import { useActionState, useEffect, useState } from "react";
import { enregistrerAbonnement, prolongerAbonnement } from "../../actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import { classeChamp } from "@/components/ui/field";

type Props = {
  institutId: string;
  abonnement: { offre: string; statut: string; debut: string; fin: string } | null;
};

const OFFRES = [
  ["ESSENTIEL", "Essentiel"],
  ["PRO", "Pro"],
  ["PREMIUM", "Premium"],
  ["CAMPUS", "Campus"],
] as const;
const STATUTS = [
  ["ESSAI", "Essai"],
  ["ACTIF", "Actif"],
  ["EXPIRE", "Expiré"],
  ["ANNULE", "Annulé"],
] as const;

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const dansUnMois = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
};

export default function SubscriptionForm({ institutId, abonnement }: Props) {
  const [etat, envoyer, enCours] = useActionState(enregistrerAbonnement, ETAT_ACTION_INITIAL);
  const [etatProlong, prolonger, enProlong] = useActionState(prolongerAbonnement, ETAT_ACTION_INITIAL);
  const [envoye, setEnvoye] = useState(false);

  // Petit message de confirmation après un enregistrement réussi
  useEffect(() => {
    if (!enCours && envoye && !etat.erreur) {
      const t = setTimeout(() => setEnvoye(false), 3000);
      return () => clearTimeout(t);
    }
  }, [enCours, envoye, etat.erreur]);

  return (
    <div className="space-y-5">
      {abonnement && (
        <form action={prolonger} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="institutId" value={institutId} />
          <span className="text-sm font-medium">Prolonger de :</span>
          {[1, 3, 6, 12].map((m) => (
            <button
              key={m}
              type="submit"
              name="mois"
              value={m}
              disabled={enProlong}
              className="h-9 cursor-pointer rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-100 disabled:opacity-60"
            >
              {m === 12 ? "1 an" : `${m} mois`}
            </button>
          ))}
          {etatProlong.erreur && (
            <p role="alert" className="w-full text-sm text-danger">
              {etatProlong.erreur}
            </p>
          )}
        </form>
      )}

      <form action={envoyer} onSubmit={() => setEnvoye(true)} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="institutId" value={institutId} />
        <label className="space-y-1 text-sm">
          <span className="font-medium">Offre</span>
          <select name="offre" defaultValue={abonnement?.offre ?? "ESSENTIEL"} className={classeChamp()}>
            {OFFRES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Statut</span>
          <select name="statut" defaultValue={abonnement?.statut ?? "ESSAI"} className={classeChamp()}>
            {STATUTS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Début</span>
          <input type="date" name="debut" required defaultValue={abonnement?.debut ?? aujourdhui()} className={classeChamp()} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Fin</span>
          <input type="date" name="fin" required defaultValue={abonnement?.fin ?? dansUnMois()} className={classeChamp()} />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            disabled={enCours}
            className="h-11 cursor-pointer rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
          >
            {enCours ? "Enregistrement…" : abonnement ? "Mettre à jour l'abonnement" : "Créer l'abonnement"}
          </button>
          {etat.erreur && (
            <p role="alert" className="text-sm text-danger">
              {etat.erreur}
            </p>
          )}
          {!etat.erreur && envoye && !enCours && <p className="text-sm text-success">Enregistré.</p>}
        </div>
        <p className="text-xs text-ink-muted sm:col-span-2">
          Changer d&apos;offre crée une nouvelle ligne d&apos;abonnement (l&apos;ancienne est gardée dans l&apos;historique).
        </p>
      </form>
    </div>
  );
}
