import type { Role } from "@prisma/client";

// ─── Rôles de l'équipe et droits d'accès (référence unique) ───
// Le Directeur général a exactement les droits du Directeur : à la connexion, son rôle est ramené à
// « DIRECTEUR » pour les contrôles (voir getContexte), son vrai rôle reste affiché partout.

export const LIBELLES_ROLES: Record<Role, string> = {
  DIRECTEUR_GENERAL: "Directeur général",
  DIRECTEUR: "Directeur",
  ASSISTANT_DIRECTION: "Assistant(e) de direction",
  CONSEILLER_PEDAGOGIQUE: "Conseiller pédagogique",
  CHARGE_PROJETS: "Chargé(e) de projets",
  CAISSIER: "Caissier",
  FORMATEUR: "Formateur",
};

// Ce que chaque rôle peut faire, en une phrase (page Équipe, invitations)
export const DESCRIPTIONS_ROLES: Record<Role, string> = {
  DIRECTEUR_GENERAL: "Accès complet, comme le directeur.",
  DIRECTEUR: "Accès complet : scolarité, finances, équipe et paramètres.",
  ASSISTANT_DIRECTION: "Apprenants, inscriptions, documents, relances ; encaissements en lecture seule.",
  CONSEILLER_PEDAGOGIQUE: "Programme, notes, bulletins, présences et emplois du temps ; pas de finances.",
  CHARGE_PROJETS: "Projets de l'établissement uniquement.",
  CAISSIER: "Encaissements, dépenses, apprenants et inscriptions.",
  FORMATEUR: "Ses cours : appels, notes et emploi du temps.",
};

// Ordre d'affichage dans les listes de choix
export const ROLES_ORDONNES: Role[] = [
  "DIRECTEUR_GENERAL",
  "DIRECTEUR",
  "ASSISTANT_DIRECTION",
  "CONSEILLER_PEDAGOGIQUE",
  "CHARGE_PROJETS",
  "CAISSIER",
  "FORMATEUR",
];

// Rôles qui comptent comme « direction » (dernier directeur actif, signataire…)
export const ROLES_DIRECTION: Role[] = ["DIRECTEUR", "DIRECTEUR_GENERAL"];

// ─── Groupes utilisés par les contrôles d'accès ───

// Fiches apprenants, inscriptions, documents, relances
export const SCOLARITE: Role[] = ["DIRECTEUR", "CAISSIER", "ASSISTANT_DIRECTION"];
// Encaissements consultés (liste, reçu) sans pouvoir encaisser
export const FINANCES_LECTURE: Role[] = ["DIRECTEUR", "CAISSIER", "ASSISTANT_DIRECTION"];
// Fiches professeurs en lecture
export const PROFESSEURS_LECTURE: Role[] = ["DIRECTEUR", "CAISSIER", "ASSISTANT_DIRECTION", "CONSEILLER_PEDAGOGIQUE"];
// Pédagogie avec les droits de la direction (toutes les notes, verrouillage, emplois du temps, programme)
export const PEDAGOGIE: Role[] = ["DIRECTEUR", "CONSEILLER_PEDAGOGIQUE"];
// Notes : la pédagogie + les formateurs (pour leurs cours)
export const NOTES: Role[] = ["DIRECTEUR", "CONSEILLER_PEDAGOGIQUE", "FORMATEUR"];
// Présences et emplois du temps : toute l'équipe sauf le chargé de projets
export const VIE_SCOLAIRE: Role[] = ["DIRECTEUR", "CAISSIER", "FORMATEUR", "ASSISTANT_DIRECTION", "CONSEILLER_PEDAGOGIQUE"];
// Module Projets
export const PROJETS: Role[] = ["DIRECTEUR", "CHARGE_PROJETS"];

export const estPedagogie = (role: Role) => PEDAGOGIE.includes(role);
// Secrétariat : rendez-vous et registre du courrier
export const SECRETARIAT: Role[] = ["DIRECTEUR", "ASSISTANT_DIRECTION"];
