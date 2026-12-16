import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import type { NextRequest } from "next/server";
import { exigerRole } from "@/lib/tenant";
import { SCOLARITE } from "@/lib/roles";
import type { ContenuDocument } from "@/lib/documents";
import AttestationPdf from "@/lib/pdf/attestation-pdf";
import { lireAssetEtablissement } from "@/lib/assets-etablissement";

async function imageEnDataUrl(
  institutId: string,
  type: "logo" | "signature",
  chemin: string | null,
): Promise<string | null> {
  if (!chemin) return null;
  const reponse = await lireAssetEtablissement(institutId, type, chemin);
  if (!reponse.ok) {
    throw new Error(`Impossible de charger le fichier ${type} de l'établissement (HTTP ${reponse.status}).`);
  }
  const contentType = reponse.headers.get("Content-Type")?.split(";")[0];
  if (!contentType || !["image/jpeg", "image/png"].includes(contentType)) {
    throw new Error(`Le fichier ${type} de l'établissement n'est pas une image autorisée.`);
  }
  const contenu = Buffer.from(await reponse.arrayBuffer()).toString("base64");
  return `data:${contentType};base64,${contenu}`;
}

// Retélécharge un document déjà délivré (même numéro, même contenu figé)
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { institut, db } = await exigerRole(...SCOLARITE);
  const { id } = await params;

  // Filtré par établissement : impossible de télécharger le document d'un autre institut
  const document = await db.documentDelivre.findFirst({ where: { id } });
  if (!document) {
    return new Response("Document introuvable", { status: 404 });
  }

  const [logo, signature] = await Promise.all([
    imageEnDataUrl(institut.id, "logo", institut.logoStoragePath),
    imageEnDataUrl(institut.id, "signature", institut.signatureStoragePath),
  ]);

  const pdf = await renderToBuffer(
    createElement(AttestationPdf, {
      etablissement: {
        nom: institut.nom,
        coordonnees: [[institut.adresse, institut.ville].filter(Boolean).join(", "), institut.telephone]
          .filter(Boolean)
          .join(" - "),
        mentions: [institut.ninea && `NINEA ${institut.ninea}`, institut.rccm && `RCCM ${institut.rccm}`]
          .filter(Boolean)
          .join(" - "),
        ville: institut.ville,
        logo,
        signature,
      },
      type: document.type,
      numero: document.numero,
      motif: document.motif,
      contenu: document.contenu as ContenuDocument,
      dateDelivrance: document.createdAt,
    }) as ReactElement<DocumentProps>,
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${document.numero}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
