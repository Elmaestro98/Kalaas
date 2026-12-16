"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import { bilan, effacerAnnee } from "@/lib/suppression";
import { dateDuJour } from "@/lib/echeancier";
import type { EtatAction } from "@/lib/etat-action";
import { prisma } from "@/lib/prisma";
import { clerkClient } from "@clerk/nextjs/server";
import { normaliserTelephone } from "@/lib/telephone";
import { nbPeriodes, verifierDatesPeriodes, type DatesPeriode } from "@/lib/bulletins";
import {
  ErreurAssetEtablissement,
  supprimerAssetEtablissement,
  televerserAssetEtablissement,
  validerAssetEtablissement,
} from "@/lib/assets-etablissement";

// ─── Informations de l'établissement (en-tête des reçus et documents) ───

const telephoneValide = (v: string) => v === "" || normaliserTelephone(v) !== null;

const schemaEtablissement = z.object({
  typeEtablissement: z.enum(["INSTITUT", "UNIVERSITE", "ECOLE"], "Choisissez le type d'établissement."),
  nom: z.string().trim().min(2, "Le nom de l'établissement est obligatoire.").max(120, "120 caractères maximum."),
  ville: z.string().trim().min(2, "La ville est obligatoire.").max(80, "80 caractères maximum."),
  adresse: z.string().trim().max(200, "200 caractères maximum."),
  telephone: z
    .string()
    .trim()
    .refine((v) => normaliserTelephone(v) !== null, "Numéro invalide (ex. 77 123 45 67)."),
  telephone2: z.string().trim().refine(telephoneValide, "Numéro invalide (ex. 33 800 00 00)."),
  ninea: z.string().trim().max(30, "30 caractères maximum."),
  rccm: z.string().trim().max(50, "50 caractères maximum."),
  piedRecu: z.string().trim().max(200, "200 caractères maximum."),
});

export type ChampEtablissement = keyof z.infer<typeof schemaEtablissement>;
export type EtatEtablissement = {
  erreurs: Partial<Record<ChampEtablissement | "logo" | "signature", string>>;
  erreurGenerale: string | null;
};

