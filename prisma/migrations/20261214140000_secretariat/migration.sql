-- Secrétariat (assistant(e) de direction) : rendez-vous, pièces du dossier, registre du courrier
CREATE TYPE "TypeRendezVous" AS ENUM ('PARENT', 'CANDIDAT', 'ETUDIANT', 'PARTENAIRE', 'FOURNISSEUR', 'AUTRE');
CREATE TYPE "StatutRendezVous" AS ENUM ('PREVU', 'HONORE', 'ANNULE', 'REPORTE');
CREATE TYPE "SensCourrier" AS ENUM ('ARRIVEE', 'DEPART');
CREATE TYPE "StatutCourrier" AS ENUM ('A_TRAITER', 'TRAITE', 'ARCHIVE');

CREATE TABLE "RendezVous" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "debut" TIMESTAMP(3) NOT NULL,
    "dureeMinutes" INTEGER NOT NULL DEFAULT 30,
    "type" "TypeRendezVous" NOT NULL DEFAULT 'PARENT',
    "personne" TEXT NOT NULL,
    "telephone" TEXT,
    "objet" TEXT NOT NULL,
    "recuParId" TEXT,
    "statut" "StatutRendezVous" NOT NULL DEFAULT 'PREVU',
    "note" TEXT,
    "creeParId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RendezVous_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PieceDossier" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "intitule" TEXT NOT NULL,
    "obligatoire" BOOLEAN NOT NULL DEFAULT true,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PieceDossier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PieceApprenant" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "apprenantId" TEXT NOT NULL,
    "pieceId" TEXT NOT NULL,
    "recueLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recueParId" TEXT,
    CONSTRAINT "PieceApprenant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Courrier" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "sens" "SensCourrier" NOT NULL,
    "numero" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "correspondant" TEXT NOT NULL,
    "objet" TEXT NOT NULL,
    "transmisAId" TEXT,
    "statut" "StatutCourrier" NOT NULL DEFAULT 'A_TRAITER',
    "note" TEXT,
    "creeParId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Courrier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CompteurCourrier" (
    "institutId" TEXT NOT NULL,
    "sens" "SensCourrier" NOT NULL,
    "annee" INTEGER NOT NULL,
    "dernier" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "CompteurCourrier_pkey" PRIMARY KEY ("institutId", "sens", "annee")
);

CREATE INDEX "RendezVous_institutId_debut_idx" ON "RendezVous"("institutId", "debut");
CREATE UNIQUE INDEX "PieceDossier_institutId_intitule_key" ON "PieceDossier"("institutId", "intitule");
CREATE UNIQUE INDEX "PieceApprenant_apprenantId_pieceId_key" ON "PieceApprenant"("apprenantId", "pieceId");
CREATE INDEX "PieceApprenant_institutId_pieceId_idx" ON "PieceApprenant"("institutId", "pieceId");
CREATE UNIQUE INDEX "Courrier_institutId_numero_key" ON "Courrier"("institutId", "numero");
CREATE INDEX "Courrier_institutId_date_idx" ON "Courrier"("institutId", "date");

ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_recuParId_fkey" FOREIGN KEY ("recuParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_creeParId_fkey" FOREIGN KEY ("creeParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PieceDossier" ADD CONSTRAINT "PieceDossier_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PieceApprenant" ADD CONSTRAINT "PieceApprenant_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PieceApprenant" ADD CONSTRAINT "PieceApprenant_apprenantId_fkey" FOREIGN KEY ("apprenantId") REFERENCES "Apprenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PieceApprenant" ADD CONSTRAINT "PieceApprenant_pieceId_fkey" FOREIGN KEY ("pieceId") REFERENCES "PieceDossier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PieceApprenant" ADD CONSTRAINT "PieceApprenant_recueParId_fkey" FOREIGN KEY ("recueParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Courrier" ADD CONSTRAINT "Courrier_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Courrier" ADD CONSTRAINT "Courrier_transmisAId_fkey" FOREIGN KEY ("transmisAId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Courrier" ADD CONSTRAINT "Courrier_creeParId_fkey" FOREIGN KEY ("creeParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompteurCourrier" ADD CONSTRAINT "CompteurCourrier_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
