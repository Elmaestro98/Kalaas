"use server";

import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import { estSante, estScolaire, type Cycle } from "@/lib/lmd";
import { cleTexte, lireAnnee } from "@/lib/import-sessions";
import {
  LIBELLES_CHAMPS_NOTE,
  lireFichierNotes,
  lireNoteSur20,
  lireSemestre,
  type LigneNoteBrute,
} from "@/lib/import-notes";

const TAILLE_MAX = 900 * 1024;
const LIGNES_MAX = 5000;
const AFFICHAGE_MAX = 300; // lignes « prêtes » montrées dans l'aperçu (les erreurs sont toutes montrées)

type Db = Awaited<ReturnType<typeof exigerRole>>["db"];

export type LigneNote = {
  numero: number;
  etudiant: string;
  matiere: string;
  continu: number | null; // centièmes
  examen: number | null;
  statut: "OK" | "ERREUR" | "DOUBLON";
  message: string | null;
};

// ─── Plan d'import : ce qui existe, ce qu'il faut créer ───

type UePrevue = { cle: string; formationId: string; intitule: string; code: string | null; semestre: number | null; sante: boolean; niveau: number | null };
type MatierePrevue = { cle: string; formationId: string; intitule: string; semestre: number | null; ueCle: string | null; sante: boolean };
type EvaluationPrevue = { cle: string; sessionId: string; matiereCle: string; type: "continu" | "examen"; sante: boolean };
type NotePrevue = { evaluationCle: string; inscriptionId: string; valeur: number };

type Plan = {
  lignes: LigneNote[];
  ues: Map<string, UePrevue>; // UE (LMD) ou module (Santé) à créer
  matieres: Map<string, MatierePrevue>;
  evaluations: Map<string, EvaluationPrevue>;
  notes: NotePrevue[];
  // Correspondances vers ce qui existe déjà
  ueIds: Map<string, string>;
  matiereIds: Map<string, string>;
  evaluationIds: Map<string, string>;
  dejaSaisies: number;
};

