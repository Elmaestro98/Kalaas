import Link from "next/link";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { PEDAGOGIE } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { lienWhatsApp, normaliserTelephone } from "@/lib/telephone";
import Badge from "@/components/ui/badge";

type Ligne = {
  cle: string;
  session: string;
  matiere: string;
  enseignant: { nom: string; telephone: string | null };
  inscrits: number;
  evaluations: number;
  verrouillees: number;
  notes: number;
  attendues: number;
};

// Suivi de la saisie des notes : par professeur, matière et session en cours (d'après les affectations)
export default async function GradingFollowUpPage({ searchParams }: { searchParams: Promise<{ filtre?: string }> }) {
  const { institut, db } = await exigerRole(...PEDAGOGIE);
  const { filtre = "retard" } = await searchParams;
  const aujourdhui = dateDuJour();

  const sessions = await db.session.findMany({
    where: { archiveLe: null, dateDebut: { lte: aujourdhui }, dateFin: { gte: aujourdhui } },
    select: { id: true, nom: true, _count: { select: { inscriptions: { where: { statut: "ACTIVE" } } } } },
  });
  const sessionIds = sessions.map((s) => s.id);

  const [affectations, evaluations] = await Promise.all([
    db.affectation.findMany({
      where: { sessionId: { in: sessionIds }, matiereId: { not: null } },
      select: {
        sessionId: true,
        matiereId: true,
        matiere: true,
        matiereRef: { select: { intitule: true } },
        enseignant: { select: { prenom: true, nom: true, telephone: true } },
      },
    }),
    db.evaluation.findMany({
      where: { sessionId: { in: sessionIds } },
      select: {
        sessionId: true,
        matiereId: true,
        verrouillee: true,
        _count: { select: { notes: { where: { inscription: { statut: "ACTIVE" } } } } },
      },
    }),
  ]);

  const parSession = new Map(sessions.map((s) => [s.id, s]));
  const lignes: Ligne[] = affectations.map((a) => {
    const session = parSession.get(a.sessionId)!;
    const evs = evaluations.filter((e) => e.sessionId === a.sessionId && e.matiereId === a.matiereId);
    const inscrits = session._count.inscriptions;
    return {
      cle: `${a.sessionId}|${a.matiereId}|${a.enseignant.nom}`,
      session: session.nom,
      matiere: a.matiereRef?.intitule ?? a.matiere,
      enseignant: { nom: `${a.enseignant.prenom} ${a.enseignant.nom}`, telephone: a.enseignant.telephone },
      inscrits,
      evaluations: evs.length,
      verrouillees: evs.filter((e) => e.verrouillee).length,
      notes: evs.reduce((s, e) => s + e._count.notes, 0),
      attendues: evs.length * inscrits,
    };
  });

  const complet = (l: Ligne) => l.evaluations > 0 && l.notes >= l.attendues;
  const visibles = (filtre === "tout" ? lignes : lignes.filter((l) => !complet(l))).sort(
    (a, b) => a.evaluations - b.evaluations || a.notes / Math.max(1, a.attendues) - b.notes / Math.max(1, b.attendues),
  );
  const sansEvaluation = lignes.filter((l) => l.evaluations === 0).length;

  const relance = (l: Ligne) =>
    `Bonjour ${l.enseignant.nom},\n\n${
      l.evaluations === 0
        ? `Aucune évaluation n'est encore enregistrée en ${l.matiere} (${l.session}).`
        : `Les notes de ${l.matiere} (${l.session}) sont incomplètes : ${l.notes} saisies sur ${l.attendues}.`
    } Merci de les saisir dans Kalaas dès que possible.\n\nCordialement,\nLe conseiller pédagogique · ${institut.nom}`;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-semibold lg:text-3xl">Saisie des notes</h1>
      <p className="mt-1 text-sm text-ink-muted">
        {lignes.length} cours affecté{lignes.length > 1 ? "s" : ""} dans les sessions en cours · {sansEvaluation} sans
        aucune évaluation
      </p>

      <nav aria-label="Filtre" className="mt-4 flex gap-2 text-sm">
        {(
          [
            ["retard", "À relancer"],
            ["tout", "Tous les cours"],
          ] as const
        ).map(([v, l]) => (
          <Link
            key={v}
            href={`/pedagogy/grading?filtre=${v}`}
            aria-current={filtre === v ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${filtre === v ? "border-navy-900 bg-navy-900 text-white" : "border-border text-ink-muted hover:text-ink"}`}
          >
            {l}
          </Link>
        ))}
      </nav>

      {lignes.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-border bg-surface-200 px-4 py-8 text-center text-sm text-ink-muted">
          Aucun professeur n&apos;est affecté à une matière dans les sessions en cours (Emplois du temps → affectations).
        </p>
      ) : visibles.length === 0 ? (
        <p className="mt-6 flex items-center gap-2 rounded-lg border border-border bg-surface-200 px-4 py-6 text-sm text-success">
          <CheckCircle2 size={18} aria-hidden="true" />
          Toutes les notes attendues sont saisies.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[48rem] text-sm">
            <thead className="border-b border-border bg-surface-100 text-left text-xs text-ink-muted uppercase">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">Professeur</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Matière · session</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Évaluations</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Notes saisies</th>
                <th scope="col" className="px-4 py-2.5 font-semibold"><span className="sr-only">Relance</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibles.map((l) => {
                const pct = l.attendues > 0 ? Math.min(100, Math.round((l.notes / l.attendues) * 100)) : 0;
                const tel = l.enseignant.telephone ? normaliserTelephone(l.enseignant.telephone) : null;
                return (
                  <tr key={l.cle}>
                    <th scope="row" className="px-4 py-3 text-left font-medium">{l.enseignant.nom}</th>
                    <td className="px-3 py-3">
                      {l.matiere}
                      <span className="block text-xs text-ink-muted">
                        {l.session} · {l.inscrits} inscrit{l.inscrits > 1 ? "s" : ""}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {l.evaluations}
                      {l.verrouillees > 0 && <span className="block text-xs text-ink-muted">{l.verrouillees} verrouillée(s)</span>}
                    </td>
                    <td className="px-3 py-3">
                      {l.evaluations === 0 ? (
                        <Badge ton="danger">Aucune évaluation</Badge>
                      ) : (
                        <div className="w-40">
                          <div className="flex justify-between text-xs">
                            <span className="tabular-nums">
                              {l.notes}/{l.attendues}
                            </span>
                            <span className={pct < 100 ? "text-warning" : "text-success"}>{pct} %</span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-surface-100" aria-hidden="true">
                            <div className={`h-1.5 rounded-full ${pct < 100 ? "bg-warning" : "bg-success"}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!complet(l) &&
                        (tel ? (
                          <a
                            href={`${lienWhatsApp(tel)}?text=${encodeURIComponent(relance(l))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-success hover:bg-surface-100"
                          >
                            <MessageCircle size={16} aria-hidden="true" />
                            Relancer
                          </a>
                        ) : (
                          <span className="text-xs text-ink-muted">Pas de téléphone</span>
                        ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-muted">
        Notes attendues = nombre d&apos;évaluations × inscrits actifs. Une note « absent » ou « dispensé » compte comme saisie.
      </p>
    </div>
  );
}
