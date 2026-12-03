"use server";

import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import { estLmd, estSante, type Cycle } from "@/lib/lmd";
import { cleTexte } from "@/lib/import-sessions";
import { lireSemestre } from "@/lib/import-notes";
import {
  LIBELLES_CHAMPS_PROGRAMME,
  lireEntierPositif,
  lireFichierProgramme,
  type LigneProgrammeBrute,
} from "@/lib/import-programme";

const TAILLE_MAX = 900 * 1024;
const LIGNES_MAX = 5000;
const AFFICHAGE_MAX = 300;

type Db = Awaited<ReturnType<typeof exigerRole>>["db"];

export type LigneProgramme = {
  numero: number;
  formation: string;
  ue: string;
  matiere: string;
  statut: "OK" | "ERREUR" | "DOUBLON";
  message: string | null;
};

// UE (LMD, BTS) ou module (Santé) : à créer, ou existant à compléter
type Unite = {
  cle: string;
  id: string | null; // null = à créer
  sante: boolean;
  formationId: string;
  intitule: string;
  code: string | null;
  credits: number | null;
  semestre: number | null;
  niveau: number | null;
  complements: { code?: string; credits?: number; semestre?: number }; // champs vides à remplir
};

type MatiereImport = {
  cle: string;
  id: string | null;
  formationId: string;
  uniteCle: string | null;
  sante: boolean;
  intitule: string;
  code: string | null;
  coefficient: number | null;
  credits: number | null;
  semestre: number | null;
  volumeHoraire: number | null;
  complements: {
    code?: string;
    coefficient?: number;
    credits?: number;
    semestre?: number;
    volumeHoraire?: number;
    rattacher?: boolean; // matière sans UE/module : la rattacher
  };
};

type Plan = { lignes: LigneProgramme[]; unites: Map<string, Unite>; matieres: Map<string, MatiereImport> };

