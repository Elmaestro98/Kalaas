"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { SCOLARITE } from "@/lib/roles";
import { tracer } from "@/lib/audit";
import { normaliserTelephone } from "@/lib/telephone";
import { dateDuJour } from "@/lib/echeancier";
import { supprimerPhotoApprenant } from "@/lib/photo-apprenants";
import { bilan, effacerApprenant, effacerInscriptions } from "@/lib/suppression";
import type { EtatAction } from "@/lib/etat-action";

const MSG_TELEPHONE = "Numéro invalide (ex. 77 123 45 67).";

const schemaApprenant = z
  .object({
    prenom: z.string().trim().min(1, "Indiquez le prénom.").max(60, "60 caractères maximum."),
    nom: z.string().trim().min(1, "Indiquez le nom.").max(60, "60 caractères maximum."),
    telephone: z.string().trim(),
    email: z.string().trim().max(120, "120 caractères maximum."),
    dateNaissance: z.string(),
    lieuNaissance: z.string().trim().max(80, "80 caractères maximum."),
    sexe: z.enum(["F", "M", ""]),
    diplomeAcces: z.string().trim().max(80, "80 caractères maximum."),
    pieceIdentite: z.string().trim().max(40, "40 caractères maximum."),
    tuteurNom: z.string().trim().max(80, "80 caractères maximum."),
    tuteurTelephone: z.string().trim(),
  })
  .superRefine((d, ctx) => {
    // Téléphone facultatif (apprenant repris sans numéro) ; s'il est saisi, il doit être valide
    if (d.telephone && normaliserTelephone(d.telephone) === null) {
      ctx.addIssue({ code: "custom", path: ["telephone"], message: MSG_TELEPHONE });
    }
    if (d.tuteurTelephone && normaliserTelephone(d.tuteurTelephone) === null) {
      ctx.addIssue({ code: "custom", path: ["tuteurTelephone"], message: MSG_TELEPHONE });
    }
    if (d.email && !z.email().safeParse(d.email).success) {
      ctx.addIssue({ code: "custom", path: ["email"], message: "Adresse e-mail invalide." });
    }
    if (d.dateNaissance && !z.iso.date().safeParse(d.dateNaissance).success) {
      ctx.addIssue({ code: "custom", path: ["dateNaissance"], message: "Date invalide." });
    }
  });

export type ChampApprenant = keyof z.infer<typeof schemaApprenant>;

export type EtatApprenant = {
  erreurs: Partial<Record<ChampApprenant, string>>;
  erreurGenerale: string | null;
};

const vide = (v: string) => (v ? v : null);

// Modifie la fiche (identité, contacts, dossier). Le matricule et les inscriptions ne changent pas.
export async function modifierApprenant(
  apprenantId: string,
  _etat: EtatApprenant,
  formData: FormData,
): Promise<EtatApprenant> {
  const { institut, membre, db } = await exigerRole(...SCOLARITE);

  const apprenant = await db.apprenant.findFirst({ where: { id: apprenantId } });
  if (!apprenant) {
    return { erreurs: {}, erreurGenerale: "Fiche introuvable." };
  }

  const resultat = schemaApprenant.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    const { fieldErrors } = z.flattenError(resultat.error);
    const erreurs: EtatApprenant["erreurs"] = {};
    for (const [champ, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) {
        erreurs[champ as ChampApprenant] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null };
  }
  const d = resultat.data;

  const donnees = {
    prenom: d.prenom,
    nom: d.nom,
    telephone: d.telephone ? normaliserTelephone(d.telephone) : null,
    email: vide(d.email),
    dateNaissance: d.dateNaissance ? new Date(d.dateNaissance) : null,
    lieuNaissance: vide(d.lieuNaissance),
    sexe: d.sexe ? d.sexe : null,
    diplomeAcces: vide(d.diplomeAcces),
    pieceIdentite: vide(d.pieceIdentite),
    tuteurNom: vide(d.tuteurNom),
    tuteurTelephone: d.tuteurTelephone ? normaliserTelephone(d.tuteurTelephone) : null,
  };

  try {
    await db.$transaction(async (tx) => {
      await tx.apprenant.update({ where: { id: apprenant.id }, data: donnees });
      await tracer(tx, {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "APPRENANT_MODIFIE",
        entite: "Apprenant",
        entiteId: apprenant.id,
        avant: {
          prenom: apprenant.prenom,
          nom: apprenant.nom,
          telephone: apprenant.telephone,
          email: apprenant.email,
          tuteurNom: apprenant.tuteurNom,
          tuteurTelephone: apprenant.tuteurTelephone,
        },
        apres: { ...donnees, dateNaissance: d.dateNaissance || null },
      });
    });
  } catch {
    return { erreurs: {}, erreurGenerale: "L'enregistrement a échoué. Réessayez dans un instant." };
  }

  await flash("Fiche modifiée.");
  revalidatePath("/students");
  redirect(`/students/${apprenant.id}`);
}

