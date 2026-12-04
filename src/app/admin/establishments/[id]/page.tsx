import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, PlayCircle, UserCheck, UserX } from "lucide-react";
import { exigerSuperAdmin } from "@/lib/tenant";
import { chargerEtablissement, derniereProlongation } from "@/lib/plateforme-etablissement";
import { chargerTarifs } from "@/lib/plateforme-revenu";
import { formatDate, formatNombre } from "@/lib/format";
import { TYPES_ETABLISSEMENT } from "@/lib/etablissement";
import Badge, { type TonBadge } from "@/components/ui/badge";
import ConfirmAction from "@/components/ui/confirm-action";
import { basculerMembre, reactiverEtablissement, suspendreEtablissement } from "../../actions";
import SubscriptionForm from "./subscription-form";
import { EnTete, Indicateur, Panneau as Carte } from "../../ui";

const STATUTS: Record<string, { label: string; ton: TonBadge }> = {
  ESSAI: { label: "Essai", ton: "info" },
  ACTIF: { label: "Actif", ton: "success" },
  EXPIRE: { label: "Expiré", ton: "danger" },
  ANNULE: { label: "Annulé", ton: "neutral" },
};
const OFFRES: Record<string, string> = { ESSENTIEL: "Essentiel", PRO: "Pro", PREMIUM: "Premium", CAMPUS: "Campus" };
const ROLES: Record<string, string> = { DIRECTEUR: "Directeur", CAISSIER: "Caissier", FORMATEUR: "Formateur" };

const jour = (d: Date) => d.toISOString().slice(0, 10);

