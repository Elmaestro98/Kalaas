import Link from "next/link";
import { CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { VIE_SCOLAIRE } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { formatHeure, JOURS } from "@/lib/emploi-du-temps";
import { chargerCoursDuJour } from "@/lib/presences-donnees";
import { dateIso, jourDeDate, lireDate } from "@/lib/presences";
import PointageButton from "./pointage-button";

type AttendancePageProps = {
  searchParams: Promise<{ date?: string; classe?: string; enseignant?: string; etat?: string }>;
};

const JOUR_MS = 86_400_000;

const formateurDateLongue = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default async function AttendancePage({ searchParams }: AttendancePageProps) {
  const { membre, db } = await exigerRole(...VIE_SCOLAIRE);
  const params = await searchParams;

  const aujourdhui = dateDuJour();
  const demandee = lireDate(params.date);
  const date = demandee && demandee <= aujourdhui ? demandee : aujourdhui;
  const estAujourdhui = date.getTime() === aujourdhui.getTime();

  // Un formateur ne voit que ses cours (via sa fiche professeur)
  const estFormateur = membre.role === "FORMATEUR";
  const maFiche = estFormateur ? await db.enseignant.findFirst({ where: { membreId: membre.id } }) : null;
  const cours = estFormateur && !maFiche ? [] : await chargerCoursDuJour(db, date, maFiche?.id);

  const faits = cours.filter((c) => c.appel).length;
  const filtresDisponibles = !estFormateur;
  const classes = [...new Set(cours.map((c) => c.classe))].sort((a, b) => a.localeCompare(b, "fr"));
  const enseignants = [...new Set(cours.flatMap((c) => (c.enseignant ? [c.enseignant] : [])))].sort((a, b) =>
    a.localeCompare(b, "fr"),
  );
  const filtreEtat = params.etat === "fait" || params.etat === "a-faire" ? params.etat : "";
  const coursAffiches = cours.filter((c) => {
    if (filtresDisponibles && params.classe && c.classe !== params.classe) return false;
    if (filtresDisponibles && params.enseignant && c.enseignant !== params.enseignant) return false;
    if (filtreEtat === "fait" && !c.appel) return false;
    if (filtreEtat === "a-faire" && c.appel) return false;
    return true;
  });
  const appelsFaits = coursAffiches.filter((c) => c.appel).length;
  const appelsManquants = coursAffiches.length - appelsFaits;
  const libelleJour = JOURS.find((j) => j.valeur === jourDeDate(date))?.label ?? "";
  const veille = dateIso(new Date(date.getTime() - JOUR_MS));
  const lendemain = new Date(date.getTime() + JOUR_MS);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold lg:text-3xl">Présences</h1>
      <p className="mt-1 text-sm text-ink-muted">
        {estFormateur ? "Faites l'appel de vos cours." : "Appel par cours, d'après les emplois du temps."}
      </p>

      {/* Navigation par jour */}
      <div className="mt-6 flex items-center gap-2">
        <Link
          href={`/attendance?date=${veille}`}
          aria-label="Jour précédent"
          className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </Link>
        <div className="flex-1 text-center">
          <p className="font-semibold">
            {libelleJour} {formateurDateLongue.format(date)}
          </p>
          <p className="text-xs text-ink-muted">
            {estAujourdhui ? "Aujourd'hui" : <Link href="/attendance">Revenir à aujourd&apos;hui</Link>}
            {cours.length > 0 && ` · ${faits}/${cours.length} appel${cours.length > 1 ? "s" : ""} fait${faits > 1 ? "s" : ""}`}
          </p>
        </div>
        {lendemain <= aujourdhui ? (
          <Link
            href={`/attendance?date=${dateIso(lendemain)}`}
            aria-label="Jour suivant"
            className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        ) : (
          <span className="size-10" />
        )}
      </div>

      {estFormateur && !maFiche ? (
        <p className="mt-6 rounded-lg border border-dashed border-border bg-surface-200 p-8 text-center text-sm text-ink-muted">
          Votre compte n&apos;est pas encore relié à une fiche professeur. Demandez-le à la direction.
        </p>
      ) : cours.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border bg-surface-200 p-10 text-center">
          <p className="font-semibold">Aucun cours ce jour-là</p>
          <p className="mt-1 text-sm text-ink-muted">
            Les cours proviennent des emplois du temps des classes.
          </p>
        </div>
      ) : (
        <>
          {!estFormateur && (
            <section aria-label="Résumé des appels du jour" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-surface-200 p-4">
                <p className="text-xs text-ink-muted">Cours affichés</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{coursAffiches.length}</p>
              </div>
              <div className="rounded-lg border border-success/30 bg-success-soft p-4">
                <p className="text-xs text-success">Appels faits</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-success">{appelsFaits}</p>
              </div>
              <div className="col-span-2 rounded-lg border border-warning/30 bg-warning-soft p-4 sm:col-span-1">
                <p className="text-xs text-warning">À faire</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-warning">{appelsManquants}</p>
              </div>
            </section>
          )}

          {!estFormateur && (
            <form
              method="get"
              className="mt-4 grid gap-3 rounded-lg border border-border bg-surface-200 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]"
            >
              <input type="hidden" name="date" value={dateIso(date)} />
              <label className="grid gap-1 text-xs font-medium text-ink-muted">
                Classe
                <select name="classe" defaultValue={params.classe ?? ""} className="h-11 rounded-md border border-border bg-surface-100 px-3 text-sm text-ink">
                  <option value="">Toutes les classes</option>
                  {classes.map((classe) => <option key={classe} value={classe}>{classe}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-muted">
                Professeur
                <select name="enseignant" defaultValue={params.enseignant ?? ""} className="h-11 rounded-md border border-border bg-surface-100 px-3 text-sm text-ink">
                  <option value="">Tous les professeurs</option>
                  {enseignants.map((enseignant) => <option key={enseignant} value={enseignant}>{enseignant}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-muted">
                État de l&apos;appel
                <select name="etat" defaultValue={filtreEtat} className="h-11 rounded-md border border-border bg-surface-100 px-3 text-sm text-ink">
                  <option value="">Tous les appels</option>
                  <option value="fait">Appels faits</option>
                  <option value="a-faire">Appels à faire</option>
                </select>
              </label>
              <button type="submit" className="h-11 self-end rounded-md bg-navy-900 px-4 font-medium text-white hover:bg-navy-800">
                Filtrer
              </button>
            </form>
          )}

          {coursAffiches.length === 0 ? (
            <p className="mt-5 rounded-lg border border-dashed border-border bg-surface-200 p-8 text-center text-sm text-ink-muted">
              Aucun cours ne correspond aux filtres choisis.
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
          {coursAffiches.map((c) => (
            <li
              key={c.creneauId}
              className="grid gap-3 rounded-lg border border-border bg-surface-200 p-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center"
            >
              <span className="font-semibold tabular-nums text-gold-700">
                {formatHeure(c.heureDebut)} – {formatHeure(c.heureFin)}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{c.matiere}</p>
                <p className="text-xs text-ink-muted">
                  {c.classe}
                  {!estFormateur && c.enseignant && <> · {c.enseignant}</>}
                  {c.salle && <> · {c.salle}</>}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                {c.appel ? (
                <span className="rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success">
                  ✓ {c.appel.presents}/{c.effectif} présents
                </span>
              ) : (
                <span className="rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-warning">
                  Appel à faire
                </span>
              )}
              <Link
                href={`/attendance/call?creneau=${c.creneauId}&date=${dateIso(date)}`}
                className={`flex h-11 items-center justify-center gap-2 rounded-md px-4 font-medium ${
                  c.appel
                    ? "border border-border text-ink hover:bg-surface-100"
                    : "bg-action text-on-action hover:bg-action-hover"
                }`}
              >
                {c.appel ? <ClipboardCheck size={18} aria-hidden="true" /> : <CheckCheck size={18} aria-hidden="true" />}
                {c.appel ? "Modifier" : "Faire l'appel"}
              </Link>
              </div>
              {estFormateur && estAujourdhui && (
              <div className="sm:col-span-3">
                <PointageButton
                  creneauId={c.creneauId}
                  date={dateIso(date)}
                  pointe={Boolean(c.pointage && !c.pointage.annule)}
                  annule={Boolean(c.pointage?.annule)}
                />
              </div>
              )}
              {estFormateur && !estAujourdhui && c.pointage && (
              <p className="text-xs text-ink-muted sm:col-span-3">
                {c.pointage.annule ? "Pointage annulé" : "Cours pointé"}
              </p>
              )}
            </li>
          ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
