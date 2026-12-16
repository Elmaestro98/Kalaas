-- Une dépense peut être imputée à un projet de l'établissement (le budget dépensé se calcule tout seul)
ALTER TABLE "Depense" ADD COLUMN "projetId" TEXT;
CREATE INDEX "Depense_institutId_projetId_idx" ON "Depense"("institutId", "projetId");
ALTER TABLE "Depense" ADD CONSTRAINT "Depense_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