// Libellés lisibles des actions du journal ; à défaut « PAIEMENT_SUPPRIME » → « Paiement supprime »
const ACTIONS: Record<string, string> = {
  ADMIN_ABONNEMENT_MODIFIE: "Abonnement modifié par Kalaas",
  ADMIN_ABONNEMENT_PROLONGE: "Abonnement prolongé par Kalaas",
  ADMIN_ABONNEMENT_REDUIT: "Durée d'abonnement réduite par Kalaas",
  ADMIN_PROLONGATION_ANNULEE: "Prolongation annulée par Kalaas",
  ADMIN_ETABLISSEMENT_SUSPENDU: "Établissement suspendu",
  ADMIN_ETABLISSEMENT_REACTIVE: "Établissement réactivé",
  ADMIN_MEMBRE_DESACTIVE: "Membre désactivé par Kalaas",
  ADMIN_MEMBRE_REACTIVE: "Membre réactivé par Kalaas",
  ADMIN_RELANCE: "Relance envoyée",
  IMPORT_NOTES: "Import de notes",
  IMPORT_PROGRAMME: "Import des UE et matières",
  PAIEMENT_ANNULE: "Paiement annulé",
  PAIEMENT_SUPPRIME: "Paiement supprimé",
  DEPENSE_SUPPRIMEE: "Dépense supprimée",
  APPRENANT_SUPPRIME: "Apprenant supprimé",
  INSCRIPTION_SUPPRIMEE: "Inscription supprimée",
  SESSION_SUPPRIMEE: "Session supprimée",
  FORMATION_SUPPRIMEE: "Formation supprimée",
};
const lisible = (action: string) => {
  if (ACTIONS[action]) return ACTIONS[action];
  const t = action.toLowerCase().replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export default async function EtablissementPage({ params }: { params: Promise<{ id: string }> }) {
  await exigerSuperAdmin();
  const { id } = await params;
  const [fiche, prolongation, tarifs] = await Promise.all([chargerEtablissement(id), derniereProlongation(id), chargerTarifs()]);
  if (!fiche) {
    notFound();
  }
  // Texte de la dernière prolongation annulable : « + 3 mois le 03/12/2026 » / ce que l'annulation rétablit
  const derniere = prolongation
    ? {
        libelle: `${prolongation.duree ? `+ ${prolongation.duree} ${prolongation.unite}` : "prolongation"} le ${formatDate(prolongation.le)}`,
        retour: prolongation.avant
          ? `La date de fin revient au ${formatDate(prolongation.avant.fin)}.`
          : "L'abonnement créé par cette prolongation sera supprimé.",
      }
    : null;
  const { institut, abonnement, membres, chiffres, journal } = fiche;
  const suspendu = institut.statut === "SUSPENDU";
  const expire = abonnement && abonnement.fin < new Date() && abonnement.statut !== "ANNULE";
  const statut = abonnement ? STATUTS[expire ? "EXPIRE" : abonnement.statut] : null;

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/admin/establishments"
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Établissements
      </Link>

      <EnTete
        rubrique={TYPES_ETABLISSEMENT[institut.typeEtablissement].label}
        titre={institut.nom}
        resume={
          <>
            {institut.ville && `${institut.ville} · `}
            {institut.telephone && <span className="chiffre">{institut.telephone} · </span>}
            client depuis le <span className="chiffre">{formatDate(institut.createdAt)}</span> · dernière activité :{" "}
            {fiche.derniereActivite ? <span className="chiffre">{formatDate(fiche.derniereActivite)}</span> : "jamais"}
          </>
        }
        actions={
          <>
            {suspendu ? <Badge ton="danger">Suspendu</Badge> : <Badge ton="success">Accès ouvert</Badge>}
            {statut && <Badge ton={statut.ton}>{statut.label}</Badge>}
          </>
        }
      />

      {/* Chiffres clés */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Indicateur
          label="Apprenants"
          valeur={formatNombre(chiffres.apprenants)}
          detail={`${formatNombre(chiffres.inscriptionsActives)} inscriptions actives`}
        />
        <Indicateur
          label="Formations"
          valeur={formatNombre(chiffres.formations)}
          detail={`${formatNombre(chiffres.sessions)} sessions ouvertes`}
        />
        <Indicateur
          vedette
          label="Encaissé ce mois"
          valeur={formatNombre(chiffres.encaisseMois)}
          unite="FCFA"
          detail="hors paiements annulés"
        />
        <Indicateur
          label="Encaissé au total"
          valeur={formatNombre(chiffres.encaisseTotal)}
          unite="FCFA"
          detail="depuis l'ouverture du compte"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Abonnement */}
        <Carte
          titre="Abonnement"
          aide={
            abonnement
              ? `${OFFRES[abonnement.offre]} · du ${formatDate(abonnement.debut)} au ${formatDate(abonnement.fin)}`
              : "Aucun abonnement enregistré"
          }
        >
          <SubscriptionForm
            institutId={institut.id}
            abonnement={
              abonnement
                ? {
                    offre: abonnement.offre,
                    statut: abonnement.statut,
                    debut: jour(abonnement.debut),
                    fin: jour(abonnement.fin),
                    montantMensuel: abonnement.montantMensuel,
                  }
                : null
            }
            derniere={derniere}
            tarifs={tarifs}
          />
          {institut.abonnements.length > 1 && (
            <details className="mt-5">
              <summary className="cursor-pointer text-sm font-medium">Historique ({institut.abonnements.length})</summary>
              <ul className="mt-2 divide-y divide-border text-sm">
                {institut.abonnements.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
                    <Badge ton={STATUTS[a.statut].ton}>{STATUTS[a.statut].label}</Badge>
                    <span className="font-medium">{OFFRES[a.offre]}</span>
                    <span className="text-ink-muted">
                      {formatDate(a.debut)} → {formatDate(a.fin)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Carte>

        {/* Équipe */}
        <Carte titre="Équipe" aide="Désactiver un membre lui retire l'accès à cet établissement (rien n'est effacé)">
          <ul className="divide-y divide-border">
            {membres.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-44 flex-1">
                  <p className={`font-medium ${m.actif ? "" : "text-ink-muted line-through"}`}>{m.utilisateur.nom}</p>
                  <p className="text-xs text-ink-muted">
                    {ROLES[m.role]} · {m.utilisateur.email} · vu {m.derniere ? `le ${formatDate(m.derniere)}` : "jamais"}
                  </p>
                </div>
                <ConfirmAction
                  action={basculerMembre}
                  champs={{ membreId: m.id }}
                  label={m.actif ? "Désactiver" : "Réactiver"}
                  icone={m.actif ? <UserX size={16} aria-hidden="true" /> : <UserCheck size={16} aria-hidden="true" />}
                  message={
                    m.actif
                      ? `Retirer l'accès de ${m.utilisateur.nom} à ${institut.nom} ?`
                      : `Rendre l'accès à ${m.utilisateur.nom} ?`
                  }
                  labelConfirmer={m.actif ? "Oui, désactiver" : "Oui, réactiver"}
                  ton={m.actif ? "danger" : "neutre"}
                  taille="petite"
                />
              </li>
            ))}
          </ul>
        </Carte>
      </div>

      {/* Journal */}
      <Carte titre="Journal des actions" aide="Les 30 dernières modifications dans cet établissement" className="mt-4">
        {journal.length === 0 ? (
          <p className="text-sm text-ink-muted">Aucune action enregistrée.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {journal.map((j) => (
              <li key={j.id} className="flex flex-wrap gap-x-3 py-2">
                <span className="chiffre w-36 text-xs text-ink-muted">
                  {j.createdAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                </span>
                <span className="flex-1 font-medium">{lisible(j.action)}</span>
                <span className="text-ink-muted">{j.auteur?.nom ?? "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </Carte>

      {/* Zone sensible */}
      <section className="mt-4 rounded-lg border border-danger/30 bg-surface-200 p-5">
        <h2 className="font-semibold">{suspendu ? "Réactiver l'établissement" : "Suspendre l'établissement"}</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted">
          {suspendu
            ? "L'établissement est suspendu : personne ne peut ouvrir Kalaas. Le réactiver rend l'accès à toute l'équipe."
            : "Suspendre bloque l'accès de toute l'équipe (par exemple en cas d'impayé). Aucune donnée n'est effacée et vous pourrez le réactiver."}
        </p>
        {suspendu ? (
          <ConfirmAction
            action={reactiverEtablissement}
            champs={{ institutId: institut.id }}
            label="Réactiver"
            icone={<PlayCircle size={18} aria-hidden="true" />}
            message={`Rendre l'accès à ${institut.nom} ?`}
            labelConfirmer="Oui, réactiver"
            ton="neutre"
          />
        ) : (
          <ConfirmAction
            action={suspendreEtablissement}
            champs={{ institutId: institut.id }}
            label="Suspendre"
            icone={<Ban size={18} aria-hidden="true" />}
            message={`Bloquer l'accès de toute l'équipe de ${institut.nom} ?`}
            labelConfirmer="Oui, suspendre"
          />
        )}
      </section>
    </div>
  );
}
