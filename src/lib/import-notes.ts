import { lireFichierColonnes, type LigneColonnes, type Prefixes } from "@/lib/import-colonnes";

// ─── Import de notes depuis un fichier Excel ou CSV ───
// Une ligne = les notes d'un étudiant dans une matière : contrôle continu et/ou examen, sur 20.

export type ChampNote =
  | "matricule"
  | "prenom"
  | "nom"
  | "formation"
  | "annee"
  | "semestre"
  | "codeUe"
  | "ue"
  | "matiere"
  | "continu"
  | "examen";

// L'ordre compte : « Code UE » avant « UE », « Prénom » avant « Nom »
const PREFIXES: Prefixes<ChampNote> = [
  ["matricule", ["matricule", "numeroetudiant", "netudiant", "codeetudiant", "idetudiant", "studentid"]],
  ["prenom", ["prenom"]],
  ["nom", ["nomdeletudiant", "nom"]],
  ["formation", ["formation", "classe", "filiere"]],
  ["annee", ["anneeacademique", "anneescolaire", "annee"]],
  ["semestre", ["semestre"]],
  ["codeUe", ["codeue", "codedelue", "codemodule"]],
  ["ue", ["ue", "unitedenseignement", "module"]],
  ["matiere", ["matiere", "ecue", "elementconstitutif", "ec", "cours"]],
  ["continu", ["controlecontinu", "continu", "cc", "devoir"]],
  ["examen", ["examen", "synthese", "exam"]],
];

export const LIBELLES_CHAMPS_NOTE: Record<ChampNote, string> = {
  matricule: "Matricule",
  prenom: "Prénom",
  nom: "Nom",
  formation: "Formation",
  annee: "Année",
  semestre: "Semestre",
  codeUe: "Code UE",
  ue: "UE / module",
  matiere: "Matière",
  continu: "Contrôle continu",
  examen: "Examen",
};

export type LigneNoteBrute = LigneColonnes<ChampNote>;

export function lireFichierNotes(contenu: ArrayBuffer, nomFichier: string) {
  return lireFichierColonnes(contenu, nomFichier, PREFIXES);
}

// « 12,5 » ou « 12.5 » sur 20 → 1250 (Kalaas stocke les notes en centièmes) ; null si vide ; "invalide" sinon
export function lireNoteSur20(texte: string | undefined): number | null | "invalide" {
  const t = (texte ?? "").trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 20 ? Math.round(n * 100) : "invalide";
}

export function lireSemestre(texte: string | undefined): number | null {
  const n = Number((texte ?? "").replace(/[^\d]/g, ""));
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
}
