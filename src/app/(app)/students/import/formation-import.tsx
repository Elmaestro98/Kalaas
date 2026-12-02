"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import {
  analyserFichierFormations,
  importerFormations,
  type EtatAnalyseFormations,
  type ResultatImportFormations,
} from "./formation-actions";
import { formatFcfa } from "@/lib/format";

const etatInitial: EtatAnalyseFormations = { erreur: null, nomFichier: null, lignes: [], colonnes: [] };

const STYLE_STATUT = {
  OK: "bg-success-soft text-success",
  ERREUR: "bg-danger-soft text-danger",
  DOUBLON: "bg-warning-soft text-warning",
} as const;
const LABEL_STATUT = { OK: "Prête", ERREUR: "Erreur", DOUBLON: "Ignorée" } as const;

// Changer la « key » recrée l'assistant à neuf
export default function FormationImport() {
  const [cle, setCle] = useState(0);
  return <Assistant key={cle} onRecommencer={() => setCle((c) => c + 1)} />;
}

function Assistant({ onRecommencer }: { onRecommencer: () => void }) {
  const [analyse, analyser, enAnalyse] = useActionState(analyserFichierFormations, etatInitial);
  const [resultat, setResultat] = useState<ResultatImportFormations | null>(null);
  const [enImport, demarrer] = useTransition();

  const pretes = analyse.lignes.filter((l) => l.statut === "OK");
  const nbErreurs = analyse.lignes.filter((l) => l.statut === "ERREUR").length;
  const nbIgnorees = analyse.lignes.filter((l) => l.statut === "DOUBLON").length;

  function importer() {
    demarrer(async () => {
      setResultat(await importerFormations({ lignes: pretes.map((l) => ({ numero: l.numero, valeurs: l.valeurs })) }));
    });
  }

  // ─── Résultat ───
  if (resultat && !resultat.erreur) {
    return (
      <div className="rounded-lg border border-border bg-surface-200 p-6">
        <p className="flex items-center gap-2 text-lg font-semibold text-success">
          <CheckCircle2 size={24} aria-hidden="true" />
          {resultat.creees} formation{resultat.creees > 1 ? "s" : ""} créée{resultat.creees > 1 ? "s" : ""}
        </p>
        <p className="mt-1 text-sm text-ink-muted">Étape suivante : importer les sessions (onglet « Sessions »).</p>
        {resultat.echecs.length > 0 && (
          <div className="mt-4 rounded-md bg-warning-soft p-4 text-sm">
            <p className="font-semibold text-warning">{resultat.echecs.length} ligne(s) non créée(s)</p>
            <ul className="mt-2 space-y-1">
              {resultat.echecs.map((e) => (
                <li key={e.numero}>
                  Ligne {e.numero} · {e.nom} : {e.raison}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/students/import?type=sessions"
            className="flex h-11 items-center rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover"
          >
            Importer les sessions
          </Link>
          <Link
            href="/courses"
            className="flex h-11 items-center rounded-md border border-border px-5 font-medium text-ink hover:bg-surface-100"
          >
            Voir les formations
          </Link>
          <button
            type="button"
            onClick={onRecommencer}
            className="flex h-11 cursor-pointer items-center rounded-md border border-border px-5 font-medium text-ink hover:bg-surface-100"
          >
            Importer un autre fichier
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ─── Étape 1 : le fichier ─── */}
      <form action={analyser} className="space-y-5 rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">1. Votre fichier de formations</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Une ligne par formation (un niveau par ligne pour la Licence, le BTS ou la Santé). Colonnes : type,
              filière, niveau ou intitulé, frais d&apos;inscription, nombre et montant des mensualités.
            </p>
          </div>
          <a
            href="/students/import/formations-template"
            download
            className="flex h-10 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium text-ink hover:bg-surface-100"
          >
            <Download size={16} aria-hidden="true" />
            Télécharger le modèle
          </a>
        </div>

        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border bg-surface-100 px-6 py-8 text-center hover:border-gold-500">
          <FileSpreadsheet size={32} className="text-gold-700" aria-hidden="true" />
          <span className="font-medium">Choisir le fichier</span>
          <span className="text-xs text-ink-muted">900 Ko maximum · 300 formations maximum</span>
          <input type="file" name="fichier" accept=".xlsx,.csv" required className="mt-2 text-sm" />
        </label>

        {analyse.erreur && (
          <p role="alert" className="rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">
            {analyse.erreur}
          </p>
        )}

        <button
          type="submit"
          disabled={enAnalyse}
          className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover disabled:opacity-60 sm:w-auto"
        >
          <Upload size={18} aria-hidden="true" />
          {enAnalyse ? "Analyse…" : analyse.lignes.length ? "Analyser à nouveau" : "Analyser le fichier"}
        </button>
      </form>

      {/* ─── Étape 2 : l'aperçu ─── */}
      {analyse.lignes.length > 0 && (
        <section className="rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
          <h2 className="font-semibold">2. Vérifiez avant de créer</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {analyse.nomFichier} · colonnes reconnues : {analyse.colonnes.join(", ")} · {pretes.length} prête
            {pretes.length > 1 ? "s" : ""}, {nbErreurs} en erreur, {nbIgnorees} ignorée{nbIgnorees > 1 ? "s" : ""}
          </p>

          <div className="mt-4 max-h-[28rem] overflow-auto rounded-md border border-border">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="sticky top-0 bg-surface-100 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">Ligne</th>
                  <th scope="col" className="px-3 py-2">Formation</th>
                  <th scope="col" className="px-3 py-2 text-right">Inscription</th>
                  <th scope="col" className="px-3 py-2 text-right">Scolarité</th>
                  <th scope="col" className="px-3 py-2">État</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {analyse.lignes.map((l) => (
                  <tr key={l.numero}>
                    <td className="px-3 py-2 text-ink-muted tabular-nums">{l.numero}</td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{l.intitule}</span>
                      <span className="block text-xs text-ink-muted">{l.type ?? l.valeurs.type ?? "—"}</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatFcfa(l.fraisInscription)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {l.prixTotal ? formatFcfa(l.prixTotal) : "—"}
                      {l.prixTotal && l.nbMensualites ? (
                        <span className="block text-xs text-ink-muted">
                          {l.nbMensualites} × {formatFcfa(Math.round(l.prixTotal / l.nbMensualites))}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STYLE_STATUT[l.statut]}`}>
                        {LABEL_STATUT[l.statut]}
                      </span>
                      {l.message && <span className="ml-2 text-xs text-ink-muted">{l.message}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {resultat?.erreur && (
            <p role="alert" className="mt-4 rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">
              {resultat.erreur}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={importer}
              disabled={enImport || pretes.length === 0}
              className="h-12 cursor-pointer rounded-md bg-gold-500 px-6 font-semibold text-navy-900 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {enImport ? "Création en cours…" : `Créer ${pretes.length} formation${pretes.length > 1 ? "s" : ""}`}
            </button>
            {(nbErreurs > 0 || nbIgnorees > 0) && (
              <p className="text-sm text-ink-muted">
                Les lignes en erreur ou ignorées ne seront pas créées : corrigez le fichier puis analysez-le à nouveau.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
