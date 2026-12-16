import type { AppreciationVisite, TypeSuiviPedagogique } from "@prisma/client";
import type { TonBadge } from "@/components/ui/badge";

// Libellés du suivi pédagogique (utilisables côté serveur et dans les formulaires)

export const TYPES_SUIVI: [TypeSuiviPedagogique, string][] = [
  ["ABSENCES", "Absences"],
  ["RESULTATS", "Résultats"],
  ["COMPORTEMENT", "Comportement"],
  ["AUTRE", "Autre"],
];
export const LIBELLE_TYPE_SUIVI = Object.fromEntries(TYPES_SUIVI) as Record<TypeSuiviPedagogique, string>;

export const APPRECIATIONS: [AppreciationVisite, string][] = [
  ["TRES_SATISFAISANT", "Très satisfaisant"],
  ["SATISFAISANT", "Satisfaisant"],
  ["A_AMELIORER", "À améliorer"],
  ["INSUFFISANT", "Insuffisant"],
];
export const APPRECIATION: Record<AppreciationVisite, { label: string; ton: TonBadge }> = {
  TRES_SATISFAISANT: { label: "Très satisfaisant", ton: "success" },
  SATISFAISANT: { label: "Satisfaisant", ton: "info" },
  A_AMELIORER: { label: "À améliorer", ton: "warning" },
  INSUFFISANT: { label: "Insuffisant", ton: "danger" },
};
