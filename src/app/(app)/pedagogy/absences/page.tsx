import Link from "next/link";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { PEDAGOGIE } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { formatDate } from "@/lib/format";
import { lienWhatsApp } from "@/lib/telephone";
import { LIBELLE_TYPE_SUIVI } from "@/lib/pedagogie";
import FollowUpForm from "../follow-up-form";

const PERIODES = [
  [14, "14 jours"],
  [30, "30 jours"],
  [90, "Trimestre"],
] as const;
const SEUILS = [2, 3, 5, 8] as const;

// Alertes d'absentéisme : étudiants inscrits dont le nombre d'absences dépasse le seuil sur la période
export default async function AbsencesPage({ searchParams }: { searchParams: Promise<{ jours?: string; seuil?: string }> }) {
  const { institut, db } = await exigerRole(...PEDAGOGIE);
  const p = await searchParams;
  const jours = PERIODES.some(([j]) => String(j) === p.jours) ? Number(p.jours) : 30;
  const seuil = SEUILS.some((s) => String(s) === p.seuil) ? Number(p.seuil) : 3;
  const depuis = new Date(dateDuJour().getTime() - jours * 86_400_000);

  // Absences et présences relevées par inscription active sur la période
  const [absences, releves] = await Promise.all([
    db.presence.groupBy({
      by: ["inscriptionId"],
      where: { statut: "ABSENT", seance: { date: { gte: depuis } }, inscription: { statut: "ACTIVE" } },
      _count: { _all: true },
    }),
    db.presence.groupBy({
      by: ["inscriptionId"],
      where: { seance: { date: { gte: depuis } }, inscription: { statut: "ACTIVE" } },
      _count: { _all: true },
    }),
  ]);
  const enAlerte = absences.filter((a) => a._count._all >= seuil).sort((a, b) => b._count._all - a._count._all);
  const totalParInscription = new Map(releves.map((r) => [r.inscriptionId, r._count._all]));

  const inscriptions = await db.inscription.findMany({
    where: { id: { in: enAlerte.map((a) => a.inscriptionId) } },
    select: {
      id: true,
      session: { select: { nom: true } },
      apprenant: {
        select: {
          id: true,
          prenom: true,
          nom: true,
          telephone: true,
          tuteurTelephone: true,
          suivis: {
            orderBy: { createdAt: "desc" },
            take: 10,
            select: { id: true, type: true, note: true, createdAt: true, creePar: { select: { utilisateur: { select: { nom: true } } } } },
          },
        },
      },
    },
  });
  const parId = new Map(inscriptions.map((i) => [i.id, i]));

  const lien = (j: number, s: number) => `/pedagogy/absences?jours=${j}&seuil=${s}`;
  const message = (prenom: string, nom: string, n: number) =>
    `Bonjour,\n\n${prenom} ${nom} a été absent(e) ${n} fois au cours des ${jours} derniers jours à ${institut.nom}. Merci de prendre contact avec le service pédagogique.\n\nCordialement,\nLe conseiller pédagogique`;

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-semibold lg:text-3xl">Alertes d&apos;absentéisme</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Étudiants inscrits avec au moins {seuil} absences sur les {jours} derniers jours (depuis le {formatDate(depuis)}).
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="font-medium">Période</span>
        {PERIODES.map(([j, l]) => (
          <Link
            key={j}
            href={lien(j, seuil)}
            aria-current={j === jours ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${j === jours ? "border-navy-900 bg-navy-900 text-white" : "border-border text-ink-muted hover:text-ink"}`}
          >
            {l}
          </Link>
        ))}
        <span className="ml-2 font-medium">À partir de</span>
        {SEUILS.map((s) => (
          <Link
            key={s}
            href={lien(jours, s)}
            aria-current={s === seuil ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${s === seuil ? "border-navy-900 bg-navy-900 text-white" : "border-border text-ink-muted hover:text-ink"}`}
          >
            {s} absences
          </Link>
        ))}
      </div>

      {enAlerte.length === 0 ? (
        <p className="mt-6 flex items-center gap-2 rounded-lg border border-border bg-surface-200 px-4 py-6 text-sm text-success">
          <CheckCircle2 size={18} aria-hidden="true" />
          Aucun étudiant au-dessus du seuil sur cette période.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)]">
          {enAlerte.map((a) => {
            const i = parId.get(a.inscriptionId);
            if (!i) return null;
            const total = totalParInscription.get(a.inscriptionId) ?? 0;
            const taux = total > 0 ? Math.round((a._count._all / total) * 100) : 0;
            const tel = i.apprenant.tuteurTelephone ?? i.apprenant.telephone;
            const dernier = i.apprenant.suivis[0];
            return (
              <li key={a.inscriptionId} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-56 flex-1">
                    <span className="font-medium">
                      {i.apprenant.prenom} {i.apprenant.nom}
                    </span>
                    <span className="ml-2 text-xs text-ink-muted">{i.session.nom}</span>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {dernier
                        ? `Dernier suivi le ${formatDate(dernier.createdAt)} (${LIBELLE_TYPE_SUIVI[dernier.type]}) : ${dernier.note}`
                        : "Aucun suivi enregistré"}
                    </p>
                  </div>
                  <span className="text-right">
                    <span className="block text-lg font-bold text-danger tabular-nums">{a._count._all}</span>
                    <span className="text-xs text-ink-muted">absences · {taux} %</span>
                  </span>
                  {tel && (
                    <a
                      href={`${lienWhatsApp(tel)}?text=${encodeURIComponent(message(i.apprenant.prenom, i.apprenant.nom, a._count._all))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-success hover:bg-surface-100"
                    >
                      <MessageCircle size={16} aria-hidden="true" />
                      Prévenir
                    </a>
                  )}
                  <FollowUpForm apprenantId={i.apprenant.id} />
                </div>
                {i.apprenant.suivis.length > 1 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-ink-muted">
                      Historique du suivi ({i.apprenant.suivis.length})
                    </summary>
                    <ul className="mt-1 space-y-1 border-l-2 border-border pl-3 text-xs">
                      {i.apprenant.suivis.map((sv) => (
                        <li key={sv.id}>
                          <span className="text-ink-muted">
                            {formatDate(sv.createdAt)} · {LIBELLE_TYPE_SUIVI[sv.type]}
                            {sv.creePar && ` · ${sv.creePar.utilisateur.nom}`} :
                          </span>{" "}
                          {sv.note}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-muted">
        « Prévenir » écrit au tuteur (à défaut, à l&apos;étudiant). Notez chaque action menée : l&apos;historique du suivi reste
        visible ici.
      </p>
    </div>
  );
}
