"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import {
  analyserFichierNotes,
  importerNotes,
  type EtatAnalyseNotes,
  type ResultatImportNotes,
} from "./note-actions";
import { classeChamp } from "@/components/ui/field";

const etatInitial: EtatAnalyseNotes = {
  erreur: null,
  nomFichier: null,
  colonnes: [],
  lignes: [],
  total: 0,
  pretes: 0,
  enErreur: 0,
  ignorees: 0,
  notesACreer: 0,
  dejaSaisies: 0,
  aCreer: { ues: 0, matieres: 0, evaluations: 0 },
};

const STYLE_STATUT = {
  OK: "bg-success-soft text-success",
  ERREUR: "bg-danger-soft text-danger",
  DOUBLON: "bg-warning-soft text-warning",
} as const;
const LABEL_STATUT = { OK: "Prête", ERREUR: "Erreur", DOUBLON: "Ignorée" } as const;

// 1250 (centièmes) → « 12,5 »
const note = (v: number | null) => (v === null ? "—" : String(v / 100).replace(".", ","));

// Changer la « key » recrée l'assistant à neuf
export default function NoteImport() {
  const [cle, setCle] = useState(0);
  return <Assistant key={cle} onRecommencer={() => setCle((c) => c + 1)} />;
}

function Assistant({ onRecommencer }: { onRecommencer: () => void }) {
  const [analyse, analyser, enAnalyse] = useActionState(analyserFichierNotes, etatInitial);
  const [resultat, setResultat] = useState<ResultatImportNotes | null>(null);
  const [enImport, demarrer] = useTransition();
  // Le fichier est gardé pour être renvoyé à la confirmation (il est trop gros pour renvoyer les lignes)
  const [fichier, setFichier] = useState<File | null>(null);
  const [poidsContinu, setPoidsContinu] = useState(50);

  function importer() {
    if (!fichier) return;
    const donnees = new FormData();
    donnees.set("fichier", fichier);
    donnees.set("poidsContinu", String(poidsContinu));
    demarrer(async () => setResultat(await importerNotes(donnees)));
  }

  // ─── Résultat ───
  if (resultat && !resultat.erreur) {
    const c = resultat.creees;
    return (
      <div className="rounded-lg border border-border bg-surface-200 p-6">
        <p className="flex items-center gap-2 text-lg font-semibold text-success">
          <CheckCircle2 size={24} aria-hidden="true" />
          {resultat.notes} note{resultat.notes > 1 ? "s" : ""} importée{resultat.notes > 1 ? "s" : ""}
        </p>
        {(c.ues > 0 || c.matieres > 0 || c.evaluations > 0) && (
          <p className="mt-1 text-sm text-ink-muted">
            Créés automatiquement : {c.ues} UE ou module{c.ues > 1 ? "s" : ""}, {c.matieres} matière
            {c.matieres > 1 ? "s" : ""}, {c.evaluations} évaluation{c.evaluations > 1 ? "s" : ""}. Vous pouvez compléter
            crédits et coefficients dans la page de chaque formation.
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/grades"
            className="flex h-11 items-center rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover"
          >
            Voir les notes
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
          <h2 className="font-semibold">1. Votre fichier de notes</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Une ligne par étudiant et par matière. Colonnes : matricule (ou prénom et nom), année, UE ou module,
            matière, contrôle continu et/ou examen sur 20. Les apprenants doivent déjà être inscrits ; les matières et
            évaluations manquantes sont créées automatiquement. Une note déjà saisie n&apos;est jamais écrasée.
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
          <label htmlFor="poidsContinu" className="text-sm font-medium">
            Poids du contrôle continu (%)
          </label>
          <input
            id="poidsContinu"
            name="poidsContinu"
            type="number"
            min={0}
            max={100}
            value={poidsContinu}
            onChange={(e) => setPoidsContinu(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
            className={classeChamp()}
          />
          <p className="text-xs text-ink-muted">
            Examen : {100 - poidsContinu} %. Appliqué aux évaluations et modules créés par l&apos;import.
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
              <b>{analyse.notesACreer}</b> note{analyse.notesACreer > 1 ? "s" : ""} à importer ({analyse.pretes} lignes
              prêtes)
            </li>
            <li>
              <b>{analyse.enErreur}</b> ligne{analyse.enErreur > 1 ? "s" : ""} en erreur · <b>{analyse.ignorees}</b>{" "}
              ignorée{analyse.ignorees > 1 ? "s" : ""}
            </li>
            <li>
              <b>{analyse.dejaSaisies}</b> note{analyse.dejaSaisies > 1 ? "s" : ""} déjà saisie
              {analyse.dejaSaisies > 1 ? "s" : ""} (conservée{analyse.dejaSaisies > 1 ? "s" : ""})
            </li>
            <li>
              À créer : {analyse.aCreer.ues} UE/module{analyse.aCreer.ues > 1 ? "s" : ""}, {analyse.aCreer.matieres}{" "}
              matière{analyse.aCreer.matieres > 1 ? "s" : ""}, {analyse.aCreer.evaluations} évaluation
              {analyse.aCreer.evaluations > 1 ? "s" : ""}
            </li>
          </ul>

          <div className="mt-4 max-h-[28rem] overflow-auto rounded-md border border-border">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="sticky top-0 bg-surface-100 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">Ligne</th>
                  <th scope="col" className="px-3 py-2">Étudiant · matière</th>
                  <th scope="col" className="px-3 py-2 text-right">CC</th>
                  <th scope="col" className="px-3 py-2 text-right">Examen</th>
                  <th scope="col" className="px-3 py-2">État</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {analyse.lignes.map((l) => (
                  <tr key={l.numero}>
                    <td className="px-3 py-2 text-ink-muted tabular-nums">{l.numero}</td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{l.etudiant}</span>
                      <span className="block text-xs text-ink-muted">{l.matiere}</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{note(l.continu)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{note(l.examen)}</td>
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
              disabled={enImport || analyse.notesACreer === 0 || !fichier}
              className="h-12 cursor-pointer rounded-md bg-gold-500 px-6 font-semibold text-navy-900 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {enImport
                ? "Import en cours…"
                : `Importer ${analyse.notesACreer} note${analyse.notesACreer > 1 ? "s" : ""}`}
            </button>
            <p className="text-sm text-ink-muted">Les lignes en erreur ou ignorées ne seront pas importées.</p>
          </div>
        </section>
      )}
    </div>
  );
}
