import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { OrganizationList } from "@clerk/nextjs";
import Logo from "@/components/logo";

export const metadata = { title: "Choisir l'établissement · Kalaas" };

// Personne connectée mais sans établissement sélectionné : elle choisit (ou crée) son établissement.
// Clerk retient ce choix dans la session : aux visites suivantes, elle arrive directement sur son tableau de bord.
export default async function ChooseOrganizationPage() {
  const { orgId } = await auth.protect();
  if (orgId) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen flex-col items-center bg-surface-100 px-4 py-12">
      <Logo taille={36} />
      <h1 className="mt-6 text-2xl font-semibold">Choisissez votre établissement</h1>
      <p className="mt-1 mb-8 max-w-md text-center text-sm text-ink-muted">
        Sélectionnez l&apos;établissement à ouvrir, ou créez le vôtre pour démarrer l&apos;essai gratuit.
      </p>
      <OrganizationList
        hidePersonal
        afterSelectOrganizationUrl="/dashboard"
        afterCreateOrganizationUrl="/onboarding"
      />
      <p className="mt-8 text-sm text-ink-muted">
        Vous êtes étudiant ?{" "}
        <Link href="/espace-etudiant" className="font-medium text-ink underline">
          Ouvrir l&apos;espace étudiant
        </Link>
        {" · "}
        <Link href="/?accueil" className="font-medium text-ink underline">
          Page d&apos;accueil
        </Link>
      </p>
    </main>
  );
}
