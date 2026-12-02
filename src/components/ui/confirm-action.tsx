"use client";

import { useActionState, useState, type ReactNode } from "react";
import { ETAT_ACTION_INITIAL, type EtatAction } from "@/lib/etat-action";

type ConfirmActionProps = {
  // Action serveur appelée après confirmation ; les champs cachés lui sont envoyés
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  champs: Record<string, string>;
  label: string; // texte du bouton, ex. « Supprimer »
  icone?: ReactNode;
  message: string; // explication affichée avant de confirmer
  labelConfirmer?: string;
  ton?: "danger" | "neutre";
  taille?: "normale" | "petite";
};

// Bouton en deux temps : un premier clic affiche l'avertissement, le second lance l'action.
// Pas de fenêtre « confirm() » du navigateur : tout reste dans la page.
export default function ConfirmAction({
  action,
  champs,
  label,
  icone,
  message,
  labelConfirmer = "Confirmer",
  ton = "danger",
  taille = "normale",
}: ConfirmActionProps) {
  const [etat, envoyer, enCours] = useActionState(action, ETAT_ACTION_INITIAL);
  const [ouvert, setOuvert] = useState(false);

  const hauteur = taille === "petite" ? "h-9 px-3 text-sm" : "h-11 px-4";
  const couleurBouton =
    ton === "danger"
      ? "border-danger/40 text-danger hover:bg-danger-soft"
      : "border-border text-ink hover:bg-surface-100";

  if (!ouvert) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-md border font-medium ${hauteur} ${couleurBouton}`}
        >
          {icone}
          {label}
        </button>
        {etat.erreur && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {etat.erreur}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      action={envoyer}
      className={`space-y-3 rounded-md border p-4 text-sm ${
        ton === "danger" ? "border-danger/40 bg-danger-soft" : "border-border bg-surface-100"
      }`}
    >
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      <p className={ton === "danger" ? "text-danger" : "text-ink"}>{message}</p>
      {etat.erreur && (
        <p role="alert" className="font-semibold text-danger">
          {etat.erreur}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={enCours}
          className={`inline-flex h-10 cursor-pointer items-center rounded-md px-4 font-medium text-white disabled:cursor-wait disabled:opacity-60 ${
            ton === "danger" ? "bg-danger hover:opacity-90" : "bg-navy-900 hover:opacity-90"
          }`}
        >
          {enCours ? "Un instant…" : labelConfirmer}
        </button>
        <button
          type="button"
          onClick={() => setOuvert(false)}
          className="inline-flex h-10 cursor-pointer items-center rounded-md border border-border bg-surface-200 px-4 font-medium text-ink hover:bg-surface-100"
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