async function planifier(db: Db, brutes: LigneNoteBrute[]): Promise<Plan> {
  const [apprenants, matieres, ues, modules, evaluations] = await Promise.all([
    db.apprenant.findMany({
      select: {
        id: true,
        matricule: true,
        prenom: true,
        nom: true,
        inscriptions: {
          orderBy: { date: "desc" },
          select: {
            id: true,
            session: {
              select: {
                id: true,
                anneeAcademique: { select: { libelle: true } },
                formation: { select: { id: true, intitule: true, cycle: true, niveau: true } },
              },
            },
          },
        },
      },
    }),
    db.matiere.findMany({
      where: { active: true },
      select: { id: true, formationId: true, intitule: true, ueId: true, moduleSanteId: true },
    }),
    db.uniteEnseignement.findMany({ select: { id: true, formationId: true, intitule: true, code: true } }),
    db.moduleSante.findMany({ select: { id: true, formationId: true, intitule: true, code: true } }),
    db.evaluation.findMany({ select: { id: true, sessionId: true, matiereId: true, type: true, verrouillee: true } }),
  ]);

  const parMatricule = new Map(apprenants.filter((a) => a.matricule).map((a) => [cleTexte(a.matricule!), a]));
  const parNom = new Map<string, typeof apprenants>();
  for (const a of apprenants) {
    const cle = cleTexte(`${a.prenom} ${a.nom}`);
    parNom.set(cle, [...(parNom.get(cle) ?? []), a]);
  }

  // UE (LMD) et modules (Santé) existants : par code ou par intitulé, dans leur formation
  const ueIds = new Map<string, string>();
  for (const u of [...ues, ...modules]) {
    ueIds.set(`${u.formationId}|${cleTexte(u.intitule)}`, u.id);
    if (u.code) ueIds.set(`${u.formationId}|code:${cleTexte(u.code)}`, u.id);
  }
  // Matières existantes : par formation + UE/module + intitulé (et sans UE en repli)
  const matiereIds = new Map<string, string>();
  for (const m of matieres) {
    matiereIds.set(`${m.formationId}|${m.ueId ?? m.moduleSanteId ?? "-"}|${cleTexte(m.intitule)}`, m.id);
    matiereIds.set(`${m.formationId}|*|${cleTexte(m.intitule)}`, m.id);
  }
  const evaluationIds = new Map<string, string>();
  const verrouillees = new Set<string>();
  for (const e of evaluations) {
    const type = e.type === "EXAMEN" || e.type === "EXAMEN_SYNTHESE" ? "examen" : e.type === "CONTROLE_CONTINU" ? "continu" : null;
    if (!type) continue;
    const cle = `${e.sessionId}|${e.matiereId}|${type}`;
    if (!evaluationIds.has(cle)) evaluationIds.set(cle, e.id);
    if (e.verrouillee) verrouillees.add(e.id);
  }

  const plan: Plan = {
    lignes: [],
    ues: new Map(),
    matieres: new Map(),
    evaluations: new Map(),
    notes: [],
    ueIds,
    matiereIds,
    evaluationIds,
    dejaSaisies: 0,
  };
  const vues = new Set<string>(); // évaluation + inscription déjà vue dans le fichier

  // Notes déjà saisies pour les inscriptions concernées (une note n'est jamais écrasée)
  const existantes = new Set(
    (await db.note.findMany({ select: { evaluationId: true, inscriptionId: true } })).map(
      (n) => `${n.evaluationId}|${n.inscriptionId}`,
    ),
  );

  for (const { numero, valeurs } of brutes) {
    const erreurs: string[] = [];
    const remarques: string[] = [];
    const nomEtudiant = [valeurs.prenom, valeurs.nom].filter(Boolean).join(" ");

    // 1. L'étudiant : par matricule, sinon par prénom + nom (s'il est unique)
    let apprenant = valeurs.matricule ? parMatricule.get(cleTexte(valeurs.matricule)) : undefined;
    if (!apprenant && nomEtudiant) {
      const homonymes = parNom.get(cleTexte(nomEtudiant)) ?? [];
      if (homonymes.length === 1) apprenant = homonymes[0];
      else if (homonymes.length > 1) erreurs.push(`plusieurs apprenants s'appellent ${nomEtudiant} : indiquez le matricule`);
    }
    if (!apprenant && !erreurs.length) {
      erreurs.push(valeurs.matricule ? `apprenant introuvable (matricule ${valeurs.matricule})` : "apprenant introuvable");
    }

    // 2. Son inscription : celle de l'année (et de la formation) indiquées, sinon la plus récente
    const annee = lireAnnee(valeurs.annee);
    const inscriptions = apprenant?.inscriptions ?? [];
    const inscription =
      inscriptions.find(
        (i) =>
          (!annee || i.session.anneeAcademique?.libelle === annee) &&
          (!valeurs.formation || cleTexte(i.session.formation.intitule) === cleTexte(valeurs.formation)),
      ) ??
      inscriptions.find((i) => !annee || i.session.anneeAcademique?.libelle === annee) ??
      (annee ? undefined : inscriptions[0]);
    if (apprenant && !inscription) {
      erreurs.push(annee ? `${apprenant.prenom} ${apprenant.nom} n'est pas inscrit en ${annee}` : "aucune inscription");
    }
    const formation = inscription?.session.formation;
    if (formation && estScolaire(formation.cycle as Cycle)) {
      erreurs.push("notes d'école (trimestres) : à saisir dans Notes, pas par import");
    }

    // 3. La matière (et son UE ou module), créées si elles n'existent pas
    const nomMatiere = (valeurs.matiere ?? "").replace(/\s+/g, " ").trim();
    if (!nomMatiere) erreurs.push("matière manquante");

    // 4. Les notes
    const continu = lireNoteSur20(valeurs.continu);
    const examen = lireNoteSur20(valeurs.examen);
    if (continu === "invalide") remarques.push(`contrôle continu « ${valeurs.continu} » illisible : ignoré`);
    if (examen === "invalide") remarques.push(`examen « ${valeurs.examen} » illisible : ignoré`);
    const cc = continu === "invalide" ? null : continu;
    const ex = examen === "invalide" ? null : examen;

    const ligne: LigneNote = {
      numero,
      etudiant: apprenant ? `${apprenant.prenom} ${apprenant.nom}` : nomEtudiant || valeurs.matricule || "—",
      matiere: nomMatiere || "—",
      continu: cc,
      examen: ex,
      statut: "OK",
      message: null,
    };
    if (erreurs.length || !formation || !inscription) {
      ligne.statut = "ERREUR";
      ligne.message = erreurs.join(", ");
      plan.lignes.push(ligne);
      continue;
    }
    if (cc === null && ex === null) {
      ligne.statut = "DOUBLON";
      ligne.message = "aucune note sur cette ligne";
      plan.lignes.push(ligne);
      continue;
    }

    const sante = estSante(formation.cycle as Cycle);
    const semestre = lireSemestre(valeurs.semestre);
    const nomUe = (valeurs.ue ?? "").replace(/\s+/g, " ").trim();
    const codeUe = (valeurs.codeUe ?? "").trim() || null;

    // UE (LMD) ou module (Santé) : existant (par code puis intitulé) ou à créer
    let ueCle: string | null = null;
    if (nomUe || codeUe) {
      const parCode = codeUe ? ueIds.get(`${formation.id}|code:${cleTexte(codeUe)}`) : undefined;
      const parIntitule = nomUe ? ueIds.get(`${formation.id}|${cleTexte(nomUe)}`) : undefined;
      const idExistant = parCode ?? parIntitule;
      ueCle = idExistant ?? `nouvelle:${formation.id}|${cleTexte(nomUe || codeUe!)}`;
      if (!idExistant && !plan.ues.has(ueCle)) {
        plan.ues.set(ueCle, {
          cle: ueCle,
          formationId: formation.id,
          intitule: (nomUe || codeUe!).slice(0, 120),
          code: codeUe?.slice(0, 20) ?? null,
          semestre,
          sante,
          niveau: formation.niveau,
        });
      }
    }

    // Matière : même formation + même UE + même intitulé, sinon même intitulé, sinon à créer
    const matiereExistante =
      matiereIds.get(`${formation.id}|${ueCle && !ueCle.startsWith("nouvelle:") ? ueCle : "-"}|${cleTexte(nomMatiere)}`) ??
      (ueCle?.startsWith("nouvelle:") ? undefined : matiereIds.get(`${formation.id}|*|${cleTexte(nomMatiere)}`));
    const matiereCle = matiereExistante ?? `nouvelle:${formation.id}|${ueCle ?? "-"}|${cleTexte(nomMatiere)}`;
    if (!matiereExistante && !plan.matieres.has(matiereCle)) {
      plan.matieres.set(matiereCle, {
        cle: matiereCle,
        formationId: formation.id,
        intitule: nomMatiere.slice(0, 120),
        semestre,
        ueCle,
        sante,
      });
    }

    // Évaluations « Contrôle continu » et « Examen » de la session, puis les notes
    let ajoutees = 0;
    let dejaLa = 0;
    for (const [type, valeur] of [["continu", cc], ["examen", ex]] as const) {
      if (valeur === null) continue;
      const evalCle = `${inscription.session.id}|${matiereCle}|${type}`;
      const evaluationId = evaluationIds.get(evalCle);
      if (!evaluationId && !plan.evaluations.has(evalCle)) {
        plan.evaluations.set(evalCle, { cle: evalCle, sessionId: inscription.session.id, matiereCle, type, sante });
      }
      if (evaluationId && verrouillees.has(evaluationId)) {
        remarques.push(`${type === "continu" ? "contrôle continu" : "examen"} verrouillé : non modifié`);
        continue;
      }
      const cleNote = `${evaluationId ?? evalCle}|${inscription.id}`;
      if ((evaluationId && existantes.has(cleNote)) || vues.has(cleNote)) {
        dejaLa += 1;
        continue;
      }
      vues.add(cleNote);
      plan.notes.push({ evaluationCle: evaluationId ?? evalCle, inscriptionId: inscription.id, valeur });
      ajoutees += 1;
    }
    plan.dejaSaisies += dejaLa;
    if (ajoutees === 0) {
      ligne.statut = "DOUBLON";
      ligne.message = remarques.join(" · ") || "notes déjà saisies (conservées)";
    } else {
      if (dejaLa) remarques.push("une note déjà saisie a été conservée");
      ligne.message = remarques.join(" · ") || null;
    }
    plan.lignes.push(ligne);
  }
  return plan;
}

