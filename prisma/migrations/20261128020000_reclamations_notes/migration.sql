CREATE TYPE "StatutReclamationNote" AS ENUM (
    'A_TRAITER',
    'CHEZ_PROFESSEUR',
    'REPONSE_PROFESSEUR',
    'CLOTUREE'
);

CREATE TABLE "ReclamationNote" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "inscriptionId" TEXT NOT NULL,
    "messageEtudiant" TEXT NOT NULL,
    "statut" "StatutReclamationNote" NOT NULL DEFAULT 'A_TRAITER',
    "valeurInitiale" INTEGER NOT NULL,
    "professeurId" TEXT,
    "transmiseParId" TEXT,
    "transmiseLe" TIMESTAMP(3),
    "reponseProfesseur" TEXT,
    "reponseProfesseurLe" TIMESTAMP(3),
    "traiteeParId" TEXT,
    "reponseAdministration" TEXT,
    "valeurFinale" INTEGER,
    "clotureeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReclamationNote_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReclamationNote_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReclamationNote_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReclamationNote_inscriptionId_fkey" FOREIGN KEY ("inscriptionId") REFERENCES "Inscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReclamationNote_professeurId_fkey" FOREIGN KEY ("professeurId") REFERENCES "Enseignant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReclamationNote_transmiseParId_fkey" FOREIGN KEY ("transmiseParId") REFERENCES "Membre"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReclamationNote_traiteeParId_fkey" FOREIGN KEY ("traiteeParId") REFERENCES "Membre"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "ReclamationNote_institutId_statut_createdAt_idx" ON "ReclamationNote"("institutId", "statut", "createdAt");
CREATE INDEX "ReclamationNote_noteId_statut_idx" ON "ReclamationNote"("noteId", "statut");
CREATE INDEX "ReclamationNote_professeurId_statut_idx" ON "ReclamationNote"("professeurId", "statut");
