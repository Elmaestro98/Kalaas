import "server-only";
import type { Role } from "@prisma/client";
import type { DbInstitut } from "@/lib/prisma";

// ─── Validation des grosses dépenses ───
// Au-delà du seuil fixé dans Paramètres, une dépense saisie par quelqu'un d'autre que le validateur
// devient une demande « en attente » : elle ne compte ni en caisse ni dans les rapports tant qu'elle n'est pas validée.
// Validateur : le Directeur général s'il y en a un d'actif, sinon le Directeur.

export async function roleValidateur(db: DbInstitut): Promise<Role> {
  const dg = await db.membre.count({ where: { role: "DIRECTEUR_GENERAL", actif: true } });
  return dg > 0 ? "DIRECTEUR_GENERAL" : "DIRECTEUR";
}

// roleReel : le vrai rôle (le Directeur général est ramené à DIRECTEUR pour les autres contrôles)
export async function estValidateur(db: DbInstitut, membre: { roleReel: Role }): Promise<boolean> {
  return membre.roleReel === (await roleValidateur(db));
}

// La dépense doit-elle attendre une validation ?
export async function doitEtreValidee(
  db: DbInstitut,
  membre: { roleReel: Role },
  seuil: number | null,
  montant: number,
): Promise<boolean> {
  if (seuil === null || montant < seuil) return false;
  return !(await estValidateur(db, membre));
}

