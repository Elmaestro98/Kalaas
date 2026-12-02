import { lireDateNaissance, lireTableau, normaliserEntete } from "@/lib/import-apprenants";

// ─── Import de sessions (classes, promotions, cohortes) depuis un fichier Excel ou CSV ───
// Une ligne = une session à ouvrir dans une formation qui existe déjà dans Kalaas.

export type ChampSession = "formation" | "nom" | "annee" | "dateDebut" | "dateFin" | "capacite" | "horaires";

// En-têtes reconnus (comparés sans accents, espaces ni majuscules). On compare le DÉBUT de l'en-tête :
// « Début (le plus fréquent) » est reconnu comme « Début ».
const PREFIXES: [ChampSession, string[]][] = [
  ["formation", ["formation", "intituledelaformation", "filiere", "programme"]],
  ["nom", ["nomdelasession", "nomdelaclasse", "nomdelapromotion", "session", "classe", "promotion", "cohorte", "nom"]],
  ["annee", ["anneeacademique", "anneescolaire", "annee"]],
  ["dateDebut", ["datededebut", "debut", "datedebut", "rentree"]],
  ["dateFin", ["datedefin", "fin", "datefin"]],
  ["capacite", ["capacite", "places", "nombredeplaces", "effectifmax"]],
  ["horaires", ["horaires", "horaire"]],
];

function champDeLEntete(entete: string): ChampSession | null {
  const cle = normaliserEntete(entete);
  if (!cle) return null;
  for (const [champ, prefixes] of PREFIXES) {
    if (prefixes.some((p) => cle.startsWith(p))) return champ;
  }
  return null;
}

export const LIBELLES_CHAMPS_SESSION: Record<ChampSession, string> = {
  formation: "Formation",
  nom: "Nom de la session",
  annee: "Année académique",
  dateDebut: "Début",
  dateFin: "Fin",
  capacite: "Capacité",
  horaires: "Horaires",
};

export type LigneSessionBrute = { numero: number; valeurs: Partial<Record<ChampSession, string>> };

export async function lireFichierSessions(
  contenu: ArrayBuffer,
  nomFichier: string,
): Promise<{ lignes: LigneSessionBrute[]; colonnes: ChampSession[] }> {
  const tableau = await lireTableau(contenu, nomFichier);
  // Ligne d'en-têtes = la première qui contient au moins 3 colonnes reconnues
  const index = tableau.findIndex((l) => l.cellules.filter((c) => champDeLEntete(c)).length >= 3);
  if (index === -1) return { lignes: [], colonnes: [] };

  // Si deux colonnes donnent le même champ, on garde la première
  const correspondance: (ChampSession | null)[] = [];
  const vus = new Set<ChampSession>();
  for (const entete of tableau[index].cellules) {
    const champ = champDeLEntete(entete);
    correspondance.push(champ && !vus.has(champ) ? champ : null);
    if (champ) vus.add(champ);
  }

  const lignes = tableau
    .slice(index + 1)
    .filter((l) => l.cellules.some((c) => c !== ""))
    .map((l) => {
      const valeurs: LigneSessionBrute["valeurs"] = {};
      correspondance.forEach((champ, i) => {
        if (champ && l.cellules[i]) valeurs[champ] = l.cellules[i].trim();
      });
      return { numero: l.numero, valeurs };
    });
  return { lignes, colonnes: [...vus] };
}

// Comparaison tolérante des intitulés : accents, majuscules, tirets et apostrophes ignorés
export function cleTexte(texte: string): string {
  return normaliserEntete(texte);
}

// Date lue et vérifiée (le 31/02 est refusé)
export function lireDate(texte: string | undefined): string | null {
  const iso = lireDateNaissance(texte?.slice(0, 10));
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

// Année « 2025-2026 », « 2025/2026 » ou « 2025 - 2026 » → « 2025-2026 »
export function lireAnnee(texte: string | undefined): string | null {
  const m = /^\s*(\d{4})\s*[-/–]\s*(\d{4})\s*$/.exec(texte ?? "");
  return m ? `${m[1]}-${m[2]}` : null;
}

export function lireCapacite(texte: string | undefined): number | null | "invalide" {
  if (!texte) return null;
  const n = Number(texte.replace(/\s/g, ""));
  return Number.isInteger(n) && n >= 1 && n <= 500 ? n : "invalide";
}
