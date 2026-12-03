import { lireFichierColonnes, type LigneColonnes, type Prefixes } from "@/lib/import-colonnes";

// ─── Import du programme : UE (ou modules en Santé) et matières, depuis un fichier Excel ou CSV ───
// Une ligne = une matière (et son UE) d'une ou plusieurs formations (« Formation A | Formation B »).

export type ChampProgramme =
  | "formation"
  | "semestre"
  | "codeUe"
  | "ue"
  | "creditsUe"
  | "codeMatiere"
  | "matiere"
  | "coefficient"
  | "creditsMatiere"
  | "volumeHoraire";

// L'ordre compte : « Code UE » avant « UE », « Code matière » avant « Matière », « Crédits matière » avant « Crédits »
const PREFIXES: Prefixes<ChampProgramme> = [
  ["formation", ["formation", "filiere", "classe"]],
  ["semestre", ["semestre"]],
  ["codeUe", ["codeue", "codedelue", "codemodule", "codedumodule"]],
  ["codeMatiere", ["codematiere", "codedelamatiere", "codeec", "codeecue"]],
  ["creditsMatiere", ["creditsmatiere", "creditsec", "creditsdelamatiere"]],
  ["creditsUe", ["creditsue", "creditsdelue", "creditsmodule", "credits", "credit", "ects"]],
  ["ue", ["ue", "unitedenseignement", "module"]],
  ["matiere", ["matiere", "ecue", "elementconstitutif", "ec", "cours"]],
  ["coefficient", ["coefficient", "coef"]],
  ["volumeHoraire", ["volumehoraire", "heures", "volume"]],
];

export const LIBELLES_CHAMPS_PROGRAMME: Record<ChampProgramme, string> = {
  formation: "Formation",
  semestre: "Semestre",
  codeUe: "Code UE",
  ue: "UE / module",
  creditsUe: "Crédits UE",
  codeMatiere: "Code matière",
  matiere: "Matière",
  coefficient: "Coefficient",
  creditsMatiere: "Crédits matière",
  volumeHoraire: "Volume horaire",
};

export type LigneProgrammeBrute = LigneColonnes<ChampProgramme>;

export function lireFichierProgramme(contenu: ArrayBuffer, nomFichier: string) {
  return lireFichierColonnes(contenu, nomFichier, PREFIXES);
}

// Nombre entier positif (« 6 », « 2,5 » → 3) ; null si vide ou illisible
export function lireEntierPositif(texte: string | undefined, max: number): number | null {
  const n = Number((texte ?? "").trim().replace(",", "."));
  if (!texte?.trim() || !Number.isFinite(n) || n < 0) return null;
  return Math.min(max, Math.round(n));
}
