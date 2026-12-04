import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatDate, formatNombre } from "@/lib/format";
import { exigerSuperAdmin } from "@/lib/tenant";
import { TYPES_ETABLISSEMENT } from "@/lib/etablissement";
import { PERIODES_PLATEFORME, chargerTableauPlateforme, type PeriodePlateforme } from "@/lib/plateforme";
import Badge, { type TonBadge } from "@/components/ui/badge";
import { Barres, Colonnes, Courbe } from "./charts";
import ATraiter from "./a-traiter";
import Revenu from "./revenu";
import { EnTete, Indicateur, Panneau, Segments } from "./ui";

type AdminPageProps = {
  searchParams: Promise<{ periode?: string }>;
};

const STATUTS: Record<string, { label: string; ton: TonBadge }> = {
  ESSAI: { label: "Essai", ton: "info" },
  ACTIF: { label: "Actif", ton: "success" },
  EXPIRE: { label: "Expiré", ton: "danger" },
  ANNULE: { label: "Annulé", ton: "neutral" },
  AUCUN: { label: "Sans abonnement", ton: "warning" },
};

const OFFRES: Record<string, string> = { ESSENTIEL: "Essentiel", PRO: "Pro", PREMIUM: "Premium", CAMPUS: "Campus" };

// « Aujourd'hui », « Hier », « Il y a 5 j », sinon la date
function depuis(date: Date | null) {
  if (!date) return "Jamais";
  const jours = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (jours <= 0) return "Aujourd'hui";
  if (jours === 1) return "Hier";
  if (jours < 30) return `Il y a ${jours} j`;
  return formatDate(date);
}

// Titre de section entre deux blocs de la page
function Section({ titre, aide }: { titre: string; aide?: string }) {
  return (
    <div className="mt-10 mb-4 flex flex-wrap items-baseline gap-x-3">
      <h2 className="text-lg font-semibold tracking-tight">{titre}</h2>
      {aide && <p className="text-sm text-ink-muted">{aide}</p>}
    </div>
  );
}

