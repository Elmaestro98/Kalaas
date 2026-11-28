import { Circle, Document, Image as PdfImage, Line, Page, Path, Rect, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";

const NAVY = "#0D1B2A";
const GOLD = "#C4A35A";
const GOLD_LIGHT = "#F5EEDC";
const IVOIRE = "#F7F5F0";
const BORDURE = "#D8D3C7";
const GRIS = "#5B6675";
const VERT = "#1F7A4D";
const BLEU = "#2F5B8A";

const styles = StyleSheet.create({
  page: { paddingTop: 34, paddingHorizontal: 42, paddingBottom: 48, fontFamily: "Helvetica", fontSize: 9, lineHeight: 1.45, color: NAVY },
  cover: { backgroundColor: NAVY, padding: 48, justifyContent: "space-between" },
  coverLogo: { width: 74, height: 74, objectFit: "contain", marginBottom: 26 },
  coverKicker: { color: GOLD, fontSize: 9, fontFamily: "Helvetica-Bold", letterSpacing: 1.5 },
  coverTitle: { color: "#FFFFFF", fontSize: 30, fontFamily: "Helvetica-Bold", marginTop: 10 },
  coverSubtitle: { color: "#D9DEE5", fontSize: 12, marginTop: 12, maxWidth: 390, lineHeight: 1.5 },
  coverMeta: { color: "#FFFFFF", fontSize: 8.5, borderTopWidth: 1, borderTopColor: "#425064", paddingTop: 12 },
  entete: { flexDirection: "row", alignItems: "center", marginBottom: 16, paddingBottom: 8, borderBottomWidth: 1.5, borderBottomColor: GOLD },
  enteteLogo: { width: 32, height: 32, objectFit: "contain", marginRight: 8 },
  enteteMarque: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  enteteSection: { marginLeft: "auto", fontSize: 7.5, color: GOLD, fontFamily: "Helvetica-Bold", letterSpacing: 0.8 },
  h1: { fontSize: 20, fontFamily: "Helvetica-Bold", marginBottom: 10 },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 5, color: NAVY },
  h3: { fontSize: 9.5, fontFamily: "Helvetica-Bold", marginTop: 8, marginBottom: 3 },
  p: { marginBottom: 6, textAlign: "justify" },
  petit: { fontSize: 7.5, color: GRIS },
  muted: { color: GRIS },
  strong: { fontFamily: "Helvetica-Bold" },
  code: { fontFamily: "Courier", fontSize: 8.2, backgroundColor: IVOIRE, padding: 5 },
  bullet: { flexDirection: "row", marginBottom: 4, paddingLeft: 4 },
  bulletPoint: { width: 12, color: GOLD, fontFamily: "Helvetica-Bold" },
  bulletText: { flex: 1 },
  numbered: { flexDirection: "row", marginBottom: 7, alignItems: "flex-start" },
  number: { width: 22, height: 22, borderRadius: 11, backgroundColor: NAVY, color: "#FFFFFF", textAlign: "center", paddingTop: 5, marginRight: 8, fontFamily: "Helvetica-Bold" },
  numberedText: { flex: 1, paddingTop: 2 },
  callout: { backgroundColor: GOLD_LIGHT, borderLeftWidth: 3, borderLeftColor: GOLD, padding: 8, marginVertical: 7 },
  success: { backgroundColor: "#EDF7F1", borderLeftWidth: 3, borderLeftColor: VERT, padding: 8, marginVertical: 7 },
  info: { backgroundColor: "#EDF3F8", borderLeftWidth: 3, borderLeftColor: BLEU, padding: 8, marginVertical: 7 },
  warning: { backgroundColor: "#FFF4E5", borderLeftWidth: 3, borderLeftColor: "#C47A18", padding: 8, marginVertical: 7 },
  table: { borderWidth: 1, borderColor: BORDURE, marginTop: 6 },
  tableHeader: { flexDirection: "row", backgroundColor: NAVY, color: "#FFFFFF", minHeight: 25, alignItems: "center" },
  tableRow: { flexDirection: "row", borderTopWidth: 0.5, borderTopColor: BORDURE, minHeight: 24, alignItems: "center" },
  tableRowAlt: { flexDirection: "row", borderTopWidth: 0.5, borderTopColor: BORDURE, minHeight: 24, alignItems: "center", backgroundColor: IVOIRE },
  th: { fontFamily: "Helvetica-Bold", fontSize: 7.5, padding: 5 },
  td: { fontSize: 7.5, padding: 5 },
  col1: { width: "24%" },
  col2: { width: "76%" },
  colRole: { width: "20%" },
  colAccess: { width: "80%" },
  colStep: { width: "18%" },
  colAction: { width: "82%" },
  tocRow: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: BORDURE, paddingVertical: 7 },
  tocNum: { width: 30, color: GOLD, fontFamily: "Helvetica-Bold" },
  tocTitle: { flex: 1, fontFamily: "Helvetica-Bold" },
  tocPage: { width: 30, textAlign: "right", color: GRIS },
  cards: { flexDirection: "row", gap: 8, marginTop: 8 },
  card: { flex: 1, borderWidth: 1, borderColor: BORDURE, borderRadius: 4, padding: 8, backgroundColor: "#FFFFFF" },
  cardTitle: { fontFamily: "Helvetica-Bold", fontSize: 9.5, marginBottom: 4 },
  cardText: { fontSize: 7.5, color: GRIS },
  footer: { position: "absolute", left: 42, right: 42, bottom: 18, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.5, borderTopColor: BORDURE, paddingTop: 5, fontSize: 7, color: GRIS },
  pageNumber: { fontFamily: "Helvetica-Bold" },
  sectionIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: GOLD_LIGHT, alignItems: "center", justifyContent: "center", marginRight: 9 },
  sectionIconSvg: { width: 15, height: 15 },
  iconBadge: { width: 34, height: 34, borderRadius: 17, backgroundColor: GOLD_LIGHT, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  roleTableName: { width: "21%" },
  roleTableAccess: { width: "79%" },
});

