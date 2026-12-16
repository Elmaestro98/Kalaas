import { ClipboardCheck, MessageSquareText, Send, ShieldAlert } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { NOTES, estPedagogie } from "@/lib/roles";
import { formatDate } from "@/lib/format";
import { nomEnseignant } from "@/lib/enseignants";
import ProfessorReplyForm from "./professor-reply-form";
import { cloturerReclamation, transmettreAuProfesseur } from "./actions";

const STATUTS = {
  A_TRAITER: { label: "À transmettre", classe: "bg-warning-soft text-warning" },
  CHEZ_PROFESSEUR: { label: "Chez le professeur", classe: "bg-info-soft text-info" },
  REPONSE_PROFESSEUR: { label: "Réponse à traiter", classe: "bg-gold-100 text-navy-900" },
  CLOTUREE: { label: "Clôturée", classe: "bg-success-soft text-success" },
} as const;

const noteAffichee = (valeur: number | null, bareme: number) =>
  valeur === null ? "—" : `${(valeur / 100).toLocaleString("fr-FR")} / ${bareme}`;

export default async function ReclamationsPage() {
  const { institut, membre, db } = await exigerRole(...NOTES);
  const directeur = estPedagogie(membre.role);
  const fiche = directeur
    ? null
    : await db.enseignant.findFirst({ where: { membreId: membre.id, actif: true } });

  const reclamations = await db.reclamationNote.findMany({
    where: directeur
      ? {}
      : fiche
        ? { professeurId: fiche.id, statut: "CHEZ_PROFESSEUR" }
        : { id: "__aucune_reclamation__" },
    orderBy: [{ statut: "asc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      inscription: {
        include: { apprenant: { select: { prenom: true, nom: true, matricule: true } } },
      },
      note: {
        include: {
          evaluation: {
            include: {
              matiere: { select: { intitule: true } },
              session: { select: { id: true, nom: true } },
            },
          },
        },
      },
      professeur: { select: { id: true, prenom: true, nom: true } },
      transmisePar: { select: { utilisateur: { select: { nom: true } } } },
      traiteePar: { select: { utilisateur: { select: { nom: true } } } },
    },
  });

  const optionsParReclamation = directeur
    ? await Promise.all(
        reclamations
          .filter((reclamation) => reclamation.statut === "A_TRAITER")
          .map(async (reclamation) => {
            const { sessionId, matiereId, matiere } = reclamation.note.evaluation;
            const [affectations, creneaux] = await Promise.all([
              db.affectation.findMany({
                where: {
                  sessionId,
                  enseignant: { is: { actif: true, membre: { is: { actif: true } } } },
                  OR: [
                    { matiereId },
                    { matiereId: null, matiere: matiere.intitule },
                  ],
                },
                select: { enseignant: { select: { id: true, prenom: true, nom: true } } },
              }),
              db.creneau.findMany({
                where: {
                  sessionId,
                  OR: [
                    { matiereId },
                    { matiereId: null, matiere: matiere.intitule },
                  ],
                  enseignant: { is: { actif: true, membre: { is: { actif: true } } } },
                },
                select: { enseignant: { select: { id: true, prenom: true, nom: true } } },
              }),
            ]);
            const professeurs = new Map(
              [...affectations, ...creneaux]
                .map((ligne) => ligne.enseignant)
                .filter((enseignant) => enseignant !== null)
                .map((enseignant) => [enseignant.id, enseignant]),
            );
            return [reclamation.id, [...professeurs.values()]] as const;
          }),
      )
    : [];
  const options = new Map(optionsParReclamation);

  const titre = directeur ? "Réclamations sur les notes" : "Réclamations à traiter";
  const description = directeur
    ? "Examinez les demandes des étudiants, transmettez-les au professeur de la matière, puis communiquez la décision et la note définitive."
    : fiche
      ? `Les demandes qui vous sont attribuées pour ${nomEnseignant(fiche)} s’affichent ici.`
      : "Votre compte n’est pas encore relié à une fiche professeur active.";

  return (
    <div className="mx-auto max-w-6xl">
      <header className="rounded-xl border border-border bg-surface-200 p-5 sm:p-7">
        <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
          <MessageSquareText size={15} aria-hidden="true" />
          Suivi pédagogique · {institut.nom}
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-navy-900 lg:text-3xl">{titre}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-muted">{description}</p>
        {directeur && (
          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            {Object.entries(STATUTS).map(([statut, infos]) => (
              <span key={statut} className={`rounded-full px-3 py-1.5 font-medium ${infos.classe}`}>
                {infos.label} · {reclamations.filter((reclamation) => reclamation.statut === statut).length}
              </span>
            ))}
          </div>
        )}
      </header>

      {reclamations.length === 0 ? (
        <section className="mt-5 rounded-xl border border-dashed border-border bg-surface-200 p-8 text-center">
          <ClipboardCheck className="mx-auto text-success" size={28} aria-hidden="true" />
          <h2 className="mt-3 font-semibold text-navy-900">
            {directeur ? "Aucune réclamation reçue" : fiche ? "Aucune demande en attente" : "Fiche professeur manquante"}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            {directeur
              ? "Les demandes des étudiants apparaîtront ici."
              : fiche
                ? "Vous serez informé ici lorsqu’une demande vous sera transmise."
                : "Demandez à la direction de relier votre compte à votre fiche professeur."}
          </p>
        </section>
      ) : (
        <ul className="mt-5 space-y-4">
          {reclamations.map((reclamation) => {
            const infosStatut = STATUTS[reclamation.statut];
            const etudiant = reclamation.inscription.apprenant;
            const evaluation = reclamation.note.evaluation;
            const professeurs = options.get(reclamation.id) ?? [];
            return (
              <li key={reclamation.id} className="rounded-xl border border-border bg-surface-200 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-navy-900">
                      {etudiant.prenom} {etudiant.nom}
                      {etudiant.matricule && <span className="ml-2 font-mono text-xs font-normal text-ink-muted">N° {etudiant.matricule}</span>}
                    </p>
                    <p className="mt-1 text-sm text-ink-muted">
                      {evaluation.matiere.intitule} · {evaluation.intitule} · {evaluation.session.nom}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${infosStatut.classe}`}>
                    {infosStatut.label}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-surface-100 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Note actuelle</p>
                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-navy-900">
                      {noteAffichee(reclamation.note.valeur, evaluation.bareme)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-surface-100 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Note au dépôt</p>
                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">
                      {noteAffichee(reclamation.valeurInitiale, evaluation.bareme)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 rounded-lg border-l-2 border-gold-500 bg-surface-100 px-4 py-3">
                  <p className="text-xs font-semibold text-ink-muted">Demande de l’étudiant · {formatDate(reclamation.createdAt)}</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{reclamation.messageEtudiant}</p>
                </div>

                {reclamation.statut === "A_TRAITER" && directeur && (
                  <form action={transmettreAuProfesseur} className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end">
                    <input type="hidden" name="reclamationId" value={reclamation.id} />
                    <div className="min-w-0 flex-1">
                      <label htmlFor={`prof-${reclamation.id}`} className="mb-1.5 block text-sm font-medium">
                        Professeur de {evaluation.matiere.intitule}
                      </label>
                      <select
                        id={`prof-${reclamation.id}`}
                        name="enseignantId"
                        required
                        disabled={professeurs.length === 0}
                        className="h-11 w-full rounded-md border border-border bg-surface-100 px-3 text-sm disabled:opacity-60"
                      >
                        <option value="">
                          {professeurs.length ? "Choisir le professeur affecté" : "Aucun professeur actif affecté"}
                        </option>
                        {professeurs.map((professeur) => (
                          <option key={professeur.id} value={professeur.id}>
                            {professeur.prenom} {professeur.nom}
                          </option>
                        ))}
                      </select>
                      {professeurs.length === 0 && (
                        <p className="mt-1 text-xs text-warning">
                          Affectez un professeur à cette matière et reliez son compte pour transmettre la demande.
                        </p>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={professeurs.length === 0}
                      className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send size={16} aria-hidden="true" />
                      Transmettre
                    </button>
                  </form>
                )}

                {reclamation.professeur && (
                  <p className="mt-4 text-sm text-ink-muted">
                    Professeur concerné : <strong className="text-ink">{nomEnseignant(reclamation.professeur)}</strong>
                    {reclamation.transmiseLe && <> · transmise le {formatDate(reclamation.transmiseLe)}</>}
                  </p>
                )}

                {reclamation.statut === "CHEZ_PROFESSEUR" && directeur && (
                  <p className="mt-4 rounded-lg bg-info-soft px-4 py-3 text-sm text-info">
                    La demande a été transmise au professeur. Sa réponse apparaîtra ici.
                  </p>
                )}

                {reclamation.statut === "CHEZ_PROFESSEUR" && !directeur && (
                  <>
                    <div className="mt-4 rounded-lg bg-info-soft px-4 py-3 text-sm text-info">
                      Vérifiez la copie et les éléments de notation, puis transmettez votre analyse à l’administration.
                    </div>
                    <ProfessorReplyForm reclamationId={reclamation.id} />
                  </>
                )}

                {(reclamation.statut === "REPONSE_PROFESSEUR" || reclamation.statut === "CLOTUREE") && (
                  <div className="mt-4 rounded-lg border border-info/20 bg-info-soft/50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-info">Réponse du professeur</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                      {reclamation.reponseProfesseur}
                    </p>
                  </div>
                )}

                {reclamation.statut === "REPONSE_PROFESSEUR" && directeur && (
                  <form action={cloturerReclamation} className="mt-4 space-y-3 border-t border-border pt-4">
                    <input type="hidden" name="reclamationId" value={reclamation.id} />
                    <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
                      <div>
                        <label htmlFor={`note-${reclamation.id}`} className="mb-1.5 block text-sm font-medium">
                          Note définitive / {evaluation.bareme}
                        </label>
                        <input
                          id={`note-${reclamation.id}`}
                          name="valeur"
                          type="text"
                          inputMode="decimal"
                          required
                          defaultValue={reclamation.note.valeur === null ? "" : (reclamation.note.valeur / 100).toLocaleString("fr-FR")}
                          className="h-11 w-full rounded-md border border-border bg-surface-100 px-3 font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor={`admin-reponse-${reclamation.id}`} className="mb-1.5 block text-sm font-medium">
                          Réponse communiquée à l’étudiant
                        </label>
                        <textarea
                          id={`admin-reponse-${reclamation.id}`}
                          name="reponse"
                          required
                          minLength={10}
                          maxLength={2000}
                          rows={3}
                          placeholder="Expliquez la décision et la correction apportée, le cas échéant."
                          className="w-full rounded-md border border-border bg-surface-100 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800"
                    >
                      <ClipboardCheck size={16} aria-hidden="true" />
                      Enregistrer la décision et répondre
                    </button>
                  </form>
                )}

                {reclamation.statut === "CLOTUREE" && (
                  <div className="mt-4 rounded-lg border border-success/20 bg-success-soft p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-success">Décision de l’administration</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                      {reclamation.reponseAdministration}
                    </p>
                    <p className="mt-2 text-xs text-ink-muted">
                      Note finale : {noteAffichee(reclamation.valeurFinale, evaluation.bareme)}
                      {reclamation.traiteePar && <> · traitée par {reclamation.traiteePar.utilisateur.nom}</>}
                      {reclamation.clotureeLe && <> · {formatDate(reclamation.clotureeLe)}</>}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {directeur && reclamations.some((reclamation) => reclamation.statut === "A_TRAITER") && (
        <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
          <ShieldAlert className="mt-0.5 shrink-0" size={15} aria-hidden="true" />
          La note ne change qu’après la réponse du professeur et la décision finale de la direction. La clôture est enregistrée dans le journal d’audit.
        </p>
      )}
    </div>
  );
}
