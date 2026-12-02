"use server";

import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import { aDesNiveaux, intituleNiveau, libelleAnnee as libelleDeLAnnee, type Cycle } from "@/lib/lmd";
import { deduireFormation } from "@/lib/import-formations";
import {
  LIBELLES_CHAMPS_SESSION,
  cleTexte,
  lireAnnee,
  lireCapacite,
  lireDate,
  lireFichierSessions,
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
  formation: string | null; // intitulé trouvé (ou qui sera créé) dans Kalaas
  nom: string;
  annee: string | null;
  dateDebut: string | null;
  dateFin: string | null;
  capacite: number | null;
  terminee: boolean; // date de fin passée : session d'historique
  statut: "OK" | "ERREUR" | "DOUBLON";
  message: string | null; // erreur, ou remarque sur une ligne prête (formation / année créée automatiquement)
};

// Formation ou année absente de Kalaas : créée automatiquement à l'import, à compléter ensuite
type FormationPrevue = { cle: string; intitule: string; cycle: Cycle; filiere: string | null; niveau: number | null };
type AnneePrevue = { libelle: string; dateDebut: string; dateFin: string };

type LigneVerifiee = LigneSession & {
  formationId: string | null;
  nouvelleFormation: FormationPrevue | null;
  anneeId: string | null;
  nouvelleAnnee: AnneePrevue | null;
};

// Clé d'une formation : type + filière + niveau, ou intitulé pour une formation courte
function cleFormation(f: { intitule: string; cycle: Cycle; filiere: string | null; niveau: number | null }): string {
  return aDesNiveaux(f.cycle) ? `${f.cycle}|${cleTexte(f.filiere ?? "")}|${f.niveau}` : `courte|${cleTexte(f.intitule)}`;
}

