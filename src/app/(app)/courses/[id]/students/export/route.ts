import ExcelJS from "exceljs";
import { notFound } from "next/navigation";
import { CYCLES, codeNiveau } from "@/lib/lmd";
import { exigerRole } from "@/lib/tenant";
import { PEDAGOGIE } from "@/lib/roles";

const dateFr = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Africa/Dakar",
});

function nomFichier(nom: string) {
  const slug = nom
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `inscrits-${slug || "formation"}.xlsx`;
}

export async function GET(_request: Request, { params }: RouteContext<"/courses/[id]/students/export">) {
  const { institut, db } = await exigerRole(...PEDAGOGIE);
  const { id } = await params;
  const formation = await db.formation.findFirst({
    where: { id },
    select: { intitule: true, cycle: true, niveau: true },
  });

  if (!formation) {
    notFound();
  }

  const inscriptions = await db.inscription.findMany({
    where: { statut: "ACTIVE", session: { formationId: id } },
    orderBy: [
      { apprenant: { nom: "asc" } },
      { apprenant: { prenom: "asc" } },
      { session: { nom: "asc" } },
    ],
    select: {
      date: true,
      type: true,
      session: {
        select: {
          nom: true,
          anneeAcademique: { select: { libelle: true } },
        },
      },
      apprenant: {
        select: {
          matricule: true,
          prenom: true,
          nom: true,
          sexe: true,
          telephone: true,
          email: true,
          dateNaissance: true,
          tuteurNom: true,
          tuteurTelephone: true,
        },
      },
    },
  });

  const classeur = new ExcelJS.Workbook();
  classeur.creator = "Kalaas";
  const feuille = classeur.addWorksheet("Inscrits", {
    views: [{ state: "frozen", ySplit: 5 }],
  });

  feuille.addRow([institut.nom]).font = { bold: true, size: 14 };
  const niveau = codeNiveau(formation.cycle, formation.niveau);
  feuille
    .addRow(
      [`${formation.intitule} · ${CYCLES[formation.cycle].label}`, niveau].filter(Boolean).join(" · "),
    )
    .font = { bold: true, size: 12 };
  feuille.addRow([
    `${inscriptions.length} inscription${inscriptions.length > 1 ? "s" : ""} active${inscriptions.length > 1 ? "s" : ""}`,
  ]);
  feuille.addRow([]);

  const entete = feuille.addRow([
    "N°",
    "Matricule",
    "Prénom",
    "Nom",
    "Sexe",
    "Téléphone",
    "E-mail",
    "Date de naissance",
    "Session / classe",
    "Année académique",
    "Date d'inscription",
    "Type d'inscription",
    "Nom du tuteur",
    "Téléphone du tuteur",
  ]);
  entete.font = { bold: true, color: { argb: "FFFFFFFF" } };
  entete.eachCell((cellule) => {
    cellule.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0D1B2A" } };
  });

  for (const [index, inscription] of inscriptions.entries()) {
    const apprenant = inscription.apprenant;
    feuille.addRow([
      index + 1,
      apprenant.matricule ?? "",
      apprenant.prenom,
      apprenant.nom,
      apprenant.sexe === "F" ? "Féminin" : apprenant.sexe === "M" ? "Masculin" : "",
      apprenant.telephone,
      apprenant.email ?? "",
      apprenant.dateNaissance ? dateFr.format(apprenant.dateNaissance) : "",
      inscription.session.nom,
      inscription.session.anneeAcademique?.libelle ?? "",
      dateFr.format(inscription.date),
      inscription.type === "REINSCRIPTION"
        ? "Réinscription"
        : inscription.type === "REDOUBLEMENT"
          ? "Redoublement"
          : "Nouvelle inscription",
      apprenant.tuteurNom ?? "",
      apprenant.tuteurTelephone ?? "",
    ]);
  }

  feuille.autoFilter = { from: "A5", to: "N5" };
  feuille.columns = [
    { width: 7 },
    { width: 20 },
    { width: 22 },
    { width: 22 },
    { width: 14 },
    { width: 19 },
    { width: 32 },
    { width: 20 },
    { width: 28 },
    { width: 20 },
    { width: 20 },
    { width: 23 },
    { width: 26 },
    { width: 23 },
  ];

  const contenu = await classeur.xlsx.writeBuffer();
  return new Response(new Uint8Array(contenu as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomFichier(formation.intitule)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
