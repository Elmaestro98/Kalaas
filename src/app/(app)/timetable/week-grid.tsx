"use client";

import { useCallback, useState, type CSSProperties } from "react";
import { Clock3, Pencil, Trash2, X } from "lucide-react";
import {
  creneauxDuJour,
  formatHeure,
  joursAffiches,
  type CreneauAffiche,
  type Jour,
} from "@/lib/emploi-du-temps";
import { supprimerCreneau } from "./actions";
import SlotForm from "./slot-form";

type Option = { id: string; nom: string };
type MatiereProgramme = { id: string; intitule: string; enseignantHabituelId: string | null };
type WeekGridProps = {
  creneaux: CreneauAffiche[];
  peutModifier: boolean;
  jourInitial: Jour;
  edition?: {
    sessionId: string;
    formationId: string;
    enseignants: Option[];
    salles: Option[];
    matieres: MatiereProgramme[];
    affectations: { matiereId: string | null; enseignantId: string }[];
  };
};

function dureeCours(debut: number, fin: number) {
  const minutes = fin - debut;
  const heures = Math.floor(minutes / 60);
  const reste = minutes % 60;
  return heures ? `${heures} h${reste ? ` ${reste} min` : ""}` : `${reste} min`;
}

function Bloc({
  c,
  peutModifier,
  onModifier,
}: {
  c: CreneauAffiche;
  peutModifier: boolean;
  onModifier: (creneau: CreneauAffiche) => void;
}) {
  return (
    <article className="relative overflow-hidden rounded-md border border-border bg-surface-200 shadow-[var(--shadow-card)]">
      <div className="absolute inset-y-0 left-0 w-1 bg-gold-500" aria-hidden="true" />
      <div className="pl-3 pr-2.5 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <p className="font-mono text-xs font-semibold tabular-nums text-gold-700">
            {formatHeure(c.heureDebut)} <span className="text-ink-muted">—</span> {formatHeure(c.heureFin)}
          </p>
          {peutModifier && (
            <div className="-mr-1 -mt-1 flex shrink-0 items-center">
              <button
                type="button"
                onClick={() => onModifier(c)}
                aria-label={`Modifier ${c.matiere}`}
                title="Modifier ce cours"
                className="flex size-8 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-gold-100 hover:text-gold-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-700"
              >
                <Pencil size={15} aria-hidden="true" />
              </button>
              <form action={supprimerCreneau}>
                <input type="hidden" name="id" value={c.id} />
                <button
                  type="submit"
                  aria-label={`Supprimer ${c.matiere}`}
                  title="Supprimer ce cours"
                  className="flex size-8 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-700"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </form>
            </div>
          )}
        </div>
        <h4 className="mt-1 font-semibold leading-snug text-ink">{c.matiere}</h4>
        <div className="mt-2 flex items-center gap-1 text-[11px] font-medium tabular-nums text-ink-muted">
          <Clock3 size={12} aria-hidden="true" />
          {dureeCours(c.heureDebut, c.heureFin)}
        </div>
        {c.details.length > 0 && (
          <ul className="mt-2 space-y-1 border-t border-border pt-2">
            {c.details.map((detail) => (
              <li key={detail} className="truncate text-xs text-ink-muted" title={detail}>
                {detail}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

export default function WeekGrid({ creneaux, peutModifier, jourInitial, edition }: WeekGridProps) {
  const jours = joursAffiches(creneaux);
  const jourDeDepart = jours.some((jour) => jour.valeur === jourInitial)
    ? jourInitial
    : (jours[0]?.valeur ?? jourInitial);
  const [jourActif, setJourActif] = useState(jourDeDepart);
  const coursActifs = creneauxDuJour(creneaux, jourActif);
  const totalCours = creneaux.length;
  const [creneauEnEdition, setCreneauEnEdition] = useState<CreneauAffiche | null>(null);
  const fermerEdition = useCallback(() => setCreneauEnEdition(null), []);
  const modifier = useCallback((creneau: CreneauAffiche) => setCreneauEnEdition(creneau), []);

  if (totalCours === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-surface-200 px-6 py-10 text-center">
        <p className="font-semibold">La semaine est encore libre</p>
        <p className="mt-1 text-sm text-ink-muted">
          {peutModifier
            ? "Ajoutez les cours pour organiser cette classe."
            : "Aucun cours n'est encore programmé pour cette semaine."}
        </p>
      </div>
    );
  }

  return (
    <section aria-label="Planning hebdomadaire" className="overflow-hidden rounded-lg border border-border bg-surface-100">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-200 px-4 py-3 sm:px-5">
        <div>
          <h3 className="font-semibold">Semaine type</h3>
          <p className="text-xs text-ink-muted">Les cours se répètent chaque semaine pendant la session.</p>
        </div>
        <p className="rounded-full bg-gold-100 px-3 py-1 text-xs font-semibold text-gold-700">
          {totalCours} cours planifié{totalCours > 1 ? "s" : ""}
        </p>
      </div>

      <div className="space-y-3 p-3 sm:p-5">
        <div className="-mx-3 overflow-x-auto px-3 pb-1 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0">
          <div className="flex min-w-max gap-2 sm:grid sm:min-w-0 sm:grid-cols-4 lg:hidden">
            {jours.map((jour) => {
              const nombre = creneaux.filter((creneau) => creneau.jour === jour.valeur).length;
              const actif = jourActif === jour.valeur;
              return (
                <button
                  key={jour.valeur}
                  type="button"
                  aria-pressed={actif}
                  onClick={() => setJourActif(jour.valeur)}
                  className={`min-w-20 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-700 ${
                    actif
                      ? "border-navy-900 bg-navy-900 text-white"
                      : "border-border bg-surface-200 text-ink hover:border-gold-500"
                  }`}
                >
                  <span className="block text-xs font-semibold">{jour.court}</span>
                  <span className={`mt-0.5 block text-[11px] ${actif ? "text-white/70" : "text-ink-muted"}`}>
                    {nombre} cours
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="hidden gap-3 lg:grid lg:grid-cols-3 2xl:grid-cols-[repeat(var(--nb-jours),minmax(0,1fr))]"
          style={{ "--nb-jours": jours.length } as CSSProperties}
        >
          {jours.map((jour) => {
            const cours = creneauxDuJour(creneaux, jour.valeur);
            return (
              <section key={jour.valeur} className="min-w-0">
                <header className="mb-2 flex min-h-11 items-center justify-between gap-1 border-b-2 border-gold-500 px-1 pb-2">
                  <h4 className="text-sm font-semibold text-ink">{jour.label}</h4>
                  <span className="shrink-0 rounded-full bg-surface-200 px-2 py-0.5 text-[10px] font-medium tabular-nums text-ink-muted">
                    {cours.length}
                  </span>
                </header>
                {cours.length ? (
                  <div className="space-y-2">
                    {cours.map((creneau) => (
                      <Bloc key={creneau.id} c={creneau} peutModifier={peutModifier} onModifier={modifier} />
                    ))}
                  </div>
                ) : (
                  <p className="rounded-md border border-dashed border-border/70 px-2 py-4 text-center text-xs text-ink-muted">
                    Libre
                  </p>
                )}
              </section>
            );
          })}
        </div>

        <div className="lg:hidden">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h4 className="font-semibold">{jours.find((jour) => jour.valeur === jourActif)?.label}</h4>
            <p className="text-xs tabular-nums text-ink-muted">
              {coursActifs.length} cours
            </p>
          </div>
          {coursActifs.length ? (
            <div className="space-y-2">
              {coursActifs.map((creneau) => (
                <Bloc key={creneau.id} c={creneau} peutModifier={peutModifier} onModifier={modifier} />
              ))}
            </div>
          ) : (
            <p className="rounded-md border border-dashed border-border bg-surface-200 px-4 py-7 text-center text-sm text-ink-muted">
              Aucun cours ce jour.
            </p>
          )}
        </div>
      </div>
      {creneauEnEdition && edition && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy-900/60 p-4"
          onKeyDown={(event) => {
            if (event.key === "Escape") fermerEdition();
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) fermerEdition();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="titre-modifier-creneau"
            className="my-auto w-full max-w-4xl rounded-lg border border-border bg-surface-100 p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h3 id="titre-modifier-creneau" className="text-lg font-semibold">Modifier le cours</h3>
                <p className="mt-1 text-sm text-ink-muted">{creneauEnEdition.matiere}</p>
              </div>
              <button
                type="button"
                onClick={fermerEdition}
                autoFocus
                aria-label="Fermer la modification"
                className="flex size-9 cursor-pointer items-center justify-center rounded-md text-ink-muted hover:bg-surface-200 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-700"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <SlotForm
              key={creneauEnEdition.id}
              sessionId={edition.sessionId}
              formationId={edition.formationId}
              enseignants={edition.enseignants}
              salles={edition.salles}
              matieres={edition.matieres}
              affectations={edition.affectations}
              initialCreneau={creneauEnEdition}
              onSaved={fermerEdition}
            />
          </section>
        </div>
      )}
    </section>
  );
}
