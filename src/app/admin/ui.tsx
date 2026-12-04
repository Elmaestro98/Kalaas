import type { ReactNode } from "react";
import Link from "next/link";

// ─── Briques visuelles de la console d'administration ───
// Les chiffres (montants, dates, compteurs) sont composés en « registre » : police à chasse fixe,
// chiffres alignés en colonnes (classe .chiffre, définie dans admin.css).

// En-tête de page : rubrique, titre, résumé et actions à droite
export function EnTete({
  rubrique,
  titre,
  resume,
  actions,
}: {
  rubrique: string;
  titre: string;
  resume?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-[0.14em] text-gold-700 uppercase">{rubrique}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight lg:text-[1.75rem]">{titre}</h1>
        {resume && <p className="mt-1 text-sm text-ink-muted">{resume}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

// Carte de contenu : titre, aide, action à droite (lien, filtre…)
export function Panneau({
  titre,
  aide,
  action,
  children,
  className = "",
  sansMarge = false,
}: {
  titre: ReactNode;
  aide?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  sansMarge?: boolean; // contenu collé aux bords (tableaux, listes)
}) {
  return (
    <section className={`overflow-hidden rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)] ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h2 className="text-[0.95rem] font-semibold">{titre}</h2>
          {aide && <p className="mt-0.5 text-xs text-ink-muted">{aide}</p>}
        </div>
        {action}
      </div>
      <div className={sansMarge ? "mt-3" : "px-5 pt-4 pb-5"}>{children}</div>
    </section>
  );
}

// Indicateur chiffré ; « vedette » = fond marine, chiffre or (un seul par rangée)
export function Indicateur({
  label,
  valeur,
  unite,
  detail,
  vedette = false,
  ton,
}: {
  label: string;
  valeur: string;
  unite?: string;
  detail?: ReactNode;
  vedette?: boolean;
  ton?: "danger";
}) {
  return (
    <div
      className={`rounded-lg p-4 ${
        vedette ? "bg-navy-900 text-white" : "border border-border bg-surface-200 shadow-[var(--shadow-card)]"
      }`}
    >
      <p className={`text-xs font-medium tracking-wide uppercase ${vedette ? "text-white/60" : "text-ink-muted"}`}>{label}</p>
      <p className="mt-2 flex items-baseline gap-1.5 whitespace-nowrap">
        <span
          className={`chiffre text-[1.65rem] leading-none font-semibold ${
            vedette ? "text-gold-500" : ton === "danger" ? "text-danger" : ""
          }`}
        >
          {valeur}
        </span>
        {unite && <span className={`text-xs ${vedette ? "text-white/60" : "text-ink-muted"}`}>{unite}</span>}
      </p>
      {detail && <p className={`mt-2 text-xs ${vedette ? "text-white/60" : "text-ink-muted"}`}>{detail}</p>}
    </div>
  );
}

// Sélecteur segmenté (période, filtres) : liens, l'option active est marquée
export function Segments({ label, options }: { label: string; options: { href: string; texte: string; actif: boolean }[] }) {
  return (
    <nav aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-md border border-border bg-surface-200 p-0.5">
      {options.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          aria-current={o.actif ? "page" : undefined}
          className={`flex h-8 items-center rounded-sm px-3 text-sm transition-colors ${
            o.actif ? "bg-navy-900 font-medium text-white" : "text-ink-muted hover:bg-surface-100 hover:text-ink"
          }`}
        >
          {o.texte}
        </Link>
      ))}
    </nav>
  );
}