export type GuideUtilisationPdfProps = {
  logo: string | null;
  dateEdition: Date;
};

function IconeSection({ type }: { type: string }) {
  const stroke = NAVY;
  const elements = (() => {
    switch (type) {
      case "Paramétrage":
      case "Sécurité":
        return (
          <>
            <Circle cx="12" cy="12" r="3" stroke={stroke} strokeWidth="1.6" fill="none" />
            <Path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" stroke={stroke} strokeWidth="1.6" fill="none" />
          </>
        );
      case "Formations":
      case "Présences":
        return (
          <>
            <Path d="M3 6l9-4 9 4-9 4-9-4zM7 9v5c0 2 3 3.5 5 3.5s5-1.5 5-3.5V9" stroke={stroke} strokeWidth="1.6" fill="none" />
          </>
        );
      case "Apprenants":
      case "Espace apprenant":
        return (
          <>
            <Circle cx="12" cy="8" r="3" stroke={stroke} strokeWidth="1.6" fill="none" />
            <Path d="M5 20c.8-4 3.1-6 7-6s6.2 2 7 6" stroke={stroke} strokeWidth="1.6" fill="none" />
          </>
        );
      case "Caisse":
        return (
          <>
            <Rect x="3" y="7" width="18" height="12" rx="2" stroke={stroke} strokeWidth="1.6" fill="none" />
            <Path d="M7 7V5h10v2M7 12h10M10 15h4" stroke={stroke} strokeWidth="1.6" fill="none" />
          </>
        );
      case "Équipe":
        return (
          <>
            <Circle cx="9" cy="8" r="3" stroke={stroke} strokeWidth="1.6" fill="none" />
            <Circle cx="17" cy="9" r="2" stroke={stroke} strokeWidth="1.6" fill="none" />
            <Path d="M3 20c.6-4 2.6-6 6-6s5.4 2 6 6M15 14c3.4 0 5.2 1.7 6 4" stroke={stroke} strokeWidth="1.6" fill="none" />
          </>
        );
      case "Notes":
      case "Relevés":
        return (
          <>
            <Rect x="4" y="3" width="16" height="18" rx="2" stroke={stroke} strokeWidth="1.6" fill="none" />
            <Line x1="8" y1="8" x2="16" y2="8" stroke={stroke} strokeWidth="1.6" />
            <Line x1="8" y1="12" x2="16" y2="12" stroke={stroke} strokeWidth="1.6" />
            <Path d="M8 16l2 2 4-4" stroke={stroke} strokeWidth="1.6" fill="none" />
          </>
        );
      default:
        return (
          <>
            <Circle cx="12" cy="12" r="9" stroke={stroke} strokeWidth="1.6" fill="none" />
            <Path d="M12 7v6l4 2" stroke={stroke} strokeWidth="1.6" fill="none" />
          </>
        );
    }
  })();
  return <Svg viewBox="0 0 24 24" style={styles.sectionIconSvg}>{elements}</Svg>;
}

