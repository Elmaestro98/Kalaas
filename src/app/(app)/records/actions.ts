"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { SCOLARITE, SECRETARIAT } from "@/lib/roles";
import { PIECES_CONSEILLEES } from "@/lib/secretariat";
import type { EtatAction } from "@/lib/etat-action";

// ─── Pièces du dossier des apprenants ───

// Coche / décoche une pièce reçue (scolarité : direction, caissier, assistant(e))
export async function basculerPiece(formData: FormData): Promise<void> {
  const { institut, membre, db } = await exigerRole(...SCOLARITE);
  const apprenantId = String(formData.get("apprenantId") ?? "");
  const pieceId = String(formData.get("pieceId") ?? "");
  // L'apprenant et la pièce doivent appartenir à l'établissement
  const [apprenant, piece] = await Promise.all([
    db.apprenant.findFirst({ where: { id: apprenantId }, select: { id: true } }),
    db.pieceDossier.findFirst({ where: { id: pieceId }, select: { id: true } }),
  ]);
  if (!apprenant || !piece) return;

  const recue = await db.pieceApprenant.findFirst({ where: { apprenantId, pieceId }, select: { id: true } });
  if (recue) {
    await db.pieceApprenant.delete({ where: { id: recue.id } });
  } else {
    await db.pieceApprenant.create({ data: { institutId: institut.id, apprenantId, pieceId, recueParId: membre.id } });
  }
  revalidatePath(`/students/${apprenantId}`);
  revalidatePath("/records");
}

// ─── Liste des pièces attendues (direction et assistant(e) de direction) ───

const schemaPiece = z.object({
  intitule: z.string().trim().min(2, "Indiquez la pièce.").max(80),
  obligatoire: z.enum(["oui", "non"]).optional(),
});

export async function ajouterPiece(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, db } = await exigerRole(...SECRETARIAT);
  const resultat = schemaPiece.safeParse(Object.fromEntries(formData));
  if (!resultat.success) return { erreur: resultat.error.issues[0].message };
  const { intitule } = resultat.data;
  const obligatoire = resultat.data.obligatoire !== "non";

  // Une pièce retirée puis rajoutée est simplement réactivée
  const existante = await db.pieceDossier.findFirst({ where: { intitule: { equals: intitule, mode: "insensitive" } } });
  if (existante) {
    if (existante.active) return { erreur: "Cette pièce est déjà dans la liste." };
    await db.pieceDossier.update({ where: { id: existante.id }, data: { active: true, obligatoire } });
  } else {
    const nombre = await db.pieceDossier.count();
    await db.pieceDossier.create({ data: { institutId: institut.id, intitule, obligatoire, ordre: nombre } });
  }
  revalidatePath("/records");
  return { erreur: null };
}

export async function utiliserListeConseillee(): Promise<EtatAction> {
  const { institut, db } = await exigerRole(...SECRETARIAT);
  await db.pieceDossier.createMany({
    data: PIECES_CONSEILLEES.map((p, i) => ({ institutId: institut.id, intitule: p.intitule, obligatoire: p.obligatoire, ordre: i })),
    skipDuplicates: true,
  });
  await flash("Liste des pièces créée : vous pouvez l'ajuster.");
  revalidatePath("/records");
  return { erreur: null };
}

// Retire une pièce de la liste (les pièces déjà cochées sont conservées si on la réactive)
export async function retirerPiece(formData: FormData): Promise<void> {
  const { db } = await exigerRole(...SECRETARIAT);
  const piece = await db.pieceDossier.findFirst({ where: { id: String(formData.get("id") ?? "") }, select: { id: true } });
  if (!piece) return;
  await db.pieceDossier.update({ where: { id: piece.id }, data: { active: false } });
  revalidatePath("/records");
}

export async function basculerObligatoire(formData: FormData): Promise<void> {
  const { db } = await exigerRole(...SECRETARIAT);
  const piece = await db.pieceDossier.findFirst({ where: { id: String(formData.get("id") ?? "") } });
  if (!piece) return;
  await db.pieceDossier.update({ where: { id: piece.id }, data: { obligatoire: !piece.obligatoire } });
  revalidatePath("/records");
}
