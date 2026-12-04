import type { ReactNode } from "react";
import Link from "next/link";
import { IBM_Plex_Mono } from "next/font/google";
import { UserButton } from "@clerk/nextjs";
import { ArrowLeft } from "lucide-react";
import { exigerSuperAdmin } from "@/lib/tenant";
import Logo from "@/components/logo";
import AdminNav from "./admin-nav";
import "./admin.css";

export const metadata = { title: "Administration · Kalaas", robots: { index: false } };

// Police des chiffres de la console (montants, dates, compteurs)
const chiffres = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-chiffres" });

// Espace du propriétaire de Kalaas : tous les établissements, hors de tout établissement
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await exigerSuperAdmin();

  return (
    <div className={`${chiffres.variable} min-h-screen bg-surface-100 lg:flex`}>
      {/* Menu latéral (ordinateur) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy-900 px-3 py-5 text-white lg:flex">
        <div className="flex items-center gap-2 px-3">
          <Logo variante="clair" taille={26} />
        </div>
        <p className="mt-2 px-3 text-[0.7rem] font-semibold tracking-[0.14em] text-gold-500 uppercase">Console</p>
        <div className="mt-8 flex-1">
          <AdminNav />
        </div>
        <div className="space-y-3 border-t border-white/10 px-3 pt-4">
          <Link href="/dashboard" className="flex items-center gap-2 text-sm text-white/60 hover:text-white">
            <ArrowLeft size={16} aria-hidden="true" />
            Mon établissement
          </Link>
          <div className="flex items-center gap-3">
            <UserButton />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{admin.nom}</p>
              <p className="text-xs text-white/50">Super administrateur</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Barre du haut (téléphone et tablette) */}
      <header className="sticky top-0 z-10 bg-navy-900 px-4 pt-3 pb-2 text-white lg:hidden">
        <div className="flex items-center gap-3">
          <Logo variante="clair" taille={24} />
          <span className="text-[0.7rem] font-semibold tracking-[0.14em] text-gold-500 uppercase">Console</span>
          <div className="flex-1" />
          <Link href="/dashboard" className="text-xs text-white/70 hover:text-white">
            Mon établissement
          </Link>
          <UserButton />
        </div>
        <div className="mt-2">
          <AdminNav horizontal />
        </div>
      </header>

      <main className="min-w-0 flex-1 px-4 py-6 lg:px-10 lg:py-8">{children}</main>
    </div>
  );
}
