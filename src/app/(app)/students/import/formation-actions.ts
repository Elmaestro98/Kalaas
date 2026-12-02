"use server";

import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import { CYCLES, aDesNiveaux, estLmd, estSante, intituleNiveau, type Cycle } from "@/lib/lmd";
import { cleTexte } from "@/lib/import-sessions";
import {
  LIBELLES_CHAMPS_FORMATION,
  deduireFormation,
  lireCycle,
  lireEntier,
  lireFichierFormations,
  lireNiveau,
  type ChampFormationImport,
} from "@/lib/import-formations";

const TAILLE_MAX = 900 * 1024;
const LIGNES_MAX = 300;
const MONTANT_MAX = 100_000_000;

type Db = Awaited<ReturnType<typeof exigerRole>>["db"];

export type ValeursFormation = Partial<Record<ChampFormationImport, string>>;

export type LigneFormation = {
  numero: number;
  valeurs: ValeursFormation;
  intitule: string; // intitulé qui sera créé dans Kalaas
  type: string | null; // « Licence », « Santé »…
  fraisInscription: number;
  nbMensualites: number | null;
  prixTotal: number | null;
  statut: "OK" | "ERREUR" | "DOUBLON";
  message: string | null;
};

type FormationACreer = {
  intitule: string;
  cycle: Cycle;
  filiere: string | null;
  niveau: number | null;
  dureeMois: number;
  fraisInscription: number;
  prixTotal: number;
  nbMensualites: number;
};

type LigneVerifiee = LigneFormation & { creation: FormationACreer | null };

