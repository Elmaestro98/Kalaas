import "server-only";
import type { exigerRole } from "@/lib/tenant";

// ─── Suppression définitive en cascade ───
// Règle Kalaas (décidée le 2026-12-03) : « Supprimer » efface l'élément ET tout ce qui en dépend.
// Côté finances, les échéances sont recalculées : le solde de l'apprenant, la caisse et les rapports suivent.
// Toutes ces fonctions s'exécutent dans une transaction : soit tout est effacé, soit rien.

type Db = Awaited<ReturnType<typeof exigerRole>>["db"];
export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];

const statutEcheance = (paye: number, du: number) => (paye <= 0 ? "A_PAYER" : paye >= du ? "PAYEE" : "PARTIEL");

// Paiements : on retire d'abord leurs montants des échéances réglées (sauf s'ils étaient déjà annulés,
// l'annulation ayant déjà fait ce retrait), puis on efface répartitions, annulation et paiement.
export async function effacerPaiements(tx: Tx, paiementIds: string[]): Promise<{ nombre: number; montant: number }> {
  if (paiementIds.length === 0) return { nombre: 0, montant: 0 };
  const paiements = await tx.paiement.findMany({
    where: { id: { in: paiementIds } },
    select: { id: true, montant: true, annulation: { select: { id: true } }, repartitions: true },
  });
  for (const p of paiements) {
    if (p.annulation) continue;
    for (const r of p.repartitions) {
      const e = await tx.echeance.findFirst({ where: { id: r.echeanceId }, select: { id: true, montantPaye: true, montantDu: true } });
      if (!e) continue;
      const paye = Math.max(0, e.montantPaye - r.montant);
      await tx.echeance.update({ where: { id: e.id }, data: { montantPaye: paye, statut: statutEcheance(paye, e.montantDu) } });
    }
  }
  const ids = paiements.map((p) => p.id);
  await tx.paiementEcheance.deleteMany({ where: { paiementId: { in: ids } } });
  await tx.annulation.deleteMany({ where: { paiementId: { in: ids } } });
  await tx.paiement.deleteMany({ where: { id: { in: ids } } });
  return {
    nombre: ids.length,
    montant: paiements.filter((p) => !p.annulation).reduce((s, p) => s + p.montant, 0),
  };
}

// Inscriptions : présences, notes, bulletins, documents, relances, échéances…
// Un paiement qui ne réglait que ces échéances est effacé ; s'il réglait aussi une autre inscription,
// seule la part de celle-ci est retirée (le paiement garde le reste).
export async function effacerInscriptions(tx: Tx, inscriptionIds: string[]) {
  if (inscriptionIds.length === 0) return { inscriptions: 0, paiements: 0, montant: 0 };
  const echeances = (await tx.echeance.findMany({ where: { inscriptionId: { in: inscriptionIds } }, select: { id: true } })).map((e) => e.id);

  // Paiements concernés
  const repartitions = await tx.paiementEcheance.findMany({
    where: { echeanceId: { in: echeances } },
    select: { id: true, paiementId: true, montant: true },
  });
  const paiementIds = [...new Set(repartitions.map((r) => r.paiementId))];
  const autres = await tx.paiementEcheance.findMany({
    where: { paiementId: { in: paiementIds }, echeanceId: { notIn: echeances } },
    select: { paiementId: true },
  });
  const mixtes = new Set(autres.map((a) => a.paiementId));
  const resultat = await effacerPaiements(tx, paiementIds.filter((id) => !mixtes.has(id)));
  let montant = resultat.montant;
  for (const id of mixtes) {
    const part = repartitions.filter((r) => r.paiementId === id).reduce((s, r) => s + r.montant, 0);
    const p = await tx.paiement.findFirst({ where: { id }, select: { montant: true, annulation: { select: { id: true } } } });
    if (!p) continue;
    await tx.paiement.update({ where: { id }, data: { montant: Math.max(0, p.montant - part) } });
    if (!p.annulation) montant += part;
  }
  await tx.paiementEcheance.deleteMany({ where: { echeanceId: { in: echeances } } });
  await tx.relance.deleteMany({ where: { echeanceId: { in: echeances } } });
  await tx.echeance.deleteMany({ where: { id: { in: echeances } } });

  // Scolarité
  await tx.presence.deleteMany({ where: { inscriptionId: { in: inscriptionIds } } });
  await tx.reclamationNote.deleteMany({
    where: { OR: [{ inscriptionId: { in: inscriptionIds } }, { note: { inscriptionId: { in: inscriptionIds } } }] },
  });
  await tx.note.deleteMany({ where: { inscriptionId: { in: inscriptionIds } } });
  await tx.appreciationMatiere.deleteMany({ where: { inscriptionId: { in: inscriptionIds } } });
  await tx.acquisitionCompetence.deleteMany({ where: { inscriptionId: { in: inscriptionIds } } });
  await tx.conseilClasse.deleteMany({ where: { inscriptionId: { in: inscriptionIds } } });
  await tx.documentDelivre.deleteMany({ where: { inscriptionId: { in: inscriptionIds } } });

  // Les réinscriptions qui suivaient perdent simplement leur lien vers l'inscription effacée
  await tx.inscription.updateMany({
    where: { inscriptionPrecedenteId: { in: inscriptionIds }, id: { notIn: inscriptionIds } },
    data: { inscriptionPrecedenteId: null },
  });
  await tx.inscription.updateMany({ where: { id: { in: inscriptionIds } }, data: { inscriptionPrecedenteId: null } });
  await tx.inscription.deleteMany({ where: { id: { in: inscriptionIds } } });
  return { inscriptions: inscriptionIds.length, paiements: resultat.nombre, montant };
}

