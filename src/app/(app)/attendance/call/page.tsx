import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { VIE_SCOLAIRE } from "@/lib/roles";
import { vocabulaire } from "@/lib/etablissement";
import { formatDate } from "@/lib/format";
import { formatHeure } from "@/lib/emploi-du-temps";
import { nomEnseignant } from "@/lib/enseignants";
import { dateIso, jourDeDate, lireDate, type StatutPresence } from "@/lib/presences";
import CallForm, { type LigneAppel } from "../call-form";
import PrintRosterButton from "./print-roster-button";

type CallPageProps = {
  searchParams: Promise<{ creneau?: string; date?: string }>;
};

export default async function CallPage({ searchParams }: CallPageProps) {
  const { institut, membre, db } = await exigerRole(...VIE_SCOLAIRE);
  const mots = vocabulaire(institut.typeEtablissement);
  const params = await searchParams;
  const date = lireDate(params.date);

  const creneau = params.creneau
    ? await db.creneau.findFirst({
        where: { id: params.creneau },
        include: {
          session: { select: { id: true, nom: true, dateDebut: true, dateFin: true, formation: { select: { intitule: true } } } },
          enseignant: { select: { id: true, prenom: true, nom: true } },
          salle: { select: { nom: true } },
        },
      })
    : null;
  if (!creneau || !date) {
    notFound();
  }

  // Un formateur n'accède qu'aux appels de ses propres cours
  if (membre.role === "FORMATEUR") {
    const maFiche = await db.enseignant.findFirst({ where: { membreId: membre.id } });
    if (!maFiche || creneau.enseignantId !== maFiche.id) {
      redirect("/attendance");
    }
  }
  if (jourDeDate(date) !== creneau.jour || date < creneau.session.dateDebut || date > creneau.session.dateFin) {
    redirect(`/attendance?date=${dateIso(date)}`);
  }

  const [inscriptions, seance] = await Promise.all([
    db.inscription.findMany({
      where: { sessionId: creneau.sessionId, statut: "ACTIVE" },
      include: {
        apprenant: { select: { prenom: true, nom: true, matricule: true } },
        presences: { where: { statut: "ABSENT", seance: { date: { lt: date } } }, select: { id: true } },
      },
    }),
    db.seance.findFirst({
      where: { sessionId: creneau.sessionId, date, creneauId: creneau.id },
      include: {
        presences: { select: { inscriptionId: true, statut: true } },
        appelPar: { select: { utilisateur: { select: { nom: true } } } },
      },
    }),
  ]);

  const statutExistant = new Map(seance?.presences.map((p) => [p.inscriptionId, p.statut as StatutPresence]));

  const lignes: LigneAppel[] = inscriptions
    .map((i) => ({
      inscriptionId: i.id,
      nom: `${i.apprenant.nom.toUpperCase()} ${i.apprenant.prenom}`,
      matricule: i.apprenant.matricule,
      statut: statutExistant.get(i.id) ?? "PRESENT",
      absences: i.presences.length,
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

  return (
    <div className="mx-auto max-w-3xl">
      <div className="print:hidden">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/attendance?date=${dateIso(date)}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Présences
          </Link>
          {lignes.length > 0 && <PrintRosterButton />}
        </div>

        <div className="mt-3 rounded-lg border-l-4 border-gold-500 bg-surface-200 p-4">
          <p className="text-sm font-semibold text-gold-700 tabular-nums">
            {formatDate(date)} · {formatHeure(creneau.heureDebut)} – {formatHeure(creneau.heureFin)}
          </p>
          <h1 className="mt-1 text-xl font-semibold lg:text-2xl">{creneau.matiere}</h1>
          <p className="text-sm text-ink-muted">
            {creneau.session.formation.intitule} · {creneau.session.nom}
            {creneau.enseignant && <> · {nomEnseignant(creneau.enseignant)}</>}
            {creneau.salle && <> · {creneau.salle.nom}</>}
          </p>
          {seance && (
            <p className="mt-2 text-xs text-success">
              Appel déjà fait{seance.appelPar ? ` par ${seance.appelPar.utilisateur.nom}` : ""} · vous pouvez le corriger.
            </p>
          )}
        </div>

        <div className="mt-5">
          {lignes.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border bg-surface-200 p-8 text-center text-sm text-ink-muted">
              Aucun {mots.apprenant} inscrit dans cette classe.
            </p>
          ) : (
            <CallForm creneauId={creneau.id} date={dateIso(date)} lignes={lignes} dejaFait={Boolean(seance)} />
          )}
        </div>
      </div>

      {lignes.length > 0 && (
        <section className="hidden print:block print:text-black">
          <header className="mb-6 border-b-2 border-black pb-4">
            <p className="text-sm font-semibold">{institut.nom}</p>
            <h1 className="mt-3 text-2xl font-bold">Liste des {mots.apprenants} inscrits</h1>
            <p className="mt-2 text-sm">
              {creneau.session.formation.intitule} · {creneau.session.nom} · {creneau.matiere}
            </p>
            <p className="mt-1 text-sm">
              {formatDate(date)} · {formatHeure(creneau.heureDebut)} – {formatHeure(creneau.heureFin)}
              {creneau.enseignant && <> · {nomEnseignant(creneau.enseignant)}</>}
            </p>
            <p className="mt-2 text-sm">{lignes.length} apprenant{lignes.length > 1 ? "s" : ""}</p>
          </header>

          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr>
                <th className="w-12 border border-black px-2 py-2">N°</th>
                <th className="border border-black px-2 py-2">Nom et prénom</th>
                <th className="w-36 border border-black px-2 py-2">Matricule</th>
                <th className="w-48 border border-black px-2 py-2">Signature</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((ligne, index) => (
                <tr key={ligne.inscriptionId}>
                  <td className="border border-black px-2 py-3">{index + 1}</td>
                  <td className="border border-black px-2 py-3">{ligne.nom}</td>
                  <td className="border border-black px-2 py-3 font-mono">{ligne.matricule ?? "—"}</td>
                  <td className="border border-black px-2 py-3">&nbsp;</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