async function planifier(db: Db, brutes: LigneProgrammeBrute[]): Promise<Plan> {
  const [formations, ues, modules, matieres] = await Promise.all([
    db.formation.findMany({ where: { active: true }, select: { id: true, intitule: true, cycle: true, niveau: true } }),
    db.uniteEnseignement.findMany({ select: { id: true, formationId: true, intitule: true, code: true, credits: true, semestre: true } }),
    db.moduleSante.findMany({ select: { id: true, formationId: true, intitule: true, code: true, credits: true } }),
    db.matiere.findMany({
      where: { active: true },
      select: {
        id: true,
        formationId: true,
        intitule: true,
        code: true,
        coefficient: true,
        credits: true,
        semestre: true,
        volumeHoraire: true,
        ueId: true,
        moduleSanteId: true,
      },
    }),
  ]);

  const formationParNom = new Map(formations.map((f) => [cleTexte(f.intitule), f]));
  // Unités existantes, retrouvées par code puis par intitulé (dans leur formation)
  const uniteExistante = new Map<string, { id: string; intitule: string; code: string | null; credits: number | null; semestre: number | null }>();
  for (const u of [...ues, ...modules.map((m) => ({ ...m, semestre: null }))]) {
    uniteExistante.set(`${u.formationId}|${cleTexte(u.intitule)}`, u);
    if (u.code) uniteExistante.set(`${u.formationId}|code:${cleTexte(u.code)}`, u);
  }
  const matiereParUnite = new Map(matieres.map((m) => [`${m.formationId}|${m.ueId ?? m.moduleSanteId ?? "-"}|${cleTexte(m.intitule)}`, m]));
  const matiereSansUnite = new Map(
    matieres.filter((m) => !m.ueId && !m.moduleSanteId).map((m) => [`${m.formationId}|${cleTexte(m.intitule)}`, m]),
  );

  const plan: Plan = { lignes: [], unites: new Map(), matieres: new Map() };

  for (const { numero, valeurs } of brutes) {
    const nomsFormations = (valeurs.formation ?? "").split("|").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
    const nomUe = (valeurs.ue ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    const codeUe = (valeurs.codeUe ?? "").trim().slice(0, 20) || null;
    const nomMatiere = (valeurs.matiere ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    const codeMatiere = (valeurs.codeMatiere ?? "").trim().slice(0, 20) || null;
    const semestre = lireSemestre(valeurs.semestre);
    const creditsUe = lireEntierPositif(valeurs.creditsUe, 60);
    const coefficient = lireEntierPositif(valeurs.coefficient, 100);
    const creditsMatiere = lireEntierPositif(valeurs.creditsMatiere, 60);
    const volumeHoraire = lireEntierPositif(valeurs.volumeHoraire, 2000);

    const ligne: LigneProgramme = {
      numero,
      formation: nomsFormations.join(" | ") || "—",
      ue: [codeUe, nomUe].filter(Boolean).join(" · ") || "—",
      matiere: nomMatiere || "—",
      statut: "OK",
      message: null,
    };

    const trouvees = nomsFormations.map((nom) => ({ nom, f: formationParNom.get(cleTexte(nom)) }));
    const absentes = trouvees.filter((t) => !t.f).map((t) => t.nom);
    const erreurs: string[] = [];
    if (nomsFormations.length === 0) erreurs.push("formation manquante");
    else if (absentes.length === nomsFormations.length) erreurs.push(`formation « ${absentes.join(" », « ")} » introuvable`);
    if (!nomUe && !codeUe && !nomMatiere) erreurs.push("ni UE ni matière sur cette ligne");
    if (erreurs.length) {
      ligne.statut = "ERREUR";
      ligne.message = erreurs.join(", ");
      plan.lignes.push(ligne);
      continue;
    }

    const actions: string[] = [];
    if (absentes.length) actions.push(`formation « ${absentes.join(" », « ")} » introuvable : ignorée`);

    for (const { f } of trouvees) {
      if (!f) continue;
      const sante = estSante(f.cycle as Cycle);
      const avecUnites = sante || estLmd(f.cycle as Cycle);

      // 1. L'UE ou le module
      let uniteCle: string | null = null;
      if (avecUnites && (nomUe || codeUe)) {
        const existante =
          (codeUe && uniteExistante.get(`${f.id}|code:${cleTexte(codeUe)}`)) ||
          (nomUe && uniteExistante.get(`${f.id}|${cleTexte(nomUe)}`)) ||
          null;
        uniteCle = existante ? existante.id : `nouvelle:${f.id}|${cleTexte(nomUe || codeUe!)}`;
        if (!plan.unites.has(uniteCle)) {
          const complements: Unite["complements"] = {};
          if (existante) {
            if (!existante.code && codeUe) complements.code = codeUe;
            if (existante.credits === null && creditsUe !== null) complements.credits = creditsUe;
            if (!sante && existante.semestre === null && semestre !== null) complements.semestre = semestre;
          }
          plan.unites.set(uniteCle, {
            cle: uniteCle,
            id: existante?.id ?? null,
            sante,
            formationId: f.id,
            intitule: existante?.intitule ?? (nomUe || codeUe!),
            code: codeUe,
            credits: creditsUe,
            semestre: sante ? null : semestre,
            niveau: f.niveau,
            complements,
          });
          if (!existante) actions.push(`${sante ? "module" : "UE"} créé${sante ? "" : "e"}`);
          else if (Object.keys(complements).length) actions.push(`${sante ? "module" : "UE"} complété${sante ? "" : "e"}`);
        }
      }

      // 2. La matière : même UE + même intitulé, sinon même intitulé sans UE (rattachée), sinon à créer
      if (nomMatiere) {
        const uniteId = uniteCle && !uniteCle.startsWith("nouvelle:") ? uniteCle : null;
        const existante =
          (uniteId ? matiereParUnite.get(`${f.id}|${uniteId}|${cleTexte(nomMatiere)}`) : undefined) ??
          (!uniteCle ? matiereParUnite.get(`${f.id}|-|${cleTexte(nomMatiere)}`) : undefined) ??
          matiereSansUnite.get(`${f.id}|${cleTexte(nomMatiere)}`);
        const cle = existante ? existante.id : `nouvelle:${f.id}|${uniteCle ?? "-"}|${cleTexte(nomMatiere)}`;
        if (!plan.matieres.has(cle)) {
          const complements: MatiereImport["complements"] = {};
          if (existante) {
            if (!existante.code && codeMatiere) complements.code = codeMatiere;
            if (existante.coefficient === null && coefficient !== null) complements.coefficient = coefficient;
            if (existante.credits === null && creditsMatiere !== null) complements.credits = creditsMatiere;
            if (existante.semestre === null && semestre !== null) complements.semestre = semestre;
            if (existante.volumeHoraire === null && volumeHoraire !== null) complements.volumeHoraire = volumeHoraire;
            if (!existante.ueId && !existante.moduleSanteId && uniteCle) complements.rattacher = true;
          }
          plan.matieres.set(cle, {
            cle,
            id: existante?.id ?? null,
            formationId: f.id,
            uniteCle,
            sante,
            intitule: nomMatiere,
            code: codeMatiere,
            coefficient,
            credits: creditsMatiere,
            semestre,
            volumeHoraire,
            complements,
          });
          if (!existante) actions.push("matière créée");
          else if (Object.keys(complements).length) actions.push("matière complétée");
        }
      }
    }

    const utiles = actions.filter((a) => !a.endsWith("ignorée"));
    if (utiles.length === 0) {
      ligne.statut = "DOUBLON";
      ligne.message = actions.join(" · ") || "déjà à jour";
    } else {
      ligne.message = actions.join(" · ");
    }
    plan.lignes.push(ligne);
  }
  return plan;
}

async function lireEnvoi(
  formData: FormData,
): Promise<{ erreur: string } | { nomFichier: string; brutes: LigneProgrammeBrute[]; colonnes: string[] }> {
  const fichier = formData.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) return { erreur: "Choisissez un fichier Excel (.xlsx) ou CSV." };
  if (!/\.(xlsx|csv)$/i.test(fichier.name)) return { erreur: "Format non pris en charge : enregistrez votre fichier en .xlsx ou .csv." };
  if (fichier.size > TAILLE_MAX) return { erreur: "Fichier trop lourd (900 Ko maximum) : découpez-le." };
  let lecture;
  try {
    lecture = await lireFichierProgramme(await fichier.arrayBuffer(), fichier.name);
  } catch {
    return { erreur: "Impossible de lire ce fichier. Vérifiez qu'il s'ouvre bien dans Excel." };
  }
  if (lecture.lignes.length === 0 || !lecture.colonnes.includes("formation")) {
    return { erreur: "Colonnes non reconnues. Il faut au moins « Formation » et « UE » ou « Matière »." };
  }
  if (lecture.lignes.length > LIGNES_MAX) return { erreur: `Trop de lignes (${LIGNES_MAX} maximum par import).` };
  return { nomFichier: fichier.name, brutes: lecture.lignes, colonnes: lecture.colonnes.map((c) => LIBELLES_CHAMPS_PROGRAMME[c]) };
}

// ─── Étape 1 : analyser (aperçu, rien n'est enregistré) ───

export type EtatAnalyseProgramme = {
  erreur: string | null;
  nomFichier: string | null;
  colonnes: string[];
  lignes: LigneProgramme[];
  total: number;
  pretes: number;
  enErreur: number;
  ignorees: number;
  aCreer: { unites: number; matieres: number };
  aCompleter: { unites: number; matieres: number };
};

const ANALYSE_VIDE: EtatAnalyseProgramme = {
  erreur: null,
  nomFichier: null,
  colonnes: [],
  lignes: [],
  total: 0,
  pretes: 0,
  enErreur: 0,
  ignorees: 0,
  aCreer: { unites: 0, matieres: 0 },
  aCompleter: { unites: 0, matieres: 0 },
};

function compter(plan: Plan) {
  const u = [...plan.unites.values()];
  const m = [...plan.matieres.values()];
  return {
    aCreer: { unites: u.filter((x) => !x.id).length, matieres: m.filter((x) => !x.id).length },
    aCompleter: {
      unites: u.filter((x) => x.id && Object.keys(x.complements).length).length,
      matieres: m.filter((x) => x.id && Object.keys(x.complements).length).length,
    },
  };
}

export async function analyserFichierProgramme(_etat: EtatAnalyseProgramme, formData: FormData): Promise<EtatAnalyseProgramme> {
  const { db } = await exigerRole("DIRECTEUR");
  const envoi = await lireEnvoi(formData);
  if ("erreur" in envoi) return { ...ANALYSE_VIDE, erreur: envoi.erreur };

  const plan = await planifier(db, envoi.brutes);
  const pretes = plan.lignes.filter((l) => l.statut === "OK");
  return {
    erreur: null,
    nomFichier: envoi.nomFichier,
    colonnes: envoi.colonnes,
    lignes: [...plan.lignes.filter((l) => l.statut !== "OK"), ...pretes.slice(0, AFFICHAGE_MAX)].sort((a, b) => a.numero - b.numero),
    total: plan.lignes.length,
    pretes: pretes.length,
    enErreur: plan.lignes.filter((l) => l.statut === "ERREUR").length,
    ignorees: plan.lignes.filter((l) => l.statut === "DOUBLON").length,
    ...compter(plan),
  };
}

// ─── Étape 2 : importer (le fichier est renvoyé et entièrement revérifié) ───

export type ResultatImportProgramme = {
  erreur: string | null;
  creees: { unites: number; matieres: number };
  completees: { unites: number; matieres: number };
};

export async function importerProgramme(formData: FormData): Promise<ResultatImportProgramme> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const vide = { creees: { unites: 0, matieres: 0 }, completees: { unites: 0, matieres: 0 } };
  const envoi = await lireEnvoi(formData);
  if ("erreur" in envoi) return { erreur: envoi.erreur, ...vide };

  // Santé : pondération des modules créés (contrôle continu / synthèse)
  const poidsContinu = Math.min(100, Math.max(0, Math.round(Number(formData.get("poidsContinu") ?? 50)) || 0));

  const plan = await planifier(db, envoi.brutes);
  const { aCreer, aCompleter } = compter(plan);
  if (aCreer.unites + aCreer.matieres + aCompleter.unites + aCompleter.matieres === 0) {
    return { erreur: "Rien à créer ni à compléter : le programme est déjà à jour.", ...vide };
  }

  const uniteIds = new Map<string, string>();
  try {
    for (const u of plan.unites.values()) {
      if (u.id) {
        uniteIds.set(u.cle, u.id);
        if (Object.keys(u.complements).length) {
          if (u.sante) {
            const { code, credits } = u.complements;
            await db.moduleSante.update({ where: { id: u.id }, data: { code, credits } });
          } else {
            await db.uniteEnseignement.update({ where: { id: u.id }, data: u.complements });
          }
        }
        continue;
      }
      const cree = u.sante
        ? await db.moduleSante.create({
            data: {
              institutId: institut.id,
              formationId: u.formationId,
              intitule: u.intitule,
              code: u.code,
              credits: u.credits,
              niveau: u.niveau,
              poidsContinu,
              poidsSynthese: 100 - poidsContinu,
            },
          })
        : await db.uniteEnseignement.create({
            data: {
              institutId: institut.id,
              formationId: u.formationId,
              intitule: u.intitule,
              code: u.code,
              credits: u.credits,
              semestre: u.semestre,
            },
          });
      uniteIds.set(u.cle, cree.id);
    }

    for (const m of plan.matieres.values()) {
      const uniteId = m.uniteCle ? (uniteIds.get(m.uniteCle) ?? null) : null;
      const rattachement = uniteId ? (m.sante ? { moduleSanteId: uniteId } : { ueId: uniteId }) : {};
      if (m.id) {
        const { rattacher, ...champs } = m.complements;
        if (Object.keys(m.complements).length) {
          await db.matiere.update({ where: { id: m.id }, data: { ...champs, ...(rattacher ? rattachement : {}) } });
        }
        continue;
      }
      await db.matiere.create({
        data: {
          institutId: institut.id,
          formationId: m.formationId,
          intitule: m.intitule,
          code: m.code,
          coefficient: m.coefficient,
          credits: m.credits,
          semestre: m.semestre,
          volumeHoraire: m.volumeHoraire,
          ...rattachement,
        },
      });
    }
  } catch {
    return {
      erreur: "L'import s'est interrompu. Ce qui a été créé est conservé : relancez l'import, il complétera sans doublon.",
      ...vide,
    };
  }

  await tracer(db, {
    institutId: institut.id,
    auteurId: membre.utilisateurId,
    action: "IMPORT_PROGRAMME",
    entite: "Matiere",
    entiteId: "import",
    apres: { fichier: envoi.nomFichier, creees: aCreer, completees: aCompleter },
  });

  revalidatePath("/courses");
  revalidatePath("/grades");
  await flash(`Programme importé : ${aCreer.unites} UE/modules et ${aCreer.matieres} matières créés.`);
  return { erreur: null, creees: aCreer, completees: aCompleter };
}
