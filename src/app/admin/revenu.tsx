import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { formatDate, formatNombre } from "@/lib/format";
import { LIBELLES_OFFRES, OFFRES, chargerRevenu } from "@/lib/plateforme-revenu";
import TarifsForm from "./tarifs-form";
import { Indicateur, Panneau } from "./ui";

// Bloc « Revenu de Kalaas » du tableau de bord de la console
export default async function Revenu() {
  const r = await chargerRevenu();
  const maxOffre = Math.max(1, ...OFFRES.map((o) => r.parOffre[o].montant));

  return (
    <>
      {r.tarifsManquants && (
        <p className="mb-4 flex items-center gap-2 rounded-md bg-warning-soft px-4 py-2.5 text-sm text-warning">
          <AlertTriangle size={16} aria-hidden="true" />
          Certains tarifs d&apos;offre valent 0 : renseignez-les dans « Tarifs mensuels des offres » pour un revenu exact.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicateur
          vedette
          label="Revenu mensuel"
          valeur={formatNombre(r.mensuel)}
          unite="FCFA"
          detail={`${r.clientsPayants} client${r.clientsPayants > 1 ? "s" : ""} payant${r.clientsPayants > 1 ? "s" : ""}`}
        />
        <Indicateur label="Revenu annuel prévu" valeur={formatNombre(r.annuel)} unite="FCFA" detail="revenu mensuel × 12" />
        <Indicateur
          label="Potentiel des essais"
          valeur={formatNombre(r.potentielEssais)}
          unite="FCFA / mois"
          detail={`si les ${r.essais} essai${r.essais > 1 ? "s" : ""} en cours deviennent payants`}
        />
        <Indicateur
          label="Perdu · 30 jours"
          valeur={formatNombre(r.perdu.montant)}
          unite="FCFA / mois"
          ton={r.perdu.montant > 0 ? "danger" : undefined}
          detail={`${r.perdu.clients} abonnement${r.perdu.clients > 1 ? "s" : ""} non renouvelé${r.perdu.clients > 1 ? "s" : ""}`}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panneau titre="Par offre" aide="Revenu mensuel et nombre de clients payants">
          <ul className="space-y-3">
            {OFFRES.map((o) => (
              <li key={o} className="text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">
                    {LIBELLES_OFFRES[o]}
                    <span className="ml-2 text-xs font-normal text-ink-muted">
                      {r.parOffre[o].clients} client{r.parOffre[o].clients > 1 ? "s" : ""} · tarif{" "}
                      <span className="chiffre">{formatNombre(r.tarifs[o])}</span>
                    </span>
                  </span>
                  <span className="chiffre font-semibold">{formatNombre(r.parOffre[o].montant)}</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-surface-100" aria-hidden="true">
                  <div className="h-1.5 rounded-full bg-gold-500" style={{ width: `${(r.parOffre[o].montant / maxOffre) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Panneau>

        <Panneau
          titre="À renouveler ce mois-ci"
          aide="Abonnements et essais qui se terminent avant la fin du mois"
          action={<span className="chiffre text-sm font-semibold">{formatNombre(r.aRenouvelerMontant)} FCFA</span>}
          sansMarge
        >
          {r.aRenouveler.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-ink-muted">Aucun abonnement ne se termine ce mois-ci.</p>
          ) : (
            <ul className="divide-y divide-border border-t border-border text-sm">
              {r.aRenouveler.map((a) => (
                <li key={a.institutId} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                  <Link href={`/admin/establishments/${a.institutId}`} className="font-medium text-ink hover:underline">
                    {a.nom}
                  </Link>
                  <span className="flex items-center gap-3 text-ink-muted">
                    {LIBELLES_OFFRES[a.offre]}
                    <span className="chiffre text-xs">{formatDate(a.fin)}</span>
                    <span className="chiffre w-24 text-right font-semibold text-ink">{formatNombre(a.montant)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panneau>
      </div>

      <details
        className="mt-4 rounded-lg border border-border bg-surface-200 px-5 py-3 shadow-[var(--shadow-card)]"
        open={r.tarifsManquants}
      >
        <summary className="cursor-pointer text-sm font-semibold">Tarifs mensuels des offres</summary>
        <div className="mt-3 pb-2">
          <TarifsForm tarifs={r.tarifs} />
        </div>
      </details>
    </>
  );
}
