import Link from "next/link";
import { Search, Trash2 } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { exigerRole } from "@/lib/tenant";
import { SECRETARIAT } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { formatDate } from "@/lib/format";
import { SENS_COURRIER, STATUT_COURRIER } from "@/lib/secretariat";
import Badge from "@/components/ui/badge";
import ConfirmAction from "@/components/ui/confirm-action";
import { classeChamp } from "@/components/ui/field";
import { changerStatutCourrier, supprimerCourrier } from "./actions";
import MailForm from "./mail-form";

type Filtres = { q?: string; sens?: string; statut?: string };

const FILTRES_STATUT = [
  ["", "Tous"],
  ["A_TRAITER", "À traiter"],
  ["TRAITE", "Traités"],
  ["ARCHIVE", "Archivés"],
] as const;

export default async function MailPage({ searchParams }: { searchParams: Promise<Filtres> }) {
  const { db } = await exigerRole(...SECRETARIAT);
  const { q = "", sens = "", statut = "" } = await searchParams;

  const where: Prisma.CourrierWhereInput = {
    ...(sens === "ARRIVEE" || sens === "DEPART" ? { sens } : {}),
    ...(statut === "A_TRAITER" || statut === "TRAITE" || statut === "ARCHIVE" ? { statut } : {}),
    ...(q.trim()
      ? {
          OR: [
            { objet: { contains: q.trim(), mode: "insensitive" } },
            { correspondant: { contains: q.trim(), mode: "insensitive" } },
            { numero: { contains: q.trim(), mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [courriers, aTraiter, membres] = await Promise.all([
    db.courrier.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 200,
      include: { transmisA: { select: { utilisateur: { select: { nom: true } } } } },
    }),
    db.courrier.count({ where: { statut: "A_TRAITER" } }),
    db.membre.findMany({
      where: { actif: true },
      select: { id: true, utilisateur: { select: { nom: true } } },
      orderBy: { utilisateur: { nom: "asc" } },
    }),
  ]);

  const lien = (changes: Filtres) => {
    const p = new URLSearchParams();
    const v = { q, sens, statut, ...changes };
    for (const [k, val] of Object.entries(v)) if (val) p.set(k, val);
    const t = p.toString();
    return `/mail${t ? `?${t}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-semibold lg:text-3xl">Courrier</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Registre du courrier arrivé et envoyé · {aTraiter} courrier{aTraiter > 1 ? "s" : ""} à traiter
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">
        <section>
          <form className="flex gap-2" role="search">
            {sens && <input type="hidden" name="sens" value={sens} />}
            {statut && <input type="hidden" name="statut" value={statut} />}
            <label htmlFor="q" className="sr-only">
              Rechercher
            </label>
            <input id="q" name="q" defaultValue={q} placeholder="Objet, correspondant ou numéro…" className={classeChamp()} />
            <button
              type="submit"
              aria-label="Rechercher"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md bg-action text-on-action hover:bg-action-hover"
            >
              <Search size={18} aria-hidden="true" />
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-2">
            {(
              [
                ["", "Arrivés et envoyés"],
                ["ARRIVEE", "Arrivés"],
                ["DEPART", "Envoyés"],
              ] as const
            ).map(([v, l]) => (
              <Link
                key={v}
                href={lien({ sens: v })}
                aria-current={sens === v ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-sm ${
                  sens === v ? "border-navy-900 bg-navy-900 font-medium text-white" : "border-border text-ink-muted hover:text-ink"
                }`}
              >
                {l}
              </Link>
            ))}
            <span className="mx-1 w-px bg-border" aria-hidden="true" />
            {FILTRES_STATUT.map(([v, l]) => (
              <Link
                key={v}
                href={lien({ statut: v })}
                aria-current={statut === v ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-sm ${
                  statut === v ? "border-navy-900 bg-navy-900 font-medium text-white" : "border-border text-ink-muted hover:text-ink"
                }`}
              >
                {l}
              </Link>
            ))}
          </div>

          {courriers.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border bg-surface-200 px-4 py-10 text-center text-sm text-ink-muted">
              Aucun courrier ne correspond.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)]">
              {courriers.map((c) => (
                <li key={c.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-xs font-semibold">{c.numero}</span>
                    <Badge ton={c.sens === "ARRIVEE" ? "info" : "gold"}>{SENS_COURRIER[c.sens].label}</Badge>
                    <Badge ton={STATUT_COURRIER[c.statut].ton}>{STATUT_COURRIER[c.statut].label}</Badge>
                    <span className="ml-auto text-xs text-ink-muted tabular-nums">{formatDate(c.date)}</span>
                  </div>
                  <p className="mt-1 font-medium">{c.objet}</p>
                  <p className="text-xs text-ink-muted">
                    {c.sens === "ARRIVEE" ? "De" : "À"} {c.correspondant}
                    {c.transmisA && ` · ${c.sens === "ARRIVEE" ? "transmis à" : "suivi par"} ${c.transmisA.utilisateur.nom}`}
                    {c.note && ` · ${c.note}`}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {(["A_TRAITER", "TRAITE", "ARCHIVE"] as const)
                      .filter((s) => s !== c.statut)
                      .map((s) => (
                        <form key={s} action={changerStatutCourrier}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="statut" value={s} />
                          <button
                            type="submit"
                            className="h-8 cursor-pointer rounded-md border border-border px-2.5 text-xs font-medium hover:bg-surface-100"
                          >
                            {s === "A_TRAITER" ? "Remettre à traiter" : s === "TRAITE" ? "Marquer traité" : "Archiver"}
                          </button>
                        </form>
                      ))}
                    <ConfirmAction
                      action={supprimerCourrier}
                      champs={{ id: c.id }}
                      label="Supprimer"
                      icone={<Trash2 size={14} aria-hidden="true" />}
                      message={`Supprimer le courrier ${c.numero} du registre ? Son numéro ne sera pas réattribué.`}
                      labelConfirmer="Oui, supprimer"
                      taille="petite"
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] lg:sticky lg:top-24">
          <h2 className="mb-3 font-semibold">Nouveau courrier</h2>
          <MailForm membres={membres.map((m) => ({ id: m.id, nom: m.utilisateur.nom }))} jour={dateDuJour().toISOString().slice(0, 10)} />
        </aside>
      </div>
    </div>
  );
}
