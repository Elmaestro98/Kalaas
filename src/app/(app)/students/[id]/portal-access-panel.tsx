"use client";

import Link from "next/link";
import { ShieldCheck, UserRoundX } from "lucide-react";
import { formatDate } from "@/lib/format";
import { revoquerAccesApprenant, revoquerCodeActivationApprenant } from "./portal-actions";

export default function PortalAccessPanel({
  apprenantId,
  acces,
  codeEnCours,
}: {
  apprenantId: string;
  acces: { email: string; activeLe: Date } | null;
  codeEnCours: boolean;
}) {
  return (
    <section className="mt-6 border-t border-border pt-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-gold-100 text-navy-900">
          <ShieldCheck size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-semibold">Espace étudiant</h2>
          {acces ? (
            <>
              <p className="mt-1 text-sm text-ink-muted">
                Compte activé avec <span className="font-medium text-ink">{acces.email}</span>.
              </p>
              <p className="mt-1 text-xs text-ink-muted">Activé le {formatDate(acces.activeLe)}.</p>
              <form
                action={revoquerAccesApprenant}
                onSubmit={(event) => {
                  if (!window.confirm("Retirer l'accès à l'espace étudiant ?")) {
                    event.preventDefault();
                  }
                }}
                className="mt-3"
              >
                <input type="hidden" name="apprenantId" value={apprenantId} />
                <button
                  type="submit"
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-danger/40 px-3 text-sm font-medium text-danger hover:bg-danger-soft"
                >
                  <UserRoundX size={15} aria-hidden="true" />
                  Retirer l&apos;accès
                </button>
              </form>
            </>
          ) : (
            <>
              {codeEnCours ? (
                <>
                  <p className="mt-1 text-sm text-ink-muted">
                    Un code est en attente. Il n&apos;est pas récupérable après sa création.
                  </p>
                  <form
                    action={revoquerCodeActivationApprenant}
                    onSubmit={(event) => {
                      if (!window.confirm("Annuler le code en attente ? Il ne pourra plus être utilisé.")) {
                        event.preventDefault();
                      }
                    }}
                    className="mt-3"
                  >
                    <input type="hidden" name="apprenantId" value={apprenantId} />
                    <button
                      type="submit"
                      className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-danger/40 px-3 text-sm font-medium text-danger hover:bg-danger-soft"
                    >
                      Annuler le code en attente
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm text-ink-muted">
                    Aucun compte étudiant n&apos;est encore rattaché à ce dossier.
                  </p>
                  <Link href="/students" className="mt-2 inline-flex text-sm font-semibold text-navy-700 hover:underline">
                    Gérer les codes étudiants en groupe
                  </Link>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
