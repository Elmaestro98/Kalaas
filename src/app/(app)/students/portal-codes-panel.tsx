"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, Printer, RotateCcw } from "lucide-react";
import {
  emettreCodesLotApprenants,
  type ResultatCodesLot,
} from "./[id]/portal-actions";

const etatInitial: ResultatCodesLot = { erreur: null, succes: null, codes: [] };

export default function PortalCodesPanel({ nbEligibles }: { nbEligibles: number }) {
  const [etat, action, enCours] = useActionState(emettreCodesLotApprenants, etatInitial);
  const [copie, setCopie] = useState<string | null>(null);

  async function copierListe() {
    const contenu = [
      "Matricule\tApprenant\tCode d'activation",
      ...etat.codes.map(
        (ligne) =>
          `${ligne.matricule ?? ""}\t${ligne.nom}\t${ligne.code.match(/.{1,4}/g)?.join("-")}`,
      ),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(contenu);
      setCopie("Liste copiée.");
    } catch {
      setCopie("Copie indisponible. Imprimez la liste ou recopiez les codes.");
    }
  }

  return (
    <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-gold-100 text-navy-900">
          <KeyRound size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-navy-900">Codes d&apos;accès étudiant</h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-muted">
            Une génération groupée crée un code différent pour chaque apprenant inscrit et actif sans accès ni code
            en attente. Chaque code est à usage unique, expire dans 7 jours et ne s&apos;affiche qu&apos;une seule fois.
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form
          action={action}
          onSubmit={(event) => {
            if (
              !window.confirm(
                `Créer un code personnel pour chacun des ${nbEligibles} apprenants éligibles ? Les codes seront visibles une seule fois sur cet écran.`,
              )
            ) {
              event.preventDefault();
            }
          }}
        >
          <button
            type="submit"
            disabled={enCours || nbEligibles === 0}
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md bg-navy-900 px-4 font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <KeyRound size={17} aria-hidden="true" />
            {enCours ? "Génération…" : `Générer ${nbEligibles} code${nbEligibles === 1 ? "" : "s"}`}
          </button>
        </form>
        {etat.codes.length > 0 && (
          <>
            <button
              type="button"
              onClick={copierListe}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-4 text-sm font-medium hover:bg-surface-100"
            >
              {copie === "Liste copiée." ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              {copie === "Liste copiée." ? "Liste copiée" : "Copier la liste"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-4 text-sm font-medium hover:bg-surface-100"
            >
              <Printer size={16} aria-hidden="true" />
              Imprimer
            </button>
          </>
        )}
      </div>
      {copie && (
        <p role="status" className={`mt-2 text-xs ${copie === "Liste copiée." ? "text-success" : "text-danger"}`}>
          {copie}
        </p>
      )}

      {etat.erreur && (
        <p role="alert" className="mt-4 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger">
          {etat.erreur}
        </p>
      )}
      {etat.succes && (
        <p role="status" className="mt-4 rounded-md bg-success-soft px-4 py-3 text-sm text-success">
          {etat.succes}
        </p>
      )}
      {etat.codes.length > 0 && (
        <div className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">À remettre individuellement aux apprenants</p>
            <p className="text-xs text-danger">
              Ne partagez pas cette liste en groupe. Elle disparaît si vous quittez ou actualisez la page.
            </p>
          </div>
          <div className="max-h-[32rem] overflow-auto rounded-md border border-border">
            <table className="w-full min-w-[35rem] text-left text-sm">
              <thead className="sticky top-0 bg-surface-100 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">Matricule</th>
                  <th scope="col" className="px-3 py-2">Apprenant</th>
                  <th scope="col" className="px-3 py-2">Code personnel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {etat.codes.map((ligne) => (
                  <tr key={ligne.apprenantId}>
                    <td className="px-3 py-2 font-mono text-xs">{ligne.matricule ?? "—"}</td>
                    <td className="px-3 py-2 font-medium">{ligne.nom}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold tracking-wider text-navy-900">
                      {ligne.code.match(/.{1,4}/g)?.join("-")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form action={action} className="mt-4 print:hidden">
            <button
              type="submit"
              disabled={enCours}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-100 disabled:opacity-60"
            >
              <RotateCcw size={15} aria-hidden="true" />
              {enCours ? "Génération…" : "Générer les codes des prochains apprenants"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
