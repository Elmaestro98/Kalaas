"use server";

import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import {
  LIBELLES_CHAMPS_SESSION,
  cleTexte,
  lireAnnee,
  lireCapacite,
  lireDate,
  lireFichierSessions,
  plusProche,
  type ChampSession,
} from "@/lib/import-sessions";

const TAILLE_MAX = 900 * 1024;
const LIGNES_MAX = 300;

type Db = Awaited<ReturnType<typeof exigerRole>>["db"];

// Ligne telle que lue dans le fichier (renvoyée au serveur à la confirmation, puis revérifiée)
export type ValeursSession = Partial<Record<ChampSession, string>>;

export type LigneSession = {
  numero: number;
  valeurs: ValeursSession;
  formation: string | null; // intitulé trouvé dans Kalaas
  nom: string;
  annee: string | null;
  dateDebut: string | null;
  dateFin: string | null;
  capacite: number | null;
  terminee: boolean; // date de fin passée : session d'historique
  statut: "OK" | "ERREUR" | "DOUBLON";
  message: string | null;
};

type LigneVerifiee = LigneSession & { formationId: string | null; anneeId: string | null };

// Vérifie chaque ligne avec les formations, années et sessions de l'établissement connecté
async function verifierSessions(db: Db, lignes: { numero: number; valeurs: ValeursSession }[]): Promise<LigneVerifiee[]> {
  const [formations, annees, existantes] = await Promise.all([
    db.formation.findMany({ where: { active: true }, select: { id: true, intitule: true, cycle: true } }),
    db.anneeAcademique.findMany({ select: { id: true, libelle: true, archiveLe: true, dateDebut: true, dateFin: true } }),
    db.session.findMany({ where: { archiveLe: null }, select: { formationId: true, nom: true } }),
  ]);

  const formationsParCle = new Map<string, typeof formations>();
  for (const f of formations) {
    const cle = cleTexte(f.intitule);
    formationsParCle.set(cle, [...(formationsParCle.get(cle) ?? []), f]);
  }
  const anneesParLibelle = new Map(annees.map((a) => [a.libelle, a]));
  const dejaOuvertes = new Set(existantes.map((s) => `${s.formationId}|${cleTexte(s.nom)}`));
  const vuesDansLeFichier = new Set<string>();
  const aujourdhui = new Date().toISOString().slice(0, 10);

  return lignes.map(({ numero, valeurs }) => {
    const erreurs: string[] = [];

    // Formation : doit déjà exister dans Kalaas (même intitulé)
    const trouvees = formationsParCle.get(cleTexte(valeurs.formation ?? "")) ?? [];
    if (!valeurs.formation) erreurs.push("formation manquante");
    else if (trouvees.length === 0) {
      const proche = plusProche(valeurs.formation, formations.map((f) => f.intitule));
      erreurs.push(
        proche
          ? `formation « ${valeurs.formation} » introuvable : vouliez-vous dire « ${proche} » ?`
          : formations.length === 0
            ? "aucune formation dans cet établissement : créez d'abord les formations"
            : `formation « ${valeurs.formation} » introuvable : créez-la d'abord`,
      );
    }
    else if (trouvees.length > 1) erreurs.push(`plusieurs formations s'appellent « ${valeurs.formation} »`);
    const formation = trouvees.length === 1 ? trouvees[0] : null;

    const nom = (valeurs.nom ?? "").replace(/\s+/g, " ").trim();
    if (nom.length < 2) erreurs.push("nom de la session manquant");
    else if (nom.length > 80) erreurs.push("nom trop long (80 caractères maximum)");

    // Année : obligatoire hors formation courte, comme dans le formulaire « Ouvrir une session ».
    // Elle fournit aussi les dates de la session quand le fichier n'en donne pas.
    const avecAnnee = Boolean(formation && formation.cycle !== "FORMATION_COURTE");
    const libelleAnnee = lireAnnee(valeurs.annee);
    const annee = libelleAnnee ? anneesParLibelle.get(libelleAnnee) : undefined;
    const anneeUtilisable = annee && !annee.archiveLe ? annee : undefined;
    if (avecAnnee || valeurs.annee) {
      if (!valeurs.annee) erreurs.push("année académique manquante");
      else if (!libelleAnnee) erreurs.push(`année « ${valeurs.annee} » illisible (ex. 2025-2026)`);
      else if (!annee) erreurs.push(`année ${libelleAnnee} introuvable : créez-la d'abord dans Paramètres`);
      else if (annee.archiveLe) erreurs.push(`année ${libelleAnnee} archivée`);
    }
    const anneeId = avecAnnee && anneeUtilisable ? anneeUtilisable.id : null;

    // Dates : celles du fichier si elles sont données, sinon celles de l'année académique
    const jour = (d: Date) => d.toISOString().slice(0, 10);
    const dateDebut = valeurs.dateDebut
      ? lireDate(valeurs.dateDebut)
      : anneeUtilisable
        ? jour(anneeUtilisable.dateDebut)
        : null;
    const dateFin = valeurs.dateFin ? lireDate(valeurs.dateFin) : anneeUtilisable ? jour(anneeUtilisable.dateFin) : null;
    if (valeurs.dateDebut && !dateDebut) erreurs.push(`date de début « ${valeurs.dateDebut} » invalide`);
    if (valeurs.dateFin && !dateFin) erreurs.push(`date de fin « ${valeurs.dateFin} » invalide`);
    if (!avecAnnee && !valeurs.annee && (!valeurs.dateDebut || !valeurs.dateFin)) {
      erreurs.push("indiquez l'année académique (ou les dates de début et de fin)");
    }
    if (dateDebut && dateFin && dateFin <= dateDebut) erreurs.push("la fin doit être après le début");

    const capacite = lireCapacite(valeurs.capacite);
    if (capacite === "invalide") erreurs.push("capacité invalide (1 à 500)");

    const ligne: LigneVerifiee = {
      numero,
      valeurs,
      formation: formation?.intitule ?? null,
      nom,
      annee: formation && formation.cycle !== "FORMATION_COURTE" ? libelleAnnee : null,
      dateDebut,
      dateFin,
      capacite: capacite === "invalide" ? null : capacite,
      terminee: Boolean(dateFin && dateFin < aujourdhui),
      statut: erreurs.length ? "ERREUR" : "OK",
      message: erreurs.length ? erreurs.join(", ") : null,
      formationId: formation?.id ?? null,
      anneeId,
    };

    // Doublons : même formation + même nom, déjà ouverte dans Kalaas ou deux fois dans le fichier
    if (ligne.statut === "OK" && formation) {
      const cle = `${formation.id}|${cleTexte(nom)}`;
      if (dejaOuvertes.has(cle)) {
        ligne.statut = "DOUBLON";
        ligne.message = "cette session existe déjà";
      } else if (vuesDansLeFichier.has(cle)) {
        ligne.statut = "DOUBLON";
        ligne.message = "en double dans le fichier";
      }
      vuesDansLeFichier.add(cle);
    }
    return ligne;
  });
}

