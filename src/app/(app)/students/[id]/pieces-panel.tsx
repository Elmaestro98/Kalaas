import Link from "next/link";
import { CheckSquare, Square } from "lucide-react";
import { getContexte } from "@/lib/tenant";
import { basculerPiece } from "../../records/actions";

// Pièces du dossier sur la fiche apprenant : un clic coche ou décoche une pièce reçue
export default async function PiecesPanel({ apprenantId }: { apprenantId: string }) {
  const { db } = await getContexte();
  const [pieces, recues] = await Promise.all([
    db.pieceDossier.findMany({ where: { active: true }, orderBy: [{ ordre: "asc" }, { createdAt: "asc" }] }),
    db.pieceApprenant.findMany({ where: { apprenantId }, select: { pieceId: true, recueLe: true } }),
  ]);
  const recuesParPiece = new Map(recues.map((r) => [r.pieceId, r.recueLe]));
  const manquantes = pieces.filter((p) => p.obligatoire && !recuesParPiece.has(p.id)).length;

  return (
    <div id="dossier" className="mt-5 border-t border-border pt-4">
      <h3 className="flex items-center justify-between gap-2 text-sm font-semibold">
        Pièces du dossier
        {pieces.length > 0 &&
          (manquantes > 0 ? (
            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs text-danger">
              {manquantes} manquante{manquantes > 1 ? "s" : ""}
            </span>
          ) : (
            <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs text-success">Complet</span>
          ))}
      </h3>
      {pieces.length === 0 ? (
        <p className="mt-2 text-xs text-ink-muted">
          Aucune pièce définie.{" "}
          <Link href="/records" className="underline">
            Définir la liste
          </Link>
        </p>
      ) : (
        <ul className="mt-2 space-y-1">
          {pieces.map((p) => {
            const recueLe = recuesParPiece.get(p.id);
            return (
              <li key={p.id}>
                <form action={basculerPiece}>
                  <input type="hidden" name="apprenantId" value={apprenantId} />
                  <input type="hidden" name="pieceId" value={p.id} />
                  <button
                    type="submit"
                    aria-pressed={Boolean(recueLe)}
                    className="flex w-full cursor-pointer items-start gap-2 rounded-md px-1 py-1 text-left text-sm hover:bg-surface-100"
                  >
                    {recueLe ? (
                      <CheckSquare size={18} className="mt-px shrink-0 text-success" aria-hidden="true" />
                    ) : (
                      <Square size={18} className="mt-px shrink-0 text-ink-muted" aria-hidden="true" />
                    )}
                    <span className="flex-1">
                      {p.intitule}
                      {!p.obligatoire && <span className="ml-1 text-xs text-ink-muted">(facultative)</span>}
                      {recueLe && (
                        <span className="block text-xs text-ink-muted">reçue le {recueLe.toLocaleDateString("fr-FR")}</span>
                      )}
                    </span>
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
