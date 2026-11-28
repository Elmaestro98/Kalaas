"use server";

import { z } from "zod";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/tenant";
import { normaliserTelephone } from "@/lib/telephone";
import {
  ErreurPhotoApprenant,
  supprimerPhotoApprenant,
  televerserPhotoEnseignant,
  validerPhotoApprenant,
} from "@/lib/photo-apprenants";

const schemaEnseignant = z
  .object({
    id: z.string().optional(),
    prenom: z.string().trim().min(1, "Indiquez le prénom.").max(60, "60 caractères maximum."),
    nom: z.string().trim().min(1, "Indiquez le nom.").max(60, "60 caractères maximum."),
    telephone: z.string().trim(),
    email: z.string().trim().max(120, "120 caractères maximum."),
    specialite: z.string().trim().max(80, "80 caractères maximum."),
    statut: z.enum(["PERMANENT", "VACATAIRE"], "Choisissez le statut."),
    tarifHoraire: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.coerce.number().int("Montant sans virgule.").min(0).max(1_000_000, "Montant trop élevé.").optional(),
    ),
    membreId: z.string(),
  })
  .superRefine((d, ctx) => {
    if (d.telephone && normaliserTelephone(d.telephone) === null) {
      ctx.addIssue({ code: "custom", path: ["telephone"], message: "Numéro invalide (ex. 77 123 45 67)." });
    }
    if (d.email && !z.email().safeParse(d.email).success) {
      ctx.addIssue({ code: "custom", path: ["email"], message: "Adresse e-mail invalide." });
    }
  });

export type ChampEnseignant =
  | "prenom"
  | "nom"
  | "telephone"
  | "email"
  | "specialite"
  | "statut"
  | "tarifHoraire"
  | "membreId"
  | "photo";

export type EtatEnseignant = {
  erreurs: Partial<Record<ChampEnseignant, string>>;
  erreurGenerale: string | null;
  succes: boolean;
};

// Crée (sans id) ou modifie (avec id) une fiche professeur
export async function enregistrerEnseignant(
  _etat: EtatEnseignant,
  formData: FormData,
): Promise<EtatEnseignant> {
  const { institut, db } = await exigerRole("DIRECTEUR");

  const photoValue = formData.get("photo");
  const photo = photoValue instanceof File && photoValue.size > 0 ? photoValue : null;
  if (photoValue !== null && !(photoValue instanceof File)) {
    return { erreurs: { photo: "Fichier de photo invalide." }, erreurGenerale: null, succes: false };
  }
  if (photo) {
    try {
      await validerPhotoApprenant(photo);
    } catch (error) {
      return {
        erreurs: {
          photo: error instanceof ErreurPhotoApprenant ? error.message : "Impossible de vérifier cette photo.",
        },
        erreurGenerale: null,
        succes: false,
      };
    }
  }

  const resultat = schemaEnseignant.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    const { fieldErrors } = z.flattenError(resultat.error);
    const erreurs: EtatEnseignant["erreurs"] = {};
    for (const [champ, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) {
        erreurs[champ as ChampEnseignant] = messages[0];
      }
    }
    return { erreurs, erreurGenerale: null, succes: false };
  }
  const d = resultat.data;

  // Compte Kalaas facultatif : il doit appartenir à l'établissement
  if (d.membreId && !(await db.membre.findFirst({ where: { id: d.membreId, actif: true } }))) {
    return { erreurs: { membreId: "Compte introuvable." }, erreurGenerale: null, succes: false };
  }

  const donnees = {
    prenom: d.prenom,
    nom: d.nom,
    telephone: d.telephone ? normaliserTelephone(d.telephone) : null,
    email: d.email || null,
    specialite: d.specialite || null,
    statut: d.statut,
    tarifHoraire: d.tarifHoraire ?? null,
    membreId: d.membreId || null,
  };

  let id = d.id;
  let photoStoragePath: string | null = null;
  let ancienCheminPhoto: string | null = null;
  try {
    if (id) {
      const existant = await db.enseignant.findFirst({ where: { id } });
      if (!existant) {
        return { erreurs: {}, erreurGenerale: "Professeur introuvable.", succes: false };
      }
      ancienCheminPhoto = existant.photoStoragePath;
      if (photo) {
        photoStoragePath = await televerserPhotoEnseignant(institut.id, photo);
      }
      await db.enseignant.update({
        where: { id: existant.id },
        data: { ...donnees, ...(photoStoragePath ? { photoStoragePath } : {}) },
      });
    } else {
      if (photo) {
        photoStoragePath = await televerserPhotoEnseignant(institut.id, photo);
      }
      const cree = await db.enseignant.create({
        data: { institutId: institut.id, ...donnees, photoStoragePath },
      });
      id = cree.id;
    }
  } catch (e) {
    if (photoStoragePath) {
      try {
        await supprimerPhotoApprenant(photoStoragePath);
      } catch (erreurNettoyage) {
        console.error("Nettoyage de la photo après échec d'enregistrement du professeur impossible", erreurNettoyage);
      }
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return {
        erreurs: { membreId: "Ce compte est déjà relié à une autre fiche professeur." },
        erreurGenerale: null,
        succes: false,
      };
    }
    console.error("Enregistrement du professeur impossible", e);
    if (e instanceof ErreurPhotoApprenant) {
      return { erreurs: { photo: e.message }, erreurGenerale: null, succes: false };
    }
    return { erreurs: {}, erreurGenerale: "L'enregistrement a échoué. Réessayez.", succes: false };
  }

  if (ancienCheminPhoto && photoStoragePath) {
    try {
      await supprimerPhotoApprenant(ancienCheminPhoto);
    } catch (error) {
      console.error("Suppression de l'ancienne photo professeur impossible", error);
    }
  }

  revalidatePath("/teachers");
  revalidatePath("/timetable");
  if (!d.id) {
    await flash("Professeur ajouté.");
    redirect(`/teachers/${id}`);
  }
  await flash("Fiche enregistrée.");
  revalidatePath(`/teachers/${id}`);
  return { erreurs: {}, erreurGenerale: null, succes: true };
}

// Un professeur n'est jamais supprimé (il figure dans des emplois du temps passés) :
// il est désactivé et n'est plus proposé.
export async function basculerActifEnseignant(formData: FormData): Promise<void> {
  const { db } = await exigerRole("DIRECTEUR");
  const id = String(formData.get("id") ?? "");

  const enseignant = await db.enseignant.findFirst({ where: { id } });
  if (!enseignant) {
    return;
  }
  await db.enseignant.update({ where: { id: enseignant.id }, data: { actif: !enseignant.actif } });
  await flash(enseignant.actif ? "Professeur désactivé." : "Professeur réactivé.");

  revalidatePath("/teachers");
  revalidatePath(`/teachers/${enseignant.id}`);
  revalidatePath("/timetable");
}
