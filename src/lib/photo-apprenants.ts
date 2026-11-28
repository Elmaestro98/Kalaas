import "server-only";
import { randomUUID } from "node:crypto";

const BUCKET = "apprenants";
const TAILLE_MAX = 5 * 1024 * 1024;
const TYPES_PHOTO = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export class ErreurPhotoApprenant extends Error {}

function configurationStockage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) {
    throw new ErreurPhotoApprenant(
      "Le stockage des photos n'est pas configuré. Contactez l'administrateur.",
    );
  }
  return { url: url.replace(/\/+$/, ""), cle };
}

export async function validerPhotoApprenant(fichier: File): Promise<void> {
  if (fichier.size > TAILLE_MAX) {
    throw new ErreurPhotoApprenant("La photo ne doit pas dépasser 5 Mo.");
  }

  if (!TYPES_PHOTO.has(fichier.type)) {
    throw new ErreurPhotoApprenant("Format non pris en charge. Utilisez une image JPEG, PNG ou WebP.");
  }

  const signature = new Uint8Array(await fichier.slice(0, 12).arrayBuffer());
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
  const webp =
    String.fromCharCode(...signature.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...signature.slice(8, 12)) === "WEBP";

  if (
    (fichier.type === "image/jpeg" && !jpeg) ||
    (fichier.type === "image/png" && !png) ||
    (fichier.type === "image/webp" && !webp)
  ) {
    throw new ErreurPhotoApprenant("Le contenu du fichier ne correspond pas à son format.");
  }
}

async function televerserPhoto(
  institutId: string,
  dossier: string | null,
  fichier: File,
): Promise<string> {
  await validerPhotoApprenant(fichier);
  const { url, cle } = configurationStockage();
  const extension = TYPES_PHOTO.get(fichier.type);
  if (!extension) {
    throw new ErreurPhotoApprenant("Format d'image invalide.");
  }

  const chemin = `${institutId}/${dossier ? `${dossier}/` : ""}${randomUUID()}.${extension}`;
  const urlObjet = `${url}/storage/v1/object/${BUCKET}/${chemin
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  const reponse = await fetch(urlObjet, {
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
    throw new Error(`Supabase Storage a refusé la photo (HTTP ${reponse.status}).`);
  }

  return chemin;
}

export function televerserPhotoApprenant(institutId: string, fichier: File): Promise<string> {
  return televerserPhoto(institutId, null, fichier);
}

export function televerserPhotoEnseignant(institutId: string, fichier: File): Promise<string> {
  return televerserPhoto(institutId, "enseignants", fichier);
}

export async function supprimerPhotoApprenant(chemin: string): Promise<void> {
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
    throw new Error(`Supabase Storage n'a pas supprimé la photo (HTTP ${reponse.status}).`);
  }
}

export async function lirePhotoApprenant(chemin: string): Promise<Response> {
  const { url, cle } = configurationStockage();
  const urlObjet = `${url}/storage/v1/object/${BUCKET}/${chemin
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  return fetch(urlObjet, {
    headers: {
      Authorization: `Bearer ${cle}`,
      apikey: cle,
    },
    cache: "no-store",
  });
}
