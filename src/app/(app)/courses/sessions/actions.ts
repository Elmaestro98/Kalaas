"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import type { EtatAction } from "@/lib/etat-action";
import { estScolaire } from "@/lib/lmd";

const schemaSession = z
  .object({
    formationId: z.string().min(1, "Choisissez une formation."),
    nom: z
      .string()
      .trim()
      .min(2, "Donnez un nom à la session.")
      .max(80, "80 caractères maximum."),
    dateDebut: z.iso.date("Date de début invalide."),
    dateFin: z.iso.date("Date de fin invalide."),
    horaires: z.string().trim().max(80, "80 caractères maximum."),
    capacite: z.preprocess(
      (valeur) => (valeur === "" ? undefined : valeur),
      z.coerce
        .number()
        .int("Indiquez un nombre entier.")
        .min(1, "Au moins 1 place.")
        .max(500, "500 places maximum.")
        .optional(),
    ),
    formateurId: z.string(),
    anneeAcademiqueId: z.string().optional(),
  })
  .refine((d) => d.dateFin > d.dateDebut, {
    message: "La date de fin doit être après la date de début.",
    path: ["dateFin"],
  });

export type ChampSession =
  | "formationId"
  | "nom"
  | "dateDebut"
  | "dateFin"
  | "horaires"
  | "capacite"
  | "formateurId"
  | "anneeAcademiqueId";

export type EtatSession = {
  erreurs: Partial<Record<ChampSession, string>>;
  erreurGenerale: string | null;
};

export async function creerSession(
  _etat: EtatSession,
  formData: FormData,
): Promise<EtatSession> {
  const { institut, db } = await exigerRole("DIRECTEUR");

  const resultat = schemaSession.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    const { fieldErrors } = z.flattenError(resultat.error);
    const erreurs: EtatSession["erreurs"] = {};
    for (const [champ, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) {
        erreurs[champ as ChampSession] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null };
  }
  const donnees = resultat.data;

  // Chaque identifiant reçu du formulaire est revérifié via db (filtré par institut)
  const formation = await db.formation.findFirst({
    where: { id: donnees.formationId, active: true },
  });
  if (!formation) {
    return { erreurs: { formationId: "Formation introuvable." }, erreurGenerale: null };
  }

  // En LMD et à l'école, la session (promotion ou classe) appartient obligatoirement à une année académique
  let anneeAcademiqueId: string | null = null;
  if (formation.cycle !== "FORMATION_COURTE") {
    const annee = donnees.anneeAcademiqueId
      ? await db.anneeAcademique.findFirst({ where: { id: donnees.anneeAcademiqueId, archiveLe: null } })
      : null;
    if (!annee) {
      return {
        erreurs: { anneeAcademiqueId: "Choisissez l'année académique." },
        erreurGenerale: null,
      };
    }
    anneeAcademiqueId = annee.id;
  }

  if (donnees.formateurId) {
    const formateur = await db.membre.findFirst({
      where: { id: donnees.formateurId, actif: true },
    });
    if (!formateur) {
      return { erreurs: { formateurId: "Formateur introuvable." }, erreurGenerale: null };
    }
  }

  try {
    await db.session.create({
      data: {
        institutId: institut.id,
        formationId: formation.id,
        formateurId: donnees.formateurId || null,
        anneeAcademiqueId,
        nom: donnees.nom,
        dateDebut: new Date(donnees.dateDebut),
        dateFin: new Date(donnees.dateFin),
        horaires: donnees.horaires || null,
        capacite: donnees.capacite ?? null,
      },
    });
  } catch {
    return {
      erreurs: {},
      erreurGenerale: "L'enregistrement a échoué. Réessayez dans un instant.",
    };
  }

  await flash(estScolaire(formation.cycle) ? "Classe ouverte." : "Session ouverte.");
  revalidatePath("/courses");
  redirect("/courses");
}

// ─── Modification, archivage, suppression ───────────────────

const schemaModification = z
  .object({
    nom: z.string().trim().min(2, "Donnez un nom à la session.").max(80, "80 caractères maximum."),
    dateDebut: z.iso.date("Date de début invalide."),
    dateFin: z.iso.date("Date de fin invalide."),
    horaires: z.string().trim().max(80, "80 caractères maximum."),
    capacite: z.preprocess(
      (valeur) => (valeur === "" ? undefined : valeur),
      z.coerce.number().int("Indiquez un nombre entier.").min(1, "Au moins 1 place.").max(500, "500 places maximum.").optional(),
    ),
    formateurId: z.string(),
  })
  .refine((d) => d.dateFin > d.dateDebut, {
    message: "La date de fin doit être après la date de début.",
    path: ["dateFin"],
  });