export async function modifierEtablissement(_etat: EtatEtablissement, formData: FormData): Promise<EtatEtablissement> {
  const { institut, membre } = await exigerRole("DIRECTEUR");

  const fichierLogoValue = formData.get("logo");
  const fichierSignatureValue = formData.get("signature");
  const fichierLogo =
    fichierLogoValue instanceof File && fichierLogoValue.size > 0 ? fichierLogoValue : null;
  const fichierSignature =
    fichierSignatureValue instanceof File && fichierSignatureValue.size > 0 ? fichierSignatureValue : null;
  const erreursAsset: EtatEtablissement["erreurs"] = {};

  if (fichierLogoValue !== null && !(fichierLogoValue instanceof File)) {
    erreursAsset.logo = "Fichier de logo invalide.";
  }
  if (fichierSignatureValue !== null && !(fichierSignatureValue instanceof File)) {
    erreursAsset.signature = "Fichier de signature invalide.";
  }
  for (const [type, fichier] of [["logo", fichierLogo], ["signature", fichierSignature]] as const) {
    if (!fichier) continue;
    try {
      await validerAssetEtablissement(fichier);
    } catch (error) {
      erreursAsset[type] =
        error instanceof ErreurAssetEtablissement ? error.message : "Impossible de vérifier ce fichier.";
    }
  }

  const resultat = schemaEtablissement.safeParse(Object.fromEntries(formData));
  if (!resultat.success || Object.keys(erreursAsset).length > 0) {
    const erreurs: EtatEtablissement["erreurs"] = { ...erreursAsset };
    if (!resultat.success) {
      const { fieldErrors } = z.flattenError(resultat.error);
      for (const [champ, messages] of Object.entries(fieldErrors)) {
        if (messages?.[0]) erreurs[champ as ChampEtablissement] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null };
  }
  const d = resultat.data;

  const avant = {
    nom: institut.nom,
    typeEtablissement: institut.typeEtablissement,
    ville: institut.ville,
    adresse: institut.adresse,
    telephone: institut.telephone,
    telephone2: institut.telephone2,
    ninea: institut.ninea,
    rccm: institut.rccm,
    piedRecu: institut.piedRecu,
    logoStoragePath: institut.logoStoragePath,
    signatureStoragePath: institut.signatureStoragePath,
  };

  let nouveauLogoPath: string | null = null;
  let nouvelleSignaturePath: string | null = null;
  try {
    if (fichierLogo) {
      nouveauLogoPath = await televerserAssetEtablissement(institut.id, "logo", fichierLogo);
    }
    if (fichierSignature) {
      nouvelleSignaturePath = await televerserAssetEtablissement(institut.id, "signature", fichierSignature);
    }

    const donnees = {
      nom: d.nom,
      typeEtablissement: d.typeEtablissement,
      ville: d.ville,
      adresse: d.adresse || null,
      telephone: normaliserTelephone(d.telephone),
      telephone2: d.telephone2 ? normaliserTelephone(d.telephone2) : null,
      ninea: d.ninea || null,
      rccm: d.rccm || null,
      piedRecu: d.piedRecu || null,
      ...(nouveauLogoPath ? { logoStoragePath: nouveauLogoPath } : {}),
      ...(nouvelleSignaturePath ? { signatureStoragePath: nouvelleSignaturePath } : {}),
    };

    // Institut n'est pas un modèle « tenant » : ciblage explicite du contexte actif.
    await prisma.$transaction([
      prisma.institut.update({ where: { id: institut.id }, data: donnees }),
      prisma.journalAudit.create({
        data: {
          institutId: institut.id,
          auteurId: membre.utilisateurId,
          action: "ETABLISSEMENT_MODIFIE",
          entite: "Institut",
          entiteId: institut.id,
          avant,
          apres: donnees,
        },
      }),
    ]);
  } catch (error) {
    for (const [type, chemin] of [
      ["logo", nouveauLogoPath],
      ["signature", nouvelleSignaturePath],
    ] as const) {
      if (!chemin) continue;
      try {
        await supprimerAssetEtablissement(institut.id, type, chemin);
      } catch (erreurNettoyage) {
        console.error(`Nettoyage du fichier ${type} après échec de sauvegarde impossible`, erreurNettoyage);
      }
    }
    console.error("Enregistrement des informations de l'établissement impossible", error);
    return {
      erreurs: {},
      erreurGenerale:
        error instanceof ErreurAssetEtablissement
          ? error.message
          : "L'enregistrement a échoué. Vérifiez le stockage Supabase puis réessayez.",
    };
  }

  for (const [type, ancien, nouveau] of [
    ["logo", avant.logoStoragePath, nouveauLogoPath],
    ["signature", avant.signatureStoragePath, nouvelleSignaturePath],
  ] as const) {
    if (!ancien || !nouveau || ancien === nouveau) continue;
    try {
      await supprimerAssetEtablissement(institut.id, type, ancien);
    } catch (error) {
      console.error(`Suppression de l'ancien fichier ${type} impossible`, error);
    }
  }

  // Le même nom dans le sélecteur d'établissement (organisation Clerk) : sans effet bloquant si Clerk échoue
  if (d.nom !== institut.nom) {
    try {
      const clerk = await clerkClient();
      await clerk.organizations.updateOrganization(institut.clerkOrgId, { name: d.nom });
    } catch {
      // Le nom reste correct sur les documents ; le sélecteur sera mis à jour au prochain essai
    }
  }

  await flash("Informations de l'établissement enregistrées.");
  revalidatePath("/", "layout");
  revalidatePath("/documents", "layout");
  return { erreurs: {}, erreurGenerale: null };
}

// ─── Années académiques ────────────────────────────

const schemaAnnee = z
  .object({
    libelle: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{4}$/, "Format attendu : 2026-2027."),
    dateDebut: z.iso.date("Date de début invalide."),
    dateFin: z.iso.date("Date de fin invalide."),
    enCours: z.string().optional(),
  })
  .refine((d) => d.dateFin > d.dateDebut, {
    message: "La date de fin doit être après la date de début.",
    path: ["dateFin"],
  });

export type ChampAnnee = "libelle" | "dateDebut" | "dateFin";

