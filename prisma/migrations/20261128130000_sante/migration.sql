ALTER TYPE "CycleFormation" ADD VALUE IF NOT EXISTS 'SANTE';

ALTER TYPE "TypeEvaluation" ADD VALUE IF NOT EXISTS 'CONTROLE_CONTINU';
ALTER TYPE "TypeEvaluation" ADD VALUE IF NOT EXISTS 'EXAMEN_SYNTHESE';

CREATE TABLE "ModuleSante" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "formationId" TEXT NOT NULL,
    "code" TEXT,
    "intitule" TEXT NOT NULL,
    "niveau" INTEGER,
    "poidsContinu" INTEGER NOT NULL DEFAULT 40,
    "poidsSynthese" INTEGER NOT NULL DEFAULT 60,
    "seuilValidation" INTEGER NOT NULL DEFAULT 10,
    "credits" INTEGER,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModuleSante_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Matiere" ADD COLUMN "moduleSanteId" TEXT;

CREATE UNIQUE INDEX "ModuleSante_formationId_intitule_key" ON "ModuleSante"("formationId", "intitule");
CREATE INDEX "ModuleSante_institutId_idx" ON "ModuleSante"("institutId");
CREATE INDEX "ModuleSante_formationId_niveau_idx" ON "ModuleSante"("formationId", "niveau");
CREATE INDEX "Matiere_moduleSanteId_idx" ON "Matiere"("moduleSanteId");

ALTER TABLE "ModuleSante" ADD CONSTRAINT "ModuleSante_institutId_fkey"
FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ModuleSante" ADD CONSTRAINT "ModuleSante_formationId_fkey"
FOREIGN KEY ("formationId") REFERENCES "Formation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Matiere" ADD CONSTRAINT "Matiere_moduleSanteId_fkey"
FOREIGN KEY ("moduleSanteId") REFERENCES "ModuleSante"("id") ON DELETE SET NULL ON UPDATE CASCADE;
