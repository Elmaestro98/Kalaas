import type { SensCourrier, StatutCourrier, StatutRendezVous, TypeRendezVous } from "@prisma/client";
import type { TonBadge } from "@/components/ui/badge";

// Libellés du secrétariat (utilisables côté serveur et dans les formulaires)

export const TYPES_RDV: [TypeRendezVous, string][] = [
  ["PARENT", "Parent"],
  ["CANDIDAT", "Candidat"],
  ["ETUDIANT", "Étudiant"],
  ["PARTENAIRE", "Partenaire"],
  ["FOURNISSEUR", "Fournisseur"],
  ["AUTRE", "Autre"],
];
export const LIBELLE_TYPE_RDV = Object.fromEntries(TYPES_RDV) as Record<TypeRendezVous, string>;

export const STATUT_RDV: Record<StatutRendezVous, { label: string; ton: TonBadge }> = {
  PREVU: { label: "Prévu", ton: "info" },
  HONORE: { label: "Honoré", ton: "success" },
  ANNULE: { label: "Annulé", ton: "neutral" },
  REPORTE: { label: "Reporté", ton: "warning" },
};

export const SENS_COURRIER: Record<SensCourrier, { label: string; prefixe: string }> = {
  ARRIVEE: { label: "Arrivé", prefixe: "ARR" },
  DEPART: { label: "Envoyé", prefixe: "DEP" },
};

export const STATUT_COURRIER: Record<StatutCourrier, { label: string; ton: TonBadge }> = {
  A_TRAITER: { label: "À traiter", ton: "warning" },
  TRAITE: { label: "Traité", ton: "success" },
  ARCHIVE: { label: "Archivé", ton: "neutral" },
};

// Pièces conseillées pour un premier paramétrage du dossier
export const PIECES_CONSEILLEES: { intitule: string; obligatoire: boolean }[] = [
  { intitule: "Photo d'identité", obligatoire: true },
  { intitule: "Copie de la pièce d'identité", obligatoire: true },
  { intitule: "Extrait de naissance", obligatoire: true },
  { intitule: "Dernier diplôme ou relevé de notes", obligatoire: true },
  { intitule: "Certificat médical", obligatoire: false },
];
