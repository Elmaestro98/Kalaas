import Link from "next/link";
import { FileBarChart, Hourglass } from "lucide-react";
import { getContexte } from "@/lib/tenant";
import { formatFcfa } from "@/lib/format";
import { estValidateur } from "@/lib/validation-depenses";

// Encadré de direction sur le tableau de bord : demandes de dépense à valider + rapport de direction du mois
export default async function ValidationDirection() {
  const { membre, db } = await getContexte();
  const [validateur, demandes] = await Promise.all([
    estValidateur(db, membre),
    db.depense.aggregate({ where: { statutValidation: "EN_ATTENTE", annuleeLe: null }, _sum: { montant: true }, _count: true }),
  ]);

  return (
    <div className="mt-6 flex flex-wrap gap-3">
      {validateur && demandes._count > 0 && (
        <Link
          href="/expenses"
          className="flex min-w-64 flex-1 items-center gap-3 rounded-lg border-2 border-warning/40 bg-warning-soft px-4 py-3 text-warning hover:underline"
        >
          <Hourglass size={20} aria-hidden="true" />
          <span>
            <b>
              {demandes._count} demande{demandes._count > 1 ? "s" : ""} de dépense à valider
            </b>{" "}
            · {formatFcfa(demandes._sum.montant ?? 0)}
          </span>
        </Link>
      )}
      <Link
        href="/reports/direction"
        className="flex items-center gap-2 rounded-lg border border-border bg-surface-200 px-4 py-3 text-sm font-medium text-ink hover:bg-surface-100"
      >
        <FileBarChart size={18} className="text-gold-700" aria-hidden="true" />
        Rapport de direction du mois
      </Link>
    </div>
  );
}
