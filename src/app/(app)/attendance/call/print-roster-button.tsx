"use client";

import { Printer } from "lucide-react";

export default function PrintRosterButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-border bg-surface-200 px-4 font-medium text-ink hover:bg-surface-100 sm:w-auto"
    >
      <Printer size={18} aria-hidden="true" />
      Imprimer la liste
    </button>
  );
}
