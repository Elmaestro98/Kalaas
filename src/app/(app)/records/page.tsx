import Link from "next/link";
import { CheckCircle2, MessageCircle, X } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { SCOLARITE, SECRETARIAT } from "@/lib/roles";
import { lienWhatsApp } from "@/lib/telephone";
import { basculerObligatoire, retirerPiece } from "./actions";
import { AjoutPiece, ListeConseillee } from "./piece-forms";

// Dossiers incomplets : apprenants inscrits à qui il manque des pièces obligatoires
export default async function RecordsPage({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  const { institut, membre, db } = await exigerRole(...SCOLARITE);
  const peutGererListe = SECRETARIAT.includes(membre.role);
  const { session: sessionId } = await searchParams;

  const [pieces, sessions, apprenants] = await Promise.all([
    db.pieceDossier.findMany({ where: { active: true }, orderBy: [{ ordre: "asc" }, { createdAt: "asc" }] }),
    db.session.findMany({
      where: { archiveLe: null, inscriptions: { some: { statut: "ACTIVE" } } },
      select: { id: true, nom: true },
      orderBy: { nom: "asc" },
    }),
    db.apprenant.findMany({
      where: {
        archiveLe: null,
        inscriptions: { some: { statut: "ACTIVE", ...(sessionId ? { sessionId } : {}) } },
      },
      orderBy: [{ nom: "asc" }, { prenom: "asc" }],
      select: {
        id: true,
        prenom: true,
        nom: true,
        telephone: true,
        tuteurTelephone: true,
        piecesDossier: { select: { pieceId: true } },
        inscriptions: { where: { statut: "ACTIVE" }, take: 1, select: { session: { select: { nom: true } } } },
      },
    }),
  ]);

  const obligatoires = pieces.filter((p) => p.obligatoire);
  const incomplets = apprenants
    .map((a) => {
      const recues = new Set(a.piecesDossier.map((p) => p.pieceId));
      return { ...a, manquantes: obligatoires.filter((p) => !recues.has(p.id)) };
    })
    .filter((a) => a.manquantes.length > 0);

  const relance = (a: (typeof incomplets)[number]) =>
    `Bonjour,\n\nLe dossier de ${a.prenom} ${a.nom} à ${institut.nom} est incomplet. Merci de nous déposer : ${a.manquantes
      .map((p) => p.intitule)
      .join(", ")}.\n\nCordialement,\nLe secrétariat`;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-semibold lg:text-3xl">Dossiers incomplets</h1>
      <p className="mt-1 text-sm text-ink-muted">
        {pieces.length === 0
          ? "Définissez d'abord la liste des pièces attendues."
          : `${incomplets.length} apprenant${incomplets.length > 1 ? "s" : ""} sur ${apprenants.length} inscrit${apprenants.length > 1 ? "s" : ""} ${
              incomplets.length > 1 ? "ont" : "a"
            } un dossier incomplet. Cochez les pièces reçues depuis la fiche de l'apprenant.`}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
        <section>
          {sessions.length > 1 && (
            <form className="mb-4 flex flex-wrap items-center gap-2">
              <label htmlFor="session" className="text-sm font-medium">
                Session
              </label>
              <select
                id="session"
                name="session"
                defaultValue={sessionId ?? ""}
                className="h-10 rounded-md border border-border bg-surface-200 px-3 text-sm"
              >
                <option value="">Toutes</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nom}
                  </option>
                ))}
              </select>
              <button type="submit" className="h-10 cursor-pointer rounded-md border border-border bg-surface-200 px-3 text-sm hover:bg-surface-100">
                Afficher
              </button>
            </form>
          )}

          {pieces.length > 0 && incomplets.length === 0 ? (
            <p className="flex items-center gap-2 rounded-lg border border-border bg-surface-200 px-4 py-6 text-sm text-success">
              <CheckCircle2 size={18} aria-hidden="true" />
              Tous les dossiers sont complets.
            </p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-200 shadow-[var(--shadow-card)]">
              {incomplets.map((a) => {
                const tel = a.telephone ?? a.tuteurTelephone;
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                    <div className="min-w-56 flex-1">
                      <Link href={`/students/${a.id}#dossier`} className="font-medium text-ink hover:underline">
                        {a.prenom} {a.nom}
                      </Link>
                      <span className="ml-2 text-xs text-ink-muted">{a.inscriptions[0]?.session.nom}</span>
                      <p className="mt-0.5 text-xs text-danger">Manque : {a.manquantes.map((p) => p.intitule).join(", ")}</p>
                    </div>
                    {tel ? (
                      <a
                        href={`${lienWhatsApp(tel)}?text=${encodeURIComponent(relance(a))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-success hover:bg-surface-100"
                      >
                        <MessageCircle size={16} aria-hidden="true" />
                        Relancer
                      </a>
                    ) : (
                      <span className="text-xs text-ink-muted">Pas de téléphone</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)]">
          <h2 className="font-semibold">Pièces attendues</h2>
          {pieces.length === 0 ? (
            <div className="mt-3 space-y-3 text-sm text-ink-muted">
              <p>Aucune pièce définie pour l&apos;instant.</p>
              {peutGererListe && <ListeConseillee />}
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-border text-sm">
              {pieces.map((p) => (
                <li key={p.id} className="flex items-center gap-2 py-2">
                  <span className="flex-1">{p.intitule}</span>
                  {peutGererListe ? (
                    <>
                      <form action={basculerObligatoire}>
                        <input type="hidden" name="id" value={p.id} />
                        <button
                          type="submit"
                          title="Changer : obligatoire / facultative"
                          className={`cursor-pointer rounded-full px-2 py-0.5 text-xs font-medium ${
                            p.obligatoire ? "bg-gold-100 text-gold-700" : "bg-surface-100 text-ink-muted"
                          }`}
                        >
                          {p.obligatoire ? "Obligatoire" : "Facultative"}
                        </button>
                      </form>
                      <form action={retirerPiece}>
                        <input type="hidden" name="id" value={p.id} />
                        <button
                          type="submit"
                          aria-label={`Retirer « ${p.intitule} » de la liste`}
                          className="flex size-7 cursor-pointer items-center justify-center rounded-md text-ink-muted hover:bg-danger-soft hover:text-danger"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </form>
                    </>
                  ) : (
                    <span className="text-xs text-ink-muted">{p.obligatoire ? "Obligatoire" : "Facultative"}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {peutGererListe && pieces.length > 0 && (
            <div className="mt-4 border-t border-border pt-4">
              <AjoutPiece />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
