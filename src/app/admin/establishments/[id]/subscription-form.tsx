"use client";

import { useActionState, useEffect, useState } from "react";
import { annulerDerniereProlongation, enregistrerAbonnement, prolongerAbonnement } from "../../actions";
import ConfirmAction from "@/components/ui/confirm-action";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import { classeChamp } from "@/components/ui/field";

type Props = {
  institutId: string;
  abonnement: { offre: string; statut: string; debut: string; fin: string; montantMensuel: number | null } | null;
  tarifs: Record<string, number>; // tarif mensuel de chaque offre (FCFA)
  // Dernière prolongation encore annulable (texte prêt à afficher), ou null
  derniere: { libelle: string; retour: string } | null;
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

export default function SubscriptionForm({ institutId, abonnement, derniere, tarifs }: Props) {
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
      {/* Prolonger : toujours visible (sans abonnement, un abonnement Essentiel est créé à partir d'aujourd'hui) */}
      <div className="space-y-3 rounded-md bg-surface-100 p-4">
        <p className="text-sm font-medium">
          Prolonger la durée{" "}
          <span className="font-normal text-ink-muted">
            {abonnement
              ? `(à partir du ${new Date(abonnement.fin) > new Date() ? new Date(abonnement.fin).toLocaleDateString("fr-FR") : "jour même, l'abonnement étant échu"})`
              : "(crée un abonnement à partir d'aujourd'hui)"}
          </span>
        </p>
        <form action={prolonger} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="institutId" value={institutId} />
          {[1, 3, 6, 12].map((m) => (
            <button
              key={m}
              type="submit"
              name="mois"
              value={m}
              disabled={enProlong}
              className="h-9 cursor-pointer rounded-md border border-border bg-surface-200 px-3 text-sm font-medium hover:bg-surface-100 disabled:opacity-60"
            >
              + {m === 12 ? "1 an" : `${m} mois`}
            </button>
          ))}
        </form>
        <form action={prolonger} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="institutId" value={institutId} />
          <label htmlFor={`duree-${institutId}`} className="text-sm">
            Durée libre :
          </label>
          <input
            id={`duree-${institutId}`}
            name="duree"
            type="number"
            min={1}
            max={730}
            required
            placeholder="15"
            className={`${classeChamp()} w-24`}
          />
          <select name="unite" defaultValue="jours" aria-label="Unité" className={`${classeChamp()} w-28`}>
            <option value="jours">jours</option>
            <option value="mois">mois</option>
          </select>
          <button
            type="submit"
            name="sens"
            value="plus"
            disabled={enProlong}
            className="h-11 cursor-pointer rounded-md bg-action px-4 text-sm font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
          >
            {enProlong ? "…" : "Prolonger"}
          </button>
          {abonnement && (
            <button
              type="submit"
              name="sens"
              value="moins"
              disabled={enProlong}
              className="h-11 cursor-pointer rounded-md border border-danger/40 px-4 text-sm font-medium text-danger hover:bg-danger-soft disabled:opacity-60"
            >
              Retirer
            </button>
          )}
        </form>
        {derniere && (
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
            <p className="min-w-48 flex-1 text-xs text-ink-muted">Dernière prolongation : {derniere.libelle}</p>
            <ConfirmAction
              action={annulerDerniereProlongation}
              champs={{ institutId }}
              label="Annuler la dernière prolongation"
              message={`Annuler la prolongation (${derniere.libelle}) ? ${derniere.retour}`}
              labelConfirmer="Oui, annuler"
              taille="petite"
            />
          </div>
        )}
        {etatProlong.erreur && (
          <p role="alert" className="text-sm text-danger">
            {etatProlong.erreur}
          </p>
        )}
      </div>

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
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium">Prix mensuel négocié (FCFA)</span>
          <input
            type="text"
            inputMode="numeric"
            name="montantMensuel"
            defaultValue={abonnement?.montantMensuel ?? ""}
            placeholder={`Vide = tarif de l'offre (${(tarifs[abonnement?.offre ?? "ESSENTIEL"] ?? 0).toLocaleString("fr-FR")} FCFA)`}
            className={classeChamp()}
          />
          <span className="block text-xs text-ink-muted">
            À remplir seulement si ce client a un prix particulier (remise, offre de lancement…).
          </span>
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