// Mêmes règles que le formulaire « Nouvelle formation », ligne par ligne
async function verifierFormations(db: Db, lignes: { numero: number; valeurs: ValeursFormation }[]): Promise<LigneVerifiee[]> {
  const existantes = await db.formation.findMany({
    where: { active: true },
    select: { intitule: true, cycle: true, filiere: true, niveau: true },
  });
  // Doublon : même type + même filière + même niveau (avec niveaux), ou même intitulé (formation courte)
  const cle = (f: { intitule: string; cycle: Cycle; filiere: string | null; niveau: number | null }) =>
    aDesNiveaux(f.cycle) ? `${f.cycle}|${cleTexte(f.filiere ?? "")}|${f.niveau}` : `courte|${cleTexte(f.intitule)}`;
  const dejaCreees = new Set(existantes.map(cle));
  const vuesDansLeFichier = new Set<string>();

  return lignes.map(({ numero, valeurs }) => {
    const erreurs: string[] = [];
    const remarques: string[] = []; // ce qui manque n'empêche pas la création : à compléter ensuite

    const cycle = lireCycle(valeurs.type);
    if (!valeurs.type) erreurs.push("type manquant (Licence, BTS, Santé, Formation courte…)");
    else if (!cycle) erreurs.push(`type « ${valeurs.type} » inconnu`);

    const avecNiveaux = cycle ? aDesNiveaux(cycle) : false;
    const intituleSaisi = (valeurs.intitule ?? "").replace(/\s+/g, " ").trim();
    // Filière ou niveau absents : retrouvés dans l'intitulé s'il a la forme « Santé Sage-femme — Cohorte 2 »
    const deduite = intituleSaisi ? deduireFormation(intituleSaisi) : null;
    const depuisIntitule = deduite && deduite.cycle === cycle ? deduite : null;
    const filiere = (valeurs.filiere ?? "").replace(/\s+/g, " ").trim() || depuisIntitule?.filiere || "";
    if (cycle && (estLmd(cycle) || estSante(cycle)) && filiere.length < 2) erreurs.push("filière manquante");
    if (filiere.length > 80) erreurs.push("filière trop longue (80 caractères maximum)");

    let niveau: number | null = null;
    if (cycle && avecNiveaux) {
      niveau = valeurs.niveau ? lireNiveau(cycle, valeurs.niveau) : (depuisIntitule?.niveau ?? null);
      if (!niveau) {
        const possibles = CYCLES[cycle].niveaux.join(", ");
        erreurs.push(valeurs.niveau ? `niveau « ${valeurs.niveau} » inconnu (${possibles})` : `niveau manquant (${possibles})`);
      }
    }

    // Avec niveaux, l'intitulé est construit par Kalaas (« Santé Sage-femme — Cohorte 2 »)
    const intitule = cycle && avecNiveaux && niveau ? intituleNiveau(cycle, filiere, niveau) : intituleSaisi;
    if (cycle && !avecNiveaux && intitule.length < 2) erreurs.push("intitulé manquant");
    if (intitule.length > 120) erreurs.push("intitulé trop long (120 caractères maximum)");

    const fraisInscription = lireEntier(valeurs.fraisInscription) ?? 0;
    if (fraisInscription > MONTANT_MAX) erreurs.push("frais d'inscription trop élevés");

    // Tarifs absents : 0 FCFA et 1 mensualité, à compléter ensuite (Formations → Modifier)
    const nbLu = lireEntier(valeurs.nbMensualites);
    if (nbLu !== null && (nbLu < 1 || nbLu > 36)) erreurs.push("nombre de mensualités invalide (1 à 36)");
    if (!nbLu) remarques.push("mensualités à compléter");
    const nbMensualites = nbLu || 1;

    // Scolarité (hors inscription) : donnée directement, ou mensualité × nombre de mensualités
    const mensualite = lireEntier(valeurs.mensualite);
    const prixTotal = lireEntier(valeurs.prixTotal) ?? (mensualite && nbLu ? mensualite * nbLu : 0);
    if (prixTotal > MONTANT_MAX) erreurs.push("scolarité trop élevée, vérifiez le nombre de zéros");
    if (!prixTotal) remarques.push("scolarité à compléter (0 FCFA)");

    const dureeLue = lireEntier(valeurs.dureeMois);
    const dureeMois = dureeLue && dureeLue <= 60 ? dureeLue : avecNiveaux ? 10 : Math.max(1, nbMensualites);

    const ligne: LigneVerifiee = {
      numero,
      valeurs,
      intitule: intitule || "—",
      type: cycle ? CYCLES[cycle].label : null,
      fraisInscription,
      nbMensualites,
      prixTotal,
      statut: erreurs.length ? "ERREUR" : "OK",
      message: erreurs.length ? erreurs.join(", ") : remarques.join(" · ") || null,
      creation:
        !erreurs.length && cycle
          ? {
              intitule,
              cycle,
              filiere: avecNiveaux && filiere ? filiere : null,
              niveau: avecNiveaux ? niveau : null,
              dureeMois,
              fraisInscription,
              prixTotal,
              nbMensualites,
            }
          : null,
    };

    if (ligne.creation) {
      const c = cle(ligne.creation);
      if (dejaCreees.has(c)) {
        ligne.statut = "DOUBLON";
        ligne.message = "cette formation existe déjà";
        ligne.creation = null;
      } else if (vuesDansLeFichier.has(c)) {
        ligne.statut = "DOUBLON";
        ligne.message = "en double dans le fichier";
        ligne.creation = null;
      }
      vuesDansLeFichier.add(c);
    }
    return ligne;
  });
}

function pourAffichage(l: LigneVerifiee): LigneFormation {
  return {
    numero: l.numero,
    valeurs: l.valeurs,
    intitule: l.intitule,
    type: l.type,
    fraisInscription: l.fraisInscription,
    nbMensualites: l.nbMensualites,
    prixTotal: l.prixTotal,
    statut: l.statut,
    message: l.message,
  };
}

// ─── Étape 1 : analyser le fichier (aperçu, rien n'est enregistré) ───

export type EtatAnalyseFormations = {
  erreur: string | null;
  nomFichier: string | null;
  lignes: LigneFormation[];
  colonnes: string[];
};

