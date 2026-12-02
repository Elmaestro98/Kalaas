"use client";

import { useActionState } from "react";
import { enregistrerModuleSante, type EtatModuleSante } from "../subject-actions";
import { classeChamp } from "@/components/ui/field";

type ValeursModule = {
  id?: string;
  code: string;
  intitule: string;
  niveau: string;
  poidsContinu: number;
  poidsSynthese: number;
  seuilValidation: number;
  credits: string;
};

const initial: EtatModuleSante = { erreur: null, succes: 0 };

export default function ModuleSanteForm({
  formationId,
  niveau,
  valeurs,
}: {
  formationId: string;
  niveau: number | null;
  valeurs?: ValeursModule;
}) {
  const [etat, envoyer, enCours] = useActionState(enregistrerModuleSante, initial);
  const edition = Boolean(valeurs?.id);

  return (
    <form key={edition ? valeurs?.id : etat.succes} action={envoyer} className="space-y-3">
      <input type="hidden" name="formationId" value={formationId} />
      {valeurs?.id && <input type="hidden" name="id" value={valeurs.id} />}
      <div className="grid gap-3 sm:grid-cols-[6rem_1fr_7rem]">
        <label className="space-y-1">
          <span className="text-xs font-medium">Code</span>
          <input name="code" maxLength={20} defaultValue={valeurs?.code ?? ""} placeholder="SAN-M1" className={`${classeChamp()} h-10`} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium">Intitulé du module *</span>
          <input name="intitule" required maxLength={80} defaultValue={valeurs?.intitule ?? ""} placeholder="Anatomie et physiologie" className={`${classeChamp()} h-10`} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium">Cohorte *</span>
          <input name="niveau" type="number" min={1} max={12} required defaultValue={valeurs?.niveau ?? niveau ?? 1} className={`${classeChamp()} h-10`} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="space-y-1">
          <span className="text-xs font-medium">Contrôle continu (%)</span>
          <input name="poidsContinu" type="number" min={0} max={100} required defaultValue={valeurs?.poidsContinu ?? 40} className={`${classeChamp()} h-10`} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium">Synthèse (%)</span>
          <input name="poidsSynthese" type="number" min={0} max={100} required defaultValue={valeurs?.poidsSynthese ?? 60} className={`${classeChamp()} h-10`} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium">Seuil /20</span>
          <input name="seuilValidation" type="number" min={1} max={20} required defaultValue={valeurs?.seuilValidation ?? 10} className={`${classeChamp()} h-10`} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium">Crédits</span>
          <input name="credits" type="number" min={0} max={60} defaultValue={valeurs?.credits ?? ""} className={`${classeChamp()} h-10`} />
        </label>
      </div>
      {etat.erreur && <p className="text-sm text-danger">{etat.erreur}</p>}
      <button type="submit" disabled={enCours} className="h-10 rounded-md bg-action px-4 text-sm font-medium text-on-action hover:bg-action-hover disabled:opacity-60">
        {enCours ? "Enregistrement…" : edition ? "Enregistrer le module" : "Ajouter le module"}
      </button>
    </form>
  );
}
