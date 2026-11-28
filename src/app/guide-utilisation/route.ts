import { readFile } from "node:fs/promises";
import path from "node:path";
import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import GuideUtilisationPdf from "@/lib/pdf/guide-utilisation-pdf";

async function logoDataUrl(): Promise<string | null> {
  try {
    const fichier = await readFile(path.join(process.cwd(), "public", "Logo3.png"));
    return `data:image/png;base64,${fichier.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function GET() {
  const logo = await logoDataUrl();
  const pdf = await renderToBuffer(
    createElement(GuideUtilisationPdf, {
      logo,
      dateEdition: new Date(),
    }) as ReactElement<DocumentProps>,
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="guide-utilisation-kalaas.pdf"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}
