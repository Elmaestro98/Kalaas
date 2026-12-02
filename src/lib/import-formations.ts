import { normaliserEntete } from "@/lib/import-apprenants";
import { lireFichierColonnes, type LigneColonnes, type Prefixes } from "@/lib/import-colonnes";
import { CYCLES, ORDRE_CYCLES, type Cycle } from "@/lib/lmd";

// ─── Import de formations depuis un fichier Excel ou CSV ───
// Une ligne = une formation (un niveau pour la Licence, le BTS, la Santé ou l'école).

export type ChampFormationImport =
  | "type"
  | "filiere"
  | "niveau"
  | "intitule"
  | "dureeMois"
  | "fraisInscription"
  | "nbMensualites"
  | "mensualite"
  | "prixTotal";

// L'ordre compte : « Nombre de mensualités » doit être reconnu avant « Mensualité »
const PREFIXES: Prefixes<ChampFormationImport> = [
  ["type", ["typedeformation", "type", "cycle"]],
  ["filiere", ["filiere", "specialite", "serie"]],
  ["niveau", ["niveau", "cohorte", "annee"]],
  ["intitule", ["intitule", "nomdelaformation", "formation"]],
  ["dureeMois", ["duree"]],
  ["fraisInscription", ["fraisdinscription", "fraisinscription", "inscription"]],
  ["nbMensualites", ["nombredemensualites", "nombremensualites", "nbdemensualites", "nbmensualites"]],
  ["mensualite", ["montantmensualite", "montantdelamensualite", "mensualite"]],
  ["prixTotal", ["scolarite", "prixtotal", "prixdelaformation", "prix"]],
];

export const LIBELLES_CHAMPS_FORMATION: Record<ChampFormationImport, string> = {
  type: "Type",
  filiere: "Filière",
  niveau: "Niveau",
  intitule: "Intitulé",
  dureeMois: "Durée (mois)",
  fraisInscription: "Frais d'inscription",
  nbMensualites: "Nombre de mensualités",
  mensualite: "Montant mensualité",
  prixTotal: "Scolarité",
};

export type LigneFormationBrute = LigneColonnes<ChampFormationImport>;

export function lireFichierFormations(contenu: ArrayBuffer, nomFichier: string) {
  return lireFichierColonnes(contenu, nomFichier, PREFIXES);
}

// « Licence », « Santé », « Formation courte », « BTS »… → cycle Kalaas
export function lireCycle(texte: string | undefined): Cycle | null {
  const cle = normaliserEntete(texte ?? "");
  if (!cle) return null;
  for (const cycle of ORDRE_CYCLES) {
    if (normaliserEntete(CYCLES[cycle].label) === cle || normaliserEntete(cycle) === cle) return cycle;
  }
  if (["courte", "formationcourte", "certifiante", "professionnelle"].includes(cle)) return "FORMATION_COURTE";
  return null;
}

// « L2 », « Cohorte 2 », « 1re année », « CM1 » ou simplement « 2 » → numéro du niveau (1, 2…)
export function lireNiveau(cycle: Cycle, texte: string | undefined): number | null {
  const cle = normaliserEntete(texte ?? "");
  if (!cle) return null;
  const niveaux = CYCLES[cycle].niveaux;
  const index = niveaux.findIndex((n) => normaliserEntete(n) === cle);
  if (index !== -1) return index + 1;
  if (/^\d+$/.test(cle)) {
    const n = Number(cle);
    return n >= 1 && n <= niveaux.length ? n : null;
  }
  return null;
}

// Montant ou nombre : chiffres uniquement (« 80 000 FCFA » → 80000) ; null si vide
export function lireEntier(texte: string | undefined): number | null {
  const chiffres = (texte ?? "").replace(/[^\d]/g, "");
  return chiffres ? Number(chiffres) : null;
}
