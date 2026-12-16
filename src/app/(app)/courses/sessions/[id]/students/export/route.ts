import ExcelJS from "exceljs";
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
  return `inscrits-${slug || "session"}.xlsx`;
}

export async function GET(_request: Request, { params }: RouteContext<"/courses/sessions/[id]/students/export">) {
  const { institut, db } = await exigerRole(...PEDAGOGIE);
  const { id } = await params;
  const session = await db.session.findFirst({
    where: { id },
    select: {
      nom: true,
      formation: { select: { intitule: true } },
      anneeAcademique: { select: { libelle: true } },
    },
  });

  if (!session) {
    return new Response("Session introuvable", { status: 404 });
  }

  const inscriptions = await db.inscription.findMany({
    where: { sessionId: id, statut: "ACTIVE" },
    orderBy: [{ apprenant: { nom: "asc" } }, { apprenant: { prenom: "asc" } }],
    select: {
      date: true,
      type: true,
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
  feuille.addRow([`${session.formation.intitule} · ${session.nom}`]).font = { bold: true, size: 12 };
  feuille.addRow([
    [session.anneeAcademique?.libelle, `${inscriptions.length} inscription${inscriptions.length > 1 ? "s" : ""} active${inscriptions.length > 1 ? "s" : ""}`]
      .filter(Boolean)
      .join(" · "),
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

  feuille.autoFilter = { from: "A5", to: "L5" };
  feuille.columns = [
    { width: 7 },
    { width: 20 },
    { width: 22 },
    { width: 22 },
    { width: 14 },
    { width: 19 },
    { width: 32 },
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
      "Content-Disposition": `attachment; filename="${nomFichier(session.nom)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
