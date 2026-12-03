"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import {
  analyserFichierProgramme,
  importerProgramme,
  type EtatAnalyseProgramme,
  type ResultatImportProgramme,
} from "./programme-actions";
import { classeChamp } from "@/components/ui/field";

const etatInitial: EtatAnalyseProgramme = {
  erreur: null,
  nomFichier: null,
  colonnes: [],
  lignes: [],
  total: 0,
  pretes: 0,
  enErreur: 0,
  ignorees: 0,
  aCreer: { unites: 0, matieres: 0 },
  aCompleter: { unites: 0, matieres: 0 },
};

const STYLE_STATUT = {
  OK: "bg-success-soft text-success",
  ERREUR: "bg-danger-soft text-danger",
  DOUBLON: "bg-warning-soft text-warning",
} as const;
const LABEL_STATUT = { OK: "Prête", ERREUR: "Erreur", DOUBLON: "Ignorée" } as const;

// Changer la « key » recrée l'assistant à neuf
export default function ProgrammeImport() {
  const [cle, setCle] = useState(0);
  return <Assistant key={cle} onRecommencer={() => setCle((c) => c + 1)} />;
}

function Assistant({ onRecommencer }: { onRecommencer: () => void }) {
  const [analyse, analyser, enAnalyse] = useActionState(analyserFichierProgramme, etatInitial);
  const [resultat, setResultat] = useState<ResultatImportProgramme | null>(null);
  const [enImport, demarrer] = useTransition();
  // Le fichier est gardé pour être renvoyé et revérifié à la confirmation
  const [fichier, setFichier] = useState<File | null>(null);
  const [poidsContinu, setPoidsContinu] = useState(50);

  const aFaire =
    analyse.aCreer.unites + analyse.aCreer.matieres + analyse.aCompleter.unites + analyse.aCompleter.matieres;

  function importer() {
    if (!fichier) return;
    const donnees = new FormData();
    donnees.set("fichier", fichier);
    donnees.set("poidsContinu", String(poidsContinu));
    demarrer(async () => setResultat(await importerProgramme(donnees)));
  }

  // ─── Résultat ───
  if (resultat && !resultat.erreur) {
    const { creees, completees } = resultat;
    return (
      <div className="rounded-lg border border-border bg-surface-200 p-6">
        <p className="flex items-center gap-2 text-lg font-semibold text-success">
          <CheckCircle2 size={24} aria-hidden="true" />
          Programme importé
        </p>
        <ul className="mt-2 space-y-1 text-sm">
          <li>
            Créés : {creees.unites} UE ou module{creees.unites > 1 ? "s" : ""}, {creees.matieres} matière
            {creees.matieres > 1 ? "s" : ""}
          </li>
          <li>
            Complétés (crédits, coefficients, codes…) : {completees.unites} UE ou module
            {completees.unites > 1 ? "s" : ""}, {completees.matieres} matière{completees.matieres > 1 ? "s" : ""}
          </li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/courses"
            className="flex h-11 items-center rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover"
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
        <div>
          <h2 className="font-semibold">1. Votre programme : UE et matières</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Une ligne par matière. Colonnes : formation (plusieurs possibles, séparées par « | »), semestre, code et
            nom de l&apos;UE (le module en Santé), crédits, code et nom de la matière, coefficient. Ce qui existe déjà
            n&apos;est jamais modifié : seuls les champs vides sont complétés.
          </p>
        </div>

        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border bg-surface-100 px-6 py-8 text-center hover:border-gold-500">
          <FileSpreadsheet size={32} className="text-gold-700" aria-hidden="true" />
          <span className="font-medium">Choisir le fichier</span>
          <span className="text-xs text-ink-muted">900 Ko maximum · 5 000 lignes maximum</span>
          <input
            type="file"
            name="fichier"
            accept=".xlsx,.csv"
            required
            onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
            className="mt-2 text-sm"
          />
        </label>

        <div className="max-w-sm space-y-1.5">
          <label htmlFor="poidsContinuProgramme" className="text-sm font-medium">
            Santé : poids du contrôle continu (%)
          </label>
          <input
            id="poidsContinuProgramme"
            type="number"
            min={0}
            max={100}
            value={poidsContinu}
            onChange={(e) => setPoidsContinu(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
            className={classeChamp()}
          />
          <p className="text-xs text-ink-muted">
            Examen de synthèse : {100 - poidsContinu} %. Appliqué aux modules Santé créés par l&apos;import.
          </p>
        </div>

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
          {enAnalyse ? "Analyse…" : analyse.total ? "Analyser à nouveau" : "Analyser le fichier"}
        </button>
      </form>

      {/* ─── Étape 2 : l'aperçu ─── */}
      {analyse.total > 0 && (
        <section className="rounded-lg border border-border bg-surface-200 p-5 lg:p-6">
          <h2 className="font-semibold">2. Vérifiez avant d&apos;importer</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {analyse.nomFichier} · colonnes reconnues : {analyse.colonnes.join(", ")}
          </p>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <li>
              À créer : <b>{analyse.aCreer.unites}</b> UE/module{analyse.aCreer.unites > 1 ? "s" : ""},{" "}
              <b>{analyse.aCreer.matieres}</b> matière{analyse.aCreer.matieres > 1 ? "s" : ""}
            </li>
            <li>
              À compléter : <b>{analyse.aCompleter.unites}</b> UE/module{analyse.aCompleter.unites > 1 ? "s" : ""},{" "}
              <b>{analyse.aCompleter.matieres}</b> matière{analyse.aCompleter.matieres > 1 ? "s" : ""}
            </li>
            <li>
              {analyse.pretes} ligne{analyse.pretes > 1 ? "s" : ""} prête{analyse.pretes > 1 ? "s" : ""} ·{" "}
              {analyse.enErreur} en erreur · {analyse.ignorees} déjà à jour
            </li>
          </ul>

          <div className="mt-4 max-h-[28rem] overflow-auto rounded-md border border-border">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="sticky top-0 bg-surface-100 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">Ligne</th>
                  <th scope="col" className="px-3 py-2">Matière · UE</th>
                  <th scope="col" className="px-3 py-2">Formation</th>
                  <th scope="col" className="px-3 py-2">État</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {analyse.lignes.map((l) => (
                  <tr key={l.numero}>
                    <td className="px-3 py-2 text-ink-muted tabular-nums">{l.numero}</td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{l.matiere}</span>
                      <span className="block text-xs text-ink-muted">{l.ue}</span>
                    </td>
                    <td className="px-3 py-2 text-xs">{l.formation}</td>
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
          {analyse.pretes > analyse.lignes.filter((l) => l.statut === "OK").length && (
            <p className="mt-2 text-xs text-ink-muted">
              Aperçu limité : toutes les erreurs sont affichées, mais seulement une partie des lignes prêtes.
            </p>
          )}

          {resultat?.erreur && (
            <p role="alert" className="mt-4 rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">
              {resultat.erreur}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={importer}
              disabled={enImport || aFaire === 0 || !fichier}
              className="h-12 cursor-pointer rounded-md bg-gold-500 px-6 font-semibold text-navy-900 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {enImport ? "Import en cours…" : "Importer le programme"}
            </button>
            <p className="text-sm text-ink-muted">Les lignes en erreur ou déjà à jour ne changent rien.</p>
          </div>
        </section>
      )}
    </div>
  );
}
