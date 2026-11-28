"use client";

import { useActionState } from "react";
import { repondreAReclamation } from "./actions";

const ETAT_INITIAL = { erreur: null, succes: null };

export default function ProfessorReplyForm({ reclamationId }: { reclamationId: string }) {
  const [etat, action, enCours] = useActionState(repondreAReclamation, ETAT_INITIAL);

  return (
    <form action={action} className="mt-4 space-y-3 border-t border-border pt-4">
      <input type="hidden" name="reclamationId" value={reclamationId} />
      <label htmlFor={`reponse-${reclamationId}`} className="block text-sm font-medium">
        Votre analyse pour l’administration
      </label>
      <textarea
        id={`reponse-${reclamationId}`}
        name="reponse"
        required
        minLength={10}
        maxLength={2000}
        rows={4}
        placeholder="Expliquez votre vérification et indiquez si une correction vous semble justifiée."
        className="w-full rounded-md border border-border bg-surface-100 px-3 py-2 text-sm focus-visible:ring-4 focus-visible:ring-gold-100"
      />
      {etat.erreur && <p role="alert" className="text-sm text-danger">{etat.erreur}</p>}
      {etat.succes && <p role="status" className="text-sm text-success">{etat.succes}</p>}
      <button
        type="submit"
        disabled={enCours}
        className="min-h-10 cursor-pointer rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
      >
        {enCours ? "Envoi…" : "Transmettre ma réponse"}
      </button>
    </form>
  );
}
