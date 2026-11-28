import { Document, Image as PdfImage, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate } from "@/lib/format";
import type { EnTeteReleve, ModuleSanteResultat, Releve } from "@/lib/notes-donnees";
import { formatNote } from "@/lib/notes";

const NAVY = "#0D1B2A";
const GOLD = "#C4A35A";
const BORDURE = "#BFC4C9";
const GRIS = "#59636E";
const VERT = "#1F7A4D";
const ROUGE = "#B42318";

const styles = StyleSheet.create({
  page: { paddingTop: 26, paddingHorizontal: 28, paddingBottom: 40, fontFamily: "Helvetica", fontSize: 8, color: NAVY },
  entete: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1.5, borderBottomColor: NAVY, paddingBottom: 8 },
  logo: { width: 48, height: 48, objectFit: "contain", marginRight: 10 },
  enteteCentre: { flex: 1, textAlign: "center" },
  ministere: { fontSize: 7.5, fontFamily: "Helvetica-Bold" },
  titre: { fontSize: 15, fontFamily: "Helvetica-Bold", marginTop: 5, textAlign: "center" },
  sousTitre: { fontSize: 8, textAlign: "center", marginTop: 3, color: GRIS },
  identite: { flexDirection: "row", marginTop: 9, borderWidth: 1, borderColor: BORDURE },
  identiteCol: { flex: 1, padding: 6 },
  label: { fontSize: 6.5, color: GRIS, fontFamily: "Helvetica-Bold" },
  valeur: { fontSize: 9, fontFamily: "Helvetica-Bold", marginTop: 2 },
  tableHeader: { flexDirection: "row", backgroundColor: NAVY, color: "#FFFFFF", marginTop: 10 },
  tableRow: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: BORDURE, minHeight: 22, alignItems: "center" },
  moduleRow: { flexDirection: "row", backgroundColor: "#ECEFF2", borderBottomWidth: 0.5, borderColor: BORDURE, minHeight: 20, alignItems: "center" },
  moduleName: { width: "25%", paddingHorizontal: 4, fontFamily: "Helvetica-Bold" },
  matiereName: { width: "25%", paddingLeft: 12, paddingRight: 4 },
  coef: { width: "8%", textAlign: "center" },
  continu: { width: "10%", textAlign: "center" },
  synthese: { width: "10%", textAlign: "center" },
  moyenne: { width: "10%", textAlign: "center" },
  credits: { width: "7%", textAlign: "center" },
  resultat: { width: "10%", textAlign: "center", fontSize: 7 },
  headCell: { fontSize: 6.5, textAlign: "center", fontFamily: "Helvetica-Bold", paddingVertical: 4 },
  bilan: { flexDirection: "row", marginTop: 10, borderWidth: 1, borderColor: GOLD },
  bilanCase: { flex: 1, padding: 7, borderRightWidth: 0.5, borderRightColor: GOLD },
  chiffre: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 2 },
  signatures: { flexDirection: "row", justifyContent: "space-between", marginTop: 18 },
  cachetZone: { width: 180 },
  cachetImage: { width: 170, height: 58, objectFit: "contain", marginTop: 4 },
  pied: { position: "absolute", bottom: 18, left: 28, right: 28, borderTopWidth: 0.5, borderTopColor: BORDURE, paddingTop: 4, flexDirection: "row", justifyContent: "space-between", fontSize: 6.5, color: GRIS },
});

export type ReleveSantePdfProps = {
  etablissement: {
    nom: string;
    coordonnees: string;
    mentions: string;
    ville: string | null;
    logo: string | null;
    signature: string | null;
  };
  enTete: EnTeteReleve;
  modules: ModuleSanteResultat[];
  releves: Releve[];
  definitif: boolean;
  dateEdition: Date;
};

