import "server-only";
import { prisma } from "@/lib/prisma";
import { exigerSuperAdmin } from "@/lib/tenant";
import { lienWhatsApp, normaliserTelephone } from "@/lib/telephone";

// Boîte « À traiter aujourd'hui » du super administrateur : les clients qui demandent une action,
// avec un message de relance prêt à envoyer (WhatsApp ou e-mail).

export type MotifATraiter = "FIN_PROCHE" | "EXPIRE_UTILISE" | "DECROCHE" | "DEMARRAGE";

export const MOTIFS: Record<MotifATraiter, { label: string; aide: string; ton: "warning" | "danger" | "info" }> = {
  EXPIRE_UTILISE: { label: "Expiré mais utilisé", aide: "Abonnement terminé, l'équipe utilise encore Kalaas", ton: "danger" },
  FIN_PROCHE: { label: "Fin dans moins de 7 jours", aide: "Essai ou abonnement à renouveler", ton: "warning" },
  DECROCHE: { label: "Ne se connecte plus", aide: "Aucune connexion depuis plus de 14 jours", ton: "warning" },
  DEMARRAGE: { label: "Bloqué au démarrage", aide: "Compte de plus de 7 jours sans formation ou sans apprenant", ton: "info" },
};

export type ElementATraiter = {
  institutId: string;
  nom: string;
  motif: MotifATraiter;
  detail: string; // ex. « Essai · fin le 08/12/2026 »
  directeur: { nom: string; email: string } | null;
  telephone: string | null; // numéro de l'établissement, au format +221 …
  whatsapp: string | null; // lien wa.me avec le message pré-rempli
  email: string | null; // lien mailto avec objet et message pré-remplis
  derniereRelance: Date | null;
};

const JOUR = 86_400_000;
const date = (d: Date) => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const OFFRES: Record<string, string> = { ESSENTIEL: "Essentiel", PRO: "Pro", PREMIUM: "Premium", CAMPUS: "Campus" };

// Message de relance adapté à la situation du client
function message(motif: MotifATraiter, prenom: string, nom: string, fin: Date | null, essai: boolean) {
  const bonjour = `Bonjour${prenom ? ` ${prenom}` : ""},`;
  const signature = "\n\nBien cordialement,\nL'équipe Kalaas";
  switch (motif) {
    case "FIN_PROCHE":
      return {
        objet: essai ? "Votre essai Kalaas se termine bientôt" : "Renouvellement de votre abonnement Kalaas",
        texte: `${bonjour}\n\n${essai ? "Votre essai gratuit" : "Votre abonnement"} Kalaas pour ${nom} se termine le ${fin ? date(fin) : "bientôt"}. Pour continuer sans interruption (inscriptions, paiements, notes), nous pouvons activer votre abonnement dès aujourd'hui.\n\nSouhaitez-vous que nous en parlions ?${signature}`,
      };
    case "EXPIRE_UTILISE":
      return {
        objet: "Votre abonnement Kalaas est arrivé à échéance",
        texte: `${bonjour}\n\nL'abonnement Kalaas de ${nom} est arrivé à échéance${fin ? ` le ${date(fin)}` : ""}. Votre équipe continue d'utiliser la plateforme : pour éviter toute interruption, merci de procéder au renouvellement.\n\nNous restons disponibles pour toute question.${signature}`,
      };
    case "DECROCHE":
      return {
        objet: "Tout se passe bien avec Kalaas ?",
        texte: `${bonjour}\n\nNous avons remarqué que ${nom} n'a pas utilisé Kalaas ces derniers jours. Rencontrez-vous une difficulté ? Nous pouvons vous accompagner (prise en main, import de vos données, formation de l'équipe).\n\nDites-nous quand vous êtes disponible.${signature}`,
      };
    case "DEMARRAGE":
      return {
        objet: "Besoin d'aide pour démarrer avec Kalaas ?",
        texte: `${bonjour}\n\nVotre compte Kalaas pour ${nom} est créé, mais vos formations et vos apprenants ne sont pas encore enregistrés. Nous pouvons importer vos fichiers Excel pour vous et vous montrer l'essentiel en 15 minutes.\n\nQuand seriez-vous disponible ?${signature}`,
      };
  }
}

