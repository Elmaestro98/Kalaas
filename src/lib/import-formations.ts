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

// Formation à créer d'après son seul nom (import de sessions dont la formation n'existe pas encore) :
// « Santé Sage-femme — Cohorte 2 » → Santé, filière Sage-femme, cohorte 2 ; « Licence Droit — L1 » → Licence ;
// sinon formation courte portant ce nom. Les tarifs sont laissés à 0, à compléter ensuite.
export function deduireFormation(nom: string): { cycle: Cycle; filiere: string | null; niveau: number | null } {
  const morceaux = nom.split(/\s+[—–-]\s+/);
  if (morceaux.length >= 2) {
    const debut = morceaux.slice(0, -1).join(" — ");
    const code = morceaux[morceaux.length - 1];
    for (const cycle of ORDRE_CYCLES) {
      const label = CYCLES[cycle].label;
      if (!CYCLES[cycle].niveaux.length || !normaliserEntete(debut).startsWith(normaliserEntete(label))) continue;
      const niveau = lireNiveau(cycle, code);
      const filiere = debut.slice(label.length).trim();
      if (niveau && filiere.length >= 2) return { cycle, filiere, niveau };
    }
  }
  return { cycle: "FORMATION_COURTE", filiere: null, niveau: null };
}
