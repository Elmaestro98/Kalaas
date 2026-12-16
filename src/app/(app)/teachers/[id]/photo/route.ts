import { createHash } from "node:crypto";
import sharp from "sharp";
import { exigerRole } from "@/lib/tenant";
import { PROFESSEURS_LECTURE } from "@/lib/roles";
import { lirePhotoApprenant } from "@/lib/photo-apprenants";

const entetesCache = (etag: string) => ({
  "Cache-Control": "private, no-cache, must-revalidate",
  ETag: etag,
});

export async function GET(request: Request, { params }: RouteContext<"/teachers/[id]/photo">) {
  const { institut, db } = await exigerRole(...PROFESSEURS_LECTURE);
  const { id } = await params;
  const enseignant = await db.enseignant.findFirst({
    where: { id },
    select: { photoStoragePath: true },
  });

  if (!enseignant?.photoStoragePath) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const [institutDuChemin, dossier, nomFichier] = enseignant.photoStoragePath.split("/");
  if (
    institutDuChemin !== institut.id ||
    dossier !== "enseignants" ||
    !/^[0-9a-f-]+\.(jpg|png|webp)$/.test(nomFichier ?? "")
  ) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const etag = `"${createHash("sha256").update(enseignant.photoStoragePath).digest("hex")}"`;
  const etagsDemandes = request.headers.get("if-none-match")?.split(",") ?? [];
  if (etagsDemandes.some((valeur) => valeur.trim() === "*" || valeur.trim().replace(/^W\//, "") === etag)) {
    return new Response(null, { status: 304, headers: entetesCache(etag) });
  }

  try {
    const photo = await lirePhotoApprenant(enseignant.photoStoragePath);
    if (!photo.ok || !photo.body) {
      if (photo.status !== 404) {
        console.error(`Lecture de photo professeur impossible (HTTP ${photo.status}).`);
      }
      return new Response(null, {
        status: photo.status === 404 ? 404 : 502,
        headers: entetesCache(etag),
      });
    }

    const type = photo.headers.get("Content-Type")?.split(";")[0];
    if (!type || !["image/jpeg", "image/png", "image/webp"].includes(type)) {
      console.error("Le stockage a renvoyé un type de fichier photo professeur non pris en charge.");
      return new Response(null, { status: 502, headers: entetesCache(etag) });
    }

    let contenuOptimise: Buffer;
    try {
      contenuOptimise = await sharp(Buffer.from(await photo.arrayBuffer()), {
        limitInputPixels: 40_000_000,
      })
        .rotate()
        .resize(256, 256, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 76 })
        .toBuffer();
    } catch (error) {
      console.error("Optimisation de la photo professeur impossible", error);
      return new Response(null, { status: 502, headers: entetesCache(etag) });
    }

    return new Response(new Uint8Array(contenuOptimise), {
      headers: {
        ...entetesCache(etag),
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch (error) {
    console.error("Lecture de photo professeur impossible", error);
    return new Response(null, { status: 503, headers: entetesCache(etag) });
  }
}
