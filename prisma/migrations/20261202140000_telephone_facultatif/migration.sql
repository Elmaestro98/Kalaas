-- Téléphone de l'apprenant facultatif (reprise de données sans numéro valide)
ALTER TABLE "Apprenant" ALTER COLUMN "telephone" DROP NOT NULL;
