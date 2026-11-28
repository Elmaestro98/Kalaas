CREATE TYPE "OriginePointage" AS ENUM ('PROFESSEUR', 'ADMINISTRATION', 'APPEL_HISTORIQUE');

CREATE TABLE "PointageEnseignant" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "creneauId" TEXT,
    "enseignantId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "matiere" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "origine" "OriginePointage" NOT NULL DEFAULT 'PROFESSEUR',
    "pointeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pointeParId" TEXT NOT NULL,
    "motifCorrection" TEXT,
    "annuleLe" TIMESTAMP(3),
    "annuleParId" TEXT,
    "motifAnnulation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PointageEnseignant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PointageEnseignant_minutes_check" CHECK ("minutes" > 0),
    CONSTRAINT "PointageEnseignant_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PointageEnseignant_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PointageEnseignant_creneauId_fkey" FOREIGN KEY ("creneauId") REFERENCES "Creneau"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PointageEnseignant_enseignantId_fkey" FOREIGN KEY ("enseignantId") REFERENCES "Enseignant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PointageEnseignant_pointeParId_fkey" FOREIGN KEY ("pointeParId") REFERENCES "Membre"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PointageEnseignant_annuleParId_fkey" FOREIGN KEY ("annuleParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PointageEnseignant_creneauId_date_key" ON "PointageEnseignant"("creneauId", "date");
CREATE INDEX "PointageEnseignant_institutId_date_idx" ON "PointageEnseignant"("institutId", "date");
CREATE INDEX "PointageEnseignant_enseignantId_date_idx" ON "PointageEnseignant"("enseignantId", "date");

-- Preserve the prior payroll basis for historical lessons already confirmed by an attendance call.
INSERT INTO "PointageEnseignant" (
    "id", "institutId", "sessionId", "creneauId", "enseignantId", "date",
    "matiere", "minutes", "origine", "pointeLe", "pointeParId", "motifCorrection", "updatedAt"
)
SELECT
    'pnt_hist_' || s."id",
    s."institutId",
    s."sessionId",
    s."creneauId",
    s."enseignantId",
    s."date",
    COALESCE(s."matiere", 'Cours'),
    s."heureFin" - s."heureDebut",
    'APPEL_HISTORIQUE',
    s."updatedAt",
    s."appelParId",
    'Reprise historique depuis un appel enregistré avant le pointage professeur.',
    CURRENT_TIMESTAMP
FROM "Seance" s
WHERE s."enseignantId" IS NOT NULL
  AND s."appelParId" IS NOT NULL
  AND s."heureDebut" IS NOT NULL
  AND s."heureFin" > s."heureDebut";
