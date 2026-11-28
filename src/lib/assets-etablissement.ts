import "server-only";
import { randomUUID } from "node:crypto";

const BUCKET = "etablissements";
const TAILLE_MAX = 5 * 1024 * 1024;
const FORMATS = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
]);

export type TypeAssetEtablissement = "logo" | "signature";

export class ErreurAssetEtablissement extends Error {}

function configurationStockage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) {
    throw new ErreurAssetEtablissement("Le stockage Supabase n'est pas configuré.");
  }
  return { url: url.replace(/\/+$/, ""), cle };
}

export async function validerAssetEtablissement(fichier: File): Promise<void> {
  if (fichier.size > TAILLE_MAX) {
    throw new ErreurAssetEtablissement("Le fichier ne doit pas dépasser 5 Mo.");
  }
  if (!FORMATS.has(fichier.type)) {
    throw new ErreurAssetEtablissement("Utilisez une image JPEG, PNG ou WebP.");
  }

  const signature = new Uint8Array(await fichier.slice(0, 8).arrayBuffer());
  const jpeg = signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
  const png =
    signature[0] === 0x89 &&
    signature[1] === 0x50 &&
    signature[2] === 0x4e &&
    signature[3] === 0x47 &&
    signature[4] === 0x0d &&
    signature[5] === 0x0a &&
    signature[6] === 0x1a &&
    signature[7] === 0x0a;
  if (
    (fichier.type === "image/jpeg" && !jpeg) ||
    (fichier.type === "image/png" && !png)
  ) {
    throw new ErreurAssetEtablissement("Le contenu du fichier ne correspond pas à son format.");
  }
}

function cheminValide(institutId: string, type: TypeAssetEtablissement, chemin: string) {
  const prefixe = `${institutId}/${type}/`;
  return chemin.startsWith(prefixe) && /^[0-9a-f-]+\.(jpg|png)$/.test(chemin.slice(prefixe.length));
}

function cheminObjet(url: string, chemin: string) {
  return `${url}/storage/v1/object/${BUCKET}/${chemin.split("/").map(encodeURIComponent).join("/")}`;
}

export async function televerserAssetEtablissement(
  institutId: string,
  type: TypeAssetEtablissement,
  fichier: File,
): Promise<string> {
  await validerAssetEtablissement(fichier);
  const { url, cle } = configurationStockage();
  const extension = FORMATS.get(fichier.type);
  if (!extension) {
    throw new ErreurAssetEtablissement("Format d'image invalide.");
  }

  const chemin = `${institutId}/${type}/${randomUUID()}.${extension}`;
  const reponse = await fetch(cheminObjet(url, chemin), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cle}`,
      apikey: cle,
      "Content-Type": fichier.type,
      "Cache-Control": "3600",
      "x-upsert": "false",
    },
    body: new Uint8Array(await fichier.arrayBuffer()),
    cache: "no-store",
  });
  if (!reponse.ok) {
    throw new Error(`Supabase Storage a refusé le fichier (${type}, HTTP ${reponse.status}).`);
  }
  return chemin;
}

export async function supprimerAssetEtablissement(
  institutId: string,
  type: TypeAssetEtablissement,
  chemin: string,
): Promise<void> {
  if (!cheminValide(institutId, type, chemin)) {
    throw new ErreurAssetEtablissement("Chemin de fichier invalide.");
  }

  const { url, cle } = configurationStockage();
  const reponse = await fetch(`${url}/storage/v1/object/${BUCKET}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${cle}`,
      apikey: cle,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: [chemin] }),
    cache: "no-store",
  });
  if (!reponse.ok) {
    throw new Error(`Supabase Storage n'a pas supprimé le fichier (${type}, HTTP ${reponse.status}).`);
  }
}

export async function lireAssetEtablissement(
  institutId: string,
  type: TypeAssetEtablissement,
  chemin: string,
): Promise<Response> {
  if (!cheminValide(institutId, type, chemin)) {
    throw new ErreurAssetEtablissement("Chemin de fichier invalide.");
  }

  const { url, cle } = configurationStockage();
  return fetch(cheminObjet(url, chemin), {
    headers: {
      Authorization: `Bearer ${cle}`,
      apikey: cle,
    },
    cache: "no-store",
  });
}