// La formation et l'année académique ne changent pas : les inscriptions et échéanciers en dépendent
export async function modifierSession(
  sessionId: string,
  _etat: EtatSession,
  formData: FormData,
): Promise<EtatSession> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");

  const session = await db.session.findFirst({
    where: { id: sessionId },
    include: { formation: { select: { cycle: true } }, _count: { select: { inscriptions: { where: { statut: "ACTIVE" } } } } },
  });
  if (!session) {
    return { erreurs: {}, erreurGenerale: "Session introuvable." };
  }

  const resultat = schemaModification.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    const { fieldErrors } = z.flattenError(resultat.error);
    const erreurs: EtatSession["erreurs"] = {};
    for (const [champ, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) {
        erreurs[champ as ChampSession] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null };
  }
  const d = resultat.data;

  const inscrits = session._count.inscriptions;
  if (d.capacite !== undefined && d.capacite < inscrits) {
    return {
      erreurs: { capacite: `Il y a déjà ${inscrits} inscrit${inscrits > 1 ? "s" : ""} actif${inscrits > 1 ? "s" : ""}.` },
      erreurGenerale: null,
    };
  }

  if (d.formateurId) {
    const formateur = await db.membre.findFirst({ where: { id: d.formateurId, actif: true } });
    if (!formateur) {
      return { erreurs: { formateurId: "Formateur introuvable." }, erreurGenerale: null };
    }
  }

  const donnees = {
    nom: d.nom,
    dateDebut: new Date(d.dateDebut),
    dateFin: new Date(d.dateFin),
    horaires: d.horaires || null,
    capacite: d.capacite ?? null,
    formateurId: d.formateurId || null,
  };

  try {
    await db.$transaction(async (tx) => {
      await tx.session.update({ where: { id: session.id }, data: donnees });
      await tracer(tx, {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "SESSION_MODIFIEE",
        entite: "Session",
        entiteId: session.id,
        avant: {
          nom: session.nom,
          dateDebut: session.dateDebut.toISOString(),
          dateFin: session.dateFin.toISOString(),
          horaires: session.horaires,
          capacite: session.capacite,
          formateurId: session.formateurId,
        },
        apres: { ...donnees, dateDebut: d.dateDebut, dateFin: d.dateFin },
      });
    });
  } catch {
    return { erreurs: {}, erreurGenerale: "L'enregistrement a échoué. Réessayez dans un instant." };
  }

  await flash(estScolaire(session.formation.cycle) ? "Classe modifiée." : "Session modifiée.");
  revalidatePath("/courses");
  redirect("/courses");
}

// Supprime la session si elle est vide ; sinon elle est archivée (masquée, restaurable).
// Refus tant qu'il reste des inscrits actifs : il faut d'abord déclarer leur abandon ou les réinscrire ailleurs.
export async function supprimerSession(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const session = await db.session.findFirst({
    where: { id: String(formData.get("id") ?? ""), archiveLe: null },
    include: {
      _count: {
        select: {
          inscriptions: true,
          seances: true,
          pointages: true,
          creneaux: true,
          affectations: true,
          evaluations: true,
        },
      },
    },
  });
  if (!session) {
    return { erreur: "Session introuvable." };
  }

  const actifs = await db.inscription.count({ where: { sessionId: session.id, statut: "ACTIVE" } });
  if (actifs > 0) {
    return {
      erreur: `Impossible : ${actifs} inscription${actifs > 1 ? "s sont" : " est"} encore active${actifs > 1 ? "s" : ""}. Déclarez d'abord l'abandon depuis la fiche de chaque apprenant, ou attendez la fin de la session.`,
    };
  }

  const historique = Object.values(session._count).some((n) => n > 0);

  try {
    await db.$transaction(async (tx) => {
      if (historique) {
        await tx.session.update({ where: { id: session.id }, data: { archiveLe: new Date() } });
      } else {
        await tx.session.delete({ where: { id: session.id } });
      }
      await tracer(tx, {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: historique ? "SESSION_ARCHIVEE" : "SESSION_SUPPRIMEE",
        entite: "Session",
        entiteId: session.id,
        avant: { nom: session.nom, ...session._count },
      });
    });
  } catch {
    return { erreur: "L'opération a échoué. Réessayez dans un instant." };
  }

  await flash(historique ? "Session archivée : son historique est conservé." : "Session supprimée.");
  revalidatePath("/courses");
  redirect("/courses");
}

export async function restaurerSession(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const session = await db.session.findFirst({
    where: { id: String(formData.get("id") ?? ""), archiveLe: { not: null } },
  });
  if (!session) {
    return { erreur: "Session introuvable." };
  }

  await db.$transaction(async (tx) => {
    await tx.session.update({ where: { id: session.id }, data: { archiveLe: null } });
    await tracer(tx, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "SESSION_RESTAUREE",
      entite: "Session",
      entiteId: session.id,
    });
  });

  await flash("Session restaurée.");
  revalidatePath("/courses");
  return { erreur: null };
}
