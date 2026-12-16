-- Validation des grosses dépenses par le Directeur général (ou le Directeur)
CREATE TYPE "StatutValidationDepense" AS ENUM ('VALIDEE', 'EN_ATTENTE', 'REFUSEE');

ALTER TABLE "Institut" ADD COLUMN "seuilValidationDepense" INTEGER;

-- Les dépenses existantes restent validées : rien ne change pour elles
ALTER TABLE "Depense" ADD COLUMN "statutValidation" "StatutValidationDepense" NOT NULL DEFAULT 'VALIDEE',
ADD COLUMN "valideeParId" TEXT,
ADD COLUMN "valideeLe" TIMESTAMP(3),
ADD COLUMN "motifRefus" TEXT;

ALTER TABLE "Depense" ADD CONSTRAINT "Depense_valideeParId_fkey" FOREIGN KEY ("valideeParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