export default function ReleveSantePdf({
  etablissement,
  enTete,
  modules,
  releves,
  definitif,
  dateEdition,
}: ReleveSantePdfProps) {
  return (
    <Document title={`Relevé de notes Santé - ${enTete.classe}`} author={etablissement.nom} creator="Kalaas">
      {releves.map((releve) => {
        const resultatsModules = modules.map((module) => ({
          module,
          resultat: releve.ligne.modulesSante[module.id],
        }));
        const creditsAcquis = resultatsModules
          .filter(({ resultat }) => resultat?.valide)
          .reduce((total, { module }) => total + (module.credits ?? 0), 0);
        const creditsTotal = resultatsModules.reduce((total, { module }) => total + (module.credits ?? 0), 0);
        const valide = definitif && resultatsModules.length > 0 && resultatsModules.every(({ resultat }) => resultat?.valide);

        return (
          <Page key={releve.inscriptionId} size="A4" orientation="landscape" style={styles.page}>
            <View style={styles.entete}>
              {etablissement.logo ? <PdfImage src={etablissement.logo} style={styles.logo} /> : null}
              <View style={styles.enteteCentre}>
                <Text style={styles.ministere}>{etablissement.nom.toUpperCase()}</Text>
                <Text style={styles.sousTitre}>{etablissement.coordonnees}</Text>
                <Text style={styles.titre}>RELEVÉ DE NOTES DE COHORTE</Text>
                <Text style={styles.sousTitre}>Formation santé · {enTete.formation}</Text>
              </View>
            </View>

            <View style={styles.identite}>
              <View style={styles.identiteCol}>
                <Text style={styles.label}>ÉTUDIANT(E)</Text>
                <Text style={styles.valeur}>{releve.apprenant.nom}</Text>
                {releve.apprenant.matricule ? <Text>{releve.apprenant.matricule}</Text> : null}
              </View>
              <View style={styles.identiteCol}>
                <Text style={styles.label}>COHORTE / NIVEAU</Text>
                <Text style={styles.valeur}>{enTete.niveau ?? enTete.classe}</Text>
                <Text>{enTete.anneeAcademique ?? ""}</Text>
              </View>
              <View style={styles.identiteCol}>
                <Text style={styles.label}>RÉFÉRENCE</Text>
                <Text style={styles.valeur}>RN-SANTE-{releve.apprenant.matricule ?? releve.inscriptionId.slice(-8).toUpperCase()}</Text>
              </View>
            </View>

            <View style={styles.tableHeader}>
              <Text style={[styles.moduleName, styles.headCell]}>MODULE</Text>
              <Text style={[styles.matiereName, styles.headCell]}>MATIÈRE / ECUE</Text>
              <Text style={[styles.coef, styles.headCell]}>COEF.</Text>
              <Text style={[styles.continu, styles.headCell]}>CONTRÔLE CONTINU</Text>
              <Text style={[styles.synthese, styles.headCell]}>EXAMEN DE SYNTHÈSE</Text>
              <Text style={[styles.moyenne, styles.headCell]}>MOY. /20</Text>
              <Text style={[styles.credits, styles.headCell]}>CRÉDITS</Text>
              <Text style={[styles.resultat, styles.headCell]}>RÉSULTAT</Text>
            </View>

            {resultatsModules.map(({ module, resultat }) => (
              <View key={module.id}>
                <View style={styles.moduleRow}>
                  <Text style={styles.moduleName}>{module.code ? `${module.code} · ` : ""}{module.intitule}</Text>
                  <Text style={[styles.matiereName, { fontFamily: "Helvetica-Bold" }]}>Moyenne du module</Text>
                  <Text style={styles.coef}>—</Text>
                  <Text style={styles.continu}>{formatNote(resultat?.moyenneContinu ?? null)}</Text>
                  <Text style={styles.synthese}>{formatNote(resultat?.moyenneSynthese ?? null)}</Text>
                  <Text style={[styles.moyenne, { fontFamily: "Helvetica-Bold", color: resultat?.valide ? VERT : resultat?.valide === false ? ROUGE : NAVY }]}>
                    {formatNote(resultat?.moyenne ?? null)}
                  </Text>
                  <Text style={styles.credits}>{module.credits ?? "—"}</Text>
                  <Text style={[styles.resultat, { color: resultat?.valide ? VERT : resultat?.valide === false ? ROUGE : NAVY }]}>
                    {!definitif || !resultat?.complete ? "PROVISOIRE" : resultat.valide ? "VALIDÉ" : "NON VALIDÉ"}
                  </Text>
                </View>
                {module.matieres.map((matiere) => {
                  const moyenne = releve.ligne.moyennes[matiere.id]?.moyenne ?? null;
                  return (
                    <View key={matiere.id} style={styles.tableRow}>
                      <Text style={styles.moduleName} />
                      <Text style={styles.matiereName}>{matiere.intitule}</Text>
                      <Text style={styles.coef}>{matiere.coefficient ?? 1}</Text>
                      <Text style={styles.continu}>—</Text>
                      <Text style={styles.synthese}>—</Text>
                      <Text style={styles.moyenne}>{formatNote(moyenne)}</Text>
                      <Text style={styles.credits}>—</Text>
                      <Text style={styles.resultat}>{moyenne === null ? "—" : moyenne >= module.seuilValidation ? "VALIDÉE" : "AJOURNÉE"}</Text>
                    </View>
                  );
                })}
              </View>
            ))}

            <View style={styles.bilan}>
              <View style={styles.bilanCase}>
                <Text style={styles.label}>VALIDATION DE COHORTE</Text>
                <Text style={[styles.chiffre, { color: valide ? VERT : ROUGE }]}>
                  {!definitif ? "PROVISOIRE" : valide ? "ADMIS(E)" : "SESSION DE RATTRAPAGE"}
                </Text>
              </View>
              <View style={styles.bilanCase}>
                <Text style={styles.label}>CRÉDITS ACQUIS</Text>
                <Text style={styles.chiffre}>{creditsAcquis} / {creditsTotal || "—"}</Text>
              </View>
              <View style={[styles.bilanCase, { borderRightWidth: 0 }]}>
                <Text style={styles.label}>ÉDITION</Text>
                <Text style={styles.chiffre}>{formatDate(dateEdition)}</Text>
              </View>
            </View>

            <View style={styles.signatures}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>DIRECTEUR DES ÉTUDES</Text>
                {etablissement.signature ? (
                  <PdfImage src={etablissement.signature} style={styles.cachetImage} />
                ) : (
                  <View style={{ width: 180, height: 58, borderWidth: 1, borderStyle: "dashed", borderColor: BORDURE, marginTop: 4 }} />
                )}
              </View>
              <View style={{ width: 220 }}>
                <Text style={styles.label}>OBSERVATIONS</Text>
                <Text style={{ marginTop: 6 }}>Fait à {etablissement.ville ?? "................"}</Text>
                <Text style={{ marginTop: 4 }}>Le Directeur des études</Text>
              </View>
            </View>

            <View style={styles.pied} fixed>
              <Text>{etablissement.nom} · Document officiel</Text>
              <Text>Toute rature ou surcharge annule ce relevé</Text>
            </View>
          </Page>
        );
      })}
    </Document>
  );
}
