"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { ajouterPiece, utiliserListeConseillee } from "./actions";
import { ETAT_ACTION_INITIAL } from "@/lib/etat-action";
import { classeChamp } from "@/components/ui/field";

// Ajout d'une pièce à la liste attendue
export function AjoutPiece() {
  const [etat, envoyer, enCours] = useActionState(ajouterPiece, ETAT_ACTION_INITIAL);
  return (
    <form action={envoyer} className="space-y-2">
      <div className="flex gap-2">
        <label htmlFor="piece-intitule" className="sr-only">
          Nouvelle pièce
        </label>
        <input id="piece-intitule" name="intitule" required maxLength={80} placeholder="Ex. Attestation de bourse" className={classeChamp()} />
        <button
          type="submit"
          disabled={enCours}
          aria-label="Ajouter la pièce"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md bg-action text-on-action hover:bg-action-hover disabled:opacity-60"
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="obligatoire" value="non" />
        Pièce facultative (ne rend pas le dossier incomplet)
      </label>
      {etat.erreur && (
        <p role="alert" className="text-sm text-danger">
          {etat.erreur}
        </p>
      )}
    </form>
  );
}

// Premier paramétrage en un clic
export function ListeConseillee() {
  const [, envoyer, enCours] = useActionState(utiliserListeConseillee, ETAT_ACTION_INITIAL);
  return (
    <form action={envoyer}>
      <button
        type="submit"
        disabled={enCours}
        className="h-11 cursor-pointer rounded-md bg-action px-4 font-medium text-on-action hover:bg-action-hover disabled:opacity-60"
      >
        Utiliser la liste conseillée
      </button>
    </form>
  );
}