export type EtatAnnee = {
  erreurs: Partial<Record<ChampAnnee, string>>;
  erreurGenerale: string | null;
  succes: boolean;
};

export async function creerAnneeAcademique(
  _etat: EtatAnnee,
  formData: FormData,
): Promise<EtatAnnee> {
  const { institut, db } = await exigerRole("DIRECTEUR");

  const resultat = schemaAnnee.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    const { fieldErrors } = z.flattenError(resultat.error);
    const erreurs: EtatAnnee["erreurs"] = {};
    for (const [champ, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) {
        erreurs[champ as ChampAnnee] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null, succes: false };
  }
  const d = resultat.data;

  const existe = await db.anneeAcademique.findFirst({ where: { libelle: d.libelle } });
  if (existe) {
    return { erreurs: { libelle: "Cette année académique existe déjà." }, erreurGenerale: null, succes: false };
  }

  const enCours = d.enCours === "on";
  // Une année achevée (reprise d'historique) est permise, mais elle ne peut pas être l'année en cours
  if (enCours && new Date(d.dateFin) < dateDuJour()) {
    return {
      erreurs: { dateFin: "Une année achevée ne peut pas être l'année en cours : décochez la case." },
      erreurGenerale: null,
      succes: false,
    };
  }
  try {
    await db.$transaction(async (tx) => {
      if (enCours) {
        await tx.anneeAcademique.updateMany({ where: { enCours: true }, data: { enCours: false } });
      }
      await tx.anneeAcademique.create({
        data: {
          institutId: institut.id,
          libelle: d.libelle,
          dateDebut: new Date(d.dateDebut),
          dateFin: new Date(d.dateFin),
          enCours,
        },
      });
    });
  } catch {
    return { erreurs: {}, erreurGenerale: "L'enregistrement a échoué. Réessayez.", succes: false };
  }

  await flash(institut.typeEtablissement === "ECOLE" ? "Année scolaire créée." : "Année académique créée.");
  revalidatePath("/settings");
  return { erreurs: {}, erreurGenerale: null, succes: true };
}

export async function definirAnneeEnCours(formData: FormData): Promise<void> {
  const { db } = await exigerRole("DIRECTEUR");
  const id = String(formData.get("id") ?? "");

  const annee = await db.anneeAcademique.findFirst({ where: { id, archiveLe: null } });
  if (!annee) {
    return;
  }

  await db.$transaction([
    db.anneeAcademique.updateMany({ where: { enCours: true }, data: { enCours: false } }),
    db.anneeAcademique.update({ where: { id: annee.id }, data: { enCours: true } }),
  ]);

  await flash(`${annee.libelle} est maintenant l'année en cours.`);
  revalidatePath("/settings");
  revalidatePath("/courses");
}

// ─── Préfixe des matricules ────────────────────────

const schemaPrefixe = z.object({
  prefixeMatricule: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}$/, "De 2 à 6 lettres ou chiffres, sans espace (ex. ITF)."),
});

export type EtatPrefixe = { erreur: string | null; succes: boolean };

export async function modifierPrefixeMatricule(
  _etat: EtatPrefixe,
  formData: FormData,
): Promise<EtatPrefixe> {
  const { institut } = await exigerRole("DIRECTEUR");

  const resultat = schemaPrefixe.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    return { erreur: resultat.error.issues[0].message, succes: false };
  }

  // Institut n'est pas un modèle « tenant » : on passe par le client brut,
  // en ciblant explicitement l'établissement du contexte.
  await prisma.institut.update({
    where: { id: institut.id },
    data: { prefixeMatricule: resultat.data.prefixeMatricule },
  });

  await flash("Préfixe des matricules enregistré.");
  revalidatePath("/settings");
  return { erreur: null, succes: true };
}

// ─── Plafond des dépenses saisies par un caissier ───

export type EtatPlafond = { erreur: string | null; succes: boolean };

