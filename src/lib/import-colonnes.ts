import { lireTableau, normaliserEntete } from "@/lib/import-apprenants";

// Lecture d'un fichier Excel/CSV dont les colonnes sont reconnues par le DÉBUT de leur en-tête
// (comparé sans accents, espaces ni majuscules) : « Début (le plus fréquent) » est reconnu comme « Début ».

export type Prefixes<C extends string> = [C, string[]][];

export type LigneColonnes<C extends string> = { numero: number; valeurs: Partial<Record<C, string>> };

function champDeLEntete<C extends string>(entete: string, prefixes: Prefixes<C>): C | null {
  const cle = normaliserEntete(entete);
  if (!cle) return null;
  for (const [champ, debuts] of prefixes) {
    if (debuts.some((p) => cle.startsWith(p))) return champ;
  }
  return null;
}

export async function lireFichierColonnes<C extends string>(
  contenu: ArrayBuffer,
  nomFichier: string,
  prefixes: Prefixes<C>,
  minimumColonnes = 3,
): Promise<{ lignes: LigneColonnes<C>[]; colonnes: C[] }> {
  const tableau = await lireTableau(contenu, nomFichier);
  // Ligne d'en-têtes = la première qui contient assez de colonnes reconnues (un titre au-dessus est toléré)
  const index = tableau.findIndex(
    (l) => l.cellules.filter((c) => champDeLEntete(c, prefixes)).length >= minimumColonnes,
  );
  if (index === -1) return { lignes: [], colonnes: [] };

  // Si deux colonnes donnent le même champ, on garde la première
  const correspondance: (C | null)[] = [];
  const vus = new Set<C>();
  for (const entete of tableau[index].cellules) {
    const champ = champDeLEntete(entete, prefixes);
    correspondance.push(champ && !vus.has(champ) ? champ : null);
    if (champ) vus.add(champ);
  }

  const lignes = tableau
    .slice(index + 1)
    .filter((l) => l.cellules.some((c) => c !== ""))
    .map((l) => {
      const valeurs: Partial<Record<C, string>> = {};
      correspondance.forEach((champ, i) => {
        if (champ && l.cellules[i]) valeurs[champ] = l.cellules[i].trim();
      });
      return { numero: l.numero, valeurs };
    });
  return { lignes, colonnes: [...vus] };
}