function Entete({ logo, section }: { logo: string | null; section: string }) {
  return (
    <View style={styles.entete}>
      {logo ? <PdfImage src={logo} style={styles.enteteLogo} /> : <View style={styles.sectionIcon}><IconeSection type={section} /></View>}
      <Text style={styles.enteteMarque}>Kalaas.</Text>
      <Text style={styles.enteteSection}>{section.toUpperCase()}</Text>
    </View>
  );
}

function Bullet({ children }: { children: string }) {
  return (
    <View style={styles.bullet}>
      <Text style={styles.bulletPoint}>•</Text>
      <Text style={styles.bulletText}>{children}</Text>
    </View>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: string }) {
  return (
    <View style={styles.numbered}>
      <Text style={styles.number}>{number}</Text>
      <View style={styles.numberedText}>
        <Text style={styles.strong}>{title}</Text>
        <Text style={styles.p}>{children}</Text>
      </View>
    </View>
  );
}

function Footer({ logo, dateEdition }: { logo: string | null; dateEdition: Date }) {
  void logo;
  return (
    <View style={styles.footer} fixed>
      <Text>Guide d’utilisation Kalaas · Édition du {dateEdition.toLocaleDateString("fr-FR")}</Text>
      <Text style={styles.pageNumber} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
  );
}

