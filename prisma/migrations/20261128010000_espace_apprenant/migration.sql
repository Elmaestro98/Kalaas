CREATE TABLE "AccesApprenant" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "apprenantId" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "activeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccesApprenant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccesApprenant_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AccesApprenant_apprenantId_fkey" FOREIGN KEY ("apprenantId") REFERENCES "Apprenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AccesApprenant_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AccesApprenant_apprenantId_key" ON "AccesApprenant"("apprenantId");
CREATE UNIQUE INDEX "AccesApprenant_institutId_utilisateurId_key" ON "AccesApprenant"("institutId", "utilisateurId");
CREATE INDEX "AccesApprenant_institutId_idx" ON "AccesApprenant"("institutId");

CREATE TABLE "CodeActivationApprenant" (
    "id" TEXT NOT NULL,
    "institutId" TEXT NOT NULL,
    "apprenantId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "utiliseLe" TIMESTAMP(3),
    "revoqueLe" TIMESTAMP(3),
    "emisParId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodeActivationApprenant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CodeActivationApprenant_institutId_fkey" FOREIGN KEY ("institutId") REFERENCES "Institut"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CodeActivationApprenant_apprenantId_fkey" FOREIGN KEY ("apprenantId") REFERENCES "Apprenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CodeActivationApprenant_emisParId_fkey" FOREIGN KEY ("emisParId") REFERENCES "Membre"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CodeActivationApprenant_codeHash_key" ON "CodeActivationApprenant"("codeHash");
CREATE INDEX "CodeActivationApprenant_institutId_apprenantId_expireLe_idx" ON "CodeActivationApprenant"("institutId", "apprenantId", "expireLe");