export async function analyserFichierFormations(
  _etat: EtatAnalyseFormations,
  formData: FormData,
): Promise<EtatAnalyseFormations> {
  const { db } = await exigerRole("DIRECTEUR");
  const vide: EtatAnalyseFormations = { erreur: null, nomFichier: null, lignes: [], colonnes: [] };

  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) {
    return { ...vide, erreur: "Choisissez un fichier Excel (.xlsx) ou CSV." };
  }
  if (!/\.(xlsx|csv)$/i.test(fichier.name)) {
    return { ...vide, erreur: "Format non pris en charge : enregistrez votre fichier en .xlsx ou .csv." };
  }
  if (fichier.size > TAILLE_MAX) {
    return { ...vide, erreur: "Fichier trop lourd (900 Ko maximum)." };
  }

  let lecture;
  try {
    lecture = await lireFichierFormations(await fichier.arrayBuffer(), fichier.name);
  } catch {
    return { ...vide, erreur: "Impossible de lire ce fichier. Vérifiez qu'il s'ouvre bien dans Excel." };
  }
  if (lecture.lignes.length === 0) {
    return {
      ...vide,
      erreur: "Aucune colonne reconnue. Utilisez le modèle : « Type », « Filière », « Niveau », « Intitulé », « Frais d'inscription »…",
    };
  }
  if (lecture.lignes.length > LIGNES_MAX) {
    return { ...vide, erreur: `Trop de lignes (${LIGNES_MAX} maximum par import).` };
  }

  const lignes = await verifierFormations(db, lecture.lignes);
  return {
    erreur: null,
    nomFichier: fichier.name,
    lignes: lignes.map(pourAffichage),
    colonnes: lecture.colonnes.map((c) => LIBELLES_CHAMPS_FORMATION[c]),
  };
}

// ─── Étape 2 : créer les formations valides ─────────

export type ResultatImportFormations = {
  erreur: string | null;
  creees: number;
  echecs: { numero: number; nom: string; raison: string }[];
};

export async function importerFormations(donnees: {
  lignes: { numero: number; valeurs: ValeursFormation }[];
}): Promise<ResultatImportFormations> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");

  // On ne fait pas confiance à l'aperçu : tout est relu et revérifié ici
  const brutes = (Array.isArray(donnees.lignes) ? donnees.lignes : []).slice(0, LIGNES_MAX).map((l) => {
    const valeurs: ValeursFormation = {};
    for (const champ of Object.keys(LIBELLES_CHAMPS_FORMATION) as ChampFormationImport[]) {
      const v = l.valeurs?.[champ];
      if (typeof v === "string" && v) valeurs[champ] = v.slice(0, 200);
    }
    return { numero: Number(l.numero) || 0, valeurs };
  });
  const lignes = (await verifierFormations(db, brutes)).filter((l) => l.creation);
  if (lignes.length === 0) {
    return { erreur: "Aucune formation valide à créer.", creees: 0, echecs: [] };
  }

  const echecs: ResultatImportFormations["echecs"] = [];
  let creees = 0;
  for (const l of lignes) {
    try {
      await db.formation.create({ data: { institutId: institut.id, ...l.creation! } });
      creees += 1;
    } catch {
      echecs.push({ numero: l.numero, nom: l.intitule, raison: "erreur lors de l'enregistrement" });
    }
  }

  await tracer(db, {
    institutId: institut.id,
    auteurId: membre.utilisateurId,
    action: "IMPORT_FORMATIONS",
    entite: "Formation",
    entiteId: "import",
    apres: { creees, echecs: echecs.length },
  });

  revalidatePath("/courses");
  revalidatePath("/students/import");
  if (creees > 0) await flash(`${creees} formation${creees > 1 ? "s" : ""} créée${creees > 1 ? "s" : ""}.`);
  return { erreur: null, creees, echecs };
}
