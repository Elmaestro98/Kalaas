import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, Hourglass, Plus, Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { formatDate, formatFcfa } from "@/lib/format";
import { lireMois } from "@/lib/heures-donnees";
import { CATEGORIES_DEPENSE, LABEL_CATEGORIE } from "@/lib/depenses";
import { LABEL_MODE, TON_MODE } from "@/lib/paiements";
import Badge from "@/components/ui/badge";
import CancelExpense from "./cancel-expense";
import ConfirmAction from "@/components/ui/confirm-action";
import { supprimerDepense, validerDepense } from "./actions";
import RefuseExpense from "./refuse-expense";
import { estValidateur } from "@/lib/validation-depenses";

type ExpensesPageProps = {
  searchParams: Promise<{ mois?: string }>;
};

const formateurMois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

function cleMois(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function ExpensesPage({ searchParams }: ExpensesPageProps) {
  const { membre, db } = await exigerRole("DIRECTEUR", "CAISSIER");
  const estDirecteur = membre.role === "DIRECTEUR";
  const { mois } = await searchParams;
  const { debut, fin } = lireMois(mois);

  const [depenses, clotures, demandes, validateur] = await Promise.all([
    db.depense.findMany({
      where: { date: { gte: debut, lt: fin } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: {
        saisiePar: { include: { utilisateur: { select: { nom: true } } } },
        annuleePar: { include: { utilisateur: { select: { nom: true } } } },
        projet: { select: { id: true, titre: true } },
      },
    }),
    db.clotureCaisse.findMany({
      where: { date: { gte: debut, lt: fin } },
      select: { caissierId: true, date: true },
    }),
    // Demandes de dépense en attente de validation (tous mois confondus)
    db.depense.findMany({
      where: { statutValidation: "EN_ATTENTE", annuleeLe: null },
      orderBy: { createdAt: "asc" },
      include: { saisiePar: { include: { utilisateur: { select: { nom: true } } } } },
    }),
    estValidateur(db, membre),
  ]);

  // Une dépense en espèces d'une caisse clôturée ne peut plus être annulée
  const caissesFermees = new Set(clotures.map((c) => `${c.caissierId}|${c.date.toISOString()}`));
  const figee = (d: (typeof depenses)[number]) =>
    d.mode === "ESPECES" && caissesFermees.has(`${d.saisieParId}|${d.date.toISOString()}`);

  // Seules les dépenses validées et non annulées comptent
  const valides = depenses.filter((d) => !d.annuleeLe && d.statutValidation === "VALIDEE");
  const total = valides.reduce((s, d) => s + d.montant, 0);
  const parCategorie = CATEGORIES_DEPENSE.map((c) => ({
    ...c,
    montant: valides.filter((d) => d.categorie === c.valeur).reduce((s, d) => s + d.montant, 0),
  })).filter((c) => c.montant > 0);

  const precedent = cleMois(new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() - 1, 1)));
  const suivant = cleMois(fin);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <h1 className="text-2xl font-semibold lg:text-3xl">Dépenses</h1>
          <p className="mt-1 text-sm text-ink-muted">Tout ce qui sort de la caisse, hors paie des vacataires.</p>
        </div>
        <Link
          href="/expenses/new"
          className="flex h-11 items-center gap-2 rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover"
        >
          <Plus size={18} aria-hidden="true" />
          Nouvelle dépense
        </Link>
      </div>

      {/* Demandes de grosses dépenses en attente de validation */}
      {demandes.length > 0 && (
        <section className="mt-6 rounded-lg border-2 border-warning/40 bg-surface-200 p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Hourglass size={18} className="text-warning" aria-hidden="true" />
            {validateur ? "Demandes de dépense à valider" : "Demandes de dépense en attente de validation"}
            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning">{demandes.length}</span>
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {validateur
              ? "Une dépense validée est enregistrée à la date du jour et comptée en caisse ; refusée, elle n'est jamais comptée."
              : "Elles ne sont pas comptées tant que la direction ne les a pas validées."}
          </p>
          <ul className="mt-3 divide-y divide-border">
            {demandes.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-44 flex-1">
                  <span className="block font-medium">{d.description}</span>
                  <span className="text-xs text-ink-muted">
                    {LABEL_CATEGORIE[d.categorie]} · {LABEL_MODE[d.mode]} · demandée par {d.saisiePar.utilisateur.nom} le{" "}
                    {formatDate(d.createdAt)}
                  </span>
                </span>
                <span className="font-bold tabular-nums">{formatFcfa(d.montant)}</span>
                {validateur && (
                  <div className="flex flex-wrap items-center gap-2">
                    <ConfirmAction
                      action={validerDepense}
                      champs={{ id: d.id }}
                      label="Valider"
                      icone={<CheckCircle2 size={14} aria-hidden="true" />}
                      message={`Valider la dépense « ${d.description} » de ${formatFcfa(d.montant)} ? Elle sera enregistrée aujourd'hui et comptée en caisse.`}
                      labelConfirmer="Oui, valider"
                      ton="neutre"
                      taille="petite"
                    />
                    <RefuseExpense depenseId={d.id} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 flex items-center gap-2">
        <Link
          href={`/expenses?mois=${precedent}`}
          aria-label="Mois précédent"
          className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </Link>
        <p className="flex-1 text-center font-semibold capitalize">{formateurMois.format(debut)}</p>
        <Link
          href={`/expenses?mois=${suivant}`}
          aria-label="Mois suivant"
          className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-lg bg-navy-900 p-5 text-white">
          <p className="text-sm text-white/70">Total des dépenses</p>
          <p className="mt-1 text-3xl font-bold text-gold-500 tabular-nums">{formatFcfa(total)}</p>
          <p className="mt-1 text-xs text-white/70">
            {valides.length} dépense{valides.length > 1 ? "s" : ""}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface-200 p-5 lg:col-span-2">
          <p className="text-sm text-ink-muted">Par catégorie</p>
          {parCategorie.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">Aucune dépense ce mois-ci.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm">
              {parCategorie.map((c) => (
                <li key={c.valeur} className="flex justify-between gap-3">
                  <span>{c.label}</span>
                  <span className="font-semibold tabular-nums">{formatFcfa(c.montant)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {depenses.length > 0 && (
        <ul className="mt-6 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-200">
          {depenses.map((d) => (
            <li key={d.id} className={`px-4 py-3 ${d.annuleeLe ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="w-24 text-sm text-ink-muted tabular-nums">{formatDate(d.date)}</span>
                <span className="min-w-44 flex-1">
                  <span className={`block font-medium ${d.annuleeLe ? "line-through" : ""}`}>{d.description}</span>
                  <span className="text-xs text-ink-muted">
                    {LABEL_CATEGORIE[d.categorie]} · saisie par {d.saisiePar.utilisateur.nom}
                    {d.reference && <> · réf. {d.reference}</>}
                    {d.projet && <> · projet « {d.projet.titre} »</>}
                  </span>
                </span>
                {d.statutValidation === "EN_ATTENTE" && !d.annuleeLe && <Badge ton="warning">En attente</Badge>}
                {d.statutValidation === "REFUSEE" && <Badge ton="danger">Refusée</Badge>}
                <Badge ton={TON_MODE[d.mode]}>{LABEL_MODE[d.mode]}</Badge>
                <span className={`w-32 text-right font-bold tabular-nums ${d.statutValidation === "VALIDEE" ? "" : "text-ink-muted"}`}>
                  {formatFcfa(d.montant)}
                </span>
                {estDirecteur && !d.annuleeLe && d.statutValidation === "VALIDEE" && !figee(d) && <CancelExpense depenseId={d.id} />}
                {estDirecteur && !d.annuleeLe && figee(d) && (
                  <span className="text-xs text-ink-muted" title="La caisse de ce jour est clôturée">
                    Caisse clôturée
                  </span>
                )}
                {estDirecteur && (
                  <ConfirmAction
                    action={supprimerDepense}
                    champs={{ id: d.id }}
                    label="Supprimer"
                    icone={<Trash2 size={14} aria-hidden="true" />}
                    message={`Supprimer définitivement la dépense « ${d.description} » (${formatFcfa(d.montant)}) ? La caisse et les rapports seront recalculés. Impossible à annuler.`}
                    labelConfirmer="Oui, supprimer"
                    taille="petite"
                  />
                )}
              </div>
              {d.statutValidation === "REFUSEE" && (
                <p className="mt-1 text-xs text-danger">Demande refusée · {d.motifRefus}</p>
              )}
              {d.annuleeLe && (
                <p className="mt-1 text-xs text-danger">
                  Annulée le {formatDate(d.annuleeLe)}
                  {d.annuleePar && <> par {d.annuleePar.utilisateur.nom}</>} · {d.motifAnnulation}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-xs text-ink-muted">
        En cas d&apos;erreur, le directeur annule la dépense avec un motif (elle reste visible, barrée) ou la supprime
        définitivement.
      </p>
    </div>
  );
}
