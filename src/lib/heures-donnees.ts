import "server-only";
import type { DbInstitut } from "@/lib/prisma";
import { dateDuJour } from "@/lib/echeancier";
import { nomEnseignant } from "@/lib/enseignants";
import { jourDeDate } from "@/lib/presences";

const JOUR_MS = 86_400_000;

export type CoursSansPointage = {
  creneauId: string;
  date: Date;
  matiere: string;
  classe: string;
  heureDebut: number;
  heureFin: number;
};

export type LigneHeures = {
  enseignantId: string;
  nom: string;
  statut: "PERMANENT" | "VACATAIRE";
  tarifHoraire: number | null;
  minutes: number;
  heures: number;
  montant: number | null;
  coursFaits: number;
  coursSansPointage: number;
  coursManquants: CoursSansPointage[];
  pointages: {
    id: string;
    date: Date;
    matiere: string;
    classe: string;
    minutes: number;
    origine: "PROFESSEUR" | "ADMINISTRATION" | "APPEL_HISTORIQUE";
    pointeLe: Date;
    pointePar: string;
    motifCorrection: string | null;
  }[];
  detail: { classe: string; matiere: string; minutes: number; heures: number }[];
};

// « 2026-10 » → { debut: 1er octobre, fin: 1er novembre } (UTC), ou le mois courant
export function lireMois(saisie: string | undefined): { debut: Date; fin: Date; cle: string } {
  const aujourdhui = dateDuJour();
  const m = /^(\d{4})-(\d{2})$/.exec(saisie ?? "");
  const annee = m ? Number(m[1]) : aujourdhui.getUTCFullYear();
  const mois = m ? Number(m[2]) - 1 : aujourdhui.getUTCMonth();
  const debut = new Date(Date.UTC(annee, mois, 1));
  const fin = new Date(Date.UTC(annee, mois + 1, 1));
  return { debut, fin, cle: `${annee}-${String(mois + 1).padStart(2, "0")}` };
}

function finPrevue(date: Date, heureFin: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, heureFin));
}

// Les heures payables proviennent exclusivement des pointages actifs.
export async function etatDesHeures(db: DbInstitut, debut: Date, fin: Date): Promise<LigneHeures[]> {
  const aujourdhui = dateDuJour();
  const limite = new Date(Math.min(fin.getTime(), aujourdhui.getTime() + JOUR_MS));

  const [enseignants, pointages, creneaux] = await Promise.all([
    db.enseignant.findMany({ orderBy: [{ nom: "asc" }, { prenom: "asc" }] }),
    db.pointageEnseignant.findMany({
      where: { date: { gte: debut, lt: fin }, annuleLe: null },
      select: {
        id: true,
        enseignantId: true,
        creneauId: true,
        date: true,
        minutes: true,
        matiere: true,
        origine: true,
        pointeLe: true,
        motifCorrection: true,
        pointePar: { select: { utilisateur: { select: { nom: true } } } },
        session: { select: { nom: true, formation: { select: { intitule: true } } } },
      },
    }),
    db.creneau.findMany({
      where: {
        enseignantId: { not: null },
        session: { dateDebut: { lt: fin }, dateFin: { gte: debut } },
      },
      select: {
        id: true,
        enseignantId: true,
        jour: true,
        heureDebut: true,
        heureFin: true,
        matiere: true,
        session: {
          select: {
            nom: true,
            dateDebut: true,
            dateFin: true,
            formation: { select: { intitule: true } },
          },
        },
      },
    }),
  ]);

  const pointagesFaits = new Set(
    pointages.filter((p) => p.creneauId).map((p) => `${p.creneauId}|${p.date.toISOString().slice(0, 10)}`),
  );
  const sansPointage = new Map<string, CoursSansPointage[]>();
  for (const creneau of creneaux) {
    if (!creneau.enseignantId) continue;
    const depart = Math.max(debut.getTime(), creneau.session.dateDebut.getTime());
    const arrivee = Math.min(limite.getTime(), creneau.session.dateFin.getTime() + JOUR_MS);
    for (let instant = depart; instant < arrivee; instant += JOUR_MS) {
      const date = new Date(instant);
      if (jourDeDate(date) !== creneau.jour || new Date() < finPrevue(date, creneau.heureFin)) continue;
      if (pointagesFaits.has(`${creneau.id}|${date.toISOString().slice(0, 10)}`)) continue;

      const manquants = sansPointage.get(creneau.enseignantId) ?? [];
      manquants.push({
        creneauId: creneau.id,
        date,
        matiere: creneau.matiere,
        classe: `${creneau.session.formation.intitule} · ${creneau.session.nom}`,
        heureDebut: creneau.heureDebut,
        heureFin: creneau.heureFin,
      });
      sansPointage.set(creneau.enseignantId, manquants);
    }
  }

  const lignes: LigneHeures[] = [];
  for (const enseignant of enseignants) {
    const siennes = pointages.filter((pointage) => pointage.enseignantId === enseignant.id);
    const coursManquants = sansPointage.get(enseignant.id) ?? [];
    if (!enseignant.actif && siennes.length === 0 && coursManquants.length === 0) continue;

    const minutes = siennes.reduce((total, pointage) => total + pointage.minutes, 0);
    const heures = Math.round((minutes / 60) * 10) / 10;
    const parCours = new Map<string, { classe: string; matiere: string; minutes: number }>();
    for (const pointage of siennes) {
      const classe = `${pointage.session.formation.intitule} · ${pointage.session.nom}`;
      const cle = `${classe}|${pointage.matiere}`;
      const courant = parCours.get(cle) ?? { classe, matiere: pointage.matiere, minutes: 0 };
      courant.minutes += pointage.minutes;
      parCours.set(cle, courant);
    }

    lignes.push({
      enseignantId: enseignant.id,
      nom: nomEnseignant(enseignant),
      statut: enseignant.statut,
      tarifHoraire: enseignant.tarifHoraire,
      minutes,
      heures,
      montant: enseignant.tarifHoraire ? Math.round((minutes * enseignant.tarifHoraire) / 60) : null,
      coursFaits: siennes.length,
      coursSansPointage: coursManquants.length,
      coursManquants: coursManquants.sort((a, b) => a.date.getTime() - b.date.getTime() || a.heureDebut - b.heureDebut),
      pointages: siennes.map((pointage) => ({
        id: pointage.id,
        date: pointage.date,
        matiere: pointage.matiere,
        classe: `${pointage.session.formation.intitule} · ${pointage.session.nom}`,
        minutes: pointage.minutes,
        origine: pointage.origine,
        pointeLe: pointage.pointeLe,
        pointePar: pointage.pointePar.utilisateur.nom,
        motifCorrection: pointage.motifCorrection,
      })),
      detail: [...parCours.values()].map((detail) => ({
        ...detail,
        heures: Math.round((detail.minutes / 60) * 10) / 10,
      })),
    });
  }

  return lignes.sort((a, b) =>
    a.statut === b.statut ? a.nom.localeCompare(b.nom, "fr") : a.statut === "VACATAIRE" ? -1 : 1,
  );
}
