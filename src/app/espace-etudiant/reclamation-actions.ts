"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";

export type EtatReclamationEtudiant = { erreur: string | null; succes: string | null };

const schemaReclamation = z.object({
  noteId: z.string().min(1),
  message: z.string().trim().min(10, "Expliquez votre demande en 10 caractères minimum.").max(1000, "Votre message ne peut pas dépasser 1 000 caractères."),
});

export async function deposerReclamationNote(
  _etat: EtatReclamationEtudiant,
  formData: FormData,
): Promise<EtatReclamationEtudiant> {
  const { userId } = await auth();
  if (!userId) {
    return { erreur: "Connectez-vous pour réclamer une note.", succes: null };
  }

  const resultat = schemaReclamation.safeParse({
    noteId: formData.get("noteId"),
    message: formData.get("message"),
  });
  if (!resultat.success) {
    return { erreur: resultat.error.issues[0]?.message ?? "Vérifiez votre demande.", succes: null };
  }

  // Un étudiant peut être inscrit dans plusieurs établissements : on garde tous ses accès actifs
  const accesActifs = await prisma.accesApprenant.findMany({
    where: {
      actif: true,
      utilisateur: { clerkUserId: userId },
      institut: { statut: "ACTIF" },
    },
    select: { institutId: true, apprenantId: true },
  });
  if (accesActifs.length === 0) {
    return { erreur: "Aucun accès étudiant actif n’est associé à ce compte.", succes: null };
  }

  // La note doit appartenir à l'un de ces accès (même établissement ET même apprenant)
  const note = await prisma.note.findFirst({
    where: {
      id: resultat.data.noteId,
      statut: "NOTEE",
      valeur: { not: null },
      OR: accesActifs.map((a) => ({
        institutId: a.institutId,
        inscription: { apprenantId: a.apprenantId, statut: "ACTIVE" as const },
      })),
    },
    select: { id: true, valeur: true, inscriptionId: true, institutId: true, inscription: { select: { apprenantId: true } } },
  });
  if (!note || note.valeur === null) {
    return { erreur: "Cette note n’est pas disponible pour une réclamation.", succes: null };
  }

  // L'accès retenu est celui de l'établissement de la note
  const acces = accesActifs.find(
    (a) => a.institutId === note.institutId && a.apprenantId === note.inscription.apprenantId,
  );
  if (!acces) {
    return { erreur: "Cette note n’est pas disponible pour une réclamation.", succes: null };
  }

  const creee = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw(
      Prisma.sql`SELECT "id" FROM "Note" WHERE "id" = ${note.id} AND "institutId" = ${acces.institutId} FOR UPDATE`,
    );
    const noteCourante = await tx.note.findFirst({
      where: {
        id: note.id,
        statut: "NOTEE",
        valeur: { not: null },
        inscription: {
          apprenantId: acces.apprenantId,
          statut: "ACTIVE",
        },
      },
      select: { valeur: true },
    });
    if (!noteCourante || noteCourante.valeur === null) {
      return "INDISPONIBLE" as const;
    }

    const dejaOuverte = await tx.reclamationNote.findFirst({
      where: {
        noteId: note.id,
        statut: { not: "CLOTUREE" },
      },
      select: { id: true },
    });
    if (dejaOuverte) {
      return "DOUBLON" as const;
    }

    await tx.reclamationNote.create({
      data: {
        institutId: acces.institutId,
        noteId: note.id,
        inscriptionId: note.inscriptionId,
        messageEtudiant: resultat.data.message,
        valeurInitiale: noteCourante.valeur,
      },
    });
    return "CREEE" as const;
  });

  if (creee === "INDISPONIBLE") {
    return { erreur: "Cette note n’est plus disponible pour une réclamation.", succes: null };
  }
  if (creee === "DOUBLON") {
    return { erreur: "Une réclamation est déjà en cours pour cette note.", succes: null };
  }

  revalidatePath("/espace-etudiant");
  return { erreur: null, succes: "Votre réclamation a été transmise à l’administration." };
}
