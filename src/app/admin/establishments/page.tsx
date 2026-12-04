import Link from "next/link";
import { Search } from "lucide-react";
import { exigerSuperAdmin } from "@/lib/tenant";
import { listerEtablissements } from "@/lib/plateforme-etablissement";
import { formatDate, formatNombre } from "@/lib/format";
import { TYPES_ETABLISSEMENT } from "@/lib/etablissement";
import Badge, { type TonBadge } from "@/components/ui/badge";
import { classeChamp } from "@/components/ui/field";
import { EnTete, Segments } from "../ui";

const STATUTS: Record<string, { label: string; ton: TonBadge }> = {
  ESSAI: { label: "Essai", ton: "info" },
  ACTIF: { label: "Actif", ton: "success" },
  EXPIRE: { label: "Expiré", ton: "danger" },
  ANNULE: { label: "Annulé", ton: "neutral" },
  AUCUN: { label: "Sans abonnement", ton: "warning" },
};
const OFFRES: Record<string, string> = {
  ESSENTIEL: "Essentiel",
  PRO: "Pro",
  PREMIUM: "Premium",
  CAMPUS: "Campus",
};

const FILTRES = [
  ["", "Tous"],
  ["ESSAI", "En essai"],
  ["ACTIF", "Abonnés"],
  ["EXPIRE", "Expirés"],
  ["AUCUN", "Sans abonnement"],
  ["SUSPENDU", "Suspendus"],
] as const;

export default async function EtablissementsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; statut?: string }>;
}) {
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
      <EnTete
        rubrique="Clients"
        titre="Établissements"
        resume="Abonnement, équipe et accès de chaque client : cliquez sur un nom pour ouvrir sa fiche."
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <form className="flex w-full max-w-md gap-2" role="search">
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
            aria-label="Rechercher"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md bg-action text-on-action hover:bg-action-hover"
          >
            <Search size={18} aria-hidden="true" />
          </button>
        </form>

        <Segments
          label="Filtrer par situation"
          options={FILTRES.map(([valeur, label]) => ({
            href: lien(valeur),
            texte: label,
            actif: statut === valeur,
          }))}
        />
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)]">
        <table className="w-full min-w-[52rem] text-sm">
          <thead className="border-b border-border bg-surface-100 text-left text-[0.7rem] tracking-wider text-ink-muted uppercase">
            <tr>
              <th scope="col" className="px-5 py-2 font-semibold">
                Établissement
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Directeur
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                Abonnement
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                Membres
              </th>
              <th scope="col" className="px-5 py-2 text-right font-semibold">
                Apprenants
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lignes.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-8 text-center text-ink-muted"
                >
                  Aucun établissement ne correspond.
                </td>
              </tr>
            )}
            {lignes.map((e) => (
              <tr key={e.id} className="hover:bg-surface-100">
                <th scope="row" className="px-5 py-3 text-left font-medium">
                  <Link
                    href={`/admin/establishments/${e.id}`}
                    className="text-ink hover:underline"
                  >
                    {e.nom}
                  </Link>
                  {e.suspendu && (
                    <span className="ml-2">
                      <Badge ton="danger">Suspendu</Badge>
                    </span>
                  )}
                  <span className="block text-xs font-normal text-ink-muted">
                    {TYPES_ETABLISSEMENT[e.type].label}
                    {e.ville && ` · ${e.ville}`} · depuis le{" "}
                    {formatDate(e.creeLe)}
                  </span>
                </th>
                <td className="px-3 py-3">
                  {e.directeur ? (
                    <>
                      {e.directeur.nom}
                      <span className="block text-xs text-ink-muted">
                        {e.directeur.email}
                      </span>
                    </>
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <Badge ton={STATUTS[e.statut].ton}>
                    {STATUTS[e.statut].label}
                  </Badge>
                  {e.abonnement && (
                    <span className="block text-xs text-ink-muted">
                      {OFFRES[e.abonnement.offre]} · fin{" "}
                      <span className="chiffre">
                        {formatDate(e.abonnement.fin)}
                      </span>
                    </span>
                  )}
                </td>
                <td className="chiffre px-3 py-3 text-right">{e.membres}</td>
                <td className="chiffre px-5 py-3 text-right">
                  {formatNombre(e.apprenants)}
                </td>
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