// Suppression définitive : la fiche ET tout ce qui lui est lié (inscriptions, échéances, notes, présences,
// paiements…). Les soldes, la caisse et les rapports sont recalculés ; une trace reste dans le journal d'audit.
export async function supprimerApprenant(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const apprenant = await db.apprenant.findFirst({ where: { id: String(formData.get("id") ?? "") } });
  if (!apprenant) {
    return { erreur: "Fiche introuvable." };
  }
  const nom = `${apprenant.prenom} ${apprenant.nom}`;

  let resultat;
  try {
    resultat = await db.$transaction(
      async (tx) => {
        const r = await effacerApprenant(tx, apprenant.id);
        await tracer(tx, {
          institutId: institut.id,
          auteurId: membre.utilisateurId,
          action: "APPRENANT_SUPPRIME",
          entite: "Apprenant",
          entiteId: apprenant.id,
          avant: { nom, matricule: apprenant.matricule, telephone: apprenant.telephone, ...r },
        });
        return r;
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  } catch {
    return { erreur: "La suppression a échoué. Rien n'a été effacé : réessayez dans un instant." };
  }

  // La photo ne sert plus : on la retire du stockage (sans bloquer si ça échoue)
  if (apprenant.photoStoragePath) {
    try {
      await supprimerPhotoApprenant(apprenant.photoStoragePath);
    } catch (e) {
      console.error("Suppression de la photo impossible", e);
    }
  }

  await flash(`${nom} supprimé(e) définitivement${bilan(resultat)}.`);
  revalidatePath("/students");
  revalidatePath("/payments");
  revalidatePath("/unpaid");
  revalidatePath("/dashboard");
  redirect("/students");
}

export async function restaurerApprenant(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const apprenant = await db.apprenant.findFirst({
    where: { id: String(formData.get("id") ?? ""), archiveLe: { not: null } },
  });
  if (!apprenant) {
    return { erreur: "Fiche introuvable." };
  }

  await db.$transaction(async (tx) => {
    await tx.apprenant.update({ where: { id: apprenant.id }, data: { archiveLe: null } });
    await tracer(tx, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "APPRENANT_RESTAURE",
      entite: "Apprenant",
      entiteId: apprenant.id,
    });
  });

  await flash("Fiche restaurée.");
  revalidatePath("/students");
  revalidatePath(`/students/${apprenant.id}`);
  return { erreur: null };
}

// ─── Inscriptions : abandon, réactivation, suppression ─────────────

// Abandon : l'inscription s'arrête aujourd'hui. Les échéances futures jamais payées sont annulées ;
// les échéances déjà échues restent visibles sur la fiche. Les paiements et reçus ne bougent pas.
export async function declarerAbandon(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const inscription = await db.inscription.findFirst({
    where: { id: String(formData.get("id") ?? ""), statut: "ACTIVE" },
    include: { session: { select: { nom: true } } },
  });
  if (!inscription) {
    return { erreur: "Inscription introuvable ou déjà arrêtée." };
  }
  const aujourdhui = dateDuJour();

  await db.$transaction(async (tx) => {
    await tx.inscription.update({
      where: { id: inscription.id },
      data: { statut: "ABANDON", dateSortie: aujourdhui },
    });
    const annulees = await tx.echeance.updateMany({
      where: { inscriptionId: inscription.id, montantPaye: 0, statut: "A_PAYER", dateLimite: { gt: aujourdhui } },
      data: { statut: "ANNULEE" },
    });
    await tracer(tx, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "INSCRIPTION_ABANDON",
      entite: "Inscription",
      entiteId: inscription.id,
      avant: { statut: "ACTIVE", session: inscription.session.nom },
      apres: { statut: "ABANDON", dateSortie: aujourdhui.toISOString().slice(0, 10), echeancesAnnulees: annulees.count },
    });
  });

  await flash("Abandon enregistré : les échéances à venir sont annulées.");
  revalidatePath(`/students/${inscription.apprenantId}`);
  revalidatePath("/students");
  return { erreur: null };
}

