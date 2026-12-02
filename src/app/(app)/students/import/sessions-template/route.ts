import ExcelJS from "exceljs";
import { exigerRole } from "@/lib/tenant";

// Modèle Excel pour importer des sessions, avec la liste des formations et années de l'établissement
export async function GET() {
  const { db } = await exigerRole("DIRECTEUR");

  const [formations, annees] = await Promise.all([
    db.formation.findMany({ where: { active: true }, orderBy: { intitule: "asc" }, select: { intitule: true, cycle: true } }),
    db.anneeAcademique.findMany({ where: { archiveLe: null }, orderBy: { dateDebut: "desc" }, select: { libelle: true } }),
  ]);

  const classeur = new ExcelJS.Workbook();
  classeur.creator = "Kalaas";

  const feuille = classeur.addWorksheet("Sessions");
  feuille.columns = [
    { header: "Formation", key: "formation", width: 42 },
    { header: "Nom de la session", key: "nom", width: 30 },
    { header: "Année académique", key: "annee", width: 18 },
    { header: "Début", key: "debut", width: 14 },
    { header: "Fin", key: "fin", width: 14 },
    { header: "Capacité", key: "capacite", width: 10 },
    { header: "Horaires", key: "horaires", width: 20 },
  ];
  // Exemple pré-rempli avec une vraie formation de l'établissement si possible
  const exemple = formations.find((f) => f.cycle !== "FORMATION_COURTE") ?? formations[0];
  feuille.addRow({
    formation: exemple?.intitule ?? "Licence Informatique de gestion — L1",
    nom: "Promotion 2026-2027",
    annee: annees[0]?.libelle ?? "2026-2027",
    debut: "09/11/2026",
    fin: "30/08/2027",
    capacite: 40,
    horaires: "Lun-Ven 8h-13h",
  });

  const entete = feuille.getRow(1);
  entete.font = { bold: true, color: { argb: "FFFFFFFF" } };
  entete.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1B2A" } };
  feuille.views = [{ state: "frozen", ySplit: 1 }];
  for (const col of ["debut", "fin", "annee"]) feuille.getColumn(col).numFmt = "@";

  // Les noms exacts à recopier dans la colonne « Formation »
  const liste = classeur.addWorksheet("Formations et années");
  liste.columns = [{ header: "Formations (à recopier)", width: 50 }, { header: "Années académiques", width: 22 }];
  liste.getRow(1).font = { bold: true };
  for (let i = 0; i < Math.max(formations.length, annees.length); i++) {
    liste.addRow([formations[i]?.intitule ?? "", annees[i]?.libelle ?? ""]);
  }

  const aide = classeur.addWorksheet("Aide");
  aide.columns = [{ width: 22 }, { width: 90 }];
  [
    ["Colonne", "Comment la remplir"],
    ["Formation", "Obligatoire. Intitulé exact d'une formation déjà créée dans Kalaas (voir l'onglet « Formations et années »)."],
    ["Nom de la session", "Obligatoire. Ex. « Promotion 2026-2027 », « Cohorte 9 », « 6e A »."],
    ["Année académique", "Obligatoire sauf pour une formation courte. Format 2026-2027. L'année doit exister dans Paramètres."],
    ["Début, Fin", "Obligatoires. Format JJ/MM/AAAA (ex. 09/11/2026). Une session déjà terminée est acceptée (historique)."],
    ["Capacité", "Facultatif. Nombre de places (1 à 500)."],
    ["Horaires", "Facultatif. Ex. « Lun-Ven 8h-13h »."],
    ["", "Supprimez la ligne d'exemple avant l'import. Une session qui existe déjà (même formation, même nom) est ignorée."],
  ].forEach((l, i) => {
    const ligne = aide.addRow(l);
    if (i === 0) ligne.font = { bold: true };
  });

  const tampon = await classeur.xlsx.writeBuffer();
  return new Response(tampon, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modele-import-sessions-kalaas.xlsx"',
    },
  });
}
