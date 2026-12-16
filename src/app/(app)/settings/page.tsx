import { Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { vocabulaire } from "@/lib/etablissement";
import { formatDate } from "@/lib/format";
import { prefixeParDefaut } from "@/lib/lmd";
import Badge from "@/components/ui/badge";
import { definirAnneeEnCours, desactiverSalle, restaurerAnneeAcademique, supprimerAnneeAcademique } from "./actions";
import AcademicYearEdit from "./academic-year-edit";
import ConfirmAction from "@/components/ui/confirm-action";
import AcademicYearForm from "./academic-year-form";
import PrefixForm from "./prefix-form";
import ExpenseLimitForm from "./expense-limit-form";
import ExpenseApprovalForm from "./expense-approval-form";
import { roleValidateur } from "@/lib/validation-depenses";
import SchoolTermForm from "./school-term-form";
import TermDatesForm from "./term-dates-form";
import { libellePeriode, nbPeriodes, proposerDatesPeriodes, type DatesPeriode } from "@/lib/bulletins";
import EstablishmentForm from "./establishment-form";
import RoomForm from "./room-form";

export default async function SettingsPage() {
  const { institut, db } = await exigerRole("DIRECTEUR");
  const mots = vocabulaire(institut.typeEtablissement);

  const validateur = await roleValidateur(db);
  const [annees, salles] = await Promise.all([
    db.anneeAcademique.findMany({
      orderBy: { dateDebut: "desc" },
      include: { _count: { select: { sessions: true } } },
    }),
    db.salle.findMany({
      where: { active: true },
      orderBy: { nom: "asc" },
      include: { _count: { select: { creneaux: true } } },
    }),
  ]);

  // École : dates des périodes de l'année en cours (enregistrées, sinon proposées)
  const anneeEnCours = annees.find((a) => a.enCours);
  const nb = nbPeriodes(institut.decoupageScolaire);
  const periodesEnregistrees =
    institut.typeEtablissement === "ECOLE" && anneeEnCours
      ? await db.periodeScolaire.findMany({
          where: { anneeAcademiqueId: anneeEnCours.id, numero: { lte: nb } },
          orderBy: { numero: "asc" },
        })
      : [];
  const datesCompletes = periodesEnregistrees.length === nb;
  const datesPeriodes: DatesPeriode[] = !anneeEnCours
    ? []
    : datesCompletes
      ? periodesEnregistrees.map((p) => ({
          numero: p.numero,
          dateDebut: p.dateDebut.toISOString().slice(0, 10),
          dateFin: p.dateFin.toISOString().slice(0, 10),
        }))
      : proposerDatesPeriodes(anneeEnCours.dateDebut, anneeEnCours.dateFin, nb);

  const maintenant = new Date();
  const anneeScolaire = maintenant.getMonth() >= 7 ? maintenant.getFullYear() : maintenant.getFullYear() - 1;
  const anneeProposee = annees.length > 0
    ? Math.max(...annees.map((a) => a.dateDebut.getUTCFullYear())) + 1
    : anneeScolaire;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold lg:text-3xl">Paramètres</h1>
      <p className="mt-1 text-sm text-ink-muted">{institut.nom}</p>

      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
        <h2 className="font-semibold">Établissement</h2>
        <p className="mt-1 mb-5 text-sm text-ink-muted">
          Ces informations apparaissent en en-tête des reçus, bulletins, attestations et relevés de notes.
        </p>
        {/* key : après l'enregistrement, le formulaire reprend les valeurs mises au propre par le serveur */}
        <EstablishmentForm
          key={institut.updatedAt.toISOString()}
          valeursInitiales={{
            nom: institut.nom,
            typeEtablissement: institut.typeEtablissement,
            ville: institut.ville ?? "",
            adresse: institut.adresse ?? "",
            telephone: institut.telephone ?? "",
            telephone2: institut.telephone2 ?? "",
            ninea: institut.ninea ?? "",
            rccm: institut.rccm ?? "",
            piedRecu: institut.piedRecu ?? "",
          }}
          logoPresent={Boolean(institut.logoStoragePath)}
          signaturePresente={Boolean(institut.signatureStoragePath)}
        />
      </section>

      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
        <h2 className="font-semibold">
          {institut.typeEtablissement === "ECOLE" ? "Années scolaires" : "Années académiques"}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          {institut.typeEtablissement === "ECOLE"
            ? "Chaque classe (CM1 A, 6e B…) est ouverte pour une année scolaire."
            : "Pour les formations LMD (Licence, Master, Doctorat)."}{" "}
          L&apos;année « en cours » est proposée par défaut lors des inscriptions et des réinscriptions.
        </p>

        {annees.length > 0 && (
          <ul className="mt-4 divide-y divide-border rounded-md border border-border">
            {annees.map((a) => (
              <li key={a.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 text-sm ${a.archiveLe ? "bg-surface-100 text-ink-muted" : ""}`}>
                <span className="min-w-24 font-semibold">{a.libelle}</span>
                <span className="flex-1 text-ink-muted">
                  {formatDate(a.dateDebut)} → {formatDate(a.dateFin)} · {a._count.sessions}{" "}
                  {institut.typeEtablissement === "ECOLE" ? "classe" : "session"}
                  {a._count.sessions > 1 ? "s" : ""}
                </span>
                {a.archiveLe ? (
                  <>
                    <Badge ton="neutral">Archivée</Badge>
                    <ConfirmAction
                      action={restaurerAnneeAcademique}
                      champs={{ id: a.id }}
                      label="Restaurer"
                      message={`Restaurer l'année ${a.libelle} ?`}
                      labelConfirmer="Oui, restaurer"
                      ton="neutre"
                      taille="petite"
                    />
                    <ConfirmAction
                      action={supprimerAnneeAcademique}
                      champs={{ id: a.id }}
                      label="Supprimer"
                      icone={<Trash2 size={16} aria-hidden="true" />}
                      message={`Supprimer définitivement l'année ${a.libelle} et ses ${a._count.sessions} session(s), avec inscriptions, paiements et notes ? Impossible à annuler.`}
                      labelConfirmer="Oui, tout supprimer"
                      taille="petite"
                    />
                  </>
                ) : a.enCours ? (
                  <Badge ton="success">En cours</Badge>
                ) : (
                  <form action={definirAnneeEnCours}>
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" className="cursor-pointer text-sm font-semibold text-gold-700 hover:underline">
                      Définir comme année en cours
                    </button>
                  </form>
                )}
                {!a.archiveLe && (
                  <div className="flex w-full flex-wrap items-start gap-4">
                    <div className="min-w-48 flex-1">
                      <AcademicYearEdit
                        id={a.id}
                        libelle={a.libelle}
                        dateDebut={a.dateDebut.toISOString().slice(0, 10)}
                        dateFin={a.dateFin.toISOString().slice(0, 10)}
                      />
                    </div>
                    {!a.enCours && (
                      <ConfirmAction
                        action={supprimerAnneeAcademique}
                        champs={{ id: a.id }}
                        label="Supprimer"
                        message={
                          a._count.sessions > 0
                            ? `Supprimer définitivement l'année ${a.libelle} ET ses ${a._count.sessions} session(s), avec toutes leurs inscriptions, paiements et notes ? Les soldes et la caisse seront recalculés. Impossible à annuler.`
                            : `Supprimer définitivement l'année ${a.libelle} ? Aucune session n'y est rattachée.`
                        }
                        labelConfirmer={a._count.sessions > 0 ? "Oui, tout supprimer" : "Oui, supprimer"}
                        taille="petite"
                      />
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4">
          {/* key : le formulaire repart à zéro (année suivante proposée) après chaque ajout */}
          <AcademicYearForm
            key={anneeProposee}
            anneeProposee={anneeProposee}
            anneeActuelle={anneeScolaire}
            existantes={annees.map((a) => Number(a.libelle.slice(0, 4)))}
            premiereAnnee={annees.length === 0}
            scolaire={institut.typeEtablissement === "ECOLE"}
          />
        </div>
      </section>

      {institut.typeEtablissement === "ECOLE" && (
        <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
          <h2 className="font-semibold">Notes et bulletins</h2>
          <p className="mt-1 mb-4 text-sm text-ink-muted">
            Chaque évaluation est rattachée à une période, et un bulletin est édité à la fin de chaque période.
          </p>
          <SchoolTermForm decoupageActuel={institut.decoupageScolaire} />

          <h3 className="mt-6 font-semibold">
            Dates des {libellePeriode(institut.decoupageScolaire, 1).split(" ")[1]}s
            {anneeEnCours && <span className="font-normal text-ink-muted"> · {anneeEnCours.libelle}</span>}
          </h3>
          <p className="mt-1 mb-3 text-sm text-ink-muted">
            Elles servent à compter les absences de chaque période sur le bulletin et à ouvrir les notes sur la
            période en cours.
          </p>
          {anneeEnCours ? (
            <TermDatesForm
              // Changement d'année ou de découpage : le formulaire repart des bonnes dates
              key={`${anneeEnCours.id}-${nb}-${datesCompletes}`}
              anneeId={anneeEnCours.id}
              libelles={datesPeriodes.map((d) => libellePeriode(institut.decoupageScolaire, d.numero))}
              datesInitiales={datesPeriodes}
              enregistrees={datesCompletes}
            />
          ) : (
            <p className="text-sm text-ink-muted">Créez d&apos;abord l&apos;année scolaire en cours (ci-dessus).</p>
          )}
        </section>
      )}

      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
        <h2 className="font-semibold">Salles</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Utilisées dans les emplois du temps. Kalaas empêche de réserver une salle déjà occupée.
        </p>

        {salles.length > 0 && (
          <ul className="mt-4 divide-y divide-border rounded-md border border-border">
            {salles.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-24 font-semibold">{s.nom}</span>
                <span className="flex-1 text-ink-muted">
                  {s.capacite ? `${s.capacite} places · ` : ""}
                  {s._count.creneaux} cours par semaine
                </span>
                <form action={desactiverSalle}>
                  <input type="hidden" name="id" value={s.id} />
                  <button type="submit" className="cursor-pointer text-sm font-medium text-danger hover:underline">
                    Retirer
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4">
          <RoomForm />
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
        <h2 className="font-semibold">Matricules</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted">
          Chaque {mots.apprenant} reçoit un matricule unique à sa première inscription, conservé pendant toute sa
          scolarité. Il est composé du préfixe, de l&apos;année d&apos;entrée et d&apos;un numéro.
        </p>
        <PrefixForm prefixeActuel={institut.prefixeMatricule ?? prefixeParDefaut(institut.nom)} />
      </section>

      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
        <h2 className="font-semibold">Dépenses saisies par les caissiers</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted">
          Le directeur peut toujours saisir toutes les dépenses. Choisissez ce qu&apos;un caissier a le droit de
          saisir.
        </p>
        <ExpenseLimitForm plafondActuel={institut.plafondDepenseCaissier ?? null} />
      </section>

      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
        <h2 className="font-semibold">Validation des grosses dépenses</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted">
          Les dépenses importantes passent par {validateur === "DIRECTEUR_GENERAL" ? "le Directeur général" : "le Directeur"}{" "}
          avant d&apos;être comptées. Ses propres dépenses sont comptées directement.
        </p>
        <ExpenseApprovalForm
          seuilActuel={institut.seuilValidationDepense ?? null}
          validateur={validateur === "DIRECTEUR_GENERAL" ? "le Directeur général" : "le Directeur"}
        />
      </section>
    </div>
  );
}
