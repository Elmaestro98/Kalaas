"use server";

import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { NOTES, estPedagogie } from "@/lib/roles";
import { estScolaire } from "@/lib/lmd";
import { peutNoter } from "@/lib/notes-donnees";
import {
  DECISIONS_FIN_ANNEE,
  DISTINCTIONS,
  LONGUEUR_APPRECIATION,
  NIVEAUX_ACQUISITION,
  nbPeriodes,
  parCompetences,
  type DecisionSaisie,
  type DistinctionSaisie,
  type NiveauSaisie,
} from "@/lib/bulletins";

export type EtatAppreciations = { erreur: string | null; enregistre: number };

const DISTINCTIONS_VALIDES = new Set<string>(DISTINCTIONS.map((d) => d.valeur));
const DECISIONS_VALIDES = new Set<string>(DECISIONS_FIN_ANNEE.map((d) => d.valeur));
const NIVEAUX_VALIDES = new Set<string>(NIVEAUX_ACQUISITION.map((n) => n.valeur));

// Enregistre les appréciations d'une matière (professeur) ou du conseil de classe (direction) pour une période
export async function enregistrerAppreciations(etat: EtatAppreciations, formData: FormData): Promise<EtatAppreciations> {
  const { institut, membre, db } = await exigerRole(...NOTES);
  const echec = (erreur: string): EtatAppreciations => ({ erreur, enregistre: etat.enregistre });

  const sessionId = String(formData.get("sessionId") ?? "");
  const cible = String(formData.get("cible") ?? "");
  const periode = Number(formData.get("periode"));

  const session = await db.session.findFirst({ where: { id: sessionId }, include: { formation: { select: { cycle: true } } } });
  if (!session || !estScolaire(session.formation.cycle)) {
    return echec("Classe introuvable.");
  }
  if (!Number.isInteger(periode) || periode < 1 || periode > nbPeriodes(institut.decoupageScolaire)) {
    return echec("Période invalide.");
  }

  const conseil = cible === "conseil";
  // Préscolaire : le professeur choisit aussi le niveau d'acquisition de la compétence
  const competences = !conseil && parCompetences(session.formation.cycle);
  if (conseil) {
    if (!estPedagogie(membre.role)) return echec("Seule la direction rédige l'avis du conseil de classe.");
  } else {
    const matiere = await db.matiere.findFirst({ where: { id: cible, formationId: session.formationId } });
    if (!matiere) return echec("Matière introuvable.");
    if (!(await peutNoter(db, membre, session.id, matiere.id))) {
      return echec("Vous ne pouvez rédiger que les appréciations de vos propres matières.");
    }
  }

  const inscriptions = await db.inscription.findMany({
    where: { sessionId, statut: { in: ["ACTIVE", "TERMINEE"] } },
    select: { id: true, decisionFinAnnee: true },
  });
  // Dernière période : le conseil de classe décide aussi du passage ou du redoublement
  const finAnnee = conseil && periode === nbPeriodes(institut.decoupageScolaire);

  const lignes = inscriptions.map((i) => {
    const texte = String(formData.get(`a_${i.id}`) ?? "").trim();
    const distinction = String(formData.get(`d_${i.id}`) ?? "");
    const decision = String(formData.get(`f_${i.id}`) ?? "");
    const niveau = String(formData.get(`n_${i.id}`) ?? "");
    return {
      inscriptionId: i.id,
      decisionAvant: i.decisionFinAnnee,
      decision: DECISIONS_VALIDES.has(decision) ? (decision as DecisionSaisie) : null,
      texte: texte.slice(0, LONGUEUR_APPRECIATION),
      distinction: DISTINCTIONS_VALIDES.has(distinction) ? (distinction as DistinctionSaisie) : null,
      niveau: NIVEAUX_VALIDES.has(niveau) ? (niveau as NiveauSaisie) : null,
    };
  });

  const decisionsModifiees = finAnnee ? lignes.filter((l) => l.decision !== l.decisionAvant) : [];

  // Un texte vide efface l'appréciation (rien n'apparaît sur le bulletin)
  await db.$transaction(async (tx) => {
    for (const l of decisionsModifiees) {
      await tx.inscription.update({ where: { id: l.inscriptionId }, data: { decisionFinAnnee: l.decision } });
    }
    if (decisionsModifiees.length > 0) {
      await tx.journalAudit.create({
        data: {
          institutId: institut.id,
          auteurId: membre.utilisateurId,
          action: "DECISIONS_FIN_ANNEE",
          entite: "Session",
          entiteId: session.id,
          avant: Object.fromEntries(decisionsModifiees.map((l) => [l.inscriptionId, l.decisionAvant])),
          apres: Object.fromEntries(decisionsModifiees.map((l) => [l.inscriptionId, l.decision])),
        },
      });
    }
    for (const l of lignes) {
      if (competences) {
        const cle = { inscriptionId: l.inscriptionId, periode, matiereId: cible };
        if (!l.niveau) {
          await tx.acquisitionCompetence.deleteMany({ where: cle });
        } else {
          await tx.acquisitionCompetence.upsert({
            where: { inscriptionId_periode_matiereId: cle },
            create: { institutId: institut.id, ...cle, niveau: l.niveau, auteurId: membre.id },
            update: { niveau: l.niveau, auteurId: membre.id },
          });
        }
      }
      if (conseil) {
        const cle = { inscriptionId_periode: { inscriptionId: l.inscriptionId, periode } };
        if (!l.texte && !l.distinction) {
          await tx.conseilClasse.deleteMany({ where: { inscriptionId: l.inscriptionId, periode } });
        } else {
          const donnees = { appreciation: l.texte || null, distinction: l.distinction, auteurId: membre.id };
          await tx.conseilClasse.upsert({
            where: cle,
            create: { institutId: institut.id, inscriptionId: l.inscriptionId, periode, ...donnees },
            update: donnees,
          });
        }
      } else if (!l.texte) {
        await tx.appreciationMatiere.deleteMany({ where: { inscriptionId: l.inscriptionId, periode, matiereId: cible } });
      } else {
        await tx.appreciationMatiere.upsert({
          where: { inscriptionId_periode_matiereId: { inscriptionId: l.inscriptionId, periode, matiereId: cible } },
          create: { institutId: institut.id, inscriptionId: l.inscriptionId, periode, matiereId: cible, texte: l.texte, auteurId: membre.id },
          update: { texte: l.texte, auteurId: membre.id },
        });
      }
    }
  });

  revalidatePath("/grades/report-cards");
  revalidatePath("/grades/results");
  await flash(
    conseil ? "Avis du conseil de classe enregistrés." : competences ? "Compétences enregistrées." : "Appréciations enregistrées.",
  );
  return { erreur: null, enregistre: etat.enregistre + 1 };
}
