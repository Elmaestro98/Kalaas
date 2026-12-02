"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { modifierFormation, type EtatFormation } from "../../actions";
import Field, { classeChamp, idDescription } from "@/components/ui/field";
import MoneyInput from "@/components/ui/money-input";
import { formatFcfa } from "@/lib/format";
import { grouperMontants, repartirMontant } from "@/lib/echeancier";
import { CYCLES, aDesNiveaux, codeNiveau, estLmd, estSante, intituleNiveau, type Cycle } from "@/lib/lmd";

const etatInitial: EtatFormation = { erreurs: {}, erreurGenerale: null };

export type FormationModifiable = {
  id: string;
  intitule: string;
  cycle: Cycle;
  filiere: string | null;
  niveau: number | null;
  dureeMois: number;
  fraisInscription: number;
  prixTotal: number;
  nbMensualites: number;
};

export default function CourseEditForm({ formation: f, filieres }: { formation: FormationModifiable; filieres: string[] }) {
  const [etat, envoyer, enCours] = useActionState(modifierFormation.bind(null, f.id), etatInitial);
  const erreurs = etat.erreurs;

  const [intitule, setIntitule] = useState(f.intitule);
  const [filiere, setFiliere] = useState(f.filiere ?? "");
  const [duree, setDuree] = useState(f.dureeMois);
  const [nbMensualites, setNbMensualites] = useState(f.nbMensualites);
  const [frais, setFrais] = useState(f.fraisInscription);
  const [prix, setPrix] = useState(f.prixTotal);

  const lmd = estLmd(f.cycle);
  const sante = estSante(f.cycle);
  const avecNiveaux = aDesNiveaux(f.cycle);
  const avecFiliere = lmd || sante || f.cycle === "SECONDAIRE";
  const groupes = grouperMontants(repartirMontant(prix, nbMensualites));

  return (
    <form action={envoyer} className="space-y-8">
      <section className="space-y-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Informations</h2>

        <p className="rounded-md bg-surface-100 px-4 py-3 text-sm">
          <span className="text-ink-muted">Type : </span>
          <b>{CYCLES[f.cycle].label}</b>
          {avecNiveaux && (
            <>
              <span className="text-ink-muted"> · {estSante(f.cycle) ? "Cohorte" : "Niveau"} : </span>
              <b>{codeNiveau(f.cycle, f.niveau)}</b>
            </>
          )}
          <span className="mt-1 block text-xs text-ink-muted">
            {estSante(f.cycle)
              ? "Le type et la cohorte ne se modifient pas. Pour une autre cohorte, créez une nouvelle formation."
              : "Le type et le niveau ne se modifient pas. Pour un autre niveau, créez une nouvelle formation."}
          </span>
        </p>

        {avecNiveaux ? (
          <>
            <input type="hidden" name="intitule" value="" />
            {avecFiliere ? (
              <Field
                id="filiere"
                label={lmd ? "Filière" : sante ? "Spécialité santé" : "Série"}
                required={lmd || sante}
                error={erreurs.filiere}
              >
                <input
                  id="filiere"
                  name="filiere"
                  required={lmd || sante}
                  maxLength={80}
                  list="filieres-existantes"
                  autoComplete="off"
                  value={filiere}
                  onChange={(e) => setFiliere(e.target.value)}
                  aria-invalid={!!erreurs.filiere || undefined}
                  aria-describedby={idDescription("filiere", erreurs.filiere)}
                  className={classeChamp(erreurs.filiere)}
                />
                <datalist id="filieres-existantes">
                  {filieres.map((x) => (
                    <option key={x} value={x} />
                  ))}
                </datalist>
              </Field>
            ) : (
              <input type="hidden" name="filiere" value="" />
            )}
            <p className="text-sm">
              <span className="text-ink-muted">Nouvel intitulé : </span>
              <b>{intituleNiveau(f.cycle, avecFiliere ? filiere : "", f.niveau ?? 1)}</b>
            </p>
          </>
        ) : (
          <>
            <input type="hidden" name="filiere" value="" />
            <Field id="intitule" label="Intitulé de la formation" required error={erreurs.intitule}>
              <input
                id="intitule"
                name="intitule"
                required
                maxLength={120}
                value={intitule}
                onChange={(e) => setIntitule(e.target.value)}
                aria-invalid={!!erreurs.intitule || undefined}
                aria-describedby={idDescription("intitule", erreurs.intitule)}
                className={classeChamp(erreurs.intitule)}
              />
            </Field>
          </>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="dureeMois" label="Durée (mois)" required error={erreurs.dureeMois}>
            <input
              id="dureeMois"
              name="dureeMois"
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              required
              value={duree}
              onChange={(e) => setDuree(Number(e.target.value))}
              aria-invalid={!!erreurs.dureeMois || undefined}
              aria-describedby={idDescription("dureeMois", erreurs.dureeMois)}
              className={classeChamp(erreurs.dureeMois)}
            />
          </Field>
          <Field id="nbMensualites" label="Nombre de mensualités" required error={erreurs.nbMensualites}>
            <input
              id="nbMensualites"
              name="nbMensualites"
              type="number"
              inputMode="numeric"
              min={1}
              max={36}
              required
              value={nbMensualites}
              onChange={(e) => setNbMensualites(Number(e.target.value))}
              aria-invalid={!!erreurs.nbMensualites || undefined}
              aria-describedby={idDescription("nbMensualites", erreurs.nbMensualites)}
              className={classeChamp(erreurs.nbMensualites)}
            />
          </Field>
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Tarification</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="fraisInscription" label="Frais d'inscription" error={erreurs.fraisInscription}>
            <MoneyInput
              id="fraisInscription"
              name="fraisInscription"
              value={frais}
              onChange={setFrais}
              invalid={!!erreurs.fraisInscription}
              describedBy={idDescription("fraisInscription", erreurs.fraisInscription)}
              className={classeChamp(erreurs.fraisInscription)}
            />
          </Field>
          <Field id="prixTotal" label={avecNiveaux ? "Scolarité annuelle" : "Prix de la formation"} required error={erreurs.prixTotal}>
            <MoneyInput
              id="prixTotal"
              name="prixTotal"
              required
              value={prix}
              onChange={setPrix}
              invalid={!!erreurs.prixTotal}
              describedBy={idDescription("prixTotal", erreurs.prixTotal)}
              className={classeChamp(erreurs.prixTotal)}
            />
          </Field>
        </div>

        <div aria-live="polite" className="rounded-lg border border-gold-500/40 bg-gold-100 p-5 text-sm">
          <dl className="space-y-2">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">À l&apos;inscription</dt>
              <dd className="font-medium tabular-nums">{formatFcfa(frais)}</dd>
            </div>
            {groupes.map((g) => (
              <div key={`${g.nombre}-${g.montant}`} className="flex justify-between gap-4">
                <dt className="text-ink-muted">
                  {g.nombre} mensualité{g.nombre > 1 ? "s" : ""} de
                </dt>
                <dd className="font-medium tabular-nums">{formatFcfa(g.montant)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-t border-gold-500/40 pt-2">
              <dt className="font-semibold">Total</dt>
              <dd className="font-bold tabular-nums">{formatFcfa(frais + prix)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-gold-700">
            Les nouveaux tarifs s&apos;appliquent aux prochaines inscriptions. Les échéanciers déjà créés ne changent pas.
          </p>
        </div>
      </section>

      {etat.erreurGenerale && (
        <p role="alert" className="rounded-sm bg-danger-soft px-4 py-3 text-sm text-danger">
          {etat.erreurGenerale}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-end">
        <Link
          href={`/courses/${f.id}`}
          className="flex h-12 items-center justify-center rounded-md border border-border px-5 font-medium text-ink hover:bg-surface-100"
        >
          Annuler
        </Link>
        <button
          type="submit"
          disabled={enCours}
          className="h-12 cursor-pointer rounded-md bg-action px-6 font-medium text-on-action hover:bg-action-hover disabled:cursor-wait disabled:opacity-60"
        >
          {enCours ? "Enregistrement…" : "Enregistrer les modifications"}
        </button>
      </div>
    </form>
  );
}
