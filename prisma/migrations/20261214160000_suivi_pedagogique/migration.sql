-- Suivi pédagogique (conseiller pédagogique) : suivi des étudiants et visites de classe
CREATE TYPE "TypeSuiviPedagogique" AS ENUM ('ABSENCES', 'RESULTATS', 'COMPORTEMENT', 'AUTRE');
CREATE TYPE "AppreciationVisite" AS ENUM ('TRES_SATISFAISANT', 'SATISFAISANT', 'A_AMELIORER', 'INSUFFISANT');

CREATE TABLE "SuiviPedagogique" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "apprenantId" TEXT NOT NULL,
    "type" "TypeSuiviPedagogique" NOT NULL DEFAULT 'ABSENCES',
    "note" TEXT NOT NULL,
    "creeParId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SuiviPedagogique_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VisiteClasse" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "enseignantId" TEXT NOT NULL,
    "sessionId" TEXT,
    "matiereId" TEXT,
    "date" DATE NOT NULL,
    "appreciation" "AppreciationVisite" NOT NULL,
    "pointsForts" TEXT,
    "axesAmelioration" TEXT,
    "realiseeParId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VisiteClasse_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SuiviPedagogique_institutId_apprenantId_idx" ON "SuiviPedagogique"("institutId", "apprenantId");
CREATE INDEX "VisiteClasse_institutId_date_idx" ON "VisiteClasse"("institutId", "date");
CREATE INDEX "VisiteClasse_institutId_enseignantId_idx" ON "VisiteClasse"("institutId", "enseignantId");

ALTER TABLE "SuiviPedagogique" ADD CONSTRAINT "SuiviPedagogique_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SuiviPedagogique" ADD CONSTRAINT "SuiviPedagogique_apprenantId_fkey" FOREIGN KEY ("apprenantId") REFERENCES "Apprenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SuiviPedagogique" ADD CONSTRAINT "SuiviPedagogique_creeParId_fkey" FOREIGN KEY ("creeParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VisiteClasse" ADD CONSTRAINT "VisiteClasse_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "VisiteClasse" ADD CONSTRAINT "VisiteClasse_enseignantId_fkey" FOREIGN KEY ("enseignantId") REFERENCES "Enseignant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VisiteClasse" ADD CONSTRAINT "VisiteClasse_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VisiteClasse" ADD CONSTRAINT "VisiteClasse_matiereId_fkey" FOREIGN KEY ("matiereId") REFERENCES "Matiere"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VisiteClasse" ADD CONSTRAINT "VisiteClasse_realiseeParId_fkey" FOREIGN KEY ("realiseeParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
