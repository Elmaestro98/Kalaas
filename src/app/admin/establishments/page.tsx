import Link from "next/link";
import { Search } from "lucide-react";
import { exigerSuperAdmin } from "@/lib/tenant";
import { listerEtablissements } from "@/lib/plateforme-etablissement";
import { formatDate, formatNombre } from "@/lib/format";
import { TYPES_ETABLISSEMENT } from "@/lib/etablissement";
import Badge, { type TonBadge } from "@/components/ui/badge";
import { classeChamp } from "@/components/ui/field";

const STATUTS: Record<string, { label: string; ton: TonBadge }> = {
  ESSAI: { label: "Essai", ton: "info" },
  ACTIF: { label: "Actif", ton: "success" },
  EXPIRE: { label: "Expiré", ton: "danger" },
  ANNULE: { label: "Annulé", ton: "neutral" },
  AUCUN: { label: "Sans abonnement", ton: "warning" },
};
const OFFRES: Record<string, string> = { ESSENTIEL: "Essentiel", PRO: "Pro", PREMIUM: "Premium", CAMPUS: "Campus" };

const FILTRES = [
  ["", "Tous"],
  ["ESSAI", "En essai"],
  ["ACTIF", "Abonnés"],
  ["EXPIRE", "Expirés"],
  ["AUCUN", "Sans abonnement"],
  ["SUSPENDU", "Suspendus"],
] as const;

export default async function EtablissementsPage({ searchParams }: { searchParams: Promise<{ q?: string; statut?: string }> }) {
  await exigerSuperAdmin();
  const { q = "", statut = "" } = await searchParams;
  const lignes = await listerEtablissements({ q, statut });

  const lien = (s: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (s) p.set("statut", s);
    const t = p.toString();
    return `/admin/establishments${t ? `?${t}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-7xl">
      <h1 className="text-2xl font-semibold lg:text-3xl">Établissements</h1>
      <p className="mt-1 text-ink-muted">Gérez les abonnements, l&apos;équipe et l&apos;accès de chaque client.</p>

      <form className="mt-5 flex max-w-xl gap-2" role="search">
        {statut && <input type="hidden" name="statut" value={statut} />}
        <label htmlFor="q" className="sr-only">
          Rechercher
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Nom, ville ou e-mail du directeur…"
          className={classeChamp()}
        />
        <button
          type="submit"
          className="flex h-11 cursor-pointer items-center gap-2 rounded-md bg-action px-4 font-medium text-on-action hover:bg-action-hover"
        >
          <Search size={18} aria-hidden="true" />
          Rechercher
        </button>
      </form>

      <nav aria-label="Filtrer" className="mt-3 flex flex-wrap gap-2">
        {FILTRES.map(([valeur, label]) => (
          <Link
            key={valeur}
            href={lien(valeur)}
            aria-current={statut === valeur ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${
              statut === valeur ? "border-navy-900 bg-navy-900 font-semibold text-white" : "border-border text-ink-muted hover:text-ink"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="mt-5 overflow-x-auto rounded-lg border border-border bg-surface-200">
        <table className="w-full min-w-[52rem] text-sm">
          <thead className="bg-surface-100 text-left text-xs text-ink-muted">
            <tr>
              <th scope="col" className="px-5 py-2 font-semibold">Établissement</th>
              <th scope="col" className="px-3 py-2 font-semibold">Directeur</th>
              <th scope="col" className="px-3 py-2 font-semibold">Abonnement</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Membres</th>
              <th scope="col" className="px-5 py-2 text-right font-semibold">Apprenants</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lignes.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-ink-muted">
                  Aucun établissement ne correspond.
                </td>
              </tr>
            )}
            {lignes.map((e) => (
              <tr key={e.id} className="hover:bg-surface-100">
                <th scope="row" className="px-5 py-3 text-left font-medium">
                  <Link href={`/admin/establishments/${e.id}`} className="text-ink hover:underline">
                    {e.nom}
                  </Link>
                  {e.suspendu && (
                    <span className="ml-2">
                      <Badge ton="danger">Suspendu</Badge>
                    </span>
                  )}
                  <span className="block text-xs font-normal text-ink-muted">
                    {TYPES_ETABLISSEMENT[e.type].label}
                    {e.ville && ` · ${e.ville}`} · depuis le {formatDate(e.creeLe)}
                  </span>
                </th>
                <td className="px-3 py-3">
                  {e.directeur ? (
                    <>
                      {e.directeur.nom}
                      <span className="block text-xs text-ink-muted">{e.directeur.email}</span>
                    </>
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <Badge ton={STATUTS[e.statut].ton}>{STATUTS[e.statut].label}</Badge>
                  {e.abonnement && (
                    <span className="block text-xs text-ink-muted">
                      {OFFRES[e.abonnement.offre]} · fin le {formatDate(e.abonnement.fin)}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{e.membres}</td>
                <td className="px-5 py-3 text-right tabular-nums">{formatNombre(e.apprenants)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        {lignes.length} établissement{lignes.length > 1 ? "s" : ""}
      </p>
    </div>
  );
}
