import "server-only";
import { prisma } from "@/lib/prisma";

// Où envoyer une personne déjà connectée qui arrive sur la page d'accueil :
// - un établissement est sélectionné : son tableau de bord (ou la création de l'établissement s'il n'existe pas encore) ;
// - un compte étudiant : son espace étudiant ;
// - sinon : le choix de l'établissement (la personne en a un ou plusieurs, mais aucun n'est sélectionné).
export async function destinationConnecte(clerkUserId: string, orgId: string | null): Promise<string> {
  if (orgId) {
    const institut = await prisma.institut.findUnique({ where: { clerkOrgId: orgId }, select: { id: true } });
    return institut ? "/dashboard" : "/onboarding";
  }
  const utilisateur = await prisma.utilisateur.findUnique({
    where: { clerkUserId },
    select: { superAdmin: true, _count: { select: { membres: { where: { actif: true } }, accesApprenants: true } } },
  });
  if (utilisateur && utilisateur._count.membres === 0 && utilisateur._count.accesApprenants > 0) {
    return "/espace-etudiant";
  }
  return "/choose-organization";
}
