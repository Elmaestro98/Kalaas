import Link from "next/link";
import type { CSSProperties } from "react";
import { CheckCircle2 } from "lucide-react";
import { MOTIFS, chargerATraiter, type MotifATraiter } from "@/lib/plateforme-a-traiter";
import Badge from "@/components/ui/badge";
import RelanceButtons from "./relance-buttons";

// Couleur du liseré d'urgence de chaque motif
const URGENCE: Record<MotifATraiter, string> = {
  EXPIRE_UTILISE: "var(--danger)",
  FIN_PROCHE: "var(--warning)",
  DECROCHE: "var(--warning)",
  DEMARRAGE: "var(--info)",
};

// « Relancé aujourd'hui », « Relancé il y a 3 j »
function relanceLe(d: Date) {
  const jours = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  return jours <= 0 ? "Relancé aujourd'hui" : jours === 1 ? "Relancé hier" : `Relancé il y a ${jours} j`;
}

// File « À traiter aujourd'hui » : en tête du tableau de bord de la console
export default async function ATraiter() {
  const elements = await chargerATraiter();
  const compte = (m: MotifATraiter) => elements.filter((e) => e.motif === m).length;

  return (
    <section className="mt-6 overflow-hidden rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 py-4">
        <h2 className="flex items-baseline gap-2 text-[0.95rem] font-semibold">
          À traiter aujourd&apos;hui
          <span className="chiffre rounded-sm bg-navy-900 px-1.5 py-0.5 text-xs text-white">{elements.length}</span>
        </h2>
        <ul className="flex flex-wrap gap-2 sm:ml-auto">
          {(Object.keys(MOTIFS) as MotifATraiter[]).map((m) =>
            compte(m) > 0 ? (
              <li key={m}>
                <Badge ton={MOTIFS[m].ton}>
                  {MOTIFS[m].label} · {compte(m)}
                </Badge>
              </li>
            ) : null,
          )}
        </ul>
      </div>

      {elements.length === 0 ? (
        <p className="flex items-center gap-2 px-5 py-6 text-sm text-success">
          <CheckCircle2 size={18} aria-hidden="true" />
          Rien à traiter : tous vos clients sont à jour.
        </p>
      ) : (
        <ul className="file-urgence divide-y divide-border">
          {elements.map((e) => (
            <li
              key={e.institutId}
              style={{ "--urgence": URGENCE[e.motif] } as CSSProperties}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 pr-5 pl-6"
            >
              <div className="min-w-56 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/admin/establishments/${e.institutId}`} className="font-medium text-ink hover:underline">
                    {e.nom}
                  </Link>
                  <span className="text-xs font-medium" style={{ color: URGENCE[e.motif] }}>
                    {MOTIFS[e.motif].label}
                  </span>
                  {e.derniereRelance && (
                    <span className="rounded-sm bg-surface-100 px-1.5 py-0.5 text-[0.7rem] text-ink-muted">
                      {relanceLe(e.derniereRelance)}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {e.detail}
                  {e.directeur && ` · ${e.directeur.nom}`}
                  {e.telephone && (
                    <>
                      {" · "}
                      <span className="chiffre">{e.telephone}</span>
                    </>
                  )}
                </p>
              </div>
              <RelanceButtons institutId={e.institutId} motif={e.motif} whatsapp={e.whatsapp} email={e.email} />
              <Link
                href={`/admin/establishments/${e.institutId}`}
                className="inline-flex h-9 items-center rounded-md bg-action px-3 text-sm font-medium text-on-action hover:bg-action-hover"
              >
                {e.motif === "FIN_PROCHE" || e.motif === "EXPIRE_UTILISE" ? "Prolonger" : "Ouvrir"}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="border-t border-border bg-surface-100/60 px-5 py-2.5 text-xs text-ink-muted">
        WhatsApp et E-mail ouvrent un message déjà rédigé selon la situation, modifiable avant l&apos;envoi. Un client
        relancé il y a moins de 3 jours passe en fin de liste.
      </p>
    </section>
  );
}