// Apprenant : ses inscriptions (et tout ce qui suit), ses paiements restants, ses accès au portail
export async function effacerApprenant(tx: Tx, apprenantId: string) {
  const inscriptions = (await tx.inscription.findMany({ where: { apprenantId }, select: { id: true } })).map((i) => i.id);
  const r = await effacerInscriptions(tx, inscriptions);
  const restants = (await tx.paiement.findMany({ where: { apprenantId }, select: { id: true } })).map((p) => p.id);
  const p = await effacerPaiements(tx, restants);
  await tx.codeActivationApprenant.deleteMany({ where: { apprenantId } });
  await tx.accesApprenant.deleteMany({ where: { apprenantId } });
  await tx.apprenant.delete({ where: { id: apprenantId } });
  return { inscriptions: r.inscriptions, paiements: r.paiements + p.nombre, montant: r.montant + p.montant };
}

// Sessions (classes) : inscriptions, évaluations, appels, pointages des profs, emploi du temps
export async function effacerSessions(tx: Tx, sessionIds: string[]) {
  if (sessionIds.length === 0) return { sessions: 0, inscriptions: 0, paiements: 0, montant: 0 };
  const inscriptions = (await tx.inscription.findMany({ where: { sessionId: { in: sessionIds } }, select: { id: true } })).map((i) => i.id);
  const r = await effacerInscriptions(tx, inscriptions);

  await tx.reclamationNote.deleteMany({ where: { note: { evaluation: { sessionId: { in: sessionIds } } } } });
  await tx.note.deleteMany({ where: { evaluation: { sessionId: { in: sessionIds } } } });
  await tx.evaluation.deleteMany({ where: { sessionId: { in: sessionIds } } });
  await tx.presence.deleteMany({ where: { seance: { sessionId: { in: sessionIds } } } });
  await tx.seance.deleteMany({ where: { sessionId: { in: sessionIds } } });
  await tx.pointageEnseignant.deleteMany({ where: { sessionId: { in: sessionIds } } });
  await tx.affectation.deleteMany({ where: { sessionId: { in: sessionIds } } });
  await tx.creneau.deleteMany({ where: { sessionId: { in: sessionIds } } });
  await tx.session.deleteMany({ where: { id: { in: sessionIds } } });
  return { sessions: sessionIds.length, ...r };
}

// Formation : ses sessions (et tout ce qui suit), ses matières, UE et modules Santé
export async function effacerFormation(tx: Tx, formationId: string) {
  const sessions = (await tx.session.findMany({ where: { formationId }, select: { id: true } })).map((s) => s.id);
  const r = await effacerSessions(tx, sessions);
  const matieres = (await tx.matiere.findMany({ where: { formationId }, select: { id: true } })).map((m) => m.id);
  if (matieres.length) {
    await tx.reclamationNote.deleteMany({ where: { note: { evaluation: { matiereId: { in: matieres } } } } });
    await tx.note.deleteMany({ where: { evaluation: { matiereId: { in: matieres } } } });
    await tx.evaluation.deleteMany({ where: { matiereId: { in: matieres } } });
    await tx.appreciationMatiere.deleteMany({ where: { matiereId: { in: matieres } } });
    await tx.acquisitionCompetence.deleteMany({ where: { matiereId: { in: matieres } } });
    await tx.affectation.deleteMany({ where: { matiereId: { in: matieres } } });
    await tx.creneau.deleteMany({ where: { matiereId: { in: matieres } } });
    await tx.matiere.deleteMany({ where: { id: { in: matieres } } });
  }
  await tx.uniteEnseignement.deleteMany({ where: { formationId } });
  await tx.moduleSante.deleteMany({ where: { formationId } });
  await tx.formation.delete({ where: { id: formationId } });
  return r;
}

// Année académique : ses sessions (et tout ce qui suit), ses trimestres
export async function effacerAnnee(tx: Tx, anneeId: string) {
  const sessions = (await tx.session.findMany({ where: { anneeAcademiqueId: anneeId }, select: { id: true } })).map((s) => s.id);
  const r = await effacerSessions(tx, sessions);
  await tx.periodeScolaire.deleteMany({ where: { anneeAcademiqueId: anneeId } });
  await tx.anneeAcademique.delete({ where: { id: anneeId } });
  return r;
}

// Texte de bilan pour le message de confirmation : « 3 inscriptions, 2 paiements (45 000 FCFA) »
export function bilan(r: { sessions?: number; inscriptions: number; paiements: number; montant: number }) {
  const s = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  const morceaux = [
    r.sessions ? s(r.sessions, "session") : null,
    r.inscriptions ? s(r.inscriptions, "inscription") : null,
    r.paiements ? `${s(r.paiements, "paiement")} (${r.montant.toLocaleString("fr-FR")} FCFA)` : null,
  ].filter(Boolean);
  return morceaux.length ? ` avec ${morceaux.join(", ")}` : "";
}
