"use client";

import { useTransition } from "react";
import { Mail, MessageCircle } from "lucide-react";
import { noterRelance } from "./actions";

type Props = {
  institutId: string;
  motif: string;
  whatsapp: string | null;
  email: string | null;
};

// Ouvre WhatsApp (ou la messagerie) avec le message déjà rédigé, et note la relance dans le journal
export default function RelanceButtons({ institutId, motif, whatsapp, email }: Props) {
  const [, demarrer] = useTransition();

  function relancer(canal: "WHATSAPP" | "EMAIL", lien: string) {
    // La fenêtre est ouverte tout de suite (sinon le navigateur la bloque), la relance est notée ensuite
    window.open(lien, canal === "WHATSAPP" ? "_blank" : "_self", "noopener");
    demarrer(() => noterRelance(institutId, canal, motif));
  }

  const style =
    "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-100";

  return (
    <div className="flex flex-wrap gap-2">
      {whatsapp ? (
        <button type="button" onClick={() => relancer("WHATSAPP", whatsapp)} className={`${style} text-success`}>
          <MessageCircle size={16} aria-hidden="true" />
          WhatsApp
        </button>
      ) : (
        <span className="inline-flex h-9 items-center px-1 text-xs text-ink-muted" title="Aucun téléphone dans les paramètres de l'établissement">
          Pas de téléphone
        </span>
      )}
      {email && (
        <button type="button" onClick={() => relancer("EMAIL", email)} className={style}>
          <Mail size={16} aria-hidden="true" />
          E-mail
        </button>
      )}
    </div>
  );
}
