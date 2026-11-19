"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@prisma/client";
import { BellRing, CalendarCheck, CalendarDays, Home, Menu, PenLine, Plus, ShieldCheck, Users, X } from "lucide-react";
import type { LienMobile } from "@/type/lienMobile";
import { NAV_SECTIONS } from "./navigations";

// Barre du bas : raccourcis selon le rôle (null = emplacement du bouton « + » d'encaissement)
const BUREAU: (LienMobile | null)[] = [
  { href: "/dashboard", label: "Accueil", icon: Home },
  { href: "/students", label: "Apprenants", icon: Users },
  null,
  { href: "/unpaid", label: "Relances", icon: BellRing },
];

const FORMATEUR: LienMobile[] = [
  { href: "/dashboard", label: "Accueil", icon: Home },
  { href: "/attendance", label: "Présences", icon: CalendarCheck },
  { href: "/grades", label: "Notes", icon: PenLine },
  { href: "/timetable", label: "Emplois", icon: CalendarDays },
];

type MobileNavProps = {
  role: Role;
  libelleApprenants: string;
  superAdmin: boolean;
};

export default function MobileNav({ role, libelleApprenants, superAdmin }: MobileNavProps) {
  const pathname = usePathname();
  const panneau = useRef<HTMLDialogElement>(null);
  const encaisse = role !== "FORMATEUR";
  const raccourcis = encaisse ? BUREAU : FORMATEUR;
  const libelle = (href: string, label: string) => (href === "/students" ? libelleApprenants : label);
  const fermer = () => panneau.current?.close();

  return (
    <>
      <nav
        aria-label="Raccourcis"
        className="fixed inset-x-0 bottom-0 z-20 grid h-18 grid-cols-5 items-center border-t border-border bg-surface-200 text-[11px] lg:hidden print:hidden"
      >
        {raccourcis.map((lien, index) => {
          if (!lien) {
            return <span key={index} />;
          }

          const actif = pathname.startsWith(lien.href);
          const Icone = lien.icon;

          return (
            <Link
              key={lien.href}
              href={lien.href}
              aria-current={actif ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 ${actif ? "font-semibold text-ink" : "text-ink-muted"}`}
            >
              <Icone size={22} aria-hidden="true" />
              {libelle(lien.href, lien.label)}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => panneau.current?.showModal()}
          aria-haspopup="dialog"
          className="flex cursor-pointer flex-col items-center gap-0.5 text-ink-muted"
        >
          <Menu size={22} aria-hidden="true" />
          Plus
        </button>
      </nav>

      {encaisse && (
        <Link
          href="/payments/new"
          aria-label="Nouvel encaissement"
          className="fixed bottom-7 left-1/2 z-30 flex size-15 -translate-x-1/2 items-center justify-center rounded-full border-4 border-surface-100 bg-gold-500 text-navy-900 shadow-lg lg:hidden print:hidden"
        >
          <Plus size={26} aria-hidden="true" />
        </Link>
      )}

      {/* Menu complet : panneau qui monte du bas (Échap ou appui à côté pour fermer) */}
      <dialog
        ref={panneau}
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === e.currentTarget) fermer(); // appui sur le fond assombri
        }}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overscroll-contain rounded-t-lg bg-surface-200 p-0 text-ink backdrop:bg-navy-900/50 lg:hidden"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-border bg-surface-200 px-4 py-3">
          <p className="font-semibold">Menu</p>
          <button
            type="button"
            onClick={fermer}
            aria-label="Fermer le menu"
            autoFocus
            className="flex size-10 cursor-pointer items-center justify-center rounded-md hover:bg-surface-100"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Navigation principale" className="space-y-5 px-4 pt-4 pb-8">
          {NAV_SECTIONS.map((section, index) => {
            const items = section.items.filter((item) => item.roles.includes(role));
            if (items.length === 0) {
              return null;
            }

            return (
              <div key={section.title ?? index}>
                {section.title && (
                  <p className="pb-2 text-xs font-semibold tracking-wider text-ink-muted uppercase">{section.title}</p>
                )}
                <ul className="grid grid-cols-2 gap-2">
                  {items.map((item) => {
                    const actif = pathname.startsWith(item.href);
                    const Icone = item.icon;

                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={fermer}
                          aria-current={actif ? "page" : undefined}
                          className={`flex min-h-12 items-center gap-2.5 rounded-md border px-3 py-2 text-sm ${
                            actif
                              ? "border-gold-500 bg-gold-100 font-semibold text-ink"
                              : "border-border text-ink hover:bg-surface-100"
                          }`}
                        >
                          <Icone size={18} aria-hidden="true" className="shrink-0" />
                          {libelle(item.href, item.label)}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}

          {superAdmin && (
            <Link
              href="/admin"
              onClick={fermer}
              className="flex min-h-12 items-center gap-2.5 rounded-md border border-border px-3 py-2 text-sm font-semibold text-gold-700 hover:bg-surface-100"
            >
              <ShieldCheck size={18} aria-hidden="true" />
              Administration de la plateforme
            </Link>
          )}
        </nav>
      </dialog>
    </>
  );
}
