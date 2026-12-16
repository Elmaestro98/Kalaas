import Link from "next/link";
import { ChevronLeft, ChevronRight, MessageCircle, Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { SECRETARIAT } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { lienWhatsApp } from "@/lib/telephone";
import { LIBELLE_TYPE_RDV, STATUT_RDV } from "@/lib/secretariat";
import Badge from "@/components/ui/badge";
import ConfirmAction from "@/components/ui/confirm-action";
import { changerStatutRendezVous, supprimerRendezVous } from "./actions";
import AppointmentForm from "./appointment-form";

const JOUR_MS = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const heure = (d: Date) => d.toISOString().slice(11, 16).replace(":", " h ");
const formatJour = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

// Lundi de la semaine contenant la date
function lundi(d: Date) {
  const l = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  l.setUTCDate(l.getUTCDate() - ((l.getUTCDay() + 6) % 7));
  return l;
}

export default async function AppointmentsPage({ searchParams }: { searchParams: Promise<{ semaine?: string }> }) {
  const { institut, db } = await exigerRole(...SECRETARIAT);
  const { semaine } = await searchParams;
  const aujourdhui = dateDuJour();
  const choisie = semaine && /^\d{4}-\d{2}-\d{2}$/.test(semaine) ? new Date(`${semaine}T00:00:00Z`) : aujourdhui;
  const debut = lundi(Number.isNaN(choisie.getTime()) ? aujourdhui : choisie);
  const fin = new Date(debut.getTime() + 7 * JOUR_MS);

  const [rendezVous, membres] = await Promise.all([
    db.rendezVous.findMany({
      where: { debut: { gte: debut, lt: fin } },
      orderBy: { debut: "asc" },
      include: { recuPar: { select: { utilisateur: { select: { nom: true } } } } },
    }),
    db.membre.findMany({
      where: { actif: true },
      select: { id: true, utilisateur: { select: { nom: true } } },
      orderBy: { utilisateur: { nom: "asc" } },
    }),
  ]);

  const jours = Array.from({ length: 7 }, (_, i) => new Date(debut.getTime() + i * JOUR_MS));
  const prevus = rendezVous.filter((r) => r.statut === "PREVU").length;

  // Message de rappel WhatsApp pré-rempli
  const rappel = (r: (typeof rendezVous)[number]) =>
    `Bonjour ${r.personne},\n\nNous vous rappelons votre rendez-vous à ${institut.nom} le ${formatJour.format(r.debut)} à ${heure(r.debut)}${
      r.objet ? ` (${r.objet})` : ""
    }.\n\nÀ bientôt.`;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <h1 className="text-2xl font-semibold lg:text-3xl">Rendez-vous</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {rendezVous.length} rendez-vous cette semaine · {prevus} à venir
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/appointments?semaine=${iso(new Date(debut.getTime() - 7 * JOUR_MS))}`}
            aria-label="Semaine précédente"
            className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </Link>
          <Link href="/appointments" className="flex h-10 items-center rounded-md border border-border bg-surface-200 px-3 text-sm hover:bg-surface-100">
            Cette semaine
          </Link>
          <Link
            href={`/appointments?semaine=${iso(fin)}`}
            aria-label="Semaine suivante"
            className="flex size-10 items-center justify-center rounded-md border border-border bg-surface-200 hover:bg-surface-100"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div className="space-y-4">
          {jours.map((j) => {
            const duJour = rendezVous.filter((r) => iso(r.debut) === iso(j));
            const estAujourdhui = iso(j) === iso(aujourdhui);
            if (duJour.length === 0 && !estAujourdhui) return null;
            return (
              <section key={iso(j)} className="rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)]">
                <h2
                  className={`border-b border-border px-4 py-2.5 text-sm font-semibold capitalize ${estAujourdhui ? "bg-gold-100 text-gold-700" : ""}`}
                >
                  {formatJour.format(j)}
                  {estAujourdhui && " · aujourd'hui"}
                </h2>
                {duJour.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-ink-muted">Aucun rendez-vous.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {duJour.map((r) => (
                      <li key={r.id} className={`px-4 py-3 ${r.statut === "ANNULE" ? "opacity-60" : ""}`}>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="w-16 font-semibold tabular-nums">{heure(r.debut)}</span>
                          <span className="font-medium">{r.personne}</span>
                          <span className="text-xs text-ink-muted">{LIBELLE_TYPE_RDV[r.type]}</span>
                          <Badge ton={STATUT_RDV[r.statut].ton}>{STATUT_RDV[r.statut].label}</Badge>
                        </div>
                        <p className="mt-0.5 pl-0 text-sm text-ink-muted sm:pl-[4.75rem]">
                          {r.objet} · {r.dureeMinutes} min
                          {r.recuPar && ` · reçu par ${r.recuPar.utilisateur.nom}`}
                          {r.telephone && ` · ${r.telephone}`}
                          {r.note && ` · ${r.note}`}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 sm:pl-[4.75rem]">
                          {(["HONORE", "REPORTE", "ANNULE"] as const)
                            .filter((s) => s !== r.statut)
                            .map((s) => (
                              <form key={s} action={changerStatutRendezVous}>
                                <input type="hidden" name="id" value={r.id} />
                                <input type="hidden" name="statut" value={s} />
                                <button
                                  type="submit"
                                  className="h-8 cursor-pointer rounded-md border border-border px-2.5 text-xs font-medium hover:bg-surface-100"
                                >
                                  {STATUT_RDV[s].label}
                                </button>
                              </form>
                            ))}
                          {r.telephone && r.statut === "PREVU" && (
                            <a
                              href={`${lienWhatsApp(r.telephone)}?text=${encodeURIComponent(rappel(r))}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-success hover:bg-surface-100"
                            >
                              <MessageCircle size={14} aria-hidden="true" />
                              Rappel WhatsApp
                            </a>
                          )}
                          <ConfirmAction
                            action={supprimerRendezVous}
                            champs={{ id: r.id }}
                            label="Supprimer"
                            icone={<Trash2 size={14} aria-hidden="true" />}
                            message={`Supprimer le rendez-vous avec ${r.personne} ?`}
                            labelConfirmer="Oui, supprimer"
                            taille="petite"
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {rendezVous.length === 0 && !(iso(aujourdhui) >= iso(debut) && iso(aujourdhui) < iso(fin)) && (
            <p className="rounded-lg border border-dashed border-border bg-surface-200 px-4 py-8 text-center text-sm text-ink-muted">
              Aucun rendez-vous cette semaine.
            </p>
          )}
        </div>

        <aside className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] lg:sticky lg:top-24">
          <h2 className="mb-3 font-semibold">Nouveau rendez-vous</h2>
          <AppointmentForm
            membres={membres.map((m) => ({ id: m.id, nom: m.utilisateur.nom }))}
            jour={iso(aujourdhui) >= iso(debut) && iso(aujourdhui) < iso(fin) ? iso(aujourdhui) : iso(debut)}
          />
        </aside>
      </div>
    </div>
  );
}
