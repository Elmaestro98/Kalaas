import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Hourglass } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { lireMois } from "@/lib/heures-donnees";
import { dateDuJour } from "@/lib/echeancier";
import { formatFcfa, formatNombre } from "@/lib/format";
import { depenseTotale, depensesParProjet, enRetard } from "@/lib/projets";
import PrintButton from "../../payments/[id]/print-button";

// Rapport de direction : une page par mois, pour le Directeur général et le Directeur
const formateurMois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] print:shadow-none">
      <h2 className="text-sm font-semibold tracking-wide text-gold-700 uppercase">{titre}</h2>
      <dl className="mt-3 divide-y divide-border text-sm">{children}</dl>
    </section>
  );
}

function Ligne({ label, valeur, ton }: { label: string; valeur: string; ton?: "danger" | "success" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={`font-semibold tabular-nums ${ton === "danger" ? "text-danger" : ton === "success" ? "text-success" : ""}`}>
        {valeur}
      </dd>
    </div>
  );
}

const pct = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")} %`;

export default async function DirectionReportPage({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const { institut, db } = await exigerRole("DIRECTEUR");
  const { debut, fin, cle } = lireMois((await searchParams).mois);
  const aujourdhui = dateDuJour();
  const periode = { gte: debut, lt: fin };
  const nonAnnule = { annulation: { is: null } };

  const [
    actifs,
    nouvelles,
    reinscriptions,
    abandons,
    encaisse,
    depenses,
    paie,
    retards,
    presences,
    absences,
    reclamations,
    evaluations,
    projets,
    demandes,
  ] = await Promise.all([
    db.inscription.count({ where: { statut: "ACTIVE" } }),
    db.inscription.count({ where: { type: "NOUVELLE", createdAt: periode } }),
    db.inscription.count({ where: { type: { not: "NOUVELLE" }, createdAt: periode } }),
    db.inscription.count({ where: { statut: "ABANDON", dateSortie: periode } }),
    db.paiement.aggregate({ where: { ...nonAnnule, date: periode }, _sum: { montant: true }, _count: true }),
    db.depense.aggregate({ where: { annuleeLe: null, statutValidation: "VALIDEE", date: periode }, _sum: { montant: true } }),
    db.vacation.aggregate({ where: { statut: "PAYEE", payeeLe: periode }, _sum: { montantNet: true } }),
    db.echeance.aggregate({
      where: { statut: { in: ["A_PAYER", "PARTIEL"] }, dateLimite: { lt: fin < aujourdhui ? fin : aujourdhui }, inscription: { statut: "ACTIVE" } },
      _sum: { montantDu: true, montantPaye: true },
      _count: true,
    }),
    db.presence.count({ where: { seance: { date: periode } } }),
    db.presence.count({ where: { statut: "ABSENT", seance: { date: periode } } }),
    db.reclamationNote.count({ where: { statut: { not: "CLOTUREE" } } }),
    db.evaluation.count({ where: { createdAt: periode } }),
    db.projet.findMany({ select: { id: true, statut: true, fin: true, budgetPrevu: true, budgetDepense: true } }),
    db.depense.aggregate({ where: { statutValidation: "EN_ATTENTE", annuleeLe: null }, _sum: { montant: true }, _count: true }),
  ]);

  const recettes = encaisse._sum.montant ?? 0;
  const sorties = (depenses._sum.montant ?? 0) + (paie._sum.montantNet ?? 0);
  const solde = recettes - sorties;
  const resteDu = (retards._sum.montantDu ?? 0) - (retards._sum.montantPaye ?? 0);
  const projetsActifs = projets.filter((p) => p.statut === "EN_COURS" || p.statut === "A_LANCER");
  const rattachees = await depensesParProjet(db, projetsActifs.map((p) => p.id));

  const precedent = `${debut.getUTCMonth() === 0 ? debut.getUTCFullYear() - 1 : debut.getUTCFullYear()}-${String(((debut.getUTCMonth() + 11) % 12) + 1).padStart(2, "0")}`;
  const suivant = `${fin.getUTCFullYear()}-${String(fin.getUTCMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/reports" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink print:hidden">
        <ArrowLeft size={16} aria-hidden="true" />
        Rapports
      </Link>

      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <p className="text-xs font-semibold tracking-[0.14em] text-gold-700 uppercase">Rapport de direction</p>
          <h1 className="mt-1 text-2xl font-semibold capitalize lg:text-3xl">{formateurMois.format(debut)}</h1>
          <p className="mt-1 text-sm text-ink-muted">{institut.nom}</p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <Link
            href={`/reports/direction?mois=${precedent}`}
            aria-label="Mois précédent"
            className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </Link>
          <Link
            href={`/reports/direction?mois=${suivant}`}
            aria-label="Mois suivant"
            className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
          <PrintButton />
        </div>
      </div>

      {demandes._count > 0 && (
        <Link
          href="/expenses"
          className="mt-5 flex items-center gap-2 rounded-md bg-warning-soft px-4 py-3 text-sm text-warning hover:underline print:hidden"
        >
          <Hourglass size={16} aria-hidden="true" />
          {demandes._count} demande{demandes._count > 1 ? "s" : ""} de dépense en attente de validation (
          {formatFcfa(demandes._sum.montant ?? 0)})
        </Link>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Bloc titre="Effectifs">
          <Ligne label="Inscrits actifs (aujourd'hui)" valeur={formatNombre(actifs)} />
          <Ligne label="Nouvelles inscriptions" valeur={formatNombre(nouvelles)} />
          <Ligne label="Réinscriptions" valeur={formatNombre(reinscriptions)} />
          <Ligne label="Abandons" valeur={formatNombre(abandons)} ton={abandons > 0 ? "danger" : undefined} />
        </Bloc>

        <Bloc titre="Finances du mois">
          <Ligne label={`Encaissements (${encaisse._count} paiements)`} valeur={formatFcfa(recettes)} />
          <Ligne label="Dépenses validées" valeur={formatFcfa(depenses._sum.montant ?? 0)} />
          <Ligne label="Paie des vacataires" valeur={formatFcfa(paie._sum.montantNet ?? 0)} />
          <Ligne label="Solde du mois" valeur={formatFcfa(solde)} ton={solde < 0 ? "danger" : "success"} />
        </Bloc>

        <Bloc titre="Impayés">
          <Ligne label="Échéances en retard (inscriptions actives)" valeur={formatNombre(retards._count)} />
          <Ligne label="Reste à recouvrer" valeur={formatFcfa(resteDu)} ton={resteDu > 0 ? "danger" : undefined} />
        </Bloc>

        <Bloc titre="Pédagogie et assiduité">
          <Ligne label="Taux d'absence" valeur={presences > 0 ? pct((absences / presences) * 100) : "—"} />
          <Ligne label="Présences relevées" valeur={formatNombre(presences)} />
          <Ligne label="Évaluations créées" valeur={formatNombre(evaluations)} />
          <Ligne label="Réclamations de notes ouvertes" valeur={formatNombre(reclamations)} />
        </Bloc>

        <Bloc titre="Projets">
          <Ligne label="Projets actifs" valeur={formatNombre(projetsActifs.length)} />
          <Ligne
            label="Projets en retard"
            valeur={formatNombre(projets.filter((p) => enRetard(p, aujourdhui)).length)}
            ton={projets.some((p) => enRetard(p, aujourdhui)) ? "danger" : undefined}
          />
          <Ligne label="Budget des projets actifs" valeur={formatFcfa(projetsActifs.reduce((s, p) => s + p.budgetPrevu, 0))} />
          <Ligne label="Déjà dépensé" valeur={formatFcfa(projetsActifs.reduce((s, p) => s + depenseTotale(p, rattachees), 0))} />
        </Bloc>
      </div>

      <p className="mt-4 text-xs text-ink-muted">
        Période : {cle}. Les dépenses en attente ou refusées ne sont pas comptées. Le reste à recouvrer porte sur les
        échéances arrivées à terme avant la fin du mois.
      </p>
    </div>
  );
}
