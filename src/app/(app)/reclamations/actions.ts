"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { NOTES, estPedagogie } from "@/lib/roles";
import { lireNote } from "@/lib/notes";

const schemaTransmission = z.object({
  reclamationId: z.string().min(1),
  enseignantId: z.string().min(1),
});

const schemaReponse = z.object({
  reclamationId: z.string().min(1),
  reponse: z.string().trim().min(10, "La réponse doit contenir au moins 10 caractères.").max(2000, "La réponse ne peut pas dépasser 2 000 caractères."),
});

const schemaCloture = z.object({
  reclamationId: z.string().min(1),
  valeur: z.string().trim().min(1, "Saisissez la note finale."),
  reponse: z.string().trim().min(10, "La réponse à l’étudiant doit contenir au moins 10 caractères.").max(2000, "La réponse ne peut pas dépasser 2 000 caractères."),
});

function rafraichirReclamations() {
  revalidatePath("/reclamations");
  revalidatePath("/espace-etudiant");
  revalidatePath("/grades");
  revalidatePath("/grades/entry");
  revalidatePath("/grades/results");
}

export async function transmettreAuProfesseur(formData: FormData): Promise<void> {
  const { institut, membre, db } = await exigerRole(...NOTES);
  if (!estPedagogie(membre.role)) {
    throw new Error("Seule la direction peut transmettre une réclamation.");
  }
  const saisie = schemaTransmission.safeParse(Object.fromEntries(formData));
  if (!saisie.success) {
    await flash(saisie.error.issues[0]?.message ?? "Choisissez un professeur.");
    return;
  }

  const reclamation = await db.reclamationNote.findFirst({
    where: { id: saisie.data.reclamationId, statut: "A_TRAITER" },
    include: {
      note: {
        include: {
          evaluation: {
            select: { sessionId: true, matiereId: true, matiere: { select: { intitule: true } } },
          },
        },
      },
    },
  });
  if (!reclamation) {
    await flash("Cette réclamation n’est plus à transmettre.");
    return;
  }

  const professeur = await db.enseignant.findFirst({
    where: {
      id: saisie.data.enseignantId,
      actif: true,
      membre: { is: { actif: true } },
    },
    select: { id: true },
  });
  if (!professeur) {
    await flash("Ce professeur n’a pas de compte actif dans l’établissement.");
    return;
  }

  const [affectation, creneau] = await Promise.all([
    db.affectation.findFirst({
      where: {
        sessionId: reclamation.note.evaluation.sessionId,
        enseignantId: professeur.id,
        OR: [
          { matiereId: reclamation.note.evaluation.matiereId },
          { matiereId: null, matiere: reclamation.note.evaluation.matiere.intitule },
        ],
      },
      select: { id: true },
    }),
    db.creneau.findFirst({
      where: {
        sessionId: reclamation.note.evaluation.sessionId,
        enseignantId: professeur.id,
        OR: [
          { matiereId: reclamation.note.evaluation.matiereId },
          { matiereId: null, matiere: reclamation.note.evaluation.matiere.intitule },
        ],
      },
      select: { id: true },
    }),
  ]);
  if (!affectation && !creneau) {
    await flash("Ce professeur n’est pas affecté à la matière concernée.");
    return;
  }

  const resultat = await db.$transaction(async (tx) => {
    const transition = await tx.reclamationNote.updateMany({
      where: { id: reclamation.id, statut: "A_TRAITER" },
      data: {
        statut: "CHEZ_PROFESSEUR",
        professeurId: professeur.id,
        transmiseParId: membre.id,
        transmiseLe: new Date(),
      },
    });
    if (transition.count !== 1) {
      return false;
    }
    await tx.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "RECLAMATION_NOTE_TRANSMISE",
        entite: "ReclamationNote",
        entiteId: reclamation.id,
        apres: { professeurId: professeur.id, noteId: reclamation.noteId },
      },
    });
    return true;
  });
  if (!resultat) {
    await flash("La réclamation a changé d’état. Actualisez la page.");
    return;
  }
  await flash("Réclamation transmise au professeur concerné.");
  rafraichirReclamations();
}

