import type { ReactNode } from "react";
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

const STATUTS: Record<string, { label: string; ton: TonBadge }> = {
  ESSAI: { label: "Essai", ton: "info" },
  ACTIF: { label: "Actif", ton: "success" },
  EXPIRE: { label: "Expiré", ton: "danger" },
  ANNULE: { label: "Annulé", ton: "neutral" },
};
const OFFRES: Record<string, string> = { ESSENTIEL: "Essentiel", PRO: "Pro", PREMIUM: "Premium", CAMPUS: "Campus" };
const ROLES: Record<string, string> = { DIRECTEUR: "Directeur", CAISSIER: "Caissier", FORMATEUR: "Formateur" };

const jour = (d: Date) => d.toISOString().slice(0, 10);

// « ADMIN_ABONNEMENT_PROLONGE » → « Admin abonnement prolonge »
const lisible = (action: string) => {
  const t = action.toLowerCase().replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function Carte({ titre, aide, children, className = "" }: { titre: string; aide?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-border bg-surface-200 p-5 ${className}`}>
      <h2 className="font-semibold">{titre}</h2>
      {aide && <p className="mt-0.5 text-xs text-ink-muted">{aide}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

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
      <Link href="/admin/establishments" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" />
        Établissements
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold lg:text-3xl">{institut.nom}</h1>
        {suspendu ? <Badge ton="danger">Suspendu</Badge> : <Badge ton="success">Accès ouvert</Badge>}
        {statut && <Badge ton={statut.ton}>{statut.label}</Badge>}
      </div>
      <p className="mt-1 text-sm text-ink-muted">
        {TYPES_ETABLISSEMENT[institut.typeEtablissement].label}
        {institut.ville && ` · ${institut.ville}`}
        {institut.telephone && ` · ${institut.telephone}`} · client depuis le {formatDate(institut.createdAt)} · dernière
        activité : {fiche.derniereActivite ? formatDate(fiche.derniereActivite) : "jamais"}
      </p>

      {/* Chiffres clés */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Apprenants", formatNombre(chiffres.apprenants), `${formatNombre(chiffres.inscriptionsActives)} inscriptions actives`],
          ["Formations", formatNombre(chiffres.formations), `${formatNombre(chiffres.sessions)} sessions ouvertes`],
          ["Encaissé ce mois", `${formatNombre(chiffres.encaisseMois)} FCFA`, "hors paiements annulés"],
          ["Encaissé au total", `${formatNombre(chiffres.encaisseTotal)} FCFA`, "depuis l'ouverture du compte"],
        ].map(([label, valeur, detail]) => (
          <div key={label} className="rounded-lg border border-border bg-surface-200 p-5">
            <p className="text-sm text-ink-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold whitespace-nowrap">{valeur}</p>
            <p className="mt-1 text-xs text-ink-muted">{detail}</p>
          </div>
        ))}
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
                <span className="w-36 text-ink-muted tabular-nums">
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