export default async function AdminPage({ searchParams }: AdminPageProps) {
  // Vérifié ici aussi : la mise en page et la page sont calculées en parallèle, le contrôle du layout ne suffit pas
  await exigerSuperAdmin();
  const { periode: demandee } = await searchParams;
  const periode: PeriodePlateforme = demandee && demandee in PERIODES_PLATEFORME ? (demandee as PeriodePlateforme) : "30j";
  const t = await chargerTableauPlateforme(periode);
  const { chiffres } = t;
  const sur = PERIODES_PLATEFORME[periode].label.toLowerCase();
  const suiviVide = t.series.utilisateursActifs.every((p) => p.valeur === 0);
  const aujourdhui = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-7xl">
      <EnTete
        rubrique="Pilotage"
        titre="Tableau de bord"
        resume={
          <>
            <span className="first-letter:uppercase">{aujourdhui}</span> · {chiffres.etablissements} établissement
            {chiffres.etablissements > 1 ? "s" : ""} client{chiffres.etablissements > 1 ? "s" : ""}
          </>
        }
        actions={
          <Segments
            label="Période des statistiques"
            options={(Object.keys(PERIODES_PLATEFORME) as PeriodePlateforme[]).map((p) => ({
              href: `/admin?periode=${p}`,
              texte: PERIODES_PLATEFORME[p].label,
              actif: p === periode,
            }))}
          />
        }
      />

      {/* 1. Ce qui demande une action aujourd'hui (indépendant de la période) */}
      <ATraiter />

      {/* 2. Ce que les clients paient à Kalaas */}
      <Section titre="Revenu" aide="Abonnements en cours" />
      <Revenu />

      {/* 3. L'utilisation de Kalaas par les établissements, sur la période choisie */}
      <Section titre="Activité des établissements" aide={`${PERIODES_PLATEFORME[periode].label} · depuis le ${formatDate(t.debut)}`} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicateur
          vedette
          label="Encaissé par les écoles"
          valeur={formatNombre(chiffres.encaisse)}
          unite="FCFA"
          detail={`${sur}, hors paiements annulés`}
        />
        <Indicateur
          label="Établissements actifs"
          valeur={`${chiffres.etablissementsActifs}/${chiffres.etablissements}`}
          detail={`${chiffres.nouveauxEtablissements} nouveau${chiffres.nouveauxEtablissements > 1 ? "x" : ""} sur la période`}
        />
        <Indicateur
          label="Utilisateurs actifs"
          valeur={formatNombre(chiffres.utilisateursActifs)}
          detail={`dont ${chiffres.actifsAujourdhui} aujourd'hui`}
        />
        <Indicateur
          label="Inscriptions"
          valeur={formatNombre(chiffres.inscriptions)}
          detail={`${formatNombre(chiffres.elevesActifs)} inscrits actifs au total`}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panneau titre="Utilisateurs actifs" aide="Personnes ayant utilisé Kalaas, par intervalle">
          {suiviVide ? (
            <p className="rounded-md bg-surface-100 p-6 text-center text-sm text-ink-muted">
              Le suivi des connexions vient de démarrer : la courbe se remplira au fil des visites de vos clients.
            </p>
          ) : (
            <Courbe points={t.series.utilisateursActifs} pas={t.pas} titre="Utilisateurs actifs" unite="utilisateurs" />
          )}
        </Panneau>
        <Panneau titre="Fonctions utilisées" aide={`Nombre d'actions ${sur}, tous établissements confondus`}>
          <Barres elements={t.modules} titre="Fonctions utilisées" />
        </Panneau>
        <Panneau titre="Encaissements" aide="Montants encaissés par les établissements (FCFA)">
          <Colonnes points={t.series.encaissements} pas={t.pas} titre="Encaissements" unite="FCFA" />
        </Panneau>
        <Panneau titre="Inscriptions" aide="Nouvelles inscriptions et réinscriptions">
          <Colonnes points={t.series.inscriptions} pas={t.pas} titre="Inscriptions" unite="inscriptions" />
        </Panneau>
      </div>

      {/* 4. Les clients */}
      <Section titre="Clients" aide={`Les plus actifs en premier · chiffres ${sur}`} />
      <div className="mb-4 flex flex-wrap gap-2">
        {Object.entries(t.statutsAbonnement).map(([statut, nombre]) => (
          <span
            key={statut}
            className="inline-flex items-center gap-2 rounded-md border border-border bg-surface-200 py-1 pr-3 pl-1.5"
          >
            <Badge ton={STATUTS[statut].ton}>{STATUTS[statut].label}</Badge>
            <span className="chiffre text-sm font-semibold">{nombre}</span>
          </span>
        ))}
      </div>

      <Panneau
        titre="Établissements"
        aide="Cliquez sur un nom pour gérer l'abonnement, l'équipe et l'accès"
        action={
          <Link href="/admin/establishments" className="inline-flex items-center gap-1 text-sm font-medium text-ink hover:underline">
            Tous les établissements
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        }
        sansMarge
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[60rem] text-sm">
            <thead className="border-y border-border bg-surface-100 text-left text-[0.7rem] tracking-wider text-ink-muted uppercase">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-semibold">Établissement</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Directeur</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Abonnement</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Membres</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Inscrits</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Actifs</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Actions</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">Encaissé</th>
                <th scope="col" className="px-5 py-2.5 font-semibold">Dernière activité</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {t.etablissements.map((e) => {
                const statut = STATUTS[e.abonnement?.statut ?? "AUCUN"];
                return (
                  <tr key={e.id} className="transition-colors hover:bg-surface-100/70">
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
                        {TYPES_ETABLISSEMENT[e.type as keyof typeof TYPES_ETABLISSEMENT].label}
                        {e.ville && ` · ${e.ville}`}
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
                      <Badge ton={statut.ton}>{statut.label}</Badge>
                      {e.abonnement && (
                        <span className="block text-xs text-ink-muted">
                          {OFFRES[e.abonnement.offre]} · fin <span className="chiffre">{formatDate(e.abonnement.fin)}</span>
                        </span>
                      )}
                    </td>
                    <td className="chiffre px-3 py-3 text-right">{e.membres}</td>
                    <td className="chiffre px-3 py-3 text-right">{formatNombre(e.eleves)}</td>
                    <td className="chiffre px-3 py-3 text-right">{e.utilisateursActifs}</td>
                    <td className="chiffre px-3 py-3 text-right">{formatNombre(e.actions)}</td>
                    <td className="chiffre px-3 py-3 text-right whitespace-nowrap">{formatNombre(e.encaisse)}</td>
                    <td className={`px-5 py-3 whitespace-nowrap ${e.derniereActivite ? "" : "text-ink-muted"}`}>
                      {depuis(e.derniereActivite)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panneau>
    </div>
  );
}
