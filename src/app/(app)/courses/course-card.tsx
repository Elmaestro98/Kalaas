import Link from "next/link";
import { Download, Pencil } from "lucide-react";
import { formatNombre } from "@/lib/format";
import { repartirMontant } from "@/lib/echeancier";
import { CYCLES, aDesNiveaux, codeNiveau, estSante, estScolaire, type Cycle } from "@/lib/lmd";
import Badge from "@/components/ui/badge";

type CourseCardProps = {
  id: string;
  intitule: string;
  cycle: Cycle;
  niveau: number | null;
  dureeMois: number;
  fraisInscription: number;
  prixTotal: number;
  nbMensualites: number;
  nbSessions: number;
  nbMatieres: number;
  modifiable?: boolean; // faux : pas de lien Modifier ni Ouvrir une session (consultation)
};

export default function CourseCard({
  id,
  intitule,
  cycle,
  niveau,
  dureeMois,
  fraisInscription,
  prixTotal,
  nbMensualites,
  nbSessions,
  modifiable = true,
  nbMatieres,
}: CourseCardProps) {
  const total = fraisInscription + prixTotal;
  const [mensualite = 0] = repartirMontant(prixTotal, nbMensualites);

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-raised)]">
      <div className="h-1 bg-gold-500" aria-hidden="true" />

      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-semibold leading-snug">
            <Link href={`/courses/${id}`} className="text-ink hover:underline">
              {intitule}
            </Link>
          </h2>
          {modifiable && (
          <Link
            href={`/courses/${id}/edit`}
            aria-label={`Modifier ${intitule}`}
            title="Modifier"
            className="ml-auto inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-100 hover:text-ink"
          >
            <Pencil size={16} aria-hidden="true" />
          </Link>
          )}
          {aDesNiveaux(cycle) ? (
            <Badge ton={CYCLES[cycle].ton}>{codeNiveau(cycle, niveau)}</Badge>
          ) : (
            <span className="shrink-0 rounded-full bg-surface-100 px-2.5 py-0.5 text-xs font-medium text-ink-muted">
              {dureeMois} mois
            </span>
          )}
        </div>

        <div>
          <p className="text-xs text-ink-muted">{aDesNiveaux(cycle) ? "Coût annuel" : "Coût total"}</p>
          <p className="whitespace-nowrap">
            <span className="text-2xl font-bold tabular-nums">{formatNombre(total)}</span>{" "}
            <span className="text-sm text-ink-muted">FCFA</span>
          </p>

          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Inscription (une fois)</dt>
              <dd className="font-medium tabular-nums">
                {fraisInscription > 0 ? `${formatNombre(fraisInscription)} FCFA` : "Gratuite"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Mensualités</dt>
              <dd className="font-medium tabular-nums">
                {nbMensualites} × {formatNombre(mensualite)} FCFA
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-sm">
          <Link href={`/courses/${id}`} className="font-semibold">
            Programme · {nbMatieres} matière{nbMatieres > 1 ? "s" : ""}
          </Link>
          {modifiable ? (
            <Link href={`/courses/sessions/new?formation=${id}`} className="text-ink-muted hover:text-ink">
              {nbSessions} {estScolaire(cycle) ? "classe" : estSante(cycle) ? "cohorte" : "session"}
              {nbSessions > 1 ? "s" : ""} · ouvrir →
            </Link>
          ) : (
            <span className="text-ink-muted">
              {nbSessions} {estScolaire(cycle) ? "classe" : estSante(cycle) ? "cohorte" : "session"}
              {nbSessions > 1 ? "s" : ""}
            </span>
          )}
        </div>
        <Link
          href={`/courses/${encodeURIComponent(id)}/students/export`}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-medium text-ink hover:bg-surface-100"
        >
          <Download size={16} aria-hidden="true" />
          Exporter les inscrits
        </Link>
      </div>
    </article>
  );
}