export async function modifierPlafondDepense(_etat: EtatPlafond, formData: FormData): Promise<EtatPlafond> {
  const { institut, membre } = await exigerRole("DIRECTEUR");

  // « aucune » = pas de limite ; sinon un montant (0 = le caissier ne peut pas saisir de dépense)
  const regle = String(formData.get("regle") ?? "");
  let plafond: number | null = null;
  if (regle === "plafond") {
    const montant = Number(formData.get("montant"));
    if (!Number.isInteger(montant) || montant < 0 || montant > 100_000_000) {
      return { erreur: "Montant invalide.", succes: false };
    }
    plafond = montant;
  } else if (regle === "interdit") {
    plafond = 0;
  } else if (regle !== "aucune") {
    return { erreur: "Choisissez une règle.", succes: false };
  }

  // Institut n'est pas un modèle « tenant » : client brut, établissement du contexte ciblé explicitement
  await prisma.$transaction([
    prisma.institut.update({ where: { id: institut.id }, data: { plafondDepenseCaissier: plafond } }),
    prisma.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "PLAFOND_DEPENSE_MODIFIE",
        entite: "Institut",
        entiteId: institut.id,
        avant: { plafondDepenseCaissier: institut.plafondDepenseCaissier },
        apres: { plafondDepenseCaissier: plafond },
      },
    }),
  ]);

  revalidatePath("/settings");
  await flash("Règle des dépenses enregistrée.");
  revalidatePath("/expenses/new");
  return { erreur: null, succes: true };
}

// ─── Salles (emplois du temps) ─────────────────────

const schemaSalle = z.object({
  nom: z.string().trim().min(1, "Indiquez le nom de la salle.").max(40, "40 caractères maximum."),
  capacite: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int("Nombre entier.").min(1, "Au moins 1 place.").max(2000).optional(),
  ),
});

export type EtatSalle = { erreur: string | null; succes: number };

export async function ajouterSalle(etat: EtatSalle, formData: FormData): Promise<EtatSalle> {
  const { institut, db } = await exigerRole("DIRECTEUR");

  const resultat = schemaSalle.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    return { erreur: resultat.error.issues[0].message, succes: etat.succes };
  }
  const { nom, capacite } = resultat.data;

  const existe = await db.salle.findFirst({ where: { nom: { equals: nom, mode: "insensitive" } } });
  if (existe) {
    if (!existe.active) {
      await db.salle.update({ where: { id: existe.id }, data: { active: true, capacite: capacite ?? existe.capacite } });
      revalidatePath("/settings");
      return { erreur: null, succes: etat.succes + 1 };
    }
    return { erreur: "Une salle porte déjà ce nom.", succes: etat.succes };
  }

  await db.salle.create({ data: { institutId: institut.id, nom, capacite: capacite ?? null } });
  await flash(`Salle « ${nom} » ajoutée.`);
  revalidatePath("/settings");
  revalidatePath("/timetable");
  return { erreur: null, succes: etat.succes + 1 };
}

// Une salle n'est jamais supprimée (elle peut figurer dans d'anciens emplois du temps) :
// elle est désactivée et n'est plus proposée.
export async function desactiverSalle(formData: FormData): Promise<void> {
  const { db } = await exigerRole("DIRECTEUR");
  const id = String(formData.get("id") ?? "");

  const salle = await db.salle.findFirst({ where: { id } });
  if (!salle) {
    return;
  }
  await db.salle.update({ where: { id: salle.id }, data: { active: false } });
  await flash(`Salle « ${salle.nom} » désactivée.`);
  revalidatePath("/settings");
  revalidatePath("/timetable");
}

// ─── Découpage de l'année scolaire (écoles) ────────

export type EtatDecoupage = { erreur: string | null };

