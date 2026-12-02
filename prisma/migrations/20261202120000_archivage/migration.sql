-- Archivage : un élément qui a un historique est masqué (archiveLe renseigné) au lieu d'être supprimé
ALTER TABLE "Apprenant" ADD COLUMN "archiveLe" TIMESTAMP(3);
ALTER TABLE "Session" ADD COLUMN "archiveLe" TIMESTAMP(3);
ALTER TABLE "AnneeAcademique" ADD COLUMN "archiveLe" TIMESTAMP(3);
