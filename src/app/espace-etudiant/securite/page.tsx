import Link from "next/link";
import { UserProfile } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import Logo from "@/components/logo";
import { prisma } from "@/lib/prisma";

export default async function SecuriteEspaceEtudiantPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect("/espace-etudiant");
  }

  const acces = await prisma.accesApprenant.findFirst({
    where: {
      actif: true,
      utilisateur: { clerkUserId: userId },
      institut: { statut: "ACTIF" },
    },
    select: { id: true },
  });
  if (!acces) {
    redirect("/espace-etudiant");
  }

  return (
    <main className="min-h-screen bg-surface-100 px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-border pb-5">
          <Link href="/espace-etudiant" aria-label="Retour à l'espace étudiant">
            <Logo variante="sombre" taille={32} />
          </Link>
          <Link
            href="/espace-etudiant"
            className="inline-flex items-center gap-2 text-sm font-medium text-ink-muted hover:text-ink"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Mon espace
          </Link>
        </header>

        <section className="mt-8 rounded-xl border border-border bg-surface-200 p-5 sm:mt-12 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-gold-100 text-navy-900">
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-semibold text-navy-900">Sécurité du compte</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-muted">
                Gérez vos informations de connexion et, si l&apos;option est activée dans votre compte, configurez
                une méthode de double authentification.
              </p>
            </div>
          </div>
          <div className="mt-6 overflow-hidden rounded-lg border border-border">
            <UserProfile routing="hash" />
          </div>
        </section>
      </div>
    </main>
  );
}
