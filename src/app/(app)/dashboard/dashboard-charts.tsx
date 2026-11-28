"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LigneEvolution } from "@/lib/rapports-donnees";
import type { ModePaiementSaisie } from "@/lib/paiements";
import { LABEL_MODE } from "@/lib/paiements";
import { formatFcfa, formatNombre } from "@/lib/format";

type DashboardChartsProps = {
  historique: LigneEvolution[];
  parMode: { mode: ModePaiementSaisie; montant: number; nombre: number }[];
  parFormation: { formation: string; montant: number }[];
  resteARecouvrer: number;
};

const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
const moisCourt = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });
const moisLong = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const COULEURS_MODE = ["var(--chart-1)", "var(--gold-500)", "var(--success)", "var(--info)"];

function donneesMois(ligne: LigneEvolution) {
  return {
    ...ligne,
    mois: moisCourt.format(ligne.debut),
  };
}

function EvolutionTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: LigneEvolution & { mois: string }; dataKey: string; value: number }>;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-md border border-border bg-surface-200 px-3 py-2 text-sm shadow-raised">
      <p className="text-xs font-medium capitalize text-ink-muted">{moisLong.format(point.debut)}</p>
      <dl className="mt-1 space-y-1">
        {payload.map((serie) => (
          <div key={serie.dataKey} className="flex items-center justify-between gap-5">
            <dt className="text-xs text-ink-muted">
              {serie.dataKey === "encaisse" ? "Encaissé" : serie.dataKey === "paie" ? "Paie" : "Dépenses"}
            </dt>
            <dd className="font-semibold tabular-nums">{formatFcfa(Number(serie.value))}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function DashboardCharts({
  historique,
  parMode,
  parFormation,
  resteARecouvrer,
}: DashboardChartsProps) {
  const [nombreMois, setNombreMois] = useState<6 | 12>(6);
  const donnees = historique.slice(-nombreMois).map(donneesMois);
  const modes = parMode.filter((m) => m.montant > 0);
  const totalMode = modes.reduce((total, m) => total + m.montant, 0);
  const formations = parFormation.slice(0, 5);

  return (
    <section className="mt-6" aria-labelledby="titre-graphiques">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-700">Vue financière</p>
          <h2 id="titre-graphiques" className="mt-1 font-semibold">Évolution de la trésorerie</h2>
        </div>
        <div className="flex rounded-md border border-border bg-surface-200 p-1" aria-label="Période affichée">
          {([6, 12] as const).map((nombre) => (
            <button
              key={nombre}
              type="button"
              onClick={() => setNombreMois(nombre)}
              aria-pressed={nombreMois === nombre}
              className={`h-8 rounded-sm px-3 text-xs font-medium ${
                nombreMois === nombre
                  ? "bg-navy-900 text-white"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {nombre} mois
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(260px,0.8fr)]">
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Encaissements sur {nombreMois} mois</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {formatFcfa(donnees.reduce((total, ligne) => total + ligne.encaisse, 0))}
          </p>
          {donnees.every((ligne) => ligne.encaisse === 0) ? (
            <p className="mt-8 rounded-md bg-surface-100 p-6 text-center text-sm text-ink-muted">
              Aucun encaissement sur cette période.
            </p>
          ) : (
            <div className="mt-4 h-72" role="img" aria-label="Courbe des encaissements, paiements et dépenses">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={donnees} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="encaissement" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="mois"
                    tick={{ fill: "var(--ink-muted)", fontSize: 12 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--border)" }}
                    minTickGap={24}
                  />
                  <YAxis
                    tickFormatter={(value: number) => compact.format(value)}
                    tick={{ fill: "var(--ink-muted)", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    width={48}
                  />
                  <Tooltip content={<EvolutionTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="encaisse"
                    name="Encaissé"
                    stroke="var(--chart-1)"
                    strokeWidth={2.5}
                    fill="url(#encaissement)"
                    activeDot={{ r: 5, fill: "var(--chart-1)", stroke: "var(--surface-200)", strokeWidth: 2 }}
                    isAnimationActive
                  />
                  <Area
                    type="monotone"
                    dataKey="paie"
                    name="Paie"
                    stroke="var(--gold-700)"
                    strokeWidth={1.5}
                    fill="transparent"
                    isAnimationActive
                  />
                  <Area
                    type="monotone"
                    dataKey="depenses"
                    name="Dépenses"
                    stroke="var(--danger)"
                    strokeWidth={1.5}
                    fill="transparent"
                    isAnimationActive
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-xs font-medium text-ink-muted hover:text-ink">Afficher les valeurs</summary>
            <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-border">
              <table className="w-full text-xs">
                <tbody className="divide-y divide-border">
                  {donnees.map((ligne) => (
                    <tr key={ligne.cle}>
                      <th scope="row" className="px-3 py-2 text-left font-normal capitalize text-ink-muted">
                        {moisLong.format(ligne.debut)}
                      </th>
                      <td className="px-3 py-2 text-right tabular-nums">{formatFcfa(ligne.encaisse)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Moyens de paiement</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatFcfa(totalMode)}</p>
          {modes.length === 0 ? (
            <p className="mt-8 rounded-md bg-surface-100 p-6 text-center text-sm text-ink-muted">
              Aucun paiement ce mois-ci.
            </p>
          ) : (
            <>
              <div className="mx-auto mt-2 h-52 max-w-72" role="img" aria-label="Répartition des encaissements par moyen de paiement">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={modes}
                      dataKey="montant"
                      nameKey="mode"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={82}
                      paddingAngle={3}
                      isAnimationActive
                    >
                      {modes.map((mode, index) => (
                        <Cell key={mode.mode} fill={COULEURS_MODE[index % COULEURS_MODE.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [
                        formatFcfa(Number(value)),
                        LABEL_MODE[String(name) as ModePaiementSaisie] ?? String(name),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <dl className="space-y-2">
                {modes.map((mode, index) => (
                  <div key={mode.mode} className="flex items-center gap-2 text-sm">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ background: COULEURS_MODE[index % COULEURS_MODE.length] }}
                      aria-hidden="true"
                    />
                    <dt className="flex-1 text-ink-muted">{LABEL_MODE[mode.mode]}</dt>
                    <dd className="font-semibold tabular-nums">{formatNombre(mode.montant)} FCFA</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {resteARecouvrer > 0 && (
            <p className="mt-4 border-t border-border pt-3 text-xs text-ink-muted">
              Reste à recouvrer : <span className="font-semibold text-danger tabular-nums">{formatFcfa(resteARecouvrer)}</span>
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-border bg-surface-200 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <p className="text-sm text-ink-muted">Ce mois-ci</p>
            <h3 className="mt-1 font-semibold">Encaissements par formation</h3>
          </div>
          <span className="text-xs text-ink-muted">Top 5</span>
        </div>
        {formations.length === 0 ? (
          <p className="mt-4 rounded-md bg-surface-100 p-6 text-center text-sm text-ink-muted">
            Aucun encaissement ce mois-ci.
          </p>
        ) : (
          <div className="mt-3 h-64" role="img" aria-label="Graphique des encaissements par formation">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={formations} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="formation"
                  width={150}
                  tick={{ fill: "var(--ink)", fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--surface-100)" }}
                  formatter={(value) => [formatFcfa(Number(value)), "Encaissé"]}
                />
                <Bar dataKey="montant" fill="var(--chart-1)" radius={[0, 6, 6, 0]} maxBarSize={22} isAnimationActive />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
