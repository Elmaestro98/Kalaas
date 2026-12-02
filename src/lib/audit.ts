import "server-only";
import type { Prisma } from "@prisma/client";

// Tout client Prisma capable d'écrire dans le journal : db, client brut ou transaction en cours
type ClientJournal = {
  journalAudit: { create: (args: { data: Prisma.JournalAuditUncheckedCreateInput }) => PromiseLike<unknown> };
};

type Trace = {
  institutId: string;
  auteurId: string; // utilisateur connecté (membre.utilisateurId)
  action: string; // ex. « FORMATION_MODIFIEE »
  entite: string; // ex. « Formation »
  entiteId: string;
  avant?: Prisma.InputJsonValue;
  apres?: Prisma.InputJsonValue;
};

// Trace une modification, un archivage ou une suppression dans le journal d'audit de l'établissement
export async function tracer(db: ClientJournal, t: Trace): Promise<void> {
  await db.journalAudit.create({ data: t });
}