// Annule un abandon déclaré par erreur : l'inscription redevient active et ses échéances annulées reviennent
export async function reactiverInscription(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const inscription = await db.inscription.findFirst({
    where: { id: String(formData.get("id") ?? ""), statut: "ABANDON" },
    include: { session: { select: { nom: true, capacite: true, archiveLe: true } } },
  });
  if (!inscription) {
    return { erreur: "Inscription introuvable." };
  }
  if (inscription.session.archiveLe) {
    return { erreur: "La session est archivée : restaurez-la d'abord depuis la page Formations." };
  }
  if (inscription.session.capacite) {
    const inscrits = await db.inscription.count({ where: { sessionId: inscription.sessionId, statut: "ACTIVE" } });
    if (inscrits >= inscription.session.capacite) {
      return { erreur: "La session est complète : augmentez sa capacité avant de réactiver." };
    }
  }

  await db.$transaction(async (tx) => {
    await tx.inscription.update({ where: { id: inscription.id }, data: { statut: "ACTIVE", dateSortie: null } });
    // Seul l'abandon annule des échéances : toutes celles de cette inscription redeviennent dues
    await tx.echeance.updateMany({
      where: { inscriptionId: inscription.id, statut: "ANNULEE", montantPaye: 0 },
      data: { statut: "A_PAYER" },
    });
    // Une fiche archivée redevient visible si son inscription repart
    await tx.apprenant.updateMany({ where: { id: inscription.apprenantId, archiveLe: { not: null } }, data: { archiveLe: null } });
    await tracer(tx, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "INSCRIPTION_REACTIVEE",
      entite: "Inscription",
      entiteId: inscription.id,
      avant: { statut: "ABANDON" },
      apres: { statut: "ACTIVE", session: inscription.session.nom },
    });
  });

  await flash("Inscription réactivée.");
  revalidatePath(`/students/${inscription.apprenantId}`);
  revalidatePath("/students");
  return { erreur: null };
}

// Suppression définitive d'une inscription et de tout ce qu'elle a produit (échéances, paiements,
// relances, présences, notes, documents). Le solde de l'apprenant est recalculé.
export async function supprimerInscription(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const inscription = await db.inscription.findFirst({
    where: { id: String(formData.get("id") ?? "") },
    include: { session: { select: { nom: true } }, precedente: { select: { id: true, statut: true } } },
  });
  if (!inscription) {
    return { erreur: "Inscription introuvable." };
  }

  let resultat;
  try {
    resultat = await db.$transaction(
      async (tx) => {
        const r = await effacerInscriptions(tx, [inscription.id]);
        // Une réinscription avait clôturé l'année précédente : on la rouvre
        if (inscription.precedente?.statut === "TERMINEE" && inscription.type !== "NOUVELLE") {
          await tx.inscription.update({
            where: { id: inscription.precedente.id },
            data: { statut: "ACTIVE", dateSortie: null },
          });
        }
        await tracer(tx, {
          institutId: institut.id,
          auteurId: membre.utilisateurId,
          action: "INSCRIPTION_SUPPRIMEE",
          entite: "Inscription",
          entiteId: inscription.id,
          avant: {
            apprenantId: inscription.apprenantId,
            session: inscription.session.nom,
            type: inscription.type,
            date: inscription.date.toISOString(),
            paiements: r.paiements,
            montant: r.montant,
          },
        });
        return r;
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  } catch {
    return { erreur: "La suppression a échoué. Rien n'a été effacé : réessayez dans un instant." };
  }

  await flash(`Inscription supprimée${bilan({ ...resultat, inscriptions: 0 })}.`);
  revalidatePath(`/students/${inscription.apprenantId}`);
  revalidatePath("/students");
  revalidatePath("/courses");
  revalidatePath("/payments");
  revalidatePath("/unpaid");
  return { erreur: null };
}
