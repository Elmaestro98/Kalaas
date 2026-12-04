-- Revenu de Kalaas : prix négocié par abonnement et tarif mensuel de chaque offre
ALTER TABLE "Abonnement" ADD COLUMN "montantMensuel" INTEGER;

CREATE TABLE "TarifOffre" (
    "offre" "Offre" NOT NULL,
    "montantMensuel" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TarifOffre_pkey" PRIMARY KEY ("offre")
);