export async function chargerATraiter(): Promise<ElementATraiter[]> {
  await exigerSuperAdmin();
  const maintenant = new Date();
  const dans7j = new Date(maintenant.getTime() + 7 * JOUR);
  const il7j = new Date(maintenant.getTime() - 7 * JOUR);
  const il14j = new Date(maintenant.getTime() - 14 * JOUR);

  const [instituts, activite, relances] = await Promise.all([
    prisma.institut.findMany({
      where: { statut: "ACTIF" }, // un établissement suspendu est déjà traité
      include: {
        abonnements: { orderBy: [{ fin: "desc" }, { createdAt: "desc" }], take: 1 },
        membres: {
          where: { actif: true, role: { in: ["DIRECTEUR", "DIRECTEUR_GENERAL"] } },
          take: 1,
          select: { utilisateur: { select: { nom: true, email: true } } },
        },
        _count: { select: { formations: true, apprenants: true } },
      },
    }),
    prisma.activiteJour.groupBy({ by: ["institutId"], _max: { derniere: true } }),
    prisma.journalAudit.groupBy({
      by: ["institutId"],
      where: { action: "ADMIN_RELANCE" },
      _max: { createdAt: true },
    }),
  ]);
  const derniere = new Map(activite.map((a) => [a.institutId, a._max.derniere]));
  const relance = new Map(relances.map((r) => [r.institutId, r._max.createdAt]));

  const elements: ElementATraiter[] = [];
  for (const i of instituts) {
    const abo = i.abonnements[0] ?? null;
    const vu = derniere.get(i.id) ?? null;
    const actifRecemment = Boolean(vu && vu >= il7j);
    const enCours = abo && (abo.statut === "ESSAI" || abo.statut === "ACTIF");

    // Un seul motif par établissement : le plus urgent
    let motif: MotifATraiter | null = null;
    let detail = "";
    if (abo && abo.statut !== "ANNULE" && abo.fin < maintenant && actifRecemment) {
      motif = "EXPIRE_UTILISE";
      detail = `${OFFRES[abo.offre]} · terminé le ${date(abo.fin)} · vu le ${date(vu!)}`;
    } else if (enCours && abo.fin >= maintenant && abo.fin <= dans7j) {
      motif = "FIN_PROCHE";
      detail = `${abo.statut === "ESSAI" ? "Essai" : OFFRES[abo.offre]} · fin le ${date(abo.fin)}`;
    } else if (i.createdAt < il7j && (i._count.formations === 0 || i._count.apprenants === 0)) {
      motif = "DEMARRAGE";
      detail = `Créé le ${date(i.createdAt)} · ${i._count.formations} formation(s), ${i._count.apprenants} apprenant(s)`;
    } else if (vu && vu < il14j && (!abo || abo.statut !== "ANNULE")) {
      motif = "DECROCHE";
      detail = `Dernière connexion le ${date(vu)}`;
    }
    if (!motif) continue;

    const directeur = i.membres[0]?.utilisateur ?? null;
    const telephone = i.telephone ? normaliserTelephone(i.telephone) : null;
    const prenom = directeur?.nom.split(" ")[0] ?? "";
    const m = message(motif, prenom, i.nom, abo?.fin ?? null, abo?.statut === "ESSAI");
    elements.push({
      institutId: i.id,
      nom: i.nom,
      motif,
      detail,
      directeur,
      telephone,
      whatsapp: telephone ? `${lienWhatsApp(telephone)}?text=${encodeURIComponent(m.texte)}` : null,
      email: directeur
        ? `mailto:${directeur.email}?subject=${encodeURIComponent(m.objet)}&body=${encodeURIComponent(m.texte)}`
        : null,
      derniereRelance: relance.get(i.id) ?? null,
    });
  }

  // Les plus urgents d'abord ; ceux relancés il y a moins de 3 jours passent en fin de liste
  const ordre: MotifATraiter[] = ["EXPIRE_UTILISE", "FIN_PROCHE", "DECROCHE", "DEMARRAGE"];
  const recent = (e: ElementATraiter) => Boolean(e.derniereRelance && maintenant.getTime() - e.derniereRelance.getTime() < 3 * JOUR);
  return elements.sort((a, b) => Number(recent(a)) - Number(recent(b)) || ordre.indexOf(a.motif) - ordre.indexOf(b.motif));
}