export default function GuideUtilisationPdf({ logo, dateEdition }: GuideUtilisationPdfProps) {
  return (
    <Document title="Guide d’utilisation Kalaas" author="Kalaas" subject="Guide utilisateur de la plateforme Kalaas" creator="Kalaas">
      <Page size="A4" style={[styles.page, styles.cover]}>
        {logo ? <PdfImage src={logo} style={styles.coverLogo} /> : null}
        <View>
          <Text style={styles.coverKicker}>DOCUMENTATION UTILISATEUR</Text>
          <Text style={styles.coverTitle}>Guide d’utilisation{"\n"}de la plateforme Kalaas</Text>
          <Text style={styles.coverSubtitle}>
            Paramétrage, inscriptions, paiements, présences, notes, attestations, communications et espace apprenant.
          </Text>
        </View>
        <View>
          <Text style={styles.coverMeta}>Version 1.0 · Édition du {dateEdition.toLocaleDateString("fr-FR")}</Text>
          <Text style={[styles.coverMeta, { borderTopWidth: 0, marginTop: 4 }]}>Destiné aux directions, caissiers, formateurs et apprenants</Text>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Sommaire" />
        <Text style={styles.h1}>Sommaire</Text>
        {[
          ["01", "Présentation et premiers accès", "3"],
          ["02", "Paramétrer l’établissement", "4"],
          ["03", "Créer les formations et sessions", "5"],
          ["04", "Inscrire les apprenants", "6"],
          ["05", "Gérer les paiements et relances", "7"],
          ["06", "Planifier les cours et présences", "8"],
          ["07", "Gérer les équipes et professeurs", "9"],
          ["08", "Saisir les notes et verrouiller les évaluations", "10"],
          ["09", "Relevés LMD et Santé", "11"],
          ["10", "Espace apprenant et PWA", "12"],
          ["11", "Sécurité et bonnes pratiques", "13"],
        ].map((row) => (
          <View key={row[0]} style={styles.tocRow}>
            <Text style={styles.tocNum}>{row[0]}</Text>
            <Text style={styles.tocTitle}>{row[1]}</Text>
            <Text style={styles.tocPage}>{row[2]}</Text>
          </View>
        ))}
        <View style={styles.info}>
          <Text style={styles.strong}>Conseil de prise en main</Text>
          <Text>Commencez par configurer l’établissement, les formations, une année académique puis une première cohorte. Ajoutez ensuite les apprenants et leurs échéanciers.</Text>
        </View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Premiers accès" />
        <Text style={styles.h1}>01. Présentation et premiers accès</Text>
        <Text style={styles.p}>Kalaas centralise la gestion administrative d’un établissement : catalogue pédagogique, apprenants, paiements, emplois du temps, présences, notes, documents et suivi par rôle.</Text>
        <View style={styles.cards}>
          <View style={styles.card}><Text style={styles.cardTitle}>Direction</Text><Text style={styles.cardText}>Pilotage complet : paramétrage, équipe, résultats, caisse et documents.</Text></View>
          <View style={styles.card}><Text style={styles.cardTitle}>Caissier</Text><Text style={styles.cardText}>Encaissements, reçus, impayés, clôtures et consultation autorisée.</Text></View>
          <View style={styles.card}><Text style={styles.cardTitle}>Formateur</Text><Text style={styles.cardText}>Emploi du temps, appels, notes de ses matières et heures.</Text></View>
        </View>
        <Text style={styles.h2}>Matrice des accès essentiels</Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, styles.roleTableName]}>Rôle</Text>
            <Text style={[styles.th, styles.roleTableAccess]}>Accès principaux</Text>
          </View>
          {[
            ["DIRECTEUR", "Paramètres, formations, inscriptions, paiements, équipe, présences, notes, documents et pilotage."],
            ["CAISSIER", "Paiements, reçus, impayés, clôtures de caisse et consultation des fiches nécessaires."],
            ["FORMATEUR", "Ses cours, ses appels, ses matières, ses notes et son suivi d’heures."],
          ].map((row, i) => (
            <View key={row[0]} style={i % 2 ? styles.tableRowAlt : styles.tableRow}>
              <Text style={[styles.td, styles.roleTableName, styles.strong]}>{row[0]}</Text>
              <Text style={[styles.td, styles.roleTableAccess]}>{row[1]}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.h2}>Se connecter</Text>
        <Step number={1} title="Ouvrez la connexion" children="Accédez à Kalaas depuis une adresse HTTPS avec un navigateur récent. Utilisez le bouton « Se connecter »." />
        <Step number={2} title="Choisissez le compte" children="Connectez-vous avec le compte de l’organisation correspondant à votre établissement." />
        <Step number={3} title="Vérifiez votre rôle" children="Le menu affiché dépend du rôle attribué : Directeur, Caissier ou Formateur." />
        <View style={styles.warning}>
          <Text style={styles.strong}>Sécurité</Text>
          <Text>Ne partagez jamais votre compte. Pour retirer une personne, utilisez l’équipe puis « retirer l’accès », plutôt que de modifier son mot de passe.</Text>
        </View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Paramétrage" />
        <Text style={styles.h1}>02. Paramétrer l’établissement</Text>
        <Text style={styles.p}>Menu recommandé : <Text style={styles.strong}>Paramètres</Text>. La direction renseigne les informations utilisées dans les documents officiels.</Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, styles.col1]}>Élément</Text>
            <Text style={[styles.th, styles.col2]}>Utilisation</Text>
          </View>
          {[
            ["Profil", "Nom, adresse, ville, téléphone, NINEA et RCCM."],
            ["Logo", "Image de l’établissement affichée sur les documents PDF."],
            ["Signature / cachet", "Signature du Directeur des études ou zone de cachet."],
            ["Préfixes", "Matricules apprenants et numérotation des reçus."],
            ["Année académique", "Dates, année en cours et périodes scolaires."],
            ["Caisse", "Fond initial, plafonds de dépenses et règles de clôture."],
          ].map((row, i) => (
            <View key={row[0]} style={i % 2 ? styles.tableRowAlt : styles.tableRow}>
              <Text style={[styles.td, styles.col1, styles.strong]}>{row[0]}</Text>
              <Text style={[styles.td, styles.col2]}>{row[1]}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.h2}>Procédure</Text>
        <Bullet>Renseignez les coordonnées avec une orthographe officielle stable.</Bullet>
        <Bullet>Utilisez une image JPEG ou PNG nette, avec fond clair si possible.</Bullet>
        <Bullet>Vérifiez l’année académique active avant toute inscription.</Bullet>
        <Bullet>Configurez les frais par formation et non directement sur chaque apprenant.</Bullet>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Formations" />
        <Text style={styles.h1}>03. Créer les formations et sessions</Text>
        <Text style={styles.p}>Une <Text style={styles.strong}>formation</Text> décrit un niveau ou une offre pédagogique. Une <Text style={styles.strong}>session</Text>, une classe ou une cohorte accueille les apprenants pour une période donnée.</Text>
        <Text style={styles.h2}>Types disponibles</Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}><Text style={[styles.th, styles.col1]}>Type</Text><Text style={[styles.th, styles.col2]}>Organisation</Text></View>
          {[
            ["Formation courte", "Une offre, puis une ou plusieurs sessions."],
            ["Licence / Master / Doctorat", "Filière, niveau, année académique et UE."],
            ["Santé", "Spécialité, niveau/cohorte, modules et matières/ECUE."],
            ["École", "Niveau, série facultative et périodes/trimestres."],
          ].map((row, i) => (
            <View key={row[0]} style={i % 2 ? styles.tableRowAlt : styles.tableRow}>
              <Text style={[styles.td, styles.col1, styles.strong]}>{row[0]}</Text><Text style={[styles.td, styles.col2]}>{row[1]}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.h2}>Créer une formation</Text>
        <Step number={1} title="Choisissez le type" children="Dans Formations → Nouvelle formation, sélectionnez Court, LMD, Santé ou École." />
        <Step number={2} title="Définissez le programme" children="Saisissez la filière/spécialité, le niveau, le tarif, la durée et les mensualités." />
        <Step number={3} title="Ajoutez le programme" children="Pour Santé, créez les modules puis rattachez les matières. Pour LMD, créez les UE et leurs matières." />
        <Step number={4} title="Ouvrez une session" children="Renseignez les dates, la capacité, le formateur responsable et l’année académique." />
        <View style={styles.success}><Text style={styles.strong}>Bon ordre</Text><Text>Formation → Programme → Session → Inscription.</Text></View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Apprenants" />
        <Text style={styles.h1}>04. Inscrire les apprenants</Text>
        <Step number={1} title="Ouvrez l’inscription" children="Menu Apprenants → Nouvelle inscription ou depuis une session existante." />
        <Step number={2} title="Identifiez l’apprenant" children="Sélectionnez un dossier existant ou créez une nouvelle fiche avec identité, contact et photo facultative." />
        <Step number={3} title="Choisissez la session" children="Sélectionnez la formation, le niveau, l’année académique et la classe/cohorte." />
        <Step number={4} title="Validez les frais" children="Le système reprend les tarifs configurés et crée automatiquement les échéances." />
        <Step number={5} title="Traitez les remises" children="Indiquez le type de remise, sa valeur et son motif pour garder une trace." />
        <Text style={styles.h2}>Réinscription et redoublement</Text>
        <Bullet>Réinscription : passage au niveau suivant après une décision favorable.</Bullet>
        <Bullet>Redoublement : inscription au même niveau pour une nouvelle année.</Bullet>
        <Bullet>Import : utilisez le modèle Excel/CSV, vérifiez l’aperçu et les doublons avant validation.</Bullet>
        <View style={styles.warning}>
          <Text style={styles.strong}>Contrôle avant validation</Text>
          <Text>Vérifiez le matricule, la session, le tuteur et le montant des échéances. Une facture doit être justifiée par une fiche apprenant complète.</Text>
        </View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Caisse" />
        <Text style={styles.h1}>05. Gérer les paiements et relances</Text>
        <Text style={styles.h2}>Enregistrer un paiement</Text>
        <Step number={1} title="Ouvrez Paiements → Nouveau" children="Sélectionnez l’apprenant et vérifiez son reste à payer." />
        <Step number={2} title="Choisissez le mode" children="Espèces, Wave, Orange Money ou virement. Saisissez une référence lorsqu’elle existe." />
        <Step number={3} title="Confirmez" children="Le paiement peut être réparti sur plusieurs échéances. Un reçu numéroté est généré." />
        <Text style={styles.h2}>Clôture de caisse</Text>
        <Bullet>À la fin de la journée, chaque caissier saisit son solde de caisse.</Bullet>
        <Bullet>L’écart doit être expliqué par un commentaire.</Bullet>
        <Bullet>Après clôture, les espèces sont bloquées pour cette journée.</Bullet>
        <Text style={styles.h2}>Relances</Text>
        <Bullet>Consultez les impayés par ancienneté et les échéances J-3, J+1 ou J+7.</Bullet>
        <Bullet>Utilisez WhatsApp vers l’apprenant ou le tuteur.</Bullet>
        <Bullet>Personnalisez les modèles et gardez l’historique des relances.</Bullet>
        <View style={styles.info}><Text style={styles.strong}>Annulation</Text><Text>Une annulation ne supprime pas le paiement : elle crée une trace comptable et indique l’auteur de l’opération.</Text></View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Présences" />
        <Text style={styles.h1}>06. Planifier les cours et enregistrer les présences</Text>
        <Text style={styles.h2}>Emploi du temps</Text>
        <Bullet>Ajoutez les salles, horaires, matières et enseignants affectés.</Bullet>
        <Bullet>Kalaas signale les conflits de classe, enseignant ou salle.</Bullet>
        <Bullet>Consultez les vues par classe, enseignant ou salle.</Bullet>
        <Text style={styles.h2}>Appel</Text>
        <Step number={1} title="Sélectionnez un cours" children="Ouvrez Présences → Appel, puis choisissez la session et le créneau." />
        <Step number={2} title="Saisissez les statuts" children="Présent, absent, retard ou excusé. Les absents peuvent être traités comme une moyenne à 0 selon la règle active." />
        <Step number={3} title="Enregistrez" children="Confirmez l’appel. La fiche apprenant calcule automatiquement son taux d’assiduité." />
        <Text style={styles.h2}>Rattrapage</Text>
        <Bullet>Un formateur peut corriger ou rattraper une séance dans la limite prévue par la plateforme, jusqu’à 7 jours.</Bullet>
        <Bullet>Une modification tardive doit rester documentée et justifiée.</Bullet>
        <View style={styles.success}><Text style={styles.strong}>Sur mobile</Text><Text>Ouvrez l’emploi du temps ou l’appel depuis Chrome Android ou Safari iPhone. Installez Kalaas avec le bouton PWA pour un accès rapide.</Text></View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Équipe" />
        <Text style={styles.h1}>07. Gérer les équipes et professeurs</Text>
        <Text style={styles.h2}>Inviter une personne</Text>
        <Step number={1} title="Menu Équipe" children="Saisissez l’adresse e-mail et choisissez Directeur, Caissier ou Formateur." />
        <Step number={2} title="Accepter l’invitation" children="À la première connexion, le compte est relié automatiquement." />
        <Step number={3} title="Lier un professeur" children="Associez le compte à une fiche professeur permanente ou vacataire." />
        <Text style={styles.h2}>Suivi des professeurs</Text>
        <Bullet>Fiche permanente ou vacataire.
        </Bullet>
        <Bullet>Affectation par matière, classe ou emploi du temps.</Bullet>
        <Bullet>Heures prévues, programmées et réalisées.</Bullet>
        <Bullet>Export des heures et préparation de la paie des vacataires.</Bullet>
        <View style={styles.warning}><Text style={styles.strong}>Droits</Text><Text>Un formateur ne voit que les classes et matières auxquelles il a été autorisé. La direction conserve une vue globale.</Text></View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Notes" />
        <Text style={styles.h1}>08. Saisir les notes et verrouiller les évaluations</Text>
        <Step number={1} title="Créez les évaluations" children="Dans Notes, choisissez la classe et la matière, puis ajoutez devoir, TP, examen, oral ou autre évaluation." />
        <Step number={2} title="Définissez les pondérations" children="Le total des poids doit atteindre 100 % pour la matière. Fixez le barème sur 20 ou sur une autre échelle." />
        <Step number={3} title="Saisissez les notes" children="Utilisez la grille mobile. Une absence peut valoir 0 et une dispense exclut l’évaluation du calcul." />
        <Step number={4} title="Relisez les résultats" children="La moyenne devient provisoire tant qu’une note manque ou qu’une évaluation n’est pas verrouillée." />
        <Step number={5} title="Verrouillez" children="La direction verrouille les évaluations terminées. Après verrouillage, les corrections nécessitent une procédure administrative." />
        <View style={styles.table}>
          <View style={styles.tableHeader}><Text style={[styles.th, styles.col1]}>Statut</Text><Text style={[styles.th, styles.col2]}>Effet</Text></View>
          {[
            ["Provisoire", "Un * peut signaler une moyenne avec données incomplètes."],
            ["Verrouillée", "La note peut alimenter un relevé définitif."],
            ["Absent", "0 selon la règle de calcul de la matière."],
            ["Dispensé", "L’évaluation ne participe pas à la pondération."],
          ].map((row, i) => (
            <View key={row[0]} style={i % 2 ? styles.tableRowAlt : styles.tableRow}>
              <Text style={[styles.td, styles.col1, styles.strong]}>{row[0]}</Text><Text style={[styles.td, styles.col2]}>{row[1]}</Text>
            </View>
          ))}
        </View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Relevés" />
        <Text style={styles.h1}>09. Relevés LMD et Santé</Text>
        <Text style={styles.h2}>Relevé LMD</Text>
        <Bullet>Les matières sont regroupées dans les UE.</Bullet>
        <Bullet>L’UE est validée à 10/20 ou compensée si le semestre atteint 10/20.</Bullet>
        <Bullet>Les crédits sont acquis lorsque l’UE est validée ou compensée.</Bullet>
        <Bullet>L’année est validée avec au moins 60 crédits selon la règle configurée.</Bullet>
        <Bullet>Un semestre non validé déclenche l’affichage de sa session de rattrapage.</Bullet>
        <Text style={styles.h2}>Relevé Santé</Text>
        <Bullet>Les modules sont configurés par cohorte/niveau.</Bullet>
        <Bullet>Un module peut contenir plusieurs matières/ECUE.</Bullet>
        <Bullet>Le module pondère le contrôle continu et l’examen de synthèse.</Bullet>
        <Bullet>Le seuil de validation est configurable pour chaque module.</Bullet>
        <Bullet>Le relevé indique les crédits acquis, les modules validés et les rattrapages.</Bullet>
        <View style={styles.warning}>
          <Text style={styles.strong}>Mentions de document</Text>
          <Text>Si une note manque ou une évaluation reste ouverte, le PDF porte la mention PROVISOIRE. Les cachets et logos proviennent des Paramètres de l’établissement.</Text>
        </View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Espace apprenant" />
        <Text style={styles.h1}>10. Espace apprenant et PWA</Text>
        <Text style={styles.h2}>Activer un étudiant</Text>
        <Step number={1} title="Générez le code" children="Depuis la fiche étudiant, utilisez le panneau d’accès au portail." />
        <Step number={2} title="Remettez le code" children="Le code est individuel et à usage unique. Ne communiquez jamais le code d’un autre étudiant." />
        <Step number={3} title="Connectez-vous" children="L’étudiant crée ou ouvre son compte Clerk, puis saisit son code d’activation." />
        <Text style={styles.h2}>Informations disponibles</Text>
        <Bullet>Formations actives et emploi du temps.</Bullet>
        <Bullet>Présences et assiduité.</Bullet>
        <Bullet>Frais, échéances et échéancier.</Bullet>
        <Bullet>Notes provisoires/finalisées et réclamations.</Bullet>
        <Text style={styles.h2}>Installer la PWA</Text>
        <Bullet>Android / Chrome : menu Chrome → Installer l’application ou Ajouter à l’écran d’accueil.</Bullet>
        <Bullet>iPhone / iPad / Safari : Partager → Sur l’écran d’accueil.</Bullet>
        <Bullet>Une connexion Internet reste nécessaire pour charger les données personnelles.</Bullet>
        <View style={styles.info}><Text style={styles.strong}>Réclamation</Text><Text>L’étudiant envoie sa demande, le professeur répond et l’administration clot la demande après vérification finale.</Text></View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Entete logo={logo} section="Sécurité" />
        <Text style={styles.h1}>11. Sécurité et bonnes pratiques</Text>
        {[
          ["Données", "N’utilisez jamais un compte partagé. Chaque utilisateur doit avoir son propre accès."],
          ["Documents", "Téléchargez les relevés et reçus uniquement sur les postes autorisés."],
          ["Mises à jour", "Avant une modification importante, vérifiez les données déjà saisies et conservez les exports utiles."],
          ["Absences", "Contrôlez les motifs et les justifications avant leur validation."],
          ["Paiements", "Ne modifiez pas un paiement déjà validé : utilisez l’annulation avec motif."],
          ["Notes", "Verrouillez uniquement après vérification complète de toutes les évaluations."],
          ["Sauvegarde", "Conservez les reçus, relevés définitifs et exportations selon la politique de l’établissement."],
        ].map((row, i) => (
          <View key={row[0]} style={i % 2 ? styles.info : styles.success}>
            <Text style={styles.strong}>{row[0]}</Text>
            <Text>{row[1]}</Text>
          </View>
        ))}
        <Text style={styles.h2}>Checklist de fin de cycle</Text>
        <Bullet>Formation et cohortes créées.</Bullet>
        <Bullet>Inscriptions et échéanciers vérifiés.</Bullet>
        <Bullet>Toutes les évaluations saisies et verrouillées.</Bullet>
        <Bullet>Résultats LMD/Santé relus.</Bullet>
        <Bullet>Relevés PDF téléchargés.</Bullet>
        <Bullet>Décisions de passage/rattrapage documentées.</Bullet>
        <View style={styles.callout}>
          <Text style={styles.strong}>Support recommandé</Text>
          <Text>Avant de contacter le support, notez l’écran concerné, l’heure de l’incident, la session ou l’apprenant visé et une capture d’écran sans donnée sensible inutile.</Text>
        </View>
        <Footer logo={logo} dateEdition={dateEdition} />
      </Page>
    </Document>
  );
}