export async function modifierDecoupage(_etat: EtatDecoupage, formData: FormData): Promise<EtatDecoupage> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const lu = z.enum(["TRIMESTRES", "SEMESTRES"]).safeParse(formData.get("decoupage"));
  if (!lu.success) {
    return { erreur: "Choisissez trimestres ou semestres." };
  }
  const decoupage = lu.data;

  // Passer en semestres laisserait sans période les évaluations du 3e trimestre
  if (decoupage === "SEMESTRES") {
    const auTroisieme = await db.evaluation.count({ where: { periode: { gt: 2 } } });
    if (auTroisieme > 0) {
      return {
        erreur: `${auTroisieme} évaluation${auTroisieme > 1 ? "s sont rattachées" : " est rattachée"} au 3e trimestre : impossible de passer en semestres.`,
      };
    }
  }

  // Institut n'est pas un modèle « tenant » : client brut, établissement du contexte ciblé explicitement
  await prisma.$transaction([
    prisma.institut.update({ where: { id: institut.id }, data: { decoupageScolaire: decoupage } }),
    prisma.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "DECOUPAGE_SCOLAIRE_MODIFIE",
        entite: "Institut",
        entiteId: institut.id,
        avant: { decoupageScolaire: institut.decoupageScolaire },
        apres: { decoupageScolaire: decoupage },
      },
    }),
  ]);

  await flash(decoupage === "TRIMESTRES" ? "L'année est découpée en trimestres." : "L'année est découpée en semestres.");
  revalidatePath("/", "layout");
  return { erreur: null };
}

// ─── Dates des périodes (écoles) ───────────────────

export type EtatDatesPeriodes = { erreur: string | null };

export async function enregistrerDatesPeriodes(_etat: EtatDatesPeriodes, formData: FormData): Promise<EtatDatesPeriodes> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const annee = await db.anneeAcademique.findFirst({ where: { id: String(formData.get("anneeId") ?? "") } });
  if (!annee) {
    return { erreur: "Année scolaire introuvable." };
  }

  const nb = nbPeriodes(institut.decoupageScolaire);
  const dates: DatesPeriode[] = Array.from({ length: nb }, (_, i) => ({
    numero: i + 1,
    dateDebut: String(formData.get(`debut_${i + 1}`) ?? ""),
    dateFin: String(formData.get(`fin_${i + 1}`) ?? ""),
  }));
  const jour = (d: Date) => d.toISOString().slice(0, 10);
  const erreur = verifierDatesPeriodes(dates, jour(annee.dateDebut), jour(annee.dateFin));
  if (erreur) {
    return { erreur };
  }

  await db.$transaction(async (tx) => {
    for (const d of dates) {
      const valeurs = { dateDebut: new Date(d.dateDebut), dateFin: new Date(d.dateFin) };
      await tx.periodeScolaire.upsert({
        where: { anneeAcademiqueId_numero: { anneeAcademiqueId: annee.id, numero: d.numero } },
        create: { institutId: institut.id, anneeAcademiqueId: annee.id, numero: d.numero, ...valeurs },
        update: valeurs,
      });
    }
    // Passage de trimestres à semestres : l'ancienne 3e période n'a plus de sens
    await tx.periodeScolaire.deleteMany({ where: { anneeAcademiqueId: annee.id, numero: { gt: nb } } });
    await tx.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "DATES_PERIODES_MODIFIEES",
        entite: "AnneeAcademique",
        entiteId: annee.id,
        apres: dates,
      },
    });
  });

  await flash(`Dates des périodes de ${annee.libelle} enregistrées.`);
  revalidatePath("/settings");
  revalidatePath("/grades", "layout");
  return { erreur: null };
}

// ─── Années académiques : modification, archivage, suppression ───

export async function modifierAnneeAcademique(
  anneeId: string,
  _etat: EtatAnnee,
  formData: FormData,
): Promise<EtatAnnee> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const annee = await db.anneeAcademique.findFirst({ where: { id: anneeId } });
  if (!annee) {
    return { erreurs: {}, erreurGenerale: "Année introuvable.", succes: false };
  }

  const resultat = schemaAnnee.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    const { fieldErrors } = z.flattenError(resultat.error);
    const erreurs: EtatAnnee["erreurs"] = {};
    for (const [champ, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) {
        erreurs[champ as ChampAnnee] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null, succes: false };
  }
  const d = resultat.data;

  const doublon = await db.anneeAcademique.findFirst({ where: { libelle: d.libelle, id: { not: annee.id } } });
  if (doublon) {
    return { erreurs: { libelle: "Cette année existe déjà." }, erreurGenerale: null, succes: false };
  }

  // Les sessions gardent leurs propres dates : modifier l'année ne les déplace pas
  try {
    await db.$transaction(async (tx) => {
      await tx.anneeAcademique.update({
        where: { id: annee.id },
        data: { libelle: d.libelle, dateDebut: new Date(d.dateDebut), dateFin: new Date(d.dateFin) },
      });
      await tracer(tx, {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "ANNEE_MODIFIEE",
        entite: "AnneeAcademique",
        entiteId: annee.id,
        avant: {
          libelle: annee.libelle,
          dateDebut: annee.dateDebut.toISOString().slice(0, 10),
          dateFin: annee.dateFin.toISOString().slice(0, 10),
        },
        apres: { libelle: d.libelle, dateDebut: d.dateDebut, dateFin: d.dateFin },
      });
    });
  } catch {
    return { erreurs: {}, erreurGenerale: "L'enregistrement a échoué. Réessayez.", succes: false };
  }

  await flash("Année modifiée.");
  revalidatePath("/settings");
  return { erreurs: {}, erreurGenerale: null, succes: true };
}

