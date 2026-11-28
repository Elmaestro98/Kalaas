"use server";

import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { flash } from "@/lib/flash";
import { prisma } from "@/lib/prisma";
import { exigerRole } from "@/lib/tenant";

export type ResultatCodesLot = {
  erreur: string | null;
  succes: string | null;
  codes: { apprenantId: string; nom: string; matricule: string | null; code: string }[];
};

export async function emettreCodesLotApprenants(
  _etat: ResultatCodesLot,
): Promise<ResultatCodesLot> {
  void _etat;
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const candidats = await db.apprenant.findMany({
    where: {
      inscriptions: { some: { statut: "ACTIVE" } },
      accesPortail: null,
      codesActivation: {
        none: {
          institutId: institut.id,
          utiliseLe: null,
          revoqueLe: null,
          expireLe: { gt: new Date() },
        },
      },
    },
    orderBy: [{ nom: "asc" }, { prenom: "asc" }, { id: "asc" }],
    select: { id: true, prenom: true, nom: true, matricule: true },
  });

  if (candidats.length === 0) {
    return {
      erreur: null,
      succes: "Aucun apprenant actif sans accès ni code en attente n'a été trouvé.",
      codes: [],
    };
  }

  const maintenant = new Date();
  const expireLe = new Date(maintenant.getTime() + 7 * 24 * 60 * 60 * 1000);
  const codes = candidats.map((apprenant) => ({
    apprenantId: apprenant.id,
    nom: `${apprenant.prenom} ${apprenant.nom}`,
    matricule: apprenant.matricule,
    code: randomBytes(10).toString("hex").toUpperCase(),
  }));

  const emis = await prisma.$transaction(async (tx) => {
    const ids = candidats.map((apprenant) => apprenant.id);
    await tx.$queryRaw(
      Prisma.sql`SELECT "id" FROM "Apprenant" WHERE "institutId" = ${institut.id} AND "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`,
    );

    const etudiantsEncoreEligibles = await tx.apprenant.findMany({
      where: {
        institutId: institut.id,
        id: { in: ids },
        inscriptions: { some: { statut: "ACTIVE" } },
        accesPortail: null,
        codesActivation: {
          none: {
            institutId: institut.id,
            utiliseLe: null,
            revoqueLe: null,
            expireLe: { gt: maintenant },
          },
        },
      },
      select: { id: true },
    });
    const eligibles = new Set(etudiantsEncoreEligibles.map((a) => a.id));
    const codesEmis = codes.filter((code) => eligibles.has(code.apprenantId));

    if (codesEmis.length === 0) {
      return [];
    }

    await tx.codeActivationApprenant.createMany({
      data: codesEmis.map((code) => ({
        institutId: institut.id,
        apprenantId: code.apprenantId,
        codeHash: createHash("sha256").update(code.code).digest("hex"),
        expireLe,
        emisParId: membre.id,
      })),
    });
    await tx.journalAudit.createMany({
      data: codesEmis.map((code) => ({
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "CODE_ACTIVATION_APPRENANT_EMIS",
        entite: "Apprenant",
        entiteId: code.apprenantId,
        apres: { expireLe: expireLe.toISOString(), emissionGroupee: true },
      })),
    });

    return codesEmis;
  }, { maxWait: 10_000, timeout: 60_000 });

  revalidatePath("/students");
  return {
    erreur: null,
    succes: `${emis.length} code${emis.length === 1 ? "" : "s"} individuel${emis.length === 1 ? "" : "s"} créé${emis.length === 1 ? "" : "s"}.`,
    codes: emis,
  };
}