// ─── Lecture commune du fichier envoyé ───

async function lireEnvoi(formData: FormData): Promise<{ erreur: string } | { nomFichier: string; brutes: LigneNoteBrute[]; colonnes: string[] }> {
  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return { erreur: "Choisissez un fichier Excel (.xlsx) ou CSV." };
  if (!/\.(xlsx|csv)$/i.test(fichier.name)) return { erreur: "Format non pris en charge : enregistrez votre fichier en .xlsx ou .csv." };
  if (fichier.size > TAILLE_MAX) return { erreur: "Fichier trop lourd (900 Ko maximum) : découpez-le, par exemple une formation par fichier." };
  let lecture;
  try {
    lecture = await lireFichierNotes(await fichier.arrayBuffer(), fichier.name);
  } catch {
    return { erreur: "Impossible de lire ce fichier. Vérifiez qu'il s'ouvre bien dans Excel." };
  }
  if (lecture.lignes.length === 0) {
    return { erreur: "Aucune colonne reconnue. Colonnes attendues : « Matricule », « Matière », « Contrôle continu », « Examen »…" };
  }
  if (!lecture.colonnes.includes("matiere") || (!lecture.colonnes.includes("continu") && !lecture.colonnes.includes("examen"))) {
    return { erreur: "Il faut au moins une colonne « Matière » et une colonne « Contrôle continu » ou « Examen »." };
  }
  if (lecture.lignes.length > LIGNES_MAX) return { erreur: `Trop de lignes (${LIGNES_MAX} maximum par import).` };
  return { nomFichier: fichier.name, brutes: lecture.lignes, colonnes: lecture.colonnes.map((c) => LIBELLES_CHAMPS_NOTE[c]) };
}

