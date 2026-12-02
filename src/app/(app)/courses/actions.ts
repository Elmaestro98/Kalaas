"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import type { EtatAction } from "@/lib/etat-action";
import { CYCLES, aDesNiveaux, codeNiveau, estLmd, estSante, intituleNiveau } from "@/lib/lmd";

const MONTANT_MAX = 100_000_000;

const schemaFormation = z
  .object({
    cycle: z.enum(
      ["FORMATION_COURTE", "BTS", "LICENCE", "MASTER", "DOCTORAT", "SANTE", "PRESCOLAIRE", "ELEMENTAIRE", "MOYEN", "SECONDAIRE"],
      "Choisissez le type de formation.",
    ),
    intitule: z.string().trim().max(120, "120 caractères maximum."),
    filiere: z.string().trim().max(80, "80 caractères maximum."),
    niveau: z.preprocess(
      (v) => (v === "" || v === undefined ? undefined : v),
      z.coerce.number().int().optional(),
    ),
    dureeMois: z.coerce
      .number()
      .int("Indiquez un nombre de mois entier.")
      .min(1, "Au moins 1 mois.")
      .max(60, "60 mois maximum."),
    fraisInscription: z.coerce
      .number()
      .int("Montant sans virgule.")
      .min(0, "Montant invalide.")
      .max(MONTANT_MAX, "Montant trop élevé, vérifiez le nombre de zéros."),
    prixTotal: z.coerce
      .number()
      .int("Montant sans virgule.")
      .min(1, "Indiquez le prix de la formation.")
      .max(MONTANT_MAX, "Montant trop élevé, vérifiez le nombre de zéros."),
    nbMensualites: z.coerce
      .number()
      .int("Indiquez un nombre entier.")
      .min(1, "Au moins 1 mensualité.")
      .max(36, "36 mensualités maximum."),
  })
  .superRefine((d, ctx) => {
    if (!aDesNiveaux(d.cycle)) {
      if (d.intitule.length < 2) {
        ctx.addIssue({ code: "custom", path: ["intitule"], message: "Indiquez l'intitulé de la formation." });
      }
      return;
    }
    // La filière est obligatoire en LMD ; à l'école, la série (lycée) est facultative
    if ((estLmd(d.cycle) || estSante(d.cycle)) && d.filiere.length < 2) {
      ctx.addIssue({ code: "custom", path: ["filiere"], message: "Indiquez la filière (ex. Informatique de gestion)." });
    }
    const max = CYCLES[d.cycle].niveaux.length;
    if (!d.niveau || d.niveau < 1 || d.niveau > max) {
      ctx.addIssue({ code: "custom", path: ["niveau"], message: "Choisissez le niveau." });
    }
  });

export type ChampFormation =
  | "cycle"
  | "intitule"
  | "filiere"
  | "niveau"
  | "dureeMois"
  | "fraisInscription"
  | "prixTotal"
  | "nbMensualites";

export type EtatFormation = {
  erreurs: Partial<Record<ChampFormation, string>>;
  erreurGenerale: string | null;
};

export async function creerFormation(
  _etat: EtatFormation,
  formData: FormData,
): Promise<EtatFormation> {
  const { institut, db } = await exigerRole("DIRECTEUR");

  const resultat = schemaFormation.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    const { fieldErrors } = z.flattenError(resultat.error);
    const erreurs: EtatFormation["erreurs"] = {};
    for (const [champ, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) {
        erreurs[champ as ChampFormation] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null };
  }
  const d = resultat.data;
  const avecNiveaux = aDesNiveaux(d.cycle);
  const filiere = avecNiveaux && d.filiere ? d.filiere : null;

  // Avec niveaux, l'intitulé est construit automatiquement : « Licence Informatique — L2 », « CM1 », « Tle S »
  const intitule = avecNiveaux ? intituleNiveau(d.cycle, d.filiere, d.niveau!) : d.intitule;

  const doublon = avecNiveaux
    ? await db.formation.findFirst({
        where: {
          active: true,
          cycle: d.cycle,
          niveau: d.niveau,
          filiere: filiere ? { equals: filiere, mode: "insensitive" } : null,
        },
      })
    : await db.formation.findFirst({
        where: { active: true, intitule: { equals: intitule, mode: "insensitive" } },
      });
  if (doublon) {
    return avecNiveaux
      ? {
          erreurs: {
            niveau: `${estSante(d.cycle) ? "La" : "Le niveau"} ${codeNiveau(d.cycle, d.niveau!)} existe déjà${filiere ? " pour cette filière" : ""}.`,
          },
          erreurGenerale: null,
        }
      : { erreurs: { intitule: "Une formation porte déjà ce nom." }, erreurGenerale: null };
  }

  try {
    await db.formation.create({
      data: {
        institutId: institut.id,
        intitule,
        cycle: d.cycle,
        filiere,
        niveau: avecNiveaux ? d.niveau : null,
        dureeMois: d.dureeMois,
        fraisInscription: d.fraisInscription,
        prixTotal: d.prixTotal,
        nbMensualites: d.nbMensualites,
      },
    });
  } catch {
    return {
      erreurs: {},
      erreurGenerale: "L'enregistrement a échoué. Réessayez dans un instant.",
    };
  }

  await flash("Formation créée.");
  revalidatePath("/courses");
  redirect("/courses");
}

// ─── Modification, archivage, suppression ───────────────────

