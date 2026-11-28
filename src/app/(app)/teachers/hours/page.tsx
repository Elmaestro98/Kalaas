import Link from "next/link";
import { AlertTriangle, ArrowLeft, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { formatFcfa } from "@/lib/format";
import { STATUT_ENSEIGNANT } from "@/lib/enseignants";
import { etatDesHeures, lireMois } from "@/lib/heures-donnees";
import Badge from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { formatHeure } from "@/lib/emploi-du-temps";
import { dateIso } from "@/lib/presences";
import { AnnulerPointageForm, RegulariserPointageForm } from "./pointage-admin-forms";

type HoursPageProps = {
  searchParams: Promise<{ mois?: string }>;
};

const formateurMois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

function cleMois(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function HoursPage({ searchParams }: HoursPageProps) {
  const { db } = await exigerRole("DIRECTEUR");
  const { mois } = await searchParams;
  const { debut, fin, cle } = lireMois(mois);

  const lignes = await etatDesHeures(db, debut, fin);
  const totalHeures = Math.round(lignes.reduce((s, l) => s + l.heures, 0) * 10) / 10;
  const totalMontant = lignes.reduce((s, l) => s + (l.montant ?? 0), 0);
  const totalSansPointage = lignes.reduce((s, l) => s + l.coursSansPointage, 0);

  const precedent = cleMois(new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() - 1, 1)));
  const suivant = cleMois(fin);
  const libelle = formateurMois.format(debut);

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/teachers" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" />
        Professeurs
      </Link>

      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <h1 className="text-2xl font-semibold lg:text-3xl">État des heures</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Heures rémunérées = cours confirmés par le professeur ou régularisés par la direction, × tarif horaire.
          </p>
        </div>
        <a
          href={`/teachers/hours/export?mois=${cle}`}
          download
          className="flex h-11 items-center gap-2 rounded-md bg-gold-500 px-4 font-medium text-navy-900 hover:opacity-90"
        >
          <Download size={18} aria-hidden="true" />
          Exporter Excel
        </a>
      </div>

      <div className="mt-6 flex items-center gap-2">
        <Link
          href={`/teachers/hours?mois=${precedent}`}
          aria-label="Mois précédent"
          className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </Link>
        <p className="flex-1 text-center font-semibold capitalize">{libelle}</p>
        <Link
          href={`/teachers/hours?mois=${suivant}`}
          aria-label="Mois suivant"
          className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg bg-navy-900 p-5 text-white">
          <p className="text-sm text-white/70">Heures réalisées</p>
          <p className="mt-1 text-3xl font-bold text-gold-500 tabular-nums">{totalHeures} h</p>
        </div>
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Montant à payer</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{formatFcfa(totalMontant)}</p>
          <p className="mt-1 text-xs text-ink-muted">professeurs avec un tarif horaire</p>
        </div>
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Pointages manquants</p>
          <p className={`mt-1 text-3xl font-bold tabular-nums ${totalSansPointage ? "text-warning" : ""}`}>{totalSansPointage}</p>
          <p className="mt-1 text-xs text-ink-muted">non comptés avant régularisation</p>
        </div>
      </div>

      {lignes.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-border bg-surface-200 p-8 text-center text-sm text-ink-muted">
          Aucun professeur.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {lignes.map((l) => (
            <li key={l.enseignantId} className="rounded-lg border border-border bg-surface-200 p-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-44 flex-1">
                  <div className="flex items-center gap-2">
                    <Link href={`/teachers/${l.enseignantId}`} className="font-semibold text-ink hover:underline">
                      {l.nom}
                    </Link>
                    <Badge ton={STATUT_ENSEIGNANT[l.statut].ton}>{STATUT_ENSEIGNANT[l.statut].label}</Badge>
                  </div>
                  <p className="text-xs text-ink-muted">
                    {l.coursFaits} cours faits · {l.tarifHoraire ? `${formatFcfa(l.tarifHoraire)} / h` : "pas de tarif horaire"}
                  </p>
                </div>
                {l.coursSansPointage > 0 && (
                  <span className="flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning">
                    <AlertTriangle size={14} aria-hidden="true" />
                    {l.coursSansPointage} sans pointage
                  </span>
                )}
                <span className="w-20 text-right font-semibold tabular-nums">{l.heures} h</span>
                <span className="w-32 text-right text-lg font-bold tabular-nums">
                  {l.montant !== null ? formatFcfa(l.montant) : "—"}
                </span>
              </div>
              {(l.coursManquants.length > 0 || l.pointages.length > 0) && (
                <details className="mt-3 border-t border-border pt-3">
                  <summary className="cursor-pointer text-sm font-medium text-ink">
                    Détail des pointages · {l.coursFaits} confirmé{l.coursFaits > 1 ? "s" : ""} ·{" "}
                    {l.coursSansPointage} à régulariser
                  </summary>
                  {l.coursManquants.length > 0 && (
                    <div className="mt-3 space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-warning">Cours terminés sans pointage</h3>
                      {l.coursManquants.map((cours) => (
                        <div key={`${cours.creneauId}-${cours.date.toISOString()}`} className="rounded-md border border-warning/30 bg-warning-soft/40 p-3">
                          <p className="text-sm font-medium">{cours.matiere} · {cours.classe}</p>
                          <p className="mt-1 text-xs text-ink-muted">
                            {formatDate(cours.date)} · {formatHeure(cours.heureDebut)}–{formatHeure(cours.heureFin)}
                          </p>
                          <RegulariserPointageForm creneauId={cours.creneauId} date={dateIso(cours.date)} />
                        </div>
                      ))}
                    </div>
                  )}
                  {l.pointages.length > 0 && (
                    <div className="mt-4 space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Pointages pris en compte</h3>
                      {l.pointages.map((pointage) => (
                        <div key={pointage.id} className="rounded-md border border-border bg-surface-100 p-3">
                          <p className="text-sm font-medium">{pointage.matiere} · {pointage.classe}</p>
                          <p className="mt-1 text-xs text-ink-muted">
                            {formatDate(pointage.date)} · {Math.floor(pointage.minutes / 60)} h {String(pointage.minutes % 60).padStart(2, "0")} ·{" "}
                            {pointage.origine === "PROFESSEUR"
                              ? `confirmé par ${pointage.pointePar}`
                              : pointage.origine === "ADMINISTRATION"
                                ? `régularisé par ${pointage.pointePar}`
                                : "repris d'un appel antérieur"}
                          </p>
                          {pointage.origine !== "APPEL_HISTORIQUE" && (
                            <p className="mt-1 text-xs text-ink-muted">
                              Confirmation à{" "}
                              {new Intl.DateTimeFormat("fr-FR", {
                                hour: "2-digit",
                                minute: "2-digit",
                                timeZone: "Africa/Dakar",
                              }).format(pointage.pointeLe)}
                            </p>
                          )}
                          {pointage.motifCorrection && (
                            <p className="mt-1 text-xs text-ink-muted">Motif : {pointage.motifCorrection}</p>
                          )}
                          {pointage.origine !== "APPEL_HISTORIQUE" && (
                            <AnnulerPointageForm pointageId={pointage.id} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </details>
              )}
              {l.detail.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-border pt-3 text-xs text-ink-muted">
                  {l.detail.map((d) => (
                    <li key={`${d.classe}-${d.matiere}`} className="flex justify-between gap-3">
                      <span className="truncate">
                        {d.matiere} · {d.classe}
                      </span>
                      <span className="shrink-0 tabular-nums">{d.heures} h</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-xs text-ink-muted">
        Seuls les cours pointés par le professeur ou régularisés par la direction sont rémunérés. Les appels antérieurs à cette mise à jour sont conservés comme historique. Les pointages ne peuvent plus être modifiés après validation d&apos;un bulletin.
      </p>
    </div>
  );
}