// Suppression définitive : l'année, ses sessions et tout ce qui en dépend. Jamais l'année « en cours ».
export async function supprimerAnneeAcademique(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const annee = await db.anneeAcademique.findFirst({ where: { id: String(formData.get("id") ?? "") } });
  if (!annee) {
    return { erreur: "Année introuvable." };
  }
  if (annee.enCours) {
    return { erreur: "C'est l'année en cours : définissez d'abord une autre année comme année en cours." };
  }

  let resultat;
  try {
    resultat = await db.$transaction(
      async (tx) => {
        const r = await effacerAnnee(tx, annee.id);
        await tracer(tx, {
          institutId: institut.id,
          auteurId: membre.utilisateurId,
          action: "ANNEE_SUPPRIMEE",
          entite: "AnneeAcademique",
          entiteId: annee.id,
          avant: { libelle: annee.libelle, ...r },
        });
        return r;
      },
      { maxWait: 10_000, timeout: 120_000 },
    );
  } catch {
    return { erreur: "La suppression a échoué. Rien n'a été effacé : réessayez." };
  }

  await flash(`Année ${annee.libelle} supprimée définitivement${bilan(resultat)}.`);
  revalidatePath("/settings");
  revalidatePath("/courses");
  revalidatePath("/students");
  revalidatePath("/payments");
  return { erreur: null };
}

export async function restaurerAnneeAcademique(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const annee = await db.anneeAcademique.findFirst({
    where: { id: String(formData.get("id") ?? ""), archiveLe: { not: null } },
  });
  if (!annee) {
    return { erreur: "Année introuvable." };
  }
  await db.$transaction(async (tx) => {
    await tx.anneeAcademique.update({ where: { id: annee.id }, data: { archiveLe: null } });
    await tracer(tx, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "ANNEE_RESTAUREE",
      entite: "AnneeAcademique",
      entiteId: annee.id,
    });
  });
  await flash(`Année ${annee.libelle} restaurée.`);
  revalidatePath("/settings");
  return { erreur: null };
}

// ─── Seuil de validation des grosses dépenses (par le Directeur général, ou le Directeur) ───

export async function modifierSeuilValidation(_etat: EtatPlafond, formData: FormData): Promise<EtatPlafond> {
  const { institut, membre } = await exigerRole("DIRECTEUR");
  const actif = formData.get("actif") === "oui";
  let seuil: number | null = null;
  if (actif) {
    const montant = Number(formData.get("montant"));
    if (!Number.isInteger(montant) || montant < 1 || montant > 1_000_000_000) {
      return { erreur: "Indiquez un montant en FCFA.", succes: false };
    }
    seuil = montant;
  }

  // Institut n'est pas un modèle « tenant » : client brut, établissement du contexte ciblé explicitement
  await prisma.$transaction([
    prisma.institut.update({ where: { id: institut.id }, data: { seuilValidationDepense: seuil } }),
    prisma.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "SEUIL_VALIDATION_MODIFIE",
        entite: "Institut",
        entiteId: institut.id,
        avant: { seuilValidationDepense: institut.seuilValidationDepense },
        apres: { seuilValidationDepense: seuil },
      },
    }),
  ]);

  revalidatePath("/settings");
  revalidatePath("/expenses");
  await flash(seuil === null ? "Validation des dépenses désactivée." : "Seuil de validation enregistré.");
  return { erreur: null, succes: true };
}
