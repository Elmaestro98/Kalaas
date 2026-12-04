"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, LayoutDashboard } from "lucide-react";

// Rubriques de la console ; « exact » : actif seulement sur l'adresse exacte
const RUBRIQUES = [
  {
    groupe: "Pilotage",
    liens: [{ href: "/admin", texte: "Tableau de bord", icone: LayoutDashboard, exact: true }],
  },
  {
    groupe: "Clients",
    liens: [{ href: "/admin/establishments", texte: "Établissements", icone: Building2, exact: false }],
  },
];

export default function AdminNav({ horizontal = false }: { horizontal?: boolean }) {
  const chemin = usePathname();
  const actif = (href: string, exact: boolean) => (exact ? chemin === href : chemin.startsWith(href));

  if (horizontal) {
    return (
      <nav aria-label="Administration" className="admin-nav flex gap-1 overflow-x-auto">
        {RUBRIQUES.flatMap((r) => r.liens).map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={actif(l.href, l.exact) ? "page" : undefined}
            className="flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-sm text-white/70 hover:text-white"
          >
            <l.icone size={16} aria-hidden="true" />
            {l.texte}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Administration" className="admin-nav space-y-6">
      {RUBRIQUES.map((r) => (
        <div key={r.groupe}>
          <p className="px-3 text-[0.7rem] font-semibold tracking-[0.14em] text-white/40 uppercase">{r.groupe}</p>
          <ul className="mt-2 space-y-0.5">
            {r.liens.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={actif(l.href, l.exact) ? "page" : undefined}
                  className="flex h-10 items-center gap-3 rounded-md px-3 text-sm text-white/70 transition-colors hover:bg-white/5 hover:text-white"
                >
                  <l.icone size={18} aria-hidden="true" />
                  {l.texte}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
