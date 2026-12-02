import ExcelJS from "exceljs";
import { exigerRole } from "@/lib/tenant";
import { CYCLES, ORDRE_CYCLES } from "@/lib/lmd";

// Modèle Excel pour importer des formations, avec la liste des types et de leurs niveaux
export async function GET() {
  await exigerRole("DIRECTEUR");

  const classeur = new ExcelJS.Workbook();
  classeur.creator = "Kalaas";

  const feuille = classeur.addWorksheet("Formations");
  feuille.columns = [
    { header: "Type", key: "type", width: 18 },
    { header: "Filière", key: "filiere", width: 28 },
    { header: "Niveau", key: "niveau", width: 12 },
    { header: "Intitulé", key: "intitule", width: 34 },
    { header: "Frais d'inscription", key: "inscription", width: 18 },
    { header: "Nombre de mensualités", key: "nb", width: 22 },
    { header: "Montant mensualité", key: "mensualite", width: 18 },
    { header: "Durée (mois)", key: "duree", width: 12 },
  ];
  feuille.addRow({ type: "Licence", filiere: "Informatique de gestion", niveau: "L1", inscription: 80000, nb: 9, mensualite: 45000, duree: 10 });
  feuille.addRow({ type: "Santé", filiere: "Infirmier d'État", niveau: "Cohorte 1", inscription: 80000, nb: 9, mensualite: 45000, duree: 10 });
  feuille.addRow({ type: "BTS", filiere: "Comptabilité et Gestion", niveau: "1re année", inscription: 80000, nb: 9, mensualite: 40000, duree: 10 });
  feuille.addRow({ type: "Formation courte", intitule: "Vente en pharmacie", inscription: 50000, nb: 10, mensualite: 20000, duree: 10 });

  const entete = feuille.getRow(1);
  entete.font = { bold: true, color: { argb: "FFFFFFFF" } };
  entete.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1B2A" } };
  feuille.views = [{ state: "frozen", ySplit: 1 }];

  // Types acceptés et leurs niveaux
  const types = classeur.addWorksheet("Types et niveaux");
  types.columns = [{ header: "Type", width: 20 }, { header: "Niveaux possibles", width: 70 }];
  types.getRow(1).font = { bold: true };
  for (const cycle of ORDRE_CYCLES) {
    types.addRow([CYCLES[cycle].label, CYCLES[cycle].niveaux.join(", ") || "— (pas de niveau : remplir l'intitulé)"]);
  }

  const aide = classeur.addWorksheet("Aide");
  aide.columns = [{ width: 24 }, { width: 90 }];
  [
    ["Colonne", "Comment la remplir"],
    ["Type", "Obligatoire : Licence, Master, Doctorat, BTS, Santé, Formation courte, Préscolaire, Élémentaire, Moyen, Secondaire."],
    ["Filière", "Obligatoire pour Licence, Master, Doctorat, BTS et Santé. Série facultative au lycée."],
    ["Niveau", "Obligatoire sauf formation courte : L1, M2, 1re année, Cohorte 3, CM1… (voir l'onglet « Types et niveaux »)."],
    ["Intitulé", "Uniquement pour une formation courte. Sinon Kalaas le construit : « Santé Infirmier d'État — Cohorte 1 »."],
    ["Frais d'inscription", "En FCFA, sans espace ni virgule. 0 si aucun."],
    ["Nombre de mensualités", "Obligatoire (1 à 36)."],
    ["Montant mensualité", "En FCFA. Ou bien une colonne « Scolarité » avec le total hors inscription."],
    ["Durée (mois)", "Facultatif : 10 mois par défaut pour un niveau, sinon le nombre de mensualités."],
    ["", "Supprimez les lignes d'exemple avant l'import. Une formation qui existe déjà est ignorée."],
  ].forEach((l, i) => {
    const ligne = aide.addRow(l);
    if (i === 0) ligne.font = { bold: true };
  });

  const tampon = await classeur.xlsx.writeBuffer();
  return new Response(tampon, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modele-import-formations-kalaas.xlsx"',
    },
  });
}