export async function repondreAReclamation(
  _etat: { erreur: string | null; succes: string | null },
  formData: FormData,
): Promise<{ erreur: string | null; succes: string | null }> {
  const { institut, membre, db } = await exigerRole(...NOTES);
  if (membre.role !== "FORMATEUR") {
    return { erreur: "Cette action est réservée au professeur concerné.", succes: null };
  }

  const saisie = schemaReponse.safeParse(Object.fromEntries(formData));
  if (!saisie.success) {
    return { erreur: saisie.error.issues[0]?.message ?? "Vérifiez votre réponse.", succes: null };
  }

  const fiche = await db.enseignant.findFirst({ where: { membreId: membre.id, actif: true }, select: { id: true } });
  if (!fiche) {
    return { erreur: "Votre compte n’est pas associé à une fiche professeur active.", succes: null };
  }

  const resultat = await db.$transaction(async (tx) => {
    const transition = await tx.reclamationNote.updateMany({
      where: {
        id: saisie.data.reclamationId,
        professeurId: fiche.id,
        statut: "CHEZ_PROFESSEUR",
      },
      data: {
        statut: "REPONSE_PROFESSEUR",
        reponseProfesseur: saisie.data.reponse,
        reponseProfesseurLe: new Date(),
      },
    });
    if (transition.count !== 1) {
      return false;
    }
    await tx.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "RECLAMATION_NOTE_REPONSE_PROFESSEUR",
        entite: "ReclamationNote",
        entiteId: saisie.data.reclamationId,
        apres: { professeurId: fiche.id },
      },
    });
    return true;
  });
  if (!resultat) {
    return { erreur: "Cette réclamation ne vous est pas attribuée ou a déjà été traitée.", succes: null };
  }
  rafraichirReclamations();
  return { erreur: null, succes: "Votre réponse a été transmise à l’administration." };
}

export async function cloturerReclamation(formData: FormData): Promise<void> {
  const { institut, membre, db } = await exigerRole(...NOTES);
  if (!estPedagogie(membre.role)) {
    throw new Error("Seule la direction peut clôturer une réclamation et corriger une note.");
  }

  const saisie = schemaCloture.safeParse(Object.fromEntries(formData));
  if (!saisie.success) {
    await flash(saisie.error.issues[0]?.message ?? "Vérifiez les informations de clôture.");
    return;
  }

  const reclamation = await db.reclamationNote.findFirst({
    where: { id: saisie.data.reclamationId, statut: "REPONSE_PROFESSEUR" },
    include: {
      note: { select: { id: true, valeur: true, evaluation: { select: { bareme: true } } } },
    },
  });
  if (!reclamation) {
    await flash("La réponse du professeur est requise avant la clôture.");
    return;
  }
  const valeur = lireNote(saisie.data.valeur, reclamation.note.evaluation.bareme);
  if (valeur === null) {
    await flash(`La note doit être comprise entre 0 et ${reclamation.note.evaluation.bareme}.`);
    return;
  }

  await db.$transaction(async (tx) => {
    const transition = await tx.reclamationNote.updateMany({
      where: { id: reclamation.id, statut: "REPONSE_PROFESSEUR" },
      data: {
        statut: "CLOTUREE",
        valeurFinale: valeur,
        reponseAdministration: saisie.data.reponse,
        traiteeParId: membre.id,
        clotureeLe: new Date(),
      },
    });
    if (transition.count !== 1) {
      throw new Error("Cette réclamation a déjà été clôturée.");
    }

    await tx.note.update({
      where: { id: reclamation.note.id },
      data: { statut: "NOTEE", valeur, saisieParId: membre.id },
    });
    await tx.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "RECLAMATION_NOTE_CLOTUREE",
        entite: "ReclamationNote",
        entiteId: reclamation.id,
        avant: { valeur: reclamation.note.valeur },
        apres: { valeur, reponseAdministration: saisie.data.reponse },
      },
    });
  });

  await flash("Note corrigée et réponse envoyée à l’étudiant.");
  rafraichirReclamations();
}
