"use client";

import { useActionState } from "react";
import { deposerReclamationNote, type EtatReclamationEtudiant } from "./reclamation-actions";

const ETAT_INITIAL: EtatReclamationEtudiant = { erreur: null, succes: null };

export default function ReclamationForm({ noteId }: { noteId: string }) {
  const [etat, action, enCours] = useActionState(deposerReclamationNote, ETAT_INITIAL);

  return (
    <form action={action} className="mt-3 space-y-3">
      <input type="hidden" name="noteId" value={noteId} />
      <label htmlFor={`reclamation-${noteId}`} className="block text-xs font-medium text-ink">
        Expliquez pourquoi vous demandez une vérification
      </label>
      <textarea
        id={`reclamation-${noteId}`}
        name="message"
        required
        minLength={10}
        maxLength={1000}
        rows={3}
        placeholder="Ex. Je pense qu’une réponse de ma copie n’a pas été prise en compte."
        className="w-full rounded-md border border-border bg-surface-100 px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:ring-4 focus-visible:ring-gold-100"
      />
      {etat.erreur && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-xs text-danger">
          {etat.erreur}
        </p>
      )}
      {etat.succes && (
        <p role="status" className="rounded-md bg-success-soft px-3 py-2 text-xs text-success">
          {etat.succes}
        </p>
      )}
      <button
        type="submit"
        disabled={enCours}
        className="min-h-10 cursor-pointer rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-wait disabled:opacity-60"
      >
        {enCours ? "Envoi…" : "Envoyer à l’administration"}
      </button>
    </form>
  );
}