// Ce qui part vers le navigateur : sans les identifiants internes
function pourAffichage(l: LigneVerifiee): LigneSession {
  return {
    numero: l.numero,
    valeurs: l.valeurs,
    formation: l.formation,
    nom: l.nom,
    annee: l.annee,
    dateDebut: l.dateDebut,
    dateFin: l.dateFin,
    capacite: l.capacite,
    terminee: l.terminee,
    statut: l.statut,
    message: l.message,
  };
}

// ─── Étape 1 : analyser le fichier (aperçu, rien n'est enregistré) ───

export type EtatAnalyseSessions = {
  erreur: string | null;
  nomFichier: string | null;
  lignes: LigneSession[];
  colonnes: string[];
};

export async function analyserFichierSessions(
  _etat: EtatAnalyseSessions,
  formData: FormData,
): Promise<EtatAnalyseSessions> {
  const { db } = await exigerRole("DIRECTEUR");
  const vide: EtatAnalyseSessions = { erreur: null, nomFichier: null, lignes: [], colonnes: [] };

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
    lecture = await lireFichierSessions(await fichier.arrayBuffer(), fichier.name);
  } catch {
    return { ...vide, erreur: "Impossible de lire ce fichier. Vérifiez qu'il s'ouvre bien dans Excel." };
  }
  if (lecture.lignes.length === 0) {
    return {
      ...vide,
      erreur: "Aucune colonne reconnue. Utilisez le modèle : « Formation », « Nom de la session », « Année académique », « Début », « Fin ».",
    };
  }
  if (lecture.lignes.length > LIGNES_MAX) {
    return { ...vide, erreur: `Trop de lignes (${LIGNES_MAX} maximum par import).` };
  }

  const lignes = await verifierSessions(db, lecture.lignes);
  return {
    erreur: null,
    nomFichier: fichier.name,
    lignes: lignes.map(pourAffichage),
    colonnes: lecture.colonnes.map((c) => LIBELLES_CHAMPS_SESSION[c]),
  };
}

// ─── Étape 2 : créer les sessions valides ─────────

export type ResultatImportSessions = {
  erreur: string | null;
  creees: number;
  echecs: { numero: number; nom: string; raison: string }[];
};

export async function importerSessions(donnees: { lignes: { numero: number; valeurs: ValeursSession }[] }): Promise<ResultatImportSessions> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");

  // On ne fait pas confiance à l'aperçu : tout est relu et revérifié ici
  const brutes = (Array.isArray(donnees.lignes) ? donnees.lignes : []).slice(0, LIGNES_MAX).map((l) => {
    const valeurs: ValeursSession = {};
    for (const champ of Object.keys(LIBELLES_CHAMPS_SESSION) as ChampSession[]) {
      const v = l.valeurs?.[champ];
      if (typeof v === "string" && v) valeurs[champ] = v.slice(0, 200);
    }
    return { numero: Number(l.numero) || 0, valeurs };
  });
  const lignes = (await verifierSessions(db, brutes)).filter((l) => l.statut === "OK");
  if (lignes.length === 0) {
    return { erreur: "Aucune session valide à créer.", creees: 0, echecs: [] };
  }

  const echecs: ResultatImportSessions["echecs"] = [];
  let creees = 0;
  for (const l of lignes) {
    try {
      await db.session.create({
        data: {
          institutId: institut.id,
          formationId: l.formationId!,
          anneeAcademiqueId: l.anneeId,
          nom: l.nom,
          dateDebut: new Date(l.dateDebut!),
          dateFin: new Date(l.dateFin!),
          capacite: l.capacite,
          horaires: l.valeurs.horaires?.slice(0, 80) || null,
        },
      });
      creees += 1;
    } catch {
      echecs.push({ numero: l.numero, nom: l.nom, raison: "erreur lors de l'enregistrement" });
    }
  }

  await tracer(db, {
    institutId: institut.id,
    auteurId: membre.utilisateurId,
    action: "IMPORT_SESSIONS",
    entite: "Session",
    entiteId: "import",
    apres: { creees, echecs: echecs.length },
  });

  revalidatePath("/courses");
  revalidatePath("/students/import");
  if (creees > 0) await flash(`${creees} session${creees > 1 ? "s" : ""} créée${creees > 1 ? "s" : ""}.`);
  return { erreur: null, creees, echecs };
}