export async function activerAccesApprenant(
  _etat: { erreur: string | null },
  formData: FormData,
): Promise<{ erreur: string | null }> {
  const { userId } = await auth();
  if (!userId) {
    return { erreur: "Connectez-vous avant de saisir votre code d'activation." };
  }

  const saisie = String(formData.get("code") ?? "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-F0-9]{20}$/.test(saisie)) {
    return { erreur: "Vérifiez le code : il doit contenir 20 caractères." };
  }

  const utilisateurClerk = await currentUser();
  const adressePrincipale = utilisateurClerk?.primaryEmailAddress;
  if (!utilisateurClerk || adressePrincipale?.verification?.status !== "verified") {
    return { erreur: "Ajoutez et confirmez une adresse e-mail à votre compte avant l'activation." };
  }
  const email = adressePrincipale.emailAddress;

  const nom =
    utilisateurClerk.fullName ||
    [utilisateurClerk.firstName, utilisateurClerk.lastName].filter(Boolean).join(" ") ||
    email;
  const maintenant = new Date();
  const codeHash = createHash("sha256").update(saisie).digest("hex");

  try {
    const resultat = await prisma.$transaction(async (tx) => {
      const code = await tx.codeActivationApprenant.findUnique({
        where: { codeHash },
        select: {
          id: true,
          institutId: true,
          apprenantId: true,
          expireLe: true,
          utiliseLe: true,
          revoqueLe: true,
        },
      });

      if (
        !code ||
        code.expireLe <= maintenant ||
        code.utiliseLe ||
        code.revoqueLe
      ) {
        return "CODE_INVALIDE" as const;
      }

      const [accesExistants, institut, apprenant] = await Promise.all([
        tx.accesApprenant.findFirst({
          where: {
            OR: [
              { apprenantId: code.apprenantId },
              {
                institutId: code.institutId,
                utilisateur: { clerkUserId: userId },
              },
            ],
          },
          select: { id: true },
        }),
        tx.institut.findUnique({
          where: { id: code.institutId },
          select: { statut: true },
        }),
        tx.apprenant.findFirst({
          where: { id: code.apprenantId, institutId: code.institutId },
          select: { id: true },
        }),
      ]);

      if (accesExistants || institut?.statut !== "ACTIF" || !apprenant) {
        return "ACCES_EXISTANT" as const;
      }

      const reservation = await tx.codeActivationApprenant.updateMany({
        where: {
          id: code.id,
          utiliseLe: null,
          revoqueLe: null,
          expireLe: { gt: maintenant },
        },
        data: { utiliseLe: maintenant },
      });
      if (reservation.count !== 1) {
        return "CODE_INVALIDE" as const;
      }

      const utilisateur = await tx.utilisateur.upsert({
        where: { clerkUserId: userId },
        update: {},
        create: { clerkUserId: userId, email, nom },
        select: { id: true },
      });

      const acces = await tx.accesApprenant.create({
        data: {
          institutId: code.institutId,
          apprenantId: code.apprenantId,
          utilisateurId: utilisateur.id,
        },
        select: { id: true },
      });

      await tx.journalAudit.create({
        data: {
          institutId: code.institutId,
          auteurId: utilisateur.id,
          action: "ACCES_ESPACE_APPRENANT_ACTIVE",
          entite: "AccesApprenant",
          entiteId: acces.id,
          apres: { apprenantId: code.apprenantId },
        },
      });

      return "ACTIVE" as const;
    });

    if (resultat === "CODE_INVALIDE") {
      return { erreur: "Ce code est invalide, expiré ou a déjà été utilisé. Demandez-en un nouveau à votre établissement." };
    }
    if (resultat === "ACCES_EXISTANT") {
      return { erreur: "Ce code ou ce compte est déjà rattaché à un dossier étudiant." };
    }

    revalidatePath("/espace-etudiant");
    redirect("/espace-etudiant");
  } catch (erreur) {
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") {
      return { erreur: "Ce compte ou ce dossier est déjà associé à un accès étudiant." };
    }
    throw erreur;
  }
}

export async function revoquerAccesApprenant(formData: FormData): Promise<void> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const apprenantId = String(formData.get("apprenantId") ?? "");
  const acces = await db.accesApprenant.findFirst({
    where: { apprenantId },
    select: { id: true, utilisateurId: true },
  });
  if (!acces) {
    await flash("L'accès étudiant est introuvable ou a déjà été retiré.");
    revalidatePath(`/students/${apprenantId}`);
    return;
  }

  const maintenant = new Date();
  const retire = await prisma.$transaction(async (tx) => {
    const suppression = await tx.accesApprenant.deleteMany({
      where: { id: acces.id, institutId: institut.id },
    });
    if (suppression.count !== 1) {
      return false;
    }

    await tx.codeActivationApprenant.updateMany({
      where: {
        institutId: institut.id,
        apprenantId,
        utiliseLe: null,
        revoqueLe: null,
      },
      data: { revoqueLe: maintenant },
    });
    await tx.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "ACCES_ESPACE_APPRENANT_REVOQUE",
        entite: "AccesApprenant",
        entiteId: acces.id,
        avant: { utilisateurId: acces.utilisateurId },
      },
    });
    return true;
  });

  await flash(
    retire
      ? "Accès à l'espace étudiant retiré."
      : "L'accès étudiant a déjà été retiré.",
  );
  revalidatePath(`/students/${apprenantId}`);
  revalidatePath("/espace-etudiant");
}

export async function revoquerCodeActivationApprenant(formData: FormData): Promise<void> {
  const { institut, membre } = await exigerRole("DIRECTEUR");
  const apprenantId = String(formData.get("apprenantId") ?? "");
  const maintenant = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const revocation = await tx.codeActivationApprenant.updateMany({
      where: {
        institutId: institut.id,
        apprenantId,
        utiliseLe: null,
        revoqueLe: null,
        expireLe: { gt: maintenant },
      },
      data: { revoqueLe: maintenant },
    });

    if (revocation.count > 0) {
      await tx.journalAudit.create({
        data: {
          institutId: institut.id,
          auteurId: membre.utilisateurId,
          action: "CODE_ACTIVATION_APPRENANT_REVOQUE",
          entite: "Apprenant",
          entiteId: apprenantId,
        },
      });
    }

    return revocation;
  });

  if (result.count > 0) {
    await flash("Code d'activation annulé. L'apprenant pourra recevoir un nouveau code lors de la prochaine génération groupée.");
  } else {
    await flash("Aucun code d'activation actif n'a été trouvé.");
  }

  revalidatePath(`/students/${apprenantId}`);
  revalidatePath("/students");
}