// Le type (cycle) et le niveau ne changent pas : ils structurent les classes, notes et réinscriptions.
// Les nouveaux tarifs s'appliquent aux prochaines inscriptions ; les échéanciers existants ne bougent pas.
export async function modifierFormation(
  formationId: string,
  _etat: EtatFormation,
  formData: FormData,
): Promise<EtatFormation> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");

  const formation = await db.formation.findFirst({ where: { id: formationId } });
  if (!formation) {
    return { erreurs: {}, erreurGenerale: "Formation introuvable." };
  }

  const resultat = schemaFormation.safeParse({
    ...Object.fromEntries(formData),
    cycle: formation.cycle,
    niveau: formation.niveau ?? "",
  });
  if (!resultat.success) {
    const { fieldErrors } = z.flattenError(resultat.error);
    const erreurs: EtatFormation["erreurs"] = {};
    for (const [champ, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) {
        erreurs[champ as ChampFormation] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null };
  }
  const d = resultat.data;
  const avecNiveaux = aDesNiveaux(d.cycle);
  const filiere = avecNiveaux && d.filiere ? d.filiere : null;
  const intitule = avecNiveaux ? intituleNiveau(d.cycle, d.filiere, d.niveau!) : d.intitule;

  const doublon = avecNiveaux
    ? await db.formation.findFirst({
        where: {
          id: { not: formation.id },
          active: true,
          cycle: d.cycle,
          niveau: d.niveau,
          filiere: filiere ? { equals: filiere, mode: "insensitive" } : null,
        },
      })
    : await db.formation.findFirst({
        where: { id: { not: formation.id }, active: true, intitule: { equals: intitule, mode: "insensitive" } },
      });
  if (doublon) {
    return avecNiveaux
      ? { erreurs: { filiere: "Ce niveau existe déjà pour cette filière." }, erreurGenerale: null }
      : { erreurs: { intitule: "Une formation porte déjà ce nom." }, erreurGenerale: null };
  }

  const donnees = {
    intitule,
    filiere,
    dureeMois: d.dureeMois,
    fraisInscription: d.fraisInscription,
    prixTotal: d.prixTotal,
    nbMensualites: d.nbMensualites,
  };

  try {
    await db.$transaction(async (tx) => {
      await tx.formation.update({ where: { id: formation.id }, data: donnees });
      await tracer(tx, {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "FORMATION_MODIFIEE",
        entite: "Formation",
        entiteId: formation.id,
        avant: {
          intitule: formation.intitule,
          filiere: formation.filiere,
          dureeMois: formation.dureeMois,
          fraisInscription: formation.fraisInscription,
          prixTotal: formation.prixTotal,
          nbMensualites: formation.nbMensualites,
        },
        apres: donnees,
      });
    });
  } catch {
    return { erreurs: {}, erreurGenerale: "L'enregistrement a échoué. Réessayez dans un instant." };
  }

  await flash("Formation modifiée.");
  revalidatePath("/courses");
  redirect(`/courses/${formation.id}`);
}

// Supprime la formation si rien n'y est rattaché ; sinon elle est archivée (masquée, restaurable)
export async function supprimerFormation(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const formation = await db.formation.findFirst({
    where: { id: String(formData.get("id") ?? "") },
    include: { _count: { select: { sessions: true, matieres: true, unitesEnseignement: true, modulesSante: true } } },
  });
  if (!formation) {
    return { erreur: "Formation introuvable." };
  }

  const c = formation._count;
  const historique = c.sessions + c.matieres + c.unitesEnseignement + c.modulesSante > 0;

  try {
    await db.$transaction(async (tx) => {
      if (historique) {
        await tx.formation.update({ where: { id: formation.id }, data: { active: false } });
      } else {
        await tx.formation.delete({ where: { id: formation.id } });
      }
      await tracer(tx, {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: historique ? "FORMATION_ARCHIVEE" : "FORMATION_SUPPRIMEE",
        entite: "Formation",
        entiteId: formation.id,
        avant: { intitule: formation.intitule, sessions: c.sessions, matieres: c.matieres },
      });
    });
  } catch {
    return { erreur: "L'opération a échoué. Réessayez dans un instant." };
  }

  await flash(historique ? "Formation archivée : ses sessions et son historique sont conservés." : "Formation supprimée.");
  revalidatePath("/courses");
  redirect("/courses");
}

export async function restaurerFormation(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const formation = await db.formation.findFirst({ where: { id: String(formData.get("id") ?? ""), active: false } });
  if (!formation) {
    return { erreur: "Formation introuvable." };
  }

  // Une formation active ne doit pas déjà occuper la même place dans le catalogue
  const doublon = await db.formation.findFirst({
    where: aDesNiveaux(formation.cycle)
      ? { active: true, cycle: formation.cycle, niveau: formation.niveau, filiere: formation.filiere }
      : { active: true, intitule: { equals: formation.intitule, mode: "insensitive" } },
  });
  if (doublon) {
    return { erreur: `Une formation active « ${doublon.intitule} » existe déjà : modifiez-la ou archivez-la d'abord.` };
  }

  await db.$transaction(async (tx) => {
    await tx.formation.update({ where: { id: formation.id }, data: { active: true } });
    await tracer(tx, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "FORMATION_RESTAUREE",
      entite: "Formation",
      entiteId: formation.id,
    });
  });

  await flash("Formation restaurée.");
  revalidatePath("/courses");
  return { erreur: null };
}
