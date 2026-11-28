import { exigerRole } from "@/lib/tenant";
import { lireAssetEtablissement, type TypeAssetEtablissement } from "@/lib/assets-etablissement";

const TYPES = new Set<TypeAssetEtablissement>(["logo", "signature"]);

export async function GET(
  _request: Request,
  { params }: RouteContext<"/settings/branding/[type]">,
) {
  const { institut } = await exigerRole("DIRECTEUR");
  const { type } = await params;
  if (!TYPES.has(type as TypeAssetEtablissement)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const assetType = type as TypeAssetEtablissement;
  const chemin =
    assetType === "logo" ? institut.logoStoragePath : institut.signatureStoragePath;
  if (!chemin) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  try {
    const asset = await lireAssetEtablissement(institut.id, assetType, chemin);
    if (!asset.ok || !asset.body) {
      if (asset.status !== 404) {
        console.error(`Lecture du fichier ${assetType} impossible (HTTP ${asset.status}).`);
      }
      return new Response(null, {
        status: asset.status === 404 ? 404 : 502,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    const typeImage = asset.headers.get("Content-Type")?.split(";")[0];
    if (!typeImage || !["image/jpeg", "image/png"].includes(typeImage)) {
      console.error(`Le stockage a renvoyé un type de fichier ${assetType} non pris en charge.`);
      return new Response(null, { status: 502, headers: { "Cache-Control": "private, no-store" } });
    }

    return new Response(asset.body, {
      headers: {
        "Content-Type": typeImage,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch (error) {
    console.error(`Lecture du fichier ${assetType} impossible`, error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
