import Link from "next/link";
import { CheckCircle2, Inbox } from "lucide-react";
import { MOTIFS, chargerATraiter, type MotifATraiter } from "@/lib/plateforme-a-traiter";
import Badge from "@/components/ui/badge";
import RelanceButtons from "./relance-buttons";

// « Relancé aujourd'hui », « Relancé il y a 3 j »
function relanceLe(d: Date) {
  const jours = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  return jours <= 0 ? "Relancé aujourd'hui" : jours === 1 ? "Relancé hier" : `Relancé il y a ${jours} j`;
}

// Boîte « À traiter aujourd'hui » : en haut du tableau de bord de l'administration
export default async function ATraiter() {
  const elements = await chargerATraiter();
  const compte = (m: MotifATraiter) => elements.filter((e) => e.motif === m).length;

  return (
    <section className="mt-5 rounded-lg border-2 border-gold-500/60 bg-surface-200 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Inbox size={22} className="text-gold-700" aria-hidden="true" />
        <h2 className="text-lg font-semibold">À traiter aujourd&apos;hui</h2>
        <span className="rounded-full bg-navy-900 px-2.5 py-0.5 text-sm font-bold text-white">{elements.length}</span>
        <ul className="flex flex-wrap gap-2 sm:ml-auto">
          {(Object.keys(MOTIFS) as MotifATraiter[]).map((m) =>
            compte(m) > 0 ? (
              <li key={m}>
                <Badge ton={MOTIFS[m].ton}>
                  {MOTIFS[m].label} : {compte(m)}
                </Badge>
              </li>
            ) : null,
          )}
        </ul>
      </div>

      {elements.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 rounded-md bg-success-soft px-4 py-3 text-sm text-success">
          <CheckCircle2 size={18} aria-hidden="true" />
          Rien à traiter : tous vos clients sont à jour.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {elements.map((e) => (
            <li key={e.institutId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-56 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/establishments/${e.institutId}`} className="font-medium text-ink hover:underline">
                    {e.nom}
                  </Link>
                  <Badge ton={MOTIFS[e.motif].ton}>{MOTIFS[e.motif].label}</Badge>
                  {e.derniereRelance && <span className="text-xs text-ink-muted">· {relanceLe(e.derniereRelance)}</span>}
                </p>
                <p className="text-xs text-ink-muted">
                  {e.detail}
                  {e.directeur && ` · ${e.directeur.nom}`}
                  {e.telephone && ` · ${e.telephone}`}
                </p>
              </div>
              <RelanceButtons institutId={e.institutId} motif={e.motif} whatsapp={e.whatsapp} email={e.email} />
              <Link
                href={`/admin/establishments/${e.institutId}`}
                className="inline-flex h-9 items-center rounded-md bg-action px-3 text-sm font-medium text-on-action hover:bg-action-hover"
              >
                {e.motif === "FIN_PROCHE" || e.motif === "EXPIRE_UTILISE" ? "Prolonger" : "Ouvrir"}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-muted">
        Les boutons WhatsApp et E-mail ouvrent un message déjà rédigé, adapté à la situation ; vous pouvez le modifier avant
        l&apos;envoi. Un client relancé il y a moins de 3 jours passe en fin de liste.
      </p>
    </section>
  );
}