// Vérifie chaque ligne avec les formations, années et sessions de l'établissement connecté.
// Seules les vraies erreurs bloquent (nom absent, date illisible…) ; ce qui manque est créé ou complété.
async function verifierSessions(db: Db, lignes: { numero: number; valeurs: ValeursSession }[]): Promise<LigneVerifiee[]> {
  const [formations, annees, existantes] = await Promise.all([
    db.formation.findMany({
      where: { active: true },
      select: { id: true, intitule: true, cycle: true, filiere: true, niveau: true },
    }),
    db.anneeAcademique.findMany({
      select: { id: true, libelle: true, archiveLe: true, enCours: true, dateDebut: true, dateFin: true },
    }),
    db.session.findMany({ where: { archiveLe: null }, select: { formationId: true, nom: true } }),
  ]);

  const formationsParIntitule = new Map<string, typeof formations>();
  for (const f of formations) {
    const cle = cleTexte(f.intitule);
    formationsParIntitule.set(cle, [...(formationsParIntitule.get(cle) ?? []), f]);
  }
  const formationsParCle = new Map(formations.map((f) => [cleFormation(f), f]));
  const anneesParLibelle = new Map(annees.map((a) => [a.libelle, a]));
  const dejaOuvertes = new Set(existantes.map((s) => `${s.formationId}|${cleTexte(s.nom)}`));
  const vuesDansLeFichier = new Set<string>();
  const maintenant = new Date();
  const aujourdhui = maintenant.toISOString().slice(0, 10);
  const jour = (d: Date) => d.toISOString().slice(0, 10);
  // Année par défaut quand le fichier n'en donne pas : l'année en cours, sinon l'année scolaire actuelle
  const anneeParDefaut =
    annees.find((a) => a.enCours && !a.archiveLe)?.libelle ??
    libelleDeLAnnee(maintenant.getMonth() >= 7 ? maintenant.getFullYear() : maintenant.getFullYear() - 1);

  return lignes.map(({ numero, valeurs }) => {
    const erreurs: string[] = [];
    const remarques: string[] = [];

    const nom = (valeurs.nom ?? "").replace(/\s+/g, " ").trim();
    if (nom.length < 2) erreurs.push("nom de la session manquant");
    else if (nom.length > 80) erreurs.push("nom trop long (80 caractères maximum)");

    // Formation : celle de Kalaas si elle existe, sinon créée automatiquement d'après son nom
    const nomFormation = (valeurs.formation ?? "").replace(/\s+/g, " ").trim();
    let formation: { id: string; intitule: string; cycle: Cycle } | null = null;
    let nouvelleFormation: FormationPrevue | null = null;
    if (nomFormation.length < 2) {
      erreurs.push("formation manquante");
    } else if (nomFormation.length > 120) {
      erreurs.push("nom de formation trop long (120 caractères maximum)");
    } else {
      formation = formationsParIntitule.get(cleTexte(nomFormation))?.[0] ?? null;
      if (!formation) {
        const d = deduireFormation(nomFormation);
        const intitule = d.niveau && d.filiere ? intituleNiveau(d.cycle, d.filiere, d.niveau) : nomFormation;
        const prevue = { cle: "", intitule, ...d };
        prevue.cle = cleFormation(prevue);
        formation = formationsParCle.get(prevue.cle) ?? null; // même formation, écrite autrement
        if (!formation) {
          nouvelleFormation = prevue;
          remarques.push(`formation « ${intitule} » créée automatiquement (tarifs à compléter)`);
        }
      }
    }
    const cycle = formation?.cycle ?? nouvelleFormation?.cycle ?? null;
    const avecAnnee = Boolean(cycle && cycle !== "FORMATION_COURTE");

    // Année : celle du fichier, sinon l'année en cours ; créée automatiquement si elle n'existe pas
    const anneeLue = lireAnnee(valeurs.annee);
    if (valeurs.annee && !anneeLue) erreurs.push(`année « ${valeurs.annee} » illisible (ex. 2025-2026)`);
    const libelle = anneeLue ?? anneeParDefaut;
    const annee = anneesParLibelle.get(libelle);
    if (annee?.archiveLe) erreurs.push(`année ${libelle} archivée : restaurez-la dans Paramètres`);

    // Dates : celles du fichier, sinon celles de l'année (1er octobre → 31 juillet pour une année créée)
    const debutLu = valeurs.dateDebut ? lireDate(valeurs.dateDebut) : null;
    const finLue = valeurs.dateFin ? lireDate(valeurs.dateFin) : null;
    if (valeurs.dateDebut && !debutLu) erreurs.push(`date de début « ${valeurs.dateDebut} » invalide`);
    if (valeurs.dateFin && !finLue) erreurs.push(`date de fin « ${valeurs.dateFin} » invalide`);
    const premiere = Number(libelle.slice(0, 4));
    const nouvelleAnnee: AnneePrevue | null =
      !annee
        ? { libelle, dateDebut: debutLu ?? `${premiere}-10-01`, dateFin: finLue ?? `${premiere + 1}-07-31` }
        : null;
    if (nouvelleAnnee && avecAnnee) remarques.push(`année ${libelle} créée automatiquement`);
    if (!valeurs.annee && avecAnnee) remarques.push(`année ${libelle} utilisée par défaut`);
    const dateDebut = debutLu ?? (annee ? jour(annee.dateDebut) : (nouvelleAnnee?.dateDebut ?? null));
    const dateFin = finLue ?? (annee ? jour(annee.dateFin) : (nouvelleAnnee?.dateFin ?? null));
    if (dateDebut && dateFin && dateFin <= dateDebut) erreurs.push("la fin doit être après le début");

    const capacite = lireCapacite(valeurs.capacite);
    if (capacite === "invalide") remarques.push("capacité illisible : laissée vide");

    const ligne: LigneVerifiee = {
      numero,
      valeurs,
      formation: formation?.intitule ?? nouvelleFormation?.intitule ?? (nomFormation || null),
      nom,
      annee: avecAnnee ? libelle : null,
      dateDebut,
      dateFin,
      capacite: capacite === "invalide" ? null : capacite,
      terminee: Boolean(dateFin && dateFin < aujourdhui),
      statut: erreurs.length ? "ERREUR" : "OK",
      message: erreurs.length ? erreurs.join(", ") : remarques.join(" · ") || null,
      formationId: formation?.id ?? null,
      nouvelleFormation,
      anneeId: avecAnnee ? (annee?.id ?? null) : null,
      nouvelleAnnee: avecAnnee ? nouvelleAnnee : null,
    };

    // Doublons : même formation + même nom, déjà ouverte dans Kalaas ou deux fois dans le fichier
    if (ligne.statut === "OK") {
      const cle = `${formation?.id ?? `nouvelle:${nouvelleFormation?.cle}`}|${cleTexte(nom)}`;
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

// ─── Étape 2 : créer les sessions valides (et les formations / années manquantes) ─────────

export type ResultatImportSessions = {
  erreur: string | null;
  creees: number;
  formationsCreees: string[]; // intitulés des formations créées automatiquement (tarifs à compléter)
  anneesCreees: string[];
  echecs: { numero: number; nom: string; raison: string }[];
};

export async function importerSessions(donnees: {
  lignes: { numero: number; valeurs: ValeursSession }[];
}): Promise<ResultatImportSessions> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const vide = { creees: 0, formationsCreees: [], anneesCreees: [], echecs: [] };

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
    return { erreur: "Aucune session valide à créer.", ...vide };
  }

  // Une formation ou une année manquante n'est créée qu'une fois, même si plusieurs lignes l'utilisent
  const formationsCreees = new Map<string, { id: string; intitule: string }>();
  const anneesCreees = new Map<string, string>();
  const echecs: ResultatImportSessions["echecs"] = [];
  let creees = 0;

  for (const l of lignes) {
    try {
      let formationId = l.formationId;
      if (!formationId && l.nouvelleFormation) {
        const p = l.nouvelleFormation;
        const dejaFaite = formationsCreees.get(p.cle);
        if (dejaFaite) {
          formationId = dejaFaite.id;
        } else {
          const f = await db.formation.create({
            data: {
              institutId: institut.id,
              intitule: p.intitule,
              cycle: p.cycle,
              filiere: p.filiere,
              niveau: p.niveau,
              // Tarifs à compléter ensuite (Formations → Modifier)
              dureeMois: p.niveau ? 10 : 1,
              fraisInscription: 0,
              prixTotal: 0,
              nbMensualites: 1,
            },
          });
          formationsCreees.set(p.cle, { id: f.id, intitule: f.intitule });
          formationId = f.id;
        }
      }

      let anneeId = l.anneeId;
      if (!anneeId && l.nouvelleAnnee) {
        const a = l.nouvelleAnnee;
        anneeId = anneesCreees.get(a.libelle) ?? null;
        if (!anneeId) {
          const creee = await db.anneeAcademique.create({
            data: {
              institutId: institut.id,
              libelle: a.libelle,
              dateDebut: new Date(a.dateDebut),
              dateFin: new Date(a.dateFin),
              enCours: false,
            },
          });
          anneesCreees.set(a.libelle, creee.id);
          anneeId = creee.id;
        }
      }

      await db.session.create({
        data: {
          institutId: institut.id,
          formationId: formationId!,
          anneeAcademiqueId: anneeId,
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
    apres: {
      creees,
      echecs: echecs.length,
      formationsCreees: [...formationsCreees.values()].map((f) => f.intitule),
      anneesCreees: [...anneesCreees.keys()],
    },
  });

  revalidatePath("/courses");
  revalidatePath("/settings");
  revalidatePath("/students/import");
  if (creees > 0) await flash(`${creees} session${creees > 1 ? "s" : ""} créée${creees > 1 ? "s" : ""}.`);
  return {
    erreur: null,
    creees,
    formationsCreees: [...formationsCreees.values()].map((f) => f.intitule),
    anneesCreees: [...anneesCreees.keys()],
    echecs,
  };
}
