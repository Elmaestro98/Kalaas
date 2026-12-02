import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate, formatNombre } from "@/lib/format";
import { LABEL_MODE } from "@/lib/paiements";
import type { GroupeEffectifs, LigneEvolution, RapportMois, SituationImpayes } from "@/lib/rapports-donnees";

// Les polices intégrées aux PDF ne connaissent ni l'espace fine insécable ni le signe moins typographique :
// on écrit la valeur absolue avec des espaces simples, et le signe « - » à part.
function fcfa(n: number): string {
  return `${n < 0 ? "- " : ""}${formatNombre(Math.abs(n)).replace(/[  ]/g, " ")} FCFA`;
}

function part(montant: number, total: number): string {
  return total > 0 ? `${Math.round((montant / total) * 100)} %` : "-";
}

const formateurMois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

// Couleurs du design system Kalaas
const NAVY = "#0D1B2A";
const GOLD = "#C4A35A";
const GOLD_700 = "#7A5F22";
const IVOIRE = "#F7F5F0";
const BORDURE = "#E4DFD3";
const GRIS = "#5B6675";
const VERT = "#1F7A4D";
const ROUGE = "#B42318";

const styles = StyleSheet.create({
  page: { paddingTop: 40, paddingHorizontal: 40, paddingBottom: 60, fontFamily: "Helvetica", fontSize: 9.5, color: NAVY },
  entete: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 2,
    borderBottomColor: GOLD,
    paddingBottom: 12,
  },
  etablissement: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  petit: { fontSize: 8, color: GRIS, marginTop: 2 },
  surtitre: { fontSize: 8, color: GOLD_700, fontFamily: "Helvetica-Bold", letterSpacing: 1, textAlign: "right" },
  titreMois: { fontSize: 13, fontFamily: "Helvetica-Bold", textAlign: "right", marginTop: 2, textTransform: "capitalize" },
  droite: { textAlign: "right" },
  chiffres: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  carte: { width: "31.8%", backgroundColor: IVOIRE, borderRadius: 3, padding: 9 },
  carteSolde: { width: "31.8%", backgroundColor: NAVY, borderRadius: 3, padding: 9 },
  label: { fontSize: 7.5, color: GRIS, fontFamily: "Helvetica-Bold", letterSpacing: 0.8 },
  valeur: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 3 },
  section: { marginTop: 18 },
  titreSection: { fontSize: 11, fontFamily: "Helvetica-Bold", marginBottom: 6 },
  sousTitre: { fontSize: 9, fontFamily: "Helvetica-Bold", marginTop: 8, marginBottom: 2, color: GOLD_700 },
  ligneTitre: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: NAVY, paddingBottom: 3 },
  ligne: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: BORDURE, paddingVertical: 4 },
  ligneTotal: { flexDirection: "row", paddingVertical: 4 },
  entetes: { fontSize: 7.5, color: GRIS, fontFamily: "Helvetica-Bold" },
  col: { flex: 1, textAlign: "right" },
  colLarge: { flex: 3 },
  gras: { fontFamily: "Helvetica-Bold" },
  vide: { color: GRIS, fontStyle: "italic" },
  note: { marginTop: 14, fontSize: 7.5, color: GRIS },
  pied: {
    position: "absolute",
    bottom: 24,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: BORDURE,
    paddingTop: 6,
    fontSize: 7.5,
    color: GRIS,
  },
});

export type RapportMensuelPdfProps = {
  debutMois: Date;
  rapport: RapportMois;
  impayes: SituationImpayes;
  historique: LigneEvolution[];
  effectifs: GroupeEffectifs[];
  etablissement: { nom: string; coordonnees: string; mentions: string };
  editeLe: Date;
  editePar: string;
};

function Carte({ label, valeur, detail, couleur }: { label: string; valeur: string; detail?: string; couleur?: string }) {
  return (
    <View style={styles.carte}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.valeur, couleur ? { color: couleur } : {}]}>{valeur}</Text>
      {detail ? <Text style={styles.petit}>{detail}</Text> : null}
    </View>
  );
}