// ─── Étape 1 : analyser (aperçu, rien n'est enregistré) ───

export type EtatAnalyseNotes = {
  erreur: string | null;
  nomFichier: string | null;
  colonnes: string[];
  lignes: LigneNote[]; // erreurs et lignes ignorées en entier, lignes prêtes limitées à AFFICHAGE_MAX
  total: number;
  pretes: number;
  enErreur: number;
  ignorees: number;
  notesACreer: number;
  dejaSaisies: number;
  aCreer: { ues: number; matieres: number; evaluations: number };
};

const ANALYSE_VIDE: EtatAnalyseNotes = {
  erreur: null,
  nomFichier: null,
  colonnes: [],
  lignes: [],
  total: 0,
  pretes: 0,
  enErreur: 0,
  ignorees: 0,
  notesACreer: 0,
  dejaSaisies: 0,
  aCreer: { ues: 0, matieres: 0, evaluations: 0 },
};

export async function analyserFichierNotes(_etat: EtatAnalyseNotes, formData: FormData): Promise<EtatAnalyseNotes> {
  const { db } = await exigerRole("DIRECTEUR");
  const envoi = await lireEnvoi(formData);
  if ("erreur" in envoi) return { ...ANALYSE_VIDE, erreur: envoi.erreur };

  const plan = await planifier(db, envoi.brutes);
  const pretes = plan.lignes.filter((l) => l.statut === "OK");
  return {
    erreur: null,
    nomFichier: envoi.nomFichier,
    colonnes: envoi.colonnes,
    lignes: [...plan.lignes.filter((l) => l.statut !== "OK"), ...pretes.slice(0, AFFICHAGE_MAX)].sort(
      (a, b) => a.numero - b.numero,
    ),
    total: plan.lignes.length,
    pretes: pretes.length,
    enErreur: plan.lignes.filter((l) => l.statut === "ERREUR").length,
    ignorees: plan.lignes.filter((l) => l.statut === "DOUBLON").length,
    notesACreer: plan.notes.length,
    dejaSaisies: plan.dejaSaisies,
    aCreer: { ues: plan.ues.size, matieres: plan.matieres.size, evaluations: plan.evaluations.size },
  };
}

// ─── Étape 2 : importer (le fichier est renvoyé et entièrement revérifié) ───

export type ResultatImportNotes = {
  erreur: string | null;
  notes: number;
  creees: { ues: number; matieres: number; evaluations: number };
};

