"use client";

import { useActionState } from "react";
import { activerAccesApprenant } from "../(app)/students/[id]/portal-actions";

export default function ActivationForm() {
  const [etat, action, enCours] = useActionState(activerAccesApprenant, { erreur: null });

  return (
    <form action={action} className="mt-6 space-y-4">
      <div>
        <label htmlFor="code-activation" className="mb-1.5 block text-sm font-medium">
          Code remis par l&apos;établissement
        </label>
        <input
          id="code-activation"
          name="code"
          type="text"
          required
          minLength={20}
          maxLength={24}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Ex. 1A2B-3C4D-5E6F-7A8B-9C0D"
          className="h-12 w-full rounded-md border border-border bg-surface-100 px-4 font-mono text-lg tracking-wider text-ink placeholder:text-sm placeholder:tracking-normal placeholder:text-ink-muted focus-visible:ring-4 focus-visible:ring-gold-100"
        />
      </div>
      {etat.erreur && (
        <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">
          {etat.erreur}
        </p>
      )}
      <button
        type="submit"
        disabled={enCours}
        className="h-12 w-full cursor-pointer rounded-md bg-navy-900 px-5 font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
      >
        {enCours ? "Activation…" : "Activer mon espace"}
      </button>
    </form>
  );
}
