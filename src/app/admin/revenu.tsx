import Link from "next/link";
import { AlertTriangle, TrendingUp } from "lucide-react";
import { formatDate, formatNombre } from "@/lib/format";
import { LIBELLES_OFFRES, OFFRES, chargerRevenu } from "@/lib/plateforme-revenu";
import TarifsForm from "./tarifs-form";

const fcfa = (n: number) => `${formatNombre(n)} FCFA`;

// Carte « Revenu de Kalaas » du tableau de bord de l'administration
export default async function Revenu() {
  const r = await chargerRevenu();
  const maxOffre = Math.max(1, ...OFFRES.map((o) => r.parOffre[o].montant));

  return (
    <section className="mt-4 rounded-lg border border-border bg-surface-200 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <TrendingUp size={20} className="text-gold-700" aria-hidden="true" />
        <h2 className="text-lg font-semibold">Revenu de Kalaas</h2>
      </div>
      <p className="mt-0.5 text-xs text-ink-muted">
        Ce que vos clients vous paient, d&apos;après leurs abonnements en cours (prix négocié du client, sinon tarif de
        l&apos;offre). Montants attendus, hors essais gratuits.
      </p>

      {r.tarifsManquants && (
        <p className="mt-3 flex items-center gap-2 rounded-md bg-warning-soft px-4 py-2 text-sm text-warning">
          <AlertTriangle size={16} aria-hidden="true" />
          Certains tarifs d&apos;offre valent 0 : renseignez-les ci-dessous pour un revenu exact.
        </p>
      )}

      {/* Chiffres clés */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg bg-navy-900 p-4 text-white">
          <p className="text-sm text-white/70">Revenu mensuel</p>
          <p className="mt-1 text-2xl font-bold whitespace-nowrap text-gold-500">{fcfa(r.mensuel)}</p>
          <p className="mt-1 text-xs text-white/70">
            {r.clientsPayants} client{r.clientsPayants > 1 ? "s" : ""} payant{r.clientsPayants > 1 ? "s" : ""}
          </p>
        </div>
        <div className="rounded-lg border border-border p-4">
          <p className="text-sm text-ink-muted">Revenu annuel prévu</p>
          <p className="mt-1 text-2xl font-bold whitespace-nowrap">{fcfa(r.annuel)}</p>
          <p className="mt-1 text-xs text-ink-muted">revenu mensuel × 12</p>
        </div>
        <div className="rounded-lg border border-border p-4">
          <p className="text-sm text-ink-muted">Potentiel des essais</p>
          <p className="mt-1 text-2xl font-bold whitespace-nowrap">{fcfa(r.potentielEssais)}</p>
          <p className="mt-1 text-xs text-ink-muted">
            par mois si les {r.essais} essai{r.essais > 1 ? "s" : ""} en cours deviennent payants
          </p>
        </div>
        <div className="rounded-lg border border-border p-4">
          <p className="text-sm text-ink-muted">Perdu (30 derniers jours)</p>
          <p className={`mt-1 text-2xl font-bold whitespace-nowrap ${r.perdu.montant > 0 ? "text-danger" : ""}`}>
            {fcfa(r.perdu.montant)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {r.perdu.clients} abonnement{r.perdu.clients > 1 ? "s" : ""} terminé{r.perdu.clients > 1 ? "s" : ""} sans
            renouvellement
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Répartition par offre */}
        <div>
          <h3 className="text-sm font-semibold">Par offre</h3>
          <ul className="mt-2 space-y-2">
            {OFFRES.map((o) => (
              <li key={o} className="text-sm">
                <div className="flex justify-between gap-2">
                  <span>
                    {LIBELLES_OFFRES[o]}{" "}
                    <span className="text-xs text-ink-muted">
                      · {r.parOffre[o].clients} client{r.parOffre[o].clients > 1 ? "s" : ""} · tarif {fcfa(r.tarifs[o])}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{fcfa(r.parOffre[o].montant)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-surface-100" aria-hidden="true">
                  <div
                    className="h-2 rounded-full bg-gold-500"
                    style={{ width: `${(r.parOffre[o].montant / maxOffre) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* À renouveler ce mois-ci */}
        <div>
          <h3 className="text-sm font-semibold">
            À renouveler ce mois-ci · <span className="tabular-nums">{fcfa(r.aRenouvelerMontant)}</span>
          </h3>
          {r.aRenouveler.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">Aucun abonnement ne se termine ce mois-ci.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border text-sm">
              {r.aRenouveler.map((a) => (
                <li key={a.institutId} className="flex flex-wrap justify-between gap-2 py-1.5">
                  <Link href={`/admin/establishments/${a.institutId}`} className="font-medium text-ink hover:underline">
                    {a.nom}
                  </Link>
                  <span className="text-ink-muted">
                    {LIBELLES_OFFRES[a.offre]} · fin le {formatDate(a.fin)} ·{" "}
                    <span className="font-semibold text-ink">{fcfa(a.montant)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Tarifs des offres */}
      <details className="mt-5 rounded-md border border-border p-4" open={r.tarifsManquants}>
        <summary className="cursor-pointer text-sm font-semibold">Tarifs mensuels des offres</summary>
        <div className="mt-3">
          <TarifsForm tarifs={r.tarifs} />
        </div>
      </details>
    </section>
  );
}