export async function importerNotes(formData: FormData): Promise<ResultatImportNotes> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const vide = { notes: 0, creees: { ues: 0, matieres: 0, evaluations: 0 } };
  const envoi = await lireEnvoi(formData);
  if ("erreur" in envoi) return { erreur: envoi.erreur, ...vide };

  // Pondération choisie : contrôle continu / examen (50 / 50 par défaut, comme l'ancienne plateforme)
  const poidsContinu = Math.min(100, Math.max(0, Math.round(Number(formData.get("poidsContinu") ?? 50)) || 0));
  const poidsExamen = 100 - poidsContinu;

  const plan = await planifier(db, envoi.brutes);
  if (plan.notes.length === 0) return { erreur: "Aucune nouvelle note à importer.", ...vide };

  const ueIds = new Map(plan.ueIds);
  const matiereIds = new Map(plan.matiereIds);
  const evaluationIds = new Map(plan.evaluationIds);

  try {
    // UE (LMD) ou modules (Santé) manquants
    for (const u of plan.ues.values()) {
      const cree = u.sante
        ? await db.moduleSante.create({
            data: {
              institutId: institut.id,
              formationId: u.formationId,
              intitule: u.intitule,
              code: u.code,
              niveau: u.niveau,
              poidsContinu,
              poidsSynthese: poidsExamen,
            },
          })
        : await db.uniteEnseignement.create({
            data: { institutId: institut.id, formationId: u.formationId, intitule: u.intitule, code: u.code, semestre: u.semestre },
          });
      ueIds.set(u.cle, cree.id);
    }

    // Matières manquantes, rattachées à leur UE ou à leur module
    for (const m of plan.matieres.values()) {
      // En Santé, la matière appartient à un module ; ailleurs, à une UE
      const ueId = m.ueCle ? (ueIds.get(m.ueCle) ?? m.ueCle) : null;
      const sante = m.sante;
      const cree = await db.matiere.create({
        data: {
          institutId: institut.id,
          formationId: m.formationId,
          intitule: m.intitule,
          semestre: m.semestre,
          ...(ueId ? (sante ? { moduleSanteId: ueId } : { ueId }) : {}),
        },
      });
      matiereIds.set(m.cle, cree.id);
    }

    // Évaluations manquantes : « Contrôle continu » et « Examen » de chaque session × matière
    for (const e of plan.evaluations.values()) {
      const matiereId = matiereIds.get(e.matiereCle) ?? e.matiereCle;
      const cree = await db.evaluation.create({
        data: {
          institutId: institut.id,
          sessionId: e.sessionId,
          matiereId,
          intitule: e.type === "continu" ? "Contrôle continu" : "Examen",
          type: e.type === "continu" ? "CONTROLE_CONTINU" : e.sante ? "EXAMEN_SYNTHESE" : "EXAMEN",
          poids: e.type === "continu" ? poidsContinu || 1 : poidsExamen || 1,
          creeParId: membre.id,
        },
      });
      evaluationIds.set(e.cle, cree.id);
    }

    // Les notes, par paquets ; une note déjà présente n'est jamais écrasée
    const donnees = plan.notes.map((n) => ({
      institutId: institut.id,
      evaluationId: evaluationIds.get(n.evaluationCle) ?? n.evaluationCle,
      inscriptionId: n.inscriptionId,
      valeur: n.valeur,
      statut: "NOTEE" as const,
      saisieParId: membre.id,
    }));
    let notes = 0;
    for (let i = 0; i < donnees.length; i += 500) {
      notes += (await db.note.createMany({ data: donnees.slice(i, i + 500), skipDuplicates: true })).count;
    }

    const creees = { ues: plan.ues.size, matieres: plan.matieres.size, evaluations: plan.evaluations.size };
    await tracer(db, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "IMPORT_NOTES",
      entite: "Note",
      entiteId: "import",
      apres: { fichier: envoi.nomFichier, notes, ...creees, poidsContinu },
    });

    revalidatePath("/grades");
    revalidatePath("/courses");
    await flash(`${notes} note${notes > 1 ? "s" : ""} importée${notes > 1 ? "s" : ""}.`);
    return { erreur: null, notes, creees };
  } catch {
    return {
      erreur: "L'import s'est interrompu. Les notes déjà enregistrées sont conservées : relancez l'import, il complétera sans doublon.",
      ...vide,
    };
  }
}
