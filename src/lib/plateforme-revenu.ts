import "server-only";
import type { Offre } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { exigerSuperAdmin } from "@/lib/tenant";

// Revenu de Kalaas (ce que les établissements paient à Kalaas), calculé à partir des abonnements :
// prix négocié du client s'il existe, sinon tarif mensuel de l'offre. Ce sont des montants attendus, pas encaissés.

export const OFFRES: Offre[] = ["ESSENTIEL", "PRO", "PREMIUM", "CAMPUS"];
export const LIBELLES_OFFRES: Record<Offre, string> = { ESSENTIEL: "Essentiel", PRO: "Pro", PREMIUM: "Premium", CAMPUS: "Campus" };

export async function chargerTarifs(): Promise<Record<Offre, number>> {
  await exigerSuperAdmin();
  const lignes = await prisma.tarifOffre.findMany();
  const tarifs = { ESSENTIEL: 0, PRO: 0, PREMIUM: 0, CAMPUS: 0 } as Record<Offre, number>;
  for (const l of lignes) tarifs[l.offre] = l.montantMensuel;
  return tarifs;
}

export async function chargerRevenu() {
  await exigerSuperAdmin();
  const tarifs = await chargerTarifs();
  const maintenant = new Date();
  const finDuMois = new Date(maintenant.getFullYear(), maintenant.getMonth() + 1, 1);
  const il30j = new Date(maintenant.getTime() - 30 * 86_400_000);

  // Abonnement en cours de chaque établissement actif (le plus récent)
  const instituts = await prisma.institut.findMany({
    where: { statut: "ACTIF" },
    select: { id: true, nom: true, abonnements: { orderBy: [{ fin: "desc" }, { createdAt: "desc" }], take: 1 } },
  });

  const parOffre = Object.fromEntries(OFFRES.map((o) => [o, { clients: 0, montant: 0 }])) as Record<
    Offre,
    { clients: number; montant: number }
  >;
  let mensuel = 0;
  let potentielEssais = 0;
  let essais = 0;
  let perduMontant = 0;
  let perduClients = 0;
  const aRenouveler: { institutId: string; nom: string; offre: Offre; fin: Date; montant: number }[] = [];
  let sansPrix = 0;

  for (const i of instituts) {
    const a = i.abonnements[0];
    if (!a) continue;
    const montant = a.montantMensuel ?? tarifs[a.offre];
    const enCours = a.fin >= maintenant;

    if (a.statut === "ACTIF" && enCours) {
      mensuel += montant;
      parOffre[a.offre].clients += 1;
      parOffre[a.offre].montant += montant;
      if (montant === 0) sansPrix += 1;
      if (a.fin < finDuMois) aRenouveler.push({ institutId: i.id, nom: i.nom, offre: a.offre, fin: a.fin, montant });
    } else if (a.statut === "ESSAI" && enCours) {
      essais += 1;
      potentielEssais += montant;
      if (a.fin < finDuMois) aRenouveler.push({ institutId: i.id, nom: i.nom, offre: a.offre, fin: a.fin, montant });
    } else if (a.statut !== "ANNULE" && !enCours && a.fin >= il30j) {
      // Terminé ces 30 derniers jours sans renouvellement : revenu perdu
      perduClients += 1;
      perduMontant += montant;
    }
  }

  return {
    tarifs,
    mensuel,
    annuel: mensuel * 12,
    clientsPayants: OFFRES.reduce((s, o) => s + parOffre[o].clients, 0),
    parOffre,
    essais,
    potentielEssais,
    perdu: { clients: perduClients, montant: perduMontant },
    aRenouveler: aRenouveler.sort((x, y) => x.fin.getTime() - y.fin.getTime()),
    aRenouvelerMontant: aRenouveler.reduce((s, r) => s + r.montant, 0),
    sansPrix, // clients payants dont le prix vaut 0 (tarif de l'offre pas encore saisi)
    tarifsManquants: OFFRES.some((o) => tarifs[o] === 0),
  };
}
