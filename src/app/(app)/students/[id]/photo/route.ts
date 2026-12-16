import { createHash } from "node:crypto";
import { exigerRole } from "@/lib/tenant";
import { SCOLARITE } from "@/lib/roles";
import { lirePhotoApprenant } from "@/lib/photo-apprenants";
import sharp from "sharp";

const entetesCache = (etag: string) => ({
  "Cache-Control": "private, no-cache, must-revalidate",
  ETag: etag,
});

export async function GET(request: Request, { params }: RouteContext<"/students/[id]/photo">) {
  const { institut, db } = await exigerRole(...SCOLARITE);
  const { id } = await params;
  const apprenant = await db.apprenant.findFirst({
    where: { id },
    select: { photoStoragePath: true },
  });

  if (!apprenant?.photoStoragePath) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const [institutDuChemin, nomFichier] = apprenant.photoStoragePath.split("/");
  if (
    institutDuChemin !== institut.id ||
    !/^[0-9a-f-]+\.(jpg|png|webp)$/.test(nomFichier ?? "")
  ) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const etag = `"${createHash("sha256").update(apprenant.photoStoragePath).digest("hex")}"`;
  const etagsDemandes = request.headers.get("if-none-match")?.split(",") ?? [];
  if (etagsDemandes.some((valeur) => valeur.trim() === "*" || valeur.trim().replace(/^W\//, "") === etag)) {
    return new Response(null, { status: 304, headers: entetesCache(etag) });
  }

  try {
    const photo = await lirePhotoApprenant(apprenant.photoStoragePath);
    if (!photo.ok || !photo.body) {
      if (photo.status !== 404) {
        console.error(`Lecture de photo apprenant impossible (HTTP ${photo.status}).`);
      }
      return new Response(null, {
        status: photo.status === 404 ? 404 : 502,
        headers: entetesCache(etag),
      });
    }
    const type = photo.headers.get("Content-Type");
    if (!type || !["image/jpeg", "image/png", "image/webp"].includes(type.split(";")[0])) {
      console.error("Le stockage a renvoyé un type de fichier photo non pris en charge.");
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
      console.error("Optimisation de la photo apprenant impossible", error);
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
    console.error("Lecture de photo apprenant impossible", error);
    return new Response(null, { status: 503, headers: entetesCache(etag) });
  }
}
