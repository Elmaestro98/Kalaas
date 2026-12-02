import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import type { NextRequest } from "next/server";
import { exigerRole } from "@/lib/tenant";
import { lireMois } from "@/lib/heures-donnees";
import { effectifsParFormation, evolution, rapportDuMois, situationImpayes } from "@/lib/rapports-donnees";
import RapportMensuelPdf from "@/lib/pdf/rapport-mensuel-pdf";

// Rapport financier du mois en PDF (A4) : chiffres clés, encaissements, sorties, 6 derniers mois, inscriptions
export async function GET(request: NextRequest) {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const { debut, fin, cle } = lireMois(request.nextUrl.searchParams.get("mois") ?? undefined);

  const [rapport, impayes, historique, effectifs] = await Promise.all([
    rapportDuMois(db, debut, fin, cle),
    situationImpayes(db),
    evolution(db, fin, 6),
    effectifsParFormation(db, debut, fin),
  ]);

  const pdf = await renderToBuffer(
    createElement(RapportMensuelPdf, {
      debutMois: debut,
      rapport,
      impayes,
      historique,
      effectifs,
      etablissement: {
        nom: institut.nom,
        coordonnees: [[institut.adresse, institut.ville].filter(Boolean).join(", "), institut.telephone]
          .filter(Boolean)
          .join(" - "),
        mentions: [institut.ninea && `NINEA ${institut.ninea}`, institut.rccm && `RCCM ${institut.rccm}`]
          .filter(Boolean)
          .join(" - "),
      },
      editeLe: new Date(),
      editePar: membre.utilisateur.nom,
    }) as ReactElement<DocumentProps>,
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="rapport-${cle}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
