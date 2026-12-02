// Réponse d'une action simple (supprimer, archiver, restaurer…) : un message d'erreur, ou rien si tout s'est bien passé
export type EtatAction = { erreur: string | null };

export const ETAT_ACTION_INITIAL: EtatAction = { erreur: null };