export default function RapportMensuelPdf({
  debutMois,
  rapport: r,
  impayes,
  historique,
  effectifs,
  etablissement,
  editeLe,
  editePar,
}: RapportMensuelPdfProps) {
  const libelleMois = formateurMois.format(debutMois);
  const sorties = r.paieVersee + r.depenses;

  return (
    <Document title={`Rapport ${libelleMois}`} author={etablissement.nom} creator="Kalaas">
      <Page size="A4" style={styles.page}>
        <View style={styles.entete}>
          <View style={{ maxWidth: 300 }}>
            <Text style={styles.etablissement}>{etablissement.nom}</Text>
            {etablissement.coordonnees ? <Text style={styles.petit}>{etablissement.coordonnees}</Text> : null}
            {etablissement.mentions ? <Text style={styles.petit}>{etablissement.mentions}</Text> : null}
          </View>
          <View>
            <Text style={styles.surtitre}>RAPPORT FINANCIER</Text>
            <Text style={styles.titreMois}>{libelleMois}</Text>
          </View>
        </View>

        {/* Chiffres clés */}
        <View style={styles.chiffres}>
          <Carte
            label="ENCAISSÉ"
            valeur={fcfa(r.encaisse)}
            couleur={VERT}
            detail={`${r.nbPaiements} paiement${r.nbPaiements > 1 ? "s" : ""}${r.annule > 0 ? ` - ${fcfa(r.annule)} annulés` : ""}`}
          />
          <Carte
            label="PAIE DES VACATAIRES VERSÉE"
            valeur={fcfa(r.paieVersee)}
            detail={`${r.nbBulletins} bulletin${r.nbBulletins > 1 ? "s" : ""}${r.paieAPayer > 0 ? ` - ${fcfa(r.paieAPayer)} à payer` : ""}`}
          />
          <Carte label="DÉPENSES" valeur={fcfa(r.depenses)} />
          <View style={styles.carteSolde}>
            <Text style={[styles.label, { color: "#FFFFFFB3" }]}>SOLDE DU MOIS</Text>
            <Text style={[styles.valeur, { color: r.solde < 0 ? "#F97066" : GOLD }]}>{fcfa(r.solde)}</Text>
            <Text style={[styles.petit, { color: "#FFFFFFB3" }]}>encaissé - paie - dépenses</Text>
          </View>
          <Carte
            label="RESTE À RECOUVRER (À CE JOUR)"
            valeur={fcfa(impayes.resteARecouvrer)}
            detail={`dont ${fcfa(impayes.enRetard)} en retard`}
          />
          <Carte
            label="APPRENANTS EN RETARD"
            valeur={String(impayes.apprenantsEnRetard)}
            couleur={impayes.apprenantsEnRetard > 0 ? ROUGE : undefined}
          />
        </View>

        {/* Encaissements par moyen de paiement */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.titreSection}>Encaissements par moyen de paiement</Text>
          <View style={styles.ligneTitre}>
            <Text style={[styles.colLarge, styles.entetes]}>Moyen</Text>
            <Text style={[styles.col, styles.entetes]}>Nombre</Text>
            <Text style={[styles.col, styles.entetes]}>Part</Text>
            <Text style={[styles.col, styles.entetes]}>Montant</Text>
          </View>
          {r.parMode.map((m) => (
            <View key={m.mode} style={styles.ligne}>
              <Text style={styles.colLarge}>{LABEL_MODE[m.mode]}</Text>
              <Text style={styles.col}>{m.nombre}</Text>
              <Text style={styles.col}>{part(m.montant, r.encaisse)}</Text>
              <Text style={styles.col}>{fcfa(m.montant)}</Text>
            </View>
          ))}
          <View style={styles.ligneTotal}>
            <Text style={[styles.colLarge, styles.gras]}>Total</Text>
            <Text style={[styles.col, styles.gras]}>{r.nbPaiements}</Text>
            <Text style={styles.col} />
            <Text style={[styles.col, styles.gras]}>{fcfa(r.encaisse)}</Text>
          </View>
        </View>

        {/* Encaissements par formation */}
        <View style={styles.section}>
          <Text style={styles.titreSection}>Encaissements par formation</Text>
          {r.parFormation.length === 0 ? (
            <Text style={styles.vide}>Aucun encaissement ce mois-ci.</Text>
          ) : (
            <>
              <View style={styles.ligneTitre}>
                <Text style={[styles.colLarge, styles.entetes]}>Formation</Text>
                <Text style={[styles.col, styles.entetes]}>Part</Text>
                <Text style={[styles.col, styles.entetes]}>Montant</Text>
              </View>
              {r.parFormation.map((f) => (
                <View key={f.formation} style={styles.ligne} wrap={false}>
                  <Text style={styles.colLarge}>{f.formation}</Text>
                  <Text style={styles.col}>{part(f.montant, r.encaisse)}</Text>
                  <Text style={styles.col}>{fcfa(f.montant)}</Text>
                </View>
              ))}
            </>
          )}
        </View>

        {/* Sorties d'argent */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.titreSection}>Sorties d&apos;argent</Text>
          <View style={styles.ligneTitre}>
            <Text style={[styles.colLarge, styles.entetes]}>Catégorie</Text>
            <Text style={[styles.col, styles.entetes]}>Part</Text>
            <Text style={[styles.col, styles.entetes]}>Montant</Text>
          </View>
          <View style={styles.ligne}>
            <Text style={styles.colLarge}>Paie des vacataires</Text>
            <Text style={styles.col}>{part(r.paieVersee, sorties)}</Text>
            <Text style={styles.col}>{fcfa(r.paieVersee)}</Text>
          </View>
          {r.parCategorie.map((c) => (
            <View key={c.categorie} style={styles.ligne}>
              <Text style={styles.colLarge}>{c.label}</Text>
              <Text style={styles.col}>{part(c.montant, sorties)}</Text>
              <Text style={styles.col}>{fcfa(c.montant)}</Text>
            </View>
          ))}
          <View style={styles.ligneTotal}>
            <Text style={[styles.colLarge, styles.gras]}>Total</Text>
            <Text style={styles.col} />
            <Text style={[styles.col, styles.gras]}>{fcfa(sorties)}</Text>
          </View>
        </View>

        {/* Les 6 derniers mois */}
        <View style={styles.section} wrap={false}>
          <Text style={styles.titreSection}>Les 6 derniers mois</Text>
          <View style={styles.ligneTitre}>
            <Text style={[styles.col, styles.entetes, { textAlign: "left" }]}>Mois</Text>
            <Text style={[styles.col, styles.entetes]}>Encaissé</Text>
            <Text style={[styles.col, styles.entetes]}>Paie versée</Text>
            <Text style={[styles.col, styles.entetes]}>Dépenses</Text>
            <Text style={[styles.col, styles.entetes]}>Solde</Text>
          </View>
          {historique.map((l) => (
            <View key={l.cle} style={styles.ligne}>
              <Text style={[styles.col, { textAlign: "left", textTransform: "capitalize" }]}>
                {formateurMois.format(l.debut)}
              </Text>
              <Text style={styles.col}>{fcfa(l.encaisse)}</Text>
              <Text style={styles.col}>{fcfa(l.paie)}</Text>
              <Text style={styles.col}>{fcfa(l.depenses)}</Text>
              <Text style={[styles.col, styles.gras, l.solde < 0 ? { color: ROUGE } : {}]}>{fcfa(l.solde)}</Text>
            </View>
          ))}
        </View>

        {/* Inscriptions par formation */}
        <View style={styles.section}>
          <Text style={styles.titreSection}>Inscriptions par formation</Text>
          <Text style={styles.petit}>
            En cours : inscriptions actives à ce jour. Ce mois : inscriptions enregistrées pendant le mois (dont
            réinscriptions et redoublements).
          </Text>
          {effectifs.length === 0 ? (
            <Text style={[styles.vide, { marginTop: 6 }]}>Aucune inscription en cours.</Text>
          ) : (
            effectifs.map((g) => (
              <View key={g.annee}>
                <Text style={styles.sousTitre}>
                  {g.annee}
                  {g.enCours ? " (en cours)" : ""}
                </Text>
                <View style={styles.ligneTitre}>
                  <Text style={[styles.colLarge, styles.entetes]}>Formation</Text>
                  <Text style={[styles.col, styles.entetes, { textAlign: "left" }]}>Niveau</Text>
                  <Text style={[styles.col, styles.entetes]}>En cours</Text>
                  <Text style={[styles.col, styles.entetes]}>Ce mois</Text>
                </View>
                {g.lignes.map((l) => (
                  <View key={l.formationId} style={styles.ligne} wrap={false}>
                    <Text style={styles.colLarge}>
                      {l.formation} <Text style={{ color: GRIS, fontSize: 7.5 }}>{l.cycle}</Text>
                    </Text>
                    <Text style={[styles.col, { textAlign: "left" }]}>{l.niveau || "-"}</Text>
                    <Text style={[styles.col, styles.gras]}>{l.actifs}</Text>
                    <Text style={styles.col}>
                      {l.nouvelles}
                      {l.dontReinscriptions > 0 ? ` (dont ${l.dontReinscriptions} réinscr.)` : ""}
                    </Text>
                  </View>
                ))}
                <View style={styles.ligneTotal} wrap={false}>
                  <Text style={[styles.colLarge, styles.gras]}>Total</Text>
                  <Text style={styles.col} />
                  <Text style={[styles.col, styles.gras]}>{g.actifs}</Text>
                  <Text style={[styles.col, styles.gras]}>{g.nouvelles}</Text>
                </View>
              </View>
            ))
          )}
        </View>

        <Text style={styles.note}>
          Les paiements et dépenses annulés ne sont pas comptés. La paie est comptée le mois où elle a été versée, les
          dépenses à leur date. Le reste à recouvrer et les inscriptions en cours sont calculés à la date d&apos;édition.
        </Text>

        <View style={styles.pied} fixed>
          <Text>
            Édité le {formatDate(editeLe)} par {editePar} - Kalaas
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
