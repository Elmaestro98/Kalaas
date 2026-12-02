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

// Nom le plus proche dans une liste (distance d'édition), pour suggérer « vouliez-vous dire … ? »
export function plusProche(texte: string, candidats: string[]): string | null {
  const cle = cleTexte(texte);
  let meilleur: { nom: string; distance: number } | null = null;
  for (const nom of candidats) {
    const d = distance(cle, cleTexte(nom));
    if (!meilleur || d < meilleur.distance) meilleur = { nom, distance: d };
  }
  // Au-delà d'un tiers de caractères différents, la suggestion n'aurait pas de sens
  return meilleur && meilleur.distance <= Math.max(3, Math.floor(cle.length / 3)) ? meilleur.nom : null;
}

function distance(a: string, b: string): number {
  let precedente = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const courante = [i];
    for (let j = 1; j <= b.length; j++) {
      courante[j] = Math.min(precedente[j] + 1, courante[j - 1] + 1, precedente[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    precedente = courante;
  }
  return precedente[b.length];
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
