"use client";

import type { Role } from "@prisma/client";
import { changerRole } from "./actions";
import { LIBELLES_ROLES, ROLES_ORDONNES } from "@/lib/roles";

// Change le rôle dès qu'on choisit une autre option
export default function RoleSelect({ membreId, role, nom }: { membreId: string; role: Role; nom: string }) {
  return (
    <form action={changerRole}>
      <input type="hidden" name="id" value={membreId} />
      <select
        name="role"
        defaultValue={role}
        aria-label={`Rôle de ${nom}`}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-9 rounded-sm border border-border bg-surface-200 px-2 text-sm"
      >
        {ROLES_ORDONNES.map((r) => (
          <option key={r} value={r}>
            {LIBELLES_ROLES[r]}
          </option>
        ))}
      </select>
    </form>
  );
}
