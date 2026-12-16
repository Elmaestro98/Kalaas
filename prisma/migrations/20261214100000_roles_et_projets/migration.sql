-- Nouveaux rôles de l'équipe d'un établissement
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DIRECTEUR_GENERAL';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'ASSISTANT_DIRECTION';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'CHARGE_PROJETS';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'CONSEILLER_PEDAGOGIQUE';

-- Module Projets
CREATE TYPE "StatutProjet" AS ENUM ('A_LANCER', 'EN_COURS', 'EN_PAUSE', 'TERMINE');

CREATE TABLE "Projet" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "objectif" TEXT,
    "responsableId" TEXT,
    "debut" DATE,
    "fin" DATE,
    "statut" "StatutProjet" NOT NULL DEFAULT 'A_LANCER',
    "avancement" INTEGER NOT NULL DEFAULT 0,
    "budgetPrevu" INTEGER NOT NULL DEFAULT 0,
    "budgetDepense" INTEGER NOT NULL DEFAULT 0,
    "creeParId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Projet_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TacheProjet" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "projetId" TEXT NOT NULL,
    "intitule" TEXT NOT NULL,
    "responsableId" TEXT,
    "echeance" DATE,
    "faite" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TacheProjet_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Projet_institutId_statut_idx" ON "Projet"("institutId", "statut");
CREATE INDEX "TacheProjet_institutId_projetId_idx" ON "TacheProjet"("institutId", "projetId");

ALTER TABLE "Projet" ADD CONSTRAINT "Projet_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Projet" ADD CONSTRAINT "Projet_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Projet" ADD CONSTRAINT "Projet_creeParId_fkey" FOREIGN KEY ("creeParId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TacheProjet" ADD CONSTRAINT "TacheProjet_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TacheProjet" ADD CONSTRAINT "TacheProjet_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TacheProjet" ADD CONSTRAINT "TacheProjet_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "Membre"("id") ON DELETE SET NULL ON UPDATE CASCADE;
